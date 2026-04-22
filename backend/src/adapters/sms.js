async function enviarSMS(celular, mensaje) {
  console.log(`[SMS mock] → ${celular}: ${mensaje}`)
  return { enviado: true, ts: new Date().toISOString(), proveedor: 'mock' }
}

module.exports = { enviarSMS }
