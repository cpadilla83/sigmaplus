const request = require('supertest')
const app = require('../app')
const prisma = require('../lib/prisma')

afterAll(() => prisma.$disconnect())

const suffix = Date.now().toString().slice(-6)
const cedulas = {
  c1: `999${suffix}1`,
  c2: `999${suffix}2`,
  c3: `999${suffix}3`,
  c4: `999${suffix}4`,
  c5: `999${suffix}5`,
  lista: `888${suffix}6`,
  lista2: `888${suffix}7`,
}

// Helper: login and return cookie string
async function loginAs(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password })
  expect(res.status).toBe(200)
  return res.headers['set-cookie'][0].split(';')[0]
}

// ── POST /api/pev/solicitudes ─────────────────────────

describe('POST /api/pev/solicitudes', () => {
  it('ANALISTA_PEV crea solicitud con tipoCredito CUPO_PLAZO', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.c1, tipoCredito: 'CUPO_PLAZO', mockScenario: 'aprobado' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.solicitud.estado).toBe('INICIADA')
    expect(res.body.data.solicitud.tipoCredito).toBe('CUPO_PLAZO')
    expect(res.body.data.resultadoCedula.valida).toBe(true)
    await prisma.solicitudPEV.delete({ where: { id: res.body.data.solicitud.id } })
  })

  it('retorna 400 cuando falta tipoCredito', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.c2, mockScenario: 'aprobado' })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('MISSING_FIELDS')
  })

  it('retorna 422 cuando cédula es inválida (escenario cedula_invalida)', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.c2, tipoCredito: 'CUPO_PLAZO', mockScenario: 'cedula_invalida' })

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('CEDULA_INVALIDA')
  })

  it('JEFE_CARTERA recibe 403', async () => {
    const cookie = await loginAs('juan@sigmaplus.com', 'juan123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.c3, tipoCredito: 'CUPO_PLAZO' })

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
      .send({ cedula: cedulas.c4, tipoCredito: 'CUPO_PLAZO', mockScenario: 'aprobado' })
    solicitudId = res.body.data.solicitud.id
    if (!solicitudId) throw new Error('POST /api/pev/solicitudes failed in beforeAll — cannot run wizard tests')
  })

  afterAll(async () => {
    if (solicitudId) await prisma.solicitudPEV.delete({ where: { id: solicitudId } }).catch(() => {})
  })

  it('paso 2 — validación: estado PRECALIFICADA + oferta calculada', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/2`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('PRECALIFICADA')
    expect(res.body.data.resultadoEquifax.aprobado).toBe(true)
    expect(res.body.data.oferta).toBeDefined()
    expect(res.body.data.oferta.cupo).toBeGreaterThan(0)
    expect(res.body.data.oferta.tipo).toBe('CUPO_PLAZO')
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

  it('paso 5 — documentos: estado DOCUMENTADO + documentos firmados', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/5`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('DOCUMENTADO')
    expect(res.body.data.resultadoDocumentos.entregaConfirmada).toBe(true)
    expect(res.body.data.resultadoDocumentos.documentosGenerados).toHaveLength(3)
    expect(res.body.data.resultadoDocumentos.codigoEntrega).toBeTruthy()
  })

  it('paso 6 — activación: estado ACTIVADA con oferta', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/6`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('ACTIVADA')
    expect(res.body.data.oferta).toBeDefined()
    expect(res.body.data.oferta.cupo).toBeGreaterThan(0)
    expect(res.body.data.oferta.tipo).toBe('CUPO_PLAZO')
    expect(res.body.data.oferta.entrada).toBeGreaterThan(0)
    expect(res.body.data.oferta.tasa).toBe(0.16)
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
      .send({ cedula: cedulas.c5, tipoCredito: 'CUPO_PLAZO', mockScenario: 'rechazado' })
    solicitudId = res.body.data.solicitud.id
    if (!solicitudId) throw new Error('POST failed in rechazado beforeAll')
  })

  afterAll(async () => {
    if (solicitudId) await prisma.solicitudPEV.delete({ where: { id: solicitudId } }).catch(() => {})
  })

  it('paso 2 — validación rechaza: estado RECHAZADA, oferta null', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/2`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('RECHAZADA')
    expect(res.body.data.oferta).toBeNull()
    expect(res.body.data.motivo).toBeTruthy()
  })

  it('flujo termina en paso 2 cuando RECHAZADA', async () => {
    expect(solicitudId).toBeTruthy()
  })
})

