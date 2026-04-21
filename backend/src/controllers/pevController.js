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
      resultadoCedula = await consultarCedula(cedula, mockScenario, req.countryConfig)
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

// PATCH /api/pev/solicitudes/:id/paso/2 — 10 checks + verificacionTier + verificacionesDisparadas
async function avanzarPaso2(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'INICIADA') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en INICIADA para ejecutar validación')
    }

    const { cedula, nacimiento } = solicitud.cliente
    const { mockScenario, tipoCredito } = solicitud

    // ── 7 checks locales (mock) ──────────────────────────
    const edadAnios = nacimiento
      ? Math.floor((Date.now() - new Date(nacimiento)) / (365.25 * 24 * 3600 * 1000))
      : 36

    const resultadoValidaciones = {
      edad:          { ok: edadAnios >= 18 && edadAnios <= 78, detalle: `${edadAnios} años`, motivo: edadAnios < 18 || edadAnios > 78 ? 'Fuera de rango 18-78' : null },
      profesion:     { ok: true, detalle: 'No es profesión restringida', motivo: null },
      listaNegra:    { ok: true, detalle: 'Sin registros internos', motivo: null },
      fallecido:     { ok: true, detalle: 'Registro Civil: activo', motivo: null },
      udf:           { ok: true, detalle: 'Sin mora >4 meses', motivo: null },
      datosRepetidos:{ ok: true, detalle: 'Tel/correo/ref <10 registros', motivo: null },
      listaBlanca:   { ok: true, esListaBlanca: false, detalle: 'No registra — aplica Matriz estándar', motivo: null },
    }

    const checkRechazo = Object.entries(resultadoValidaciones).find(([, v]) => !v.ok)
    if (checkRechazo) {
      await prisma.solicitudPEV.update({ where: { id }, data: { estado: 'RECHAZADA', resultadoValidaciones } })
      return ok(res, { estado: 'RECHAZADA', resultadoValidaciones, motivo: checkRechazo[1].motivo })
    }

    // ── Burós en paralelo ────────────────────────────────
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
    if (!resultadoEquifax.aprobado) rechazoMotivo = `Score Equifax insuficiente: ${resultadoEquifax.score}`
    else if (resultadoRecover.enListaNegra) rechazoMotivo = resultadoRecover.motivo
    else if (resultadoListas.bloqueado) rechazoMotivo = `Lista ${resultadoListas.lista}: ${resultadoListas.motivo}`

    if (rechazoMotivo) {
      await prisma.solicitudPEV.update({ where: { id }, data: { estado: 'RECHAZADA', resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas } })
      return ok(res, { estado: 'RECHAZADA', resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas, oferta: null, motivo: rechazoMotivo })
    }

    // ── Calcular oferta ──────────────────────────────────
    const score = resultadoEquifax.score
    const tier = score >= 750 ? 'Alto' : score >= 600 ? 'Medio' : 'Bajo'
    const umbralKey = `umbral${tier}`

    let oferta, updateData
    if (tipoCredito === 'CUPO_PLAZO') {
      const vars = await prisma.matrizRiesgo.findMany({ where: { variable: { in: ['cupo_maximo', 'entrada_pct', 'plazo_meses', 'tasa_anual'] } } })
      const m = Object.fromEntries(vars.map(v => [v.variable, v[umbralKey]]))
      if (['cupo_maximo', 'entrada_pct', 'plazo_meses', 'tasa_anual'].some(k => m[k] == null)) {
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
      updateData = { estado: 'PRECALIFICADA', cupoOfertado: cupo, entrada, plazo, cuota, tasa, matriz: tier, resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas }
    } else {
      const vars = await prisma.matrizRiesgo.findMany({ where: { variable: { in: ['limite_linea', 'tasa_anual'] } } })
      const m = Object.fromEntries(vars.map(v => [v.variable, v[umbralKey]]))
      if (m.limite_linea == null || m.tasa_anual == null) {
        return fail(res, 500, 'CONFIG_ERROR', 'Faltan variables de MatrizRiesgo para LINEA_CREDITO')
      }
      oferta = { tipo: 'LINEA_CREDITO', cupo: m.limite_linea, tasa: m.tasa_anual }
      updateData = { estado: 'PRECALIFICADA', cupoOfertado: m.limite_linea, tasa: m.tasa_anual, matriz: tier, resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas }
    }

    // ── Calcular tier de verificación y disparar ─────────
    const verificacionTier = score >= 750 ? 'T1' : 'T2'
    const ahora = new Date().toISOString()
    const verificacionesDisparadas = []

    if (verificacionTier !== 'T1') {
      let otpResult
      try {
        otpResult = await enviarOTP(cedula, mockScenario)
        await prisma.oTPToken.create({
          data: {
            solicitudId: id,
            codigo: otpResult.codigoMock || '123456',
            canal: 'SMS',
            expiresAt: new Date(Date.now() + 5 * 60 * 1000),
          },
        })
      } catch (e) {
        otpResult = { enviado: false, codigoMock: '123456', motivo: e.message }
      }
      verificacionesDisparadas.push({ tipo: 'OTP_TITULAR', ts: ahora, estado: 'ENVIADO', codigoMock: otpResult.codigoMock || '123456' })
      verificacionesDisparadas.push({ tipo: 'TEL_REF1', ts: ahora, estado: 'EN_PROCESO' })
    }

    updateData.verificacionTier = verificacionTier
    updateData.verificacionesDisparadas = verificacionesDisparadas

    await prisma.solicitudPEV.update({ where: { id }, data: updateData })

    return ok(res, { estado: 'PRECALIFICADA', resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas, oferta, verificacionTier, verificacionesDisparadas })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// PATCH /api/pev/solicitudes/:id/paso/3 — full enrollment data
async function avanzarPaso3(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'PRECALIFICADA') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en PRECALIFICADA para enrolamiento')
    }

    const { cedula } = solicitud.cliente
    const { mockScenario } = solicitud
    const { documentos = {}, contacto = {}, laboral = {}, referencias = [] } = req.body

    let resultadoBiometria
    try {
      resultadoBiometria = await enrolarBiometria(cedula, mockScenario)
    } catch (e) {
      await logAdapter('biometria', 'enrolarBiometria', { cedula }, null, false, e.message)
      return fail(res, 502, 'ADAPTER_ERROR', `Error biometría: ${e.message}`)
    }
    await logAdapter('biometria', 'enrolarBiometria', { cedula }, resultadoBiometria, true)

    if (contacto.celular || contacto.email || contacto.ciudad || contacto.direccion) {
      await prisma.cliente.update({
        where: { cedula },
        data: {
          ...(contacto.celular && { celular: contacto.celular }),
          ...(contacto.email && { email: contacto.email }),
          ...(contacto.ciudad && { ciudad: contacto.ciudad }),
          ...(contacto.direccion && { direccion: contacto.direccion }),
          ...(laboral.empresa && { empresa: laboral.empresa }),
          ...(laboral.ingreso && { ingreso: parseFloat(laboral.ingreso) }),
        },
      })
    }

    await prisma.verificacionDetalle.create({
      data: { solicitudId: id, tipo: 5, estado: resultadoBiometria.enrolado ? 'completa' : 'rechazada', resultado: JSON.stringify(resultadoBiometria) },
    })

    await prisma.solicitudPEV.update({
      where: { id },
      data: {
        estado: 'ENROLAMIENTO',
        resultadoBiometria,
        resultadoVerificacion: { documentos, contacto, laboral, referencias },
      },
    })

    return ok(res, { estado: 'ENROLAMIENTO', resultadoBiometria, documentos, contacto, laboral, referencias })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// PATCH /api/pev/solicitudes/:id/paso/4 — verificación OTP + estados
