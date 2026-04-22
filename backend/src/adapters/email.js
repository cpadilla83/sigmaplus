async function enviarEmail(email, asunto, cuerpo) {
  console.log(`[Email mock] → ${email} | ${asunto}`)
  return { enviado: true, ts: new Date().toISOString(), proveedor: 'mock' }
}

module.exports = { enviarEmail }
