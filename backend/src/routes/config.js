// backend/src/routes/config.js
const { Router } = require('express')
const { ok } = require('../middleware/respond')

const router = Router()

router.get('/', (req, res) => {
  const { code, nombre, idDocumento, telefono, moneda, consentimiento } = req.countryConfig
  return ok(res, {
    pais: code,
    nombre,
    idDocumento,
    telefono,
    moneda,
    consentimiento: {
      ley: consentimiento.ley,
      nombreLey: consentimiento.nombreLey,
    },
  })
})

module.exports = router
