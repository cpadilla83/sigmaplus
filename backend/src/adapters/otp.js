async function enviarOTP(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio OTP no disponible')
  return { enviado: true, expiracionSegundos: 300, codigoMock: '123456' }
}

async function verificarOTP(codigo, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio OTP no disponible')
  if (scenario === 'rechazado') return { valido: false, motivo: 'Código OTP incorrecto' }
  return { valido: codigo === '123456', motivo: codigo !== '123456' ? 'Código incorrecto' : null }
}

module.exports = { enviarOTP, verificarOTP }
