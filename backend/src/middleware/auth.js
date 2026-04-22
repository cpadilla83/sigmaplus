const jwt = require('jsonwebtoken')
const prisma = require('../lib/prisma')
const { fail } = require('./respond')

async function requireAuth(req, res, next) {
  const token = req.cookies.sigma_token
  if (!token) return fail(res, 401, 'NO_TOKEN', 'Sesión requerida')

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    const user = await prisma.usuario.findUnique({ where: { id: payload.sub } })
    if (!user || !user.activo) return fail(res, 401, 'INVALID_TOKEN', 'Sesión inválida')
    req.user = user
    next()
  } catch {
    return fail(res, 401, 'INVALID_TOKEN', 'Token inválido o expirado')
  }
}

module.exports = { requireAuth }
