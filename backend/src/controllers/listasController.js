const prisma = require('../lib/prisma')
const { ok, fail } = require('../middleware/respond')

async function listarListas(_req, res) {
  try {
    const entradas = await prisma.listaNegra.findMany({ orderBy: { createdAt: 'desc' } })
    return ok(res, { entradas })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

async function agregarLista(req, res) {
  try {
    const { cedula, nombre, lista, motivo } = req.body
    if (!cedula || !nombre || !lista || !motivo) {
      return fail(res, 400, 'MISSING_FIELDS', 'cedula, nombre, lista y motivo requeridos')
    }
    const LISTAS_VALIDAS = ['INTERNA', 'OFAC', 'UIAF']
    if (!LISTAS_VALIDAS.includes(lista)) {
      return fail(res, 400, 'INVALID_LISTA', `Lista inválida. Valores permitidos: ${LISTAS_VALIDAS.join(', ')}`)
    }
    const exists = await prisma.listaNegra.findUnique({ where: { cedula } })
    if (exists) return fail(res, 409, 'DUPLICATE', 'Cédula ya está en lista negra')

    const entrada = await prisma.listaNegra.create({ data: { cedula, nombre, lista, motivo } })
    return ok(res, { entrada })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

async function eliminarLista(req, res) {
  try {
    const exists = await prisma.listaNegra.findUnique({ where: { id: req.params.id } })
    if (!exists) return fail(res, 404, 'NOT_FOUND', 'Entrada no encontrada')
    await prisma.listaNegra.delete({ where: { id: req.params.id } })
    return ok(res, { deleted: true })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

module.exports = { listarListas, agregarLista, eliminarLista }
