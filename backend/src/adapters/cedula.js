const SCENARIOS = {
  aprobado: { valida: true, nombres: 'JUAN PABLO', apellidos: 'PEREZ GARCIA', tipoDoc: 'cedula' },
  rechazado: { valida: true, nombres: 'MARIA JOSE', apellidos: 'TORRES LUNA', tipoDoc: 'cedula' },
  cedula_invalida: { valida: false, motivo: 'Cédula no registrada en base civil' },
}

async function consultarCedula(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio cédula no disponible')
  return SCENARIOS[scenario] ?? SCENARIOS['aprobado']
}

module.exports = { consultarCedula }
