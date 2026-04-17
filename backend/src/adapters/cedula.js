const SCENARIOS = {
  aprobado: { valida: true, nombres: 'JUAN PABLO', apellidos: 'PEREZ GARCIA', tipoDoc: 'cedula' },
  rechazado: { valida: false, motivo: 'Cédula no registrada en base civil' },
}

async function consultarCedula(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio cédula no disponible')
  return SCENARIOS[scenario]
}

module.exports = { consultarCedula }