async function avanzarPaso4(req, res) {
  try {
    const { id } = req.params
    const { codigo } = req.body

    const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'ENROLAMIENTO') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en ENROLAMIENTO para verificación')
    }

    const verificacionTier = solicitud.verificacionTier || 'T1'
    const verificacionesDisparadas = solicitud.verificacionesDisparadas || []

    if (verificacionTier !== 'T1') {
      if (!codigo) return fail(res, 400, 'MISSING_FIELDS', 'codigo OTP requerido para este tier de verificación')

      let resultadoOtp
      try {
        resultadoOtp = await verificarOTP(codigo, solicitud.mockScenario)
        await logAdapter('otp', 'verificarOTP', { codigo: '***' }, resultadoOtp, true)
      } catch (e) {
        await logAdapter('otp', 'verificarOTP', { codigo: '***' }, null, false, e.message)
        return fail(res, 502, 'ADAPTER_ERROR', `Error verificación OTP: ${e.message}`)
      }

      if (!resultadoOtp.valido) {
        return fail(res, 422, 'OTP_INVALIDO', resultadoOtp.motivo || 'Código OTP inválido')
      }

      await prisma.oTPToken.updateMany({
        where: { solicitudId: id, usado: false },
        data: { usado: true, intentos: { increment: 1 } },
      })

      await prisma.verificacionDetalle.create({
        data: { solicitudId: id, tipo: 1, estado: 'completa', resultado: JSON.stringify(resultadoOtp) },
      })
    }

    const verificaciones = verificacionesDisparadas.map(v => ({ ...v, estado: 'COMPLETADA' }))

    await prisma.solicitudPEV.update({
      where: { id },
      data: { estado: 'VERIFICACION', verificacionesDisparadas: verificaciones },
    })

    return ok(res, { estado: 'VERIFICACION', verificacionTier, verificaciones })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// PATCH /api/pev/solicitudes/:id/paso/5 — resultado pre-aprobado
