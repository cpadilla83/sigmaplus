const prisma = require('../lib/prisma')
const { ok, fail } = require('../middleware/respond')
const { consultarCedula } = require('../adapters/cedula')
const { consultarEquifax } = require('../adapters/equifax')
const { consultarRecover } = require('../adapters/recover')
const { consultarListas } = require('../adapters/listas')
const { enrolarBiometria } = require('../adapters/biometria')
const { enviarOTP, verificarOTP } = require('../adapters/otp')
const { registrarFirma } = require('../adapters/firma')
const { verificarIdentidad } = require('../adapters/verificacion')
const { generarYFirmarDocumentos } = require('../adapters/documentos')

async function logAdapter(adapter, operation, request, response, success, error = null) {
  await prisma.integrationLog.create({
    data: { adapter, operation, request, response, success, error, latencyMs: Math.floor(Math.random() * 80) + 20 },
  }).catch(() => {})
}

// POST /api/pev/solicitudes — paso 1: datos + cédula adapter
async function crearSolicitud(req, res) {
  try {
    const { cedula, tipoCredito, mockScenario = 'aprobado' } = req.body
    if (!cedula || !tipoCredito) {
      return fail(res, 400, 'MISSING_FIELDS', 'cedula y tipoCredito son requeridos')
    }
    const TIPOS_VALIDOS = ['CUPO_PLAZO', 'LINEA_CREDITO']
    if (!TIPOS_VALIDOS.includes(tipoCredito)) {
      return fail(res, 400, 'INVALID_TIPO', `tipoCredito inválido. Valores permitidos: ${TIPOS_VALIDOS.join(', ')}`)
    }

    let resultadoCedula
    try {
      resultadoCedula = await consultarCedula(cedula, mockScenario)
    } catch (e) {
      await logAdapter('cedula', 'consultarCedula', { cedula }, null, false, e.message)
      return fail(res, 502, 'ADAPTER_ERROR', `Error servicio cédula: ${e.message}`)
    }

    await logAdapter('cedula', 'consultarCedula', { cedula }, resultadoCedula, true)

    if (!resultadoCedula.valida) {
      return fail(res, 422, 'CEDULA_INVALIDA', resultadoCedula.motivo)
    }

    const cliente = await prisma.cliente.upsert({
      where: { cedula },
      update: {},
      create: {
        cedula,
        nombres: resultadoCedula.nombres,
        apellidos: resultadoCedula.apellidos,
        tipo: 'nuevo',
      },
    })

    const solicitud = await prisma.solicitudPEV.create({
      data: {
        clienteId: cliente.id,
        usuarioId: req.user.id,
        estado: 'INICIADA',
        tipoCredito,
        mockScenario,
        resultadoCedula,
      },
      include: { cliente: true, usuario: { select: { id: true, nombre: true, rol: true } } },
    })

    return ok(res, { solicitud, resultadoCedula })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// PATCH /api/pev/solicitudes/:id/paso/2 — validación buró
async function avanzarPaso2(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')

    if (solicitud.estado !== 'INICIADA') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en INICIADA para ejecutar validación')
    }

    const { cedula } = solicitud.cliente
    const { mockScenario, tipoCredito } = solicitud
    let resultadoEquifax, resultadoRecover, resultadoListas

    try {
      ;[resultadoEquifax, resultadoRecover, resultadoListas] = await Promise.all([
        consultarEquifax(cedula, mockScenario),
        consultarRecover(cedula, mockScenario),
        consultarListas(cedula, mockScenario),
      ])
    } catch (e) {
      await logAdapter('equifax/recover/listas', 'validacion', { cedula }, null, false, e.message)
      return fail(res, 502, 'ADAPTER_ERROR', `Error validación: ${e.message}`)
    }

    await Promise.all([
      logAdapter('equifax', 'consultarEquifax', { cedula }, resultadoEquifax, true),
      logAdapter('recover', 'consultarRecover', { cedula }, resultadoRecover, true),
      logAdapter('listas', 'consultarListas', { cedula }, resultadoListas, true),
    ])

    let rechazoMotivo = null
    if (!resultadoEquifax.aprobado) {
      rechazoMotivo = `Score Equifax insuficiente: ${resultadoEquifax.score}`
    } else if (resultadoRecover.enListaNegra) {
      rechazoMotivo = resultadoRecover.motivo
    } else if (resultadoListas.bloqueado) {
      rechazoMotivo = `Lista ${resultadoListas.lista}: ${resultadoListas.motivo}`
    }

    if (rechazoMotivo) {
      await prisma.solicitudPEV.update({
        where: { id },
        data: { estado: 'RECHAZADA', resultadoEquifax, resultadoRecover, resultadoListas },
      })
      return ok(res, { estado: 'RECHAZADA', resultadoEquifax, resultadoRecover, resultadoListas, oferta: null, motivo: rechazoMotivo })
    }

    const score = resultadoEquifax.score
    const tier = score >= 750 ? 'Alto' : score >= 600 ? 'Medio' : 'Bajo'
    const umbralKey = `umbral${tier}`

    let oferta, updateData
    if (tipoCredito === 'CUPO_PLAZO') {
      const vars = await prisma.matrizRiesgo.findMany({
        where: { variable: { in: ['cupo_maximo', 'entrada_pct', 'plazo_meses', 'tasa_anual'] } },
      })
      const m = Object.fromEntries(vars.map(v => [v.variable, v[umbralKey]]))
      const requiredKeys = ['cupo_maximo', 'entrada_pct', 'plazo_meses', 'tasa_anual']
      if (requiredKeys.some(k => m[k] == null)) {
        return fail(res, 500, 'CONFIG_ERROR', 'Faltan variables de MatrizRiesgo para CUPO_PLAZO')
      }
      const cupo = m.cupo_maximo
      const entrada = Math.round(cupo * m.entrada_pct)
      const plazo = m.plazo_meses
      const tasa = m.tasa_anual
      const principal = cupo - entrada
      const r = tasa / 12
      const cuota = Math.round(principal * r / (1 - Math.pow(1 + r, -plazo)))
      oferta = { tipo: 'CUPO_PLAZO', cupo, entrada, plazo, cuota, tasa }
      updateData = { estado: 'PRECALIFICADA', cupoOfertado: cupo, entrada, plazo, cuota, tasa, matriz: tier, resultadoEquifax, resultadoRecover, resultadoListas }
    } else {
      const vars = await prisma.matrizRiesgo.findMany({
        where: { variable: { in: ['limite_linea', 'tasa_anual'] } },
      })
      const m = Object.fromEntries(vars.map(v => [v.variable, v[umbralKey]]))
      if (m.limite_linea == null || m.tasa_anual == null) {
        return fail(res, 500, 'CONFIG_ERROR', 'Faltan variables de MatrizRiesgo para LINEA_CREDITO')
      }
      oferta = { tipo: 'LINEA_CREDITO', cupo: m.limite_linea, tasa: m.tasa_anual }
      updateData = { estado: 'PRECALIFICADA', cupoOfertado: m.limite_linea, tasa: m.tasa_anual, matriz: tier, resultadoEquifax, resultadoRecover, resultadoListas }
    }

    await prisma.solicitudPEV.update({ where: { id }, data: updateData })

    return ok(res, { estado: 'PRECALIFICADA', resultadoEquifax, resultadoRecover, resultadoListas, oferta })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// PATCH /api/pev/solicitudes/:id/paso/3 — enrolamiento biométrico + envío OTP
async function avanzarPaso3(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')

    const { cedula } = solicitud.cliente
    const { mockScenario } = solicitud
    let resultadoBiometria, otpResult

    try {
      resultadoBiometria = await enrolarBiometria(cedula, mockScenario)
    } catch (e) {
      await logAdapter('biometria', 'enrolarBiometria', { cedula }, null, false, e.message)
      return fail(res, 502, 'ADAPTER_ERROR', `Error biometría: ${e.message}`)
    }

    await logAdapter('biometria', 'enrolarBiometria', { cedula }, resultadoBiometria, true)

    try {
      otpResult = await enviarOTP(cedula, mockScenario)
      await prisma.oTPToken.create({
        data: {
          solicitudId: id,
          codigo: otpResult.codigoMock,
          canal: 'SMS',
          expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        },
      })
    } catch (e) {
      otpResult = { enviado: false, motivo: e.message }
    }

    await prisma.verificacionDetalle.create({
      data: { solicitudId: id, tipo: 5, estado: resultadoBiometria.enrolado ? 'completa' : 'rechazada', resultado: JSON.stringify(resultadoBiometria) },
    })

    const updated = await prisma.solicitudPEV.update({
      where: { id },
      data: { estado: 'ENROLAMIENTO', resultadoBiometria },
    })

    return ok(res, { estado: updated.estado, resultadoBiometria, otpEnviado: otpResult })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// PATCH /api/pev/solicitudes/:id/paso/4 — verificación OTP + firma + IVR
// Body: { codigo: "123456" }
async function avanzarPaso4(req, res) {
  try {
    const { id } = req.params
    const { codigo } = req.body
    if (!codigo) return fail(res, 400, 'MISSING_FIELDS', 'codigo OTP requerido')

    const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')

    const { cedula } = solicitud.cliente
    const { mockScenario } = solicitud
    let resultadoOtp, resultadoFirma, resultadoVerificacion

    try {
      ;[resultadoOtp, resultadoFirma, resultadoVerificacion] = await Promise.all([
        verificarOTP(codigo, mockScenario),
        registrarFirma(cedula, mockScenario),
        verificarIdentidad(cedula, mockScenario),
      ])
    } catch (e) {
      return fail(res, 502, 'ADAPTER_ERROR', `Error verificación: ${e.message}`)
    }

    await Promise.all([
      logAdapter('otp', 'verificarOTP', { codigo: '***' }, resultadoOtp, true),
      logAdapter('firma', 'registrarFirma', { cedula }, resultadoFirma, true),
      logAdapter('verificacion', 'verificarIdentidad', { cedula }, resultadoVerificacion, true),
    ])

    await prisma.oTPToken.updateMany({
      where: { solicitudId: id, usado: false },
      data: { usado: true, intentos: { increment: 1 } },
    })

    await prisma.verificacionDetalle.createMany({
      data: [
        { solicitudId: id, tipo: 1, estado: resultadoOtp.valido ? 'completa' : 'rechazada', resultado: JSON.stringify(resultadoOtp) },
        { solicitudId: id, tipo: 2, estado: resultadoVerificacion.verificado ? 'completa' : 'rechazada', resultado: JSON.stringify(resultadoVerificacion) },
      ],
    })

    const updated = await prisma.solicitudPEV.update({
      where: { id },
      data: { estado: 'VERIFICACION', resultadoOtp, resultadoFirma, resultadoVerificacion },
    })

    return ok(res, { estado: updated.estado, resultadoOtp, resultadoFirma, resultadoVerificacion })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// PATCH /api/pev/solicitudes/:id/paso/5 — firma de documentos
async function avanzarPaso5(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({
      where: { id },
      include: { cliente: true },
    })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'VERIFICACION') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en VERIFICACION para firmar documentos')
    }

    let resultadoDocumentos
    try {
      resultadoDocumentos = await generarYFirmarDocumentos(solicitud.cliente.cedula, solicitud.mockScenario)
    } catch (e) {
      await logAdapter('documentos', 'generarYFirmarDocumentos', { cedula: solicitud.cliente.cedula }, null, false, e.message)
      return fail(res, 502, 'ADAPTER_ERROR', `Error servicio documentos: ${e.message}`)
    }

    await logAdapter('documentos', 'generarYFirmarDocumentos', { cedula: solicitud.cliente.cedula }, resultadoDocumentos, true)

    await prisma.solicitudPEV.update({
      where: { id },
      data: { estado: 'DOCUMENTADO' },
    })

    return ok(res, { estado: 'DOCUMENTADO', resultadoDocumentos })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// PATCH /api/pev/solicitudes/:id/paso/6 — desembolso final
async function avanzarPaso6(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({
      where: { id },
      include: { cliente: true, usuario: { select: { id: true, nombre: true, rol: true } } },
    })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'DOCUMENTADO') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en DOCUMENTADO para desembolsar')
    }

    if (solicitud.tipoCredito === 'CUPO_PLAZO') {
      if (solicitud.cupoOfertado == null || solicitud.entrada == null || solicitud.plazo == null || solicitud.cuota == null || solicitud.tasa == null) {
        return fail(res, 422, 'INVALID_STATE', 'Solicitud sin oferta calculada — complete el paso 2 primero')
      }
    } else {
      if (solicitud.cupoOfertado == null || solicitud.tasa == null) {
        return fail(res, 422, 'INVALID_STATE', 'Solicitud sin oferta calculada — complete el paso 2 primero')
      }
    }

    const updated = await prisma.solicitudPEV.update({
      where: { id },
      data: { estado: 'DESEMBOLSADA' },
      include: { cliente: true, usuario: { select: { id: true, nombre: true, rol: true } } },
    })

    const oferta = updated.tipoCredito === 'CUPO_PLAZO'
      ? { tipo: 'CUPO_PLAZO', cupo: updated.cupoOfertado, entrada: updated.entrada, plazo: updated.plazo, cuota: updated.cuota, tasa: updated.tasa }
      : { tipo: 'LINEA_CREDITO', cupo: updated.cupoOfertado, tasa: updated.tasa }

    return ok(res, { solicitud: updated, estado: 'DESEMBOLSADA', oferta })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// GET /api/pev/solicitudes?page=1&limit=10&estado=INICIADA
async function listarSolicitudes(req, res) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1)
    const limit = Math.min(50, parseInt(req.query.limit) || 10)

    const ESTADOS_VALIDOS = ['INICIADA', 'PRECALIFICADA', 'ENROLAMIENTO', 'VERIFICACION', 'DOCUMENTADO', 'APROBADA', 'RECHAZADA', 'DESEMBOLSADA']
    if (req.query.estado && !ESTADOS_VALIDOS.includes(req.query.estado)) {
      return fail(res, 400, 'INVALID_ESTADO', `Estado inválido. Valores permitidos: ${ESTADOS_VALIDOS.join(', ')}`)
    }

    const where = req.query.estado ? { estado: req.query.estado } : {}

    const [total, solicitudes] = await Promise.all([
      prisma.solicitudPEV.count({ where }),
      prisma.solicitudPEV.findMany({
        where,
        include: { cliente: true, usuario: { select: { id: true, nombre: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ])

    return ok(res, { solicitudes, total, page, limit, pages: Math.ceil(total / limit) })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// GET /api/pev/solicitudes/:id
async function obtenerSolicitud(req, res) {
  try {
    const solicitud = await prisma.solicitudPEV.findUnique({
      where: { id: req.params.id },
      include: {
        cliente: true,
        usuario: { select: { id: true, nombre: true, rol: true } },
        otps: true,
        verificaciones: true,
      },
    })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    return ok(res, { solicitud })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

module.exports = { crearSolicitud, avanzarPaso2, avanzarPaso3, avanzarPaso4, avanzarPaso5, avanzarPaso6, listarSolicitudes, obtenerSolicitud }
