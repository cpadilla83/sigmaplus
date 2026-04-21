// backend/src/config/countryConfig.js
const COUNTRIES = require('./countries')

const code = (process.env.COUNTRY || 'EC').toUpperCase()
const config = COUNTRIES[code]

if (!config) {
  throw new Error(`País no configurado: "${code}". Valores válidos: ${Object.keys(COUNTRIES).join(', ')}`)
}

module.exports = config
