const SCENARIOS = {
  aprobado: { aprobado: true, score: 720, nivel: 'BAJO', deudaTotal: 0 },
  rechazado: { aprobado: false, score: 380, nivel: 'ALTO', deudaTotal: 18500, motivo: 'Score por debajo del mínimo aceptable' },
}

async function consultarEquifax(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Equifax no disponible')
  return SCENARIOS[scenario]
}

module.exports = { consultarEquifax }
