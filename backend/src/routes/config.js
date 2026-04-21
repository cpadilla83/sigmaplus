// backend/src/routes/config.js
const { Router } = require('express')
const countryConfig = require('../config/countryConfig')
const { ok } = require('../middleware/respond')

const router = Router()

router.get('/', (_req, res) => {
  const { code, nombre, idDocumento, telefono, moneda, consentimiento } = countryConfig
  return ok(res, {
    pais: code,
    nombre,
    idDocumento,
    telefono,
    moneda,
    consentimiento: {
      ley: consentimiento.ley,
      nombreLey: consentimiento.nombreLey,
      // texto is intentionally excluded — backend-only
    },
  })
})

module.exports = router
