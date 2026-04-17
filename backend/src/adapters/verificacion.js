const SCENARIOS = {
  aprobado: { verificado: true, canal: 'IVR', duracionSegundos: 45 },
  rechazado: { verificado: false, canal: 'IVR', motivo: 'No respondió llamada IVR' },
}

async function verificarIdentidad(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio IVR no disponible')
  return SCENARIOS[scenario]
}

module.exports = { verificarIdentidad }
