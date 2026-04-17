const prisma = require('../lib/prisma')
const { ok, fail } = require('../middleware/respond')

async function listarListas(_req, res) {
  const entradas = await prisma.listaNegra.findMany({ orderBy: { createdAt: 'desc' } })
  return ok(res, { entradas })
}

async function agregarLista(req, res) {
  const { cedula, nombre, lista, motivo } = req.body
  if (!cedula || !nombre || !lista || !motivo) {
    return fail(res, 400, 'MISSING_FIELDS', 'cedula, nombre, lista y motivo requeridos')
  }
  const exists = await prisma.listaNegra.findUnique({ where: { cedula } })
  if (exists) return fail(res, 409, 'DUPLICATE', 'Cédula ya está en lista negra')

  const entrada = await prisma.listaNegra.create({ data: { cedula, nombre, lista, motivo } })
  return ok(res, { entrada })
}

async function eliminarLista(req, res) {
  const exists = await prisma.listaNegra.findUnique({ where: { id: req.params.id } })
  if (!exists) return fail(res, 404, 'NOT_FOUND', 'Entrada no encontrada')
  await prisma.listaNegra.delete({ where: { id: req.params.id } })
  return ok(res, { deleted: true })
}

module.exports = { listarListas, agregarLista, eliminarLista }
