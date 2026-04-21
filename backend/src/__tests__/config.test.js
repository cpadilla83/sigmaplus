const request = require('supertest')
const app = require('../app')

describe('GET /api/config', () => {
  it('retorna config del país activo con campos requeridos', async () => {
    const res = await request(app).get('/api/config')

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.pais).toMatch(/^[A-Z]{2}$/)
    expect(res.body.data.nombre).toBeTruthy()
    expect(res.body.data.idDocumento.label).toBeTruthy()
    expect(res.body.data.idDocumento.placeholder).toBeTruthy()
    expect(res.body.data.idDocumento.regex).toBeTruthy()
    expect(res.body.data.telefono.prefijo).toMatch(/^\+\d+$/)
    expect(res.body.data.moneda.locale).toBeTruthy()
    expect(typeof res.body.data.moneda.decimales).toBe('number')
    expect(res.body.data.consentimiento.ley).toBeTruthy()
    expect(res.body.data.consentimiento.nombreLey).toBeTruthy()
  })

  it('no expone el texto completo del consentimiento', async () => {
    const res = await request(app).get('/api/config')

    expect(res.status).toBe(200)
    expect(res.body.data.consentimiento.texto).toBeUndefined()
  })
})
