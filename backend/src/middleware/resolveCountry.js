// backend/src/middleware/resolveCountry.js
const COUNTRIES = require('../config/countries')
const defaultConfig = require('../config/countryConfig')

function resolveCountry(req, _res, next) {
  const code = (req.headers['x-country'] || '').toUpperCase()
  req.countryConfig = COUNTRIES[code] || defaultConfig
  next()
}

module.exports = resolveCountry
