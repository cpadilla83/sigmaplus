const request = require('supertest')
const app = require('../app')
const prisma = require('../lib/prisma')

afterAll(() => prisma.$disconnect())

// ── POST /api/auth/login ──────────────────────────

describe('POST /api/auth/login', () => {
  it('devuelve perfil y setea cookie httpOnly para credenciales válidas', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ana@sigmaplus.com', password: 'ana123' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.email).toBe('ana@sigmaplus.com')
    expect(res.body.data.rol).toBe('ANALISTA_PEV')
    expect(res.body.data.password).toBeUndefined()

    const setCookie = res.headers['set-cookie']
    expect(setCookie).toBeDefined()
    expect(setCookie[0]).toMatch(/sigma_token=/)
    expect(setCookie[0]).toMatch(/HttpOnly/i)
  })

  it('devuelve 401 con contraseña incorrecta', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ana@sigmaplus.com', password: 'wrongpassword' })

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('devuelve 401 con email desconocido', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'noexiste@test.com', password: 'any' })

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS')
  })
})

// ── GET /api/auth/me ──────────────────────────────

describe('GET /api/auth/me', () => {
  it('devuelve perfil del usuario autenticado', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'juan@sigmaplus.com', password: 'juan123' })

    const cookie = login.headers['set-cookie'][0].split(';')[0]

    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.email).toBe('juan@sigmaplus.com')
    expect(res.body.data.rol).toBe('JEFE_CARTERA')
    expect(res.body.data.password).toBeUndefined()
  })

  it('devuelve 401 sin cookie de sesión', async () => {
    const res = await request(app).get('/api/auth/me')

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('NO_TOKEN')
  })
})

// ── POST /api/auth/logout ─────────────────────────

describe('POST /api/auth/logout', () => {
  it('limpia la cookie sigma_token', async () => {
    const res = await request(app).post('/api/auth/logout')

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)

    const setCookie = res.headers['set-cookie']
    if (setCookie) {
      const cookieStr = setCookie[0]
      expect(cookieStr).toMatch(/sigma_token=;|sigma_token=(?:;|$)/)
    }
  })
})
