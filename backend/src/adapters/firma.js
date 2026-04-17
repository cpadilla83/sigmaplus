const SCENARIOS = {
  aprobado: { firmado: true, hash: 'sha256-mock-abc123def456', timestamp: new Date().toISOString() },
  rechazado: { firmado: false, motivo: 'Cliente rechazó firma digital' },
}

async function registrarFirma(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio firma no disponible')
  return SCENARIOS[scenario]
}

module.exports = { registrarFirma }
