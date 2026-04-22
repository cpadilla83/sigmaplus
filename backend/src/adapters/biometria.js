const SCENARIOS = {
  aprobado: {
    enrolado: true,
    tipo: 'facial',
    confianza: 98.5,
    livenessCheck: true,
    descripcion: 'Reconocimiento facial exitoso',
  },
  rechazado: {
    enrolado: false,
    tipo: 'facial',
    confianza: 41.2,
    livenessCheck: false,
    motivo: 'Confianza insuficiente en reconocimiento facial (mín 70%)',
  },
}

async function enrolarBiometria(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Cámara biométrica no disponible')
  return SCENARIOS[scenario] ?? SCENARIOS.aprobado
}

module.exports = { enrolarBiometria }
