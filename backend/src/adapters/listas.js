const SCENARIOS = {
  aprobado: { bloqueado: false },
  rechazado: { bloqueado: true, lista: 'OFAC', motivo: 'Sanción internacional vigente' },
}

async function consultarListas(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Listas no disponible')
  return SCENARIOS[scenario]
}

module.exports = { consultarListas }
