function codigoEntrega() {
  return `ENT-${Date.now().toString(36).toUpperCase()}`
}

const DOCUMENTOS_BASE = [
  { nombre: 'Contrato de Crédito', paginas: 8 },
  { nombre: 'Pagaré', paginas: 2 },
  { nombre: 'Tabla de Amortización', paginas: 3 },
]

async function generarYFirmarDocumentos(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio de documentos no disponible')
  const firmado = scenario !== 'rechazado'
  const ahora = new Date().toISOString()
  const documentos = DOCUMENTOS_BASE.map(d => ({
    ...d,
    firmado,
    fechaFirma: firmado ? ahora : null,
  }))
  return {
    documentosGenerados: documentos,
    entregaConfirmada: firmado,
    codigoEntrega: firmado ? codigoEntrega() : null,
    motivo: firmado ? null : 'Cliente rechazó firmar los documentos',
  }
}

module.exports = { generarYFirmarDocumentos }
