const SCENARIOS = {
  aprobado: { enListaNegra: false },
  rechazado: { enListaNegra: true, motivo: 'Cartera castigada institución anterior' },
}

async function consultarRecover(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('RECOVER no disponible')
  return SCENARIOS[scenario]
}

module.exports = { consultarRecover }
