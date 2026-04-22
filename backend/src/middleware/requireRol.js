const { fail } = require('./respond')

function requireRol(...roles) {
  return (req, res, next) => {
    if (!req.user) return fail(res, 401, 'NO_TOKEN', 'Sesión requerida')
    if (!roles.includes(req.user.rol)) {
      return fail(res, 403, 'FORBIDDEN', 'No tiene permiso para esta acción')
    }
    next()
  }
}

module.exports = { requireRol }
