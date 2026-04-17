async function registrarFirma(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio firma no disponible')
  if (scenario === 'rechazado') return { firmado: false, motivo: 'Cliente rechazó firma digital' }
  return { firmado: true, hash: 'sha256-mock-abc123def456', timestamp: new Date().toISOString() }
}

module.exports = { registrarFirma }
