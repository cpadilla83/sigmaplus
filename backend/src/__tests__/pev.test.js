const request = require('supertest')
const app = require('../app')
const prisma = require('../lib/prisma')

afterAll(() => prisma.$disconnect())

// Helper: login and return cookie string
async function loginAs(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password })
  expect(res.status).toBe(200)
  return res.headers['set-cookie'][0].split(';')[0]
}

// ── POST /api/pev/solicitudes ─────────────────────────

describe('POST /api/pev/solicitudes', () => {
  it('ANALISTA_PEV crea solicitud en escenario aprobado', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990001111', monto: 5000, plazo: 24, mockScenario: 'aprobado' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.solicitud.estado).toBe('INICIADA')
    expect(res.body.data.resultadoCedula.valida).toBe(true)
    // clean up
    await prisma.solicitudPEV.delete({ where: { id: res.body.data.solicitud.id } })
  })

  it('retorna 422 cuando cédula es inválida (escenario rechazado)', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990002222', monto: 5000, plazo: 24, mockScenario: 'rechazado' })

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('CEDULA_INVALIDA')
  })

  it('JEFE_CARTERA recibe 403', async () => {
    const cookie = await loginAs('juan@sigmaplus.com', 'juan123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990003333', monto: 5000, plazo: 24 })

    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('FORBIDDEN')
  })
})

// ── Full wizard flow (aprobado) ───────────────────────

describe('Wizard PEV completo — escenario aprobado', () => {
  let solicitudId
  let cookie

  beforeAll(async () => {
    cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990004444', monto: 3000, plazo: 12, mockScenario: 'aprobado' })
    solicitudId = res.body.data.solicitud.id
  })

  afterAll(async () => {
    if (solicitudId) await prisma.solicitudPEV.delete({ where: { id: solicitudId } }).catch(() => {})
  })

  it('paso 2 — validación: estado queda PRECALIFICADA', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/2`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('PRECALIFICADA')
    expect(res.body.data.resultadoEquifax.aprobado).toBe(true)
  })

  it('paso 3 — biometría: estado queda ENROLAMIENTO', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/3`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('ENROLAMIENTO')
    expect(res.body.data.resultadoBiometria.enrolado).toBe(true)
  })

  it('paso 4 — verificación: estado queda VERIFICACION', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/4`)
      .set('Cookie', cookie)
      .send({ codigo: '123456' })

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('VERIFICACION')
    expect(res.body.data.resultadoOtp.valido).toBe(true)
  })

  it('paso 5 — resultado: estado queda APROBADA', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/5`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estadoFinal).toBe('APROBADA')
    expect(res.body.data.motivo).toBeNull()
  })
})

// ── Full wizard flow (rechazado) ──────────────────────

describe('Wizard PEV completo — escenario rechazado', () => {
  let solicitudId
  let cookie

  beforeAll(async () => {
    cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990005555', monto: 2000, plazo: 6, mockScenario: 'aprobado' })
    solicitudId = res.body.data.solicitud.id
    // set mockScenario to rechazado on the record for subsequent steps
    await prisma.solicitudPEV.update({ where: { id: solicitudId }, data: { mockScenario: 'rechazado' } })
  })

  afterAll(async () => {
    if (solicitudId) await prisma.solicitudPEV.delete({ where: { id: solicitudId } }).catch(() => {})
  })

  it('paso 2 — validación rechaza: estado queda PRECALIFICADA (almacena resultado)', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/2`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.resultadoEquifax.aprobado).toBe(false)
  })

  it('paso 5 — resultado final es RECHAZADA', async () => {
    // Skip pasos 3 y 4 in this test for brevity; paso 5 reads stored results
    await request(app).patch(`/api/pev/solicitudes/${solicitudId}/paso/3`).set('Cookie', cookie)
    await request(app).patch(`/api/pev/solicitudes/${solicitudId}/paso/4`).set('Cookie', cookie).send({ codigo: '000000' })

    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/5`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estadoFinal).toBe('RECHAZADA')
    expect(res.body.data.motivo).toBeTruthy()
  })
})

// ── GET /api/pev/solicitudes ──────────────────────────

describe('GET /api/pev/solicitudes', () => {
  it('retorna lista paginada para usuario autenticado', async () => {
    const cookie = await loginAs('juan@sigmaplus.com', 'juan123')
    const res = await request(app).get('/api/pev/solicitudes').set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.solicitudes).toBeInstanceOf(Array)
    expect(res.body.data.total).toBeDefined()
  })
})

// ── Matrices y Listas ─────────────────────────────────

describe('GET /api/pev/matrices', () => {
  it('retorna matrices seeded', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app).get('/api/pev/matrices').set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.matrices.length).toBeGreaterThanOrEqual(4)
  })
})

describe('PUT /api/pev/matrices/:id', () => {
  it('ADMIN puede actualizar umbrales', async () => {
    const cookie = await loginAs('admin@sigmaplus.com', 'admin123')
    const listRes = await request(app).get('/api/pev/matrices').set('Cookie', cookie)
    const matrizId = listRes.body.data.matrices[0].id

    const res = await request(app)
      .put(`/api/pev/matrices/${matrizId}`)
      .set('Cookie', cookie)
      .send({ umbralBajo: 610, umbralMedio: 510, umbralAlto: 410 })

    expect(res.status).toBe(200)
    expect(res.body.data.matriz.umbralBajo).toBe(610)
  })

  it('ANALISTA_PEV recibe 403', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .put('/api/pev/matrices/any-id')
      .set('Cookie', cookie)
      .send({ umbralBajo: 600, umbralMedio: 500, umbralAlto: 400 })

    expect(res.status).toBe(403)
  })
})

describe('POST /api/pev/listas', () => {
  it('ADMIN agrega entrada a lista negra', async () => {
    const cookie = await loginAs('admin@sigmaplus.com', 'admin123')
    const res = await request(app)
      .post('/api/pev/listas')
      .set('Cookie', cookie)
      .send({ cedula: '9998887776', nombre: 'TEST USUARIO', lista: 'INTERNA', motivo: 'Test' })

    expect(res.status).toBe(200)
    expect(res.body.data.entrada.cedula).toBe('9998887776')

    // cleanup
    await prisma.listaNegra.delete({ where: { id: res.body.data.entrada.id } })
  })

  it('ANALISTA_PEV recibe 403', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/listas')
      .set('Cookie', cookie)
      .send({ cedula: '9998887775', nombre: 'X', lista: 'INTERNA', motivo: 'X' })

    expect(res.status).toBe(403)
  })
})
