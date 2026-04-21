// backend/src/adapters/cedula.js
const countryConfig = require('../config/countryConfig')

const SCENARIOS = {
  aprobado: { valida: true, nombres: 'JUAN PABLO', apellidos: 'PEREZ GARCIA', tipoDoc: countryConfig.idDocumento.labelCorto.toLowerCase() },
  rechazado: { valida: true, nombres: 'MARIA JOSE', apellidos: 'TORRES LUNA', tipoDoc: countryConfig.idDocumento.labelCorto.toLowerCase() },
  cedula_invalida: { valida: false, motivo: `${countryConfig.idDocumento.labelCorto} no registrada en base civil` },
}

async function consultarCedula(idDocumento, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error(`Servicio ${countryConfig.idDocumento.labelCorto} no disponible`)

  const regex = new RegExp(countryConfig.idDocumento.regex)
  if (!regex.test(idDocumento)) {
    return { valida: false, motivo: `Formato de ${countryConfig.idDocumento.labelCorto} inválido` }
  }

  return SCENARIOS[scenario] ?? SCENARIOS['aprobado']
}

module.exports = { consultarCedula }