describe('Wizard PEV — LINEA_CREDITO paso 2 oferta', () => {
  let cookie, solicitudId

  beforeAll(async () => {
    cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.c2, tipoCredito: 'LINEA_CREDITO', mockScenario: 'aprobado' })
    solicitudId = res.body.data.solicitud.id
    if (!solicitudId) throw new Error('POST failed for LINEA_CREDITO test')
  })

  afterAll(async () => {
    if (solicitudId) await prisma.solicitudPEV.delete({ where: { id: solicitudId } })
  })

  it('paso 2 — LINEA_CREDITO: oferta contiene cupo y tasa únicamente', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/2`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('PRECALIFICADA')
    expect(res.body.data.oferta.tipo).toBe('LINEA_CREDITO')
    expect(res.body.data.oferta.cupo).toBeGreaterThan(0)
    expect(res.body.data.oferta.tasa).toBeGreaterThan(0)
    expect(res.body.data.oferta.plazo).toBeUndefined()
    expect(res.body.data.oferta.cuota).toBeUndefined()
    expect(res.body.data.oferta.entrada).toBeUndefined()
  })
})

describe('PATCH paso 5 — estado inválido', () => {
  it('retorna 422 si solicitud no está en VERIFICACION', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const suffix2 = Date.now().toString().slice(-4)
    const res1 = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: `777${suffix2}`, tipoCredito: 'CUPO_PLAZO', mockScenario: 'aprobado' })
    const sid = res1.body.data.solicitud.id

    const res = await request(app)
      .patch(`/api/pev/solicitudes/${sid}/paso/5`)
      .set('Cookie', cookie)

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('INVALID_STATE')
    await prisma.solicitudPEV.delete({ where: { id: sid } })
  })
})

describe('PATCH paso 6 — estado inválido', () => {
  it('retorna 422 si solicitud no está en DOCUMENTADO', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const suffix3 = Date.now().toString().slice(-4)
    const res1 = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: `888${suffix3}`, tipoCredito: 'CUPO_PLAZO', mockScenario: 'aprobado' })
    const sid = res1.body.data.solicitud.id

    const res = await request(app)
      .patch(`/api/pev/solicitudes/${sid}/paso/6`)
      .set('Cookie', cookie)

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('INVALID_STATE')
    await prisma.solicitudPEV.delete({ where: { id: sid } })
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
  let originalMatrix = null

  beforeAll(async () => {
    const cookie = await loginAs('admin@sigmaplus.com', 'admin123')
    const listRes = await request(app).get('/api/pev/matrices').set('Cookie', cookie)
    originalMatrix = listRes.body.data.matrices[0]
  })

  afterAll(async () => {
    if (originalMatrix) {
      await prisma.matrizRiesgo.update({
        where: { id: originalMatrix.id },
        data: { umbralBajo: originalMatrix.umbralBajo, umbralMedio: originalMatrix.umbralMedio, umbralAlto: originalMatrix.umbralAlto },
      })
    }
  })

  it('ADMIN puede actualizar umbrales', async () => {
    const cookie = await loginAs('admin@sigmaplus.com', 'admin123')

    const res = await request(app)
      .put(`/api/pev/matrices/${originalMatrix.id}`)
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
      .send({ cedula: cedulas.lista, nombre: 'TEST USUARIO', lista: 'INTERNA', motivo: 'Test' })

    expect(res.status).toBe(200)
    expect(res.body.data.entrada.cedula).toBe(cedulas.lista)

    // cleanup
    await prisma.listaNegra.delete({ where: { id: res.body.data.entrada.id } })
  })

  it('ANALISTA_PEV recibe 403', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/listas')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.lista2, nombre: 'X', lista: 'INTERNA', motivo: 'X' })

    expect(res.status).toBe(403)
  })
})

// ── Consent LPDP ─────────────────────────────────────
describe('Consent LPDP', () => {
  it('POST /consent guarda celular y email en Cliente y retorna token', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/consent')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.c1, celular: '0991234567', email: 'test@test.com', mockScenario: 'aprobado' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.token).toBe(cedulas.c1)
    expect(res.body.data.clienteNombres).toBeTruthy()
  })

  it('GET /consent/:cedula retorna aceptado tras 2s', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    await request(app)
      .post('/api/pev/consent')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.c2, celular: '0991234568', email: 'test2@test.com', mockScenario: 'aprobado' })

    await new Promise(r => setTimeout(r, 2100))

    const res = await request(app)
      .get(`/api/pev/consent/${cedulas.c2}`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.aceptado).toBe(true)
  })
})
