const prisma = require('../lib/prisma')
const { ok, fail } = require('../middleware/respond')

async function listarMatrices(_req, res) {
  try {
    const matrices = await prisma.matrizRiesgo.findMany({ orderBy: { variable: 'asc' } })
    return ok(res, { matrices })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

async function actualizarMatriz(req, res) {
  try {
    const { id } = req.params
    const { umbralBajo, umbralMedio, umbralAlto, descripcion } = req.body
    const bajo = parseFloat(umbralBajo)
    const medio = parseFloat(umbralMedio)
    const alto = parseFloat(umbralAlto)
    if (!isFinite(bajo) || !isFinite(medio) || !isFinite(alto)) {
      return fail(res, 400, 'INVALID_FIELDS', 'umbralBajo, umbralMedio y umbralAlto deben ser números válidos')
    }
    const exists = await prisma.matrizRiesgo.findUnique({ where: { id } })
    if (!exists) return fail(res, 404, 'NOT_FOUND', 'Matriz no encontrada')

    const updated = await prisma.matrizRiesgo.update({
      where: { id },
      data: { umbralBajo: bajo, umbralMedio: medio, umbralAlto: alto, ...(descripcion !== undefined && { descripcion }) },
    })
    return ok(res, { matriz: updated })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

module.exports = { listarMatrices, actualizarMatriz }
