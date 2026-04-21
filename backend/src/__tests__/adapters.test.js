const { consultarCedula } = require('../adapters/cedula')
const { consultarEquifax } = require('../adapters/equifax')
const { consultarRecover } = require('../adapters/recover')
const { consultarListas } = require('../adapters/listas')
const { enrolarBiometria } = require('../adapters/biometria')
const { enviarOTP, verificarOTP } = require('../adapters/otp')
const { registrarFirma } = require('../adapters/firma')
const { verificarIdentidad } = require('../adapters/verificacion')

const mockCountryConfig = {
  idDocumento: { labelCorto: 'Cédula', regex: '^\\d{10}$' },
  consentimiento: { ley: 'LPDP', texto: 'Texto de consentimiento.' },
}

describe('Adapters — escenario aprobado', () => {
  it('cedula retorna valida:true', async () => {
    const r = await consultarCedula('1234567890', 'aprobado', mockCountryConfig)
    expect(r.valida).toBe(true)
    expect(r.nombres).toBeDefined()
  })
  it('equifax retorna aprobado:true y score>=600', async () => {
    const r = await consultarEquifax('1234567890', 'aprobado')
    expect(r.aprobado).toBe(true)
    expect(r.score).toBeGreaterThanOrEqual(600)
  })
  it('recover retorna enListaNegra:false', async () => {
    const r = await consultarRecover('1234567890', 'aprobado')
    expect(r.enListaNegra).toBe(false)
  })
  it('listas retorna bloqueado:false', async () => {
    const r = await consultarListas('1234567890', 'aprobado')
    expect(r.bloqueado).toBe(false)
  })
  it('biometria retorna enrolado:true', async () => {
    const r = await enrolarBiometria('1234567890', 'aprobado')
    expect(r.enrolado).toBe(true)
  })
  it('otp enviarOTP retorna enviado:true', async () => {
    const r = await enviarOTP('1234567890', 'aprobado')
    expect(r.enviado).toBe(true)
  })
  it('otp verificarOTP acepta codigo correcto', async () => {
    const r = await verificarOTP('123456', 'aprobado')
    expect(r.valido).toBe(true)
  })
  it('firma retorna firmado:true', async () => {
    const r = await registrarFirma('1234567890', 'aprobado')
    expect(r.firmado).toBe(true)
  })
  it('verificacion retorna verificado:true', async () => {
    const r = await verificarIdentidad('1234567890', 'aprobado')
    expect(r.verificado).toBe(true)
  })
})

describe('Adapters — escenario rechazado', () => {
  it('cedula retorna valida:true (rechazo ocurre en equifax)', async () => {
    const r = await consultarCedula('1234567890', 'rechazado', mockCountryConfig)
    expect(r.valida).toBe(true)
    expect(r.nombres).toBeDefined()
  })
  it('equifax retorna aprobado:false', async () => {
    const r = await consultarEquifax('1234567890', 'rechazado')
    expect(r.aprobado).toBe(false)
  })
  it('biometria retorna enrolado:false', async () => {
    const r = await enrolarBiometria('1234567890', 'rechazado')
    expect(r.enrolado).toBe(false)
  })
  it('otp verificarOTP rechaza codigo en escenario rechazado', async () => {
    const r = await verificarOTP('123456', 'rechazado')
    expect(r.valido).toBe(false)
  })
  it('recover retorna enListaNegra:true', async () => {
    const r = await consultarRecover('1234567890', 'rechazado')
    expect(r.enListaNegra).toBe(true)
    expect(r.motivo).toBeDefined()
  })
  it('listas retorna bloqueado:true', async () => {
    const r = await consultarListas('1234567890', 'rechazado')
    expect(r.bloqueado).toBe(true)
    expect(r.lista).toBeDefined()
  })
  it('firma retorna firmado:false', async () => {
    const r = await registrarFirma('1234567890', 'rechazado')
    expect(r.firmado).toBe(false)
    expect(r.motivo).toBeDefined()
  })
  it('verificacion retorna verificado:false', async () => {
    const r = await verificarIdentidad('1234567890', 'rechazado')
    expect(r.verificado).toBe(false)
    expect(r.motivo).toBeDefined()
  })
})

describe('Adapters — escenario error', () => {
  it('cedula lanza Error', async () => {
    await expect(consultarCedula('1234567890', 'error', mockCountryConfig)).rejects.toThrow()
  })
  it('equifax lanza Error', async () => {
    await expect(consultarEquifax('1234567890', 'error')).rejects.toThrow()
  })
  it('biometria lanza Error', async () => {
    await expect(enrolarBiometria('1234567890', 'error')).rejects.toThrow()
  })
  it('recover lanza Error', async () => {
    await expect(consultarRecover('1234567890', 'error')).rejects.toThrow()
  })
  it('listas lanza Error', async () => {
    await expect(consultarListas('1234567890', 'error')).rejects.toThrow()
  })
  it('otp enviarOTP lanza Error', async () => {
    await expect(enviarOTP('1234567890', 'error')).rejects.toThrow()
  })
  it('firma lanza Error', async () => {
    await expect(registrarFirma('1234567890', 'error')).rejects.toThrow()
  })
  it('verificacion lanza Error', async () => {
    await expect(verificarIdentidad('1234567890', 'error')).rejects.toThrow()
  })
})
