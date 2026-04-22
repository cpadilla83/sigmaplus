const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const prisma = require('../lib/prisma')
const { ok, fail } = require('../middleware/respond')

const COOKIE_NAME = 'sigma_token'

const isProd = process.env.NODE_ENV === 'production'
const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: isProd ? 'none' : 'lax',
  secure: isProd,
  maxAge: 7 * 24 * 60 * 60 * 1000,
}

async function login(req, res) {
  const { email, password } = req.body
  if (!email || !password) {
    return fail(res, 400, 'MISSING_FIELDS', 'Email y contraseña requeridos')
  }

  const user = await prisma.usuario.findUnique({ where: { email } })
  if (!user || !user.activo) {
    return fail(res, 401, 'INVALID_CREDENTIALS', 'Email o contraseña incorrectos')
  }

  const valid = await bcrypt.compare(password, user.password)
  if (!valid) {
    return fail(res, 401, 'INVALID_CREDENTIALS', 'Email o contraseña incorrectos')
  }

  const token = jwt.sign(
    { sub: user.id, rol: user.rol },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  )

  res.cookie(COOKIE_NAME, token, COOKIE_OPTS)
  return ok(res, { id: user.id, email: user.email, nombre: user.nombre, rol: user.rol })
}

async function me(req, res) {
  const { id, email, nombre, rol } = req.user
  return ok(res, { id, email, nombre, rol })
}

function logout(_req, res) {
  res.clearCookie(COOKIE_NAME)
  return ok(res, { message: 'Sesión cerrada' })
}

module.exports = { login, me, logout }
