// backend/src/adapters/cedula.js

async function consultarCedula(idDocumento, scenario = 'aprobado', countryConfig) {
  const label = countryConfig.idDocumento.labelCorto

  if (scenario === 'error') throw new Error(`Servicio ${label} no disponible`)

  const regex = new RegExp(countryConfig.idDocumento.regex)
  if (!regex.test(idDocumento)) {
    return { valida: false, motivo: `Formato de ${label} inválido` }
  }

  const SCENARIOS = {
    aprobado:        { valida: true,  nombres: 'JUAN PABLO', apellidos: 'PEREZ GARCIA', tipoDoc: label.toLowerCase() },
    rechazado:       { valida: true,  nombres: 'MARIA JOSE', apellidos: 'TORRES LUNA',  tipoDoc: label.toLowerCase() },
    cedula_invalida: { valida: false, motivo: `${label} no registrada en base civil` },
  }

  return SCENARIOS[scenario] ?? SCENARIOS['aprobado']
}

module.exports = { consultarCedula }