async function avanzarPaso5(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({
      where: { id },
      include: { cliente: true, usuario: { select: { id: true, nombre: true, rol: true } } },
    })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'VERIFICACION') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en VERIFICACION para obtener resultado')
    }

    const { tipoCredito, cupoOfertado, entrada, plazo, tasa, matriz } = solicitud

    if (tipoCredito === 'CUPO_PLAZO') {
      if (cupoOfertado == null || entrada == null || plazo == null) {
        return fail(res, 422, 'INVALID_STATE', 'Solicitud sin oferta calculada — complete el paso 2 primero')
      }
    } else {
      if (cupoOfertado == null) {
        return fail(res, 422, 'INVALID_STATE', 'Solicitud sin oferta calculada — complete el paso 2 primero')
      }
    }

    const oferta = tipoCredito === 'CUPO_PLAZO'
      ? { tipo: 'CUPO_PLAZO', cupo: cupoOfertado, entrada, plazo }
      : { tipo: 'LINEA_CREDITO', cupo: cupoOfertado }

    const codigoOperacion = `PEV-${new Date().getFullYear()}-${id.slice(-8).toUpperCase()}`

    await prisma.solicitudPEV.update({ where: { id }, data: { estado: 'ACTIVADA' } })

    return ok(res, {
      estado: 'ACTIVADA',
      oferta,
      codigoOperacion,
      cliente: { nombres: solicitud.cliente.nombres, apellidos: solicitud.cliente.apellidos, cedula: solicitud.cliente.cedula },
      matriz,
    })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

// GET /api/pev/solicitudes?page=1&limit=10&estado=INICIADA
async function listarSolicitudes(req, res) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1)
    const limit = Math.min(50, parseInt(req.query.limit) || 10)

    const ESTADOS_VALIDOS = ['INICIADA', 'PRECALIFICADA', 'ENROLAMIENTO', 'VERIFICACION', 'DOCUMENTADO', 'APROBADA', 'RECHAZADA', 'ACTIVADA']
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

module.exports = {
  crearSolicitud, avanzarPaso2, avanzarPaso3, avanzarPaso4, avanzarPaso5,
  listarSolicitudes, obtenerSolicitud,
}
