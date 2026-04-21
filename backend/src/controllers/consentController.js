// backend/src/controllers/consentController.js
const prisma = require('../lib/prisma')
const { consultarCedula } = require('../adapters/cedula')
const { enviarSMS } = require('../adapters/sms')
const { enviarEmail } = require('../adapters/email')
const { ok, fail } = require('../middleware/respond')

const consentTimestamps = new Map()

async function enviarConsentLPDP(req, res) {
  try {
    const { cedula, celular, email, mockScenario = 'aprobado' } = req.body
    if (!cedula || !celular || !email) {
      return fail(res, 400, 'MISSING_FIELDS', 'cedula, celular y email son requeridos')
    }

    let resultadoCedula
    try {
      resultadoCedula = await consultarCedula(cedula, mockScenario, req.countryConfig)
    } catch (e) {
      return fail(res, 502, 'ADAPTER_ERROR', `Error servicio cédula: ${e.message}`)
    }

    if (!resultadoCedula.valida) {
      return fail(res, 422, 'CEDULA_INVALIDA', resultadoCedula.motivo)
    }

    await prisma.cliente.upsert({
      where: { cedula },
      update: { celular, email },
      create: {
        cedula,
        nombres: resultadoCedula.nombres,
        apellidos: resultadoCedula.apellidos,
        tipo: 'nuevo',
        celular,
        email,
      },
    })

    const msg = req.countryConfig.consentimiento.texto
    await Promise.all([
      enviarSMS(celular, msg),
      enviarEmail(email, `Consentimiento ${req.countryConfig.consentimiento.ley} — Sigma+`, msg),
    ])

    consentTimestamps.set(cedula, Date.now())

    return ok(res, {
      token: cedula,
      clienteNombres: `${resultadoCedula.nombres} ${resultadoCedula.apellidos}`,
      enviado: true,
    })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

async function verificarConsentLPDP(req, res) {
  const { cedula } = req.params
  const sentAt = consentTimestamps.get(cedula)
  if (!sentAt) {
    return fail(res, 404, 'NOT_FOUND', 'No se encontró consentimiento pendiente para esta cédula')
  }
  const aceptado = Date.now() - sentAt >= 2000
  return ok(res, { aceptado })
}

module.exports = { enviarConsentLPDP, verificarConsentLPDP }
