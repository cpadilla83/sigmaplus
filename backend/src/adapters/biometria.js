const SCENARIOS = {
  aprobado: { enrolado: true, calidadHuella: 95, huella: 'PULGAR_DERECHO' },
  rechazado: { enrolado: false, calidadHuella: 30, motivo: 'Calidad de huella insuficiente (mín 60%)' },
}

async function enrolarBiometria(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Dispositivo biométrico no disponible')
  return SCENARIOS[scenario]
}

module.exports = { enrolarBiometria }
