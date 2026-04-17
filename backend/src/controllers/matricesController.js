const prisma = require('../lib/prisma')
const { ok, fail } = require('../middleware/respond')

async function listarMatrices(_req, res) {
  const matrices = await prisma.matrizRiesgo.findMany({ orderBy: { variable: 'asc' } })
  return ok(res, { matrices })
}

async function actualizarMatriz(req, res) {
  const { id } = req.params
  const { umbralBajo, umbralMedio, umbralAlto, descripcion } = req.body
  if (umbralBajo === undefined || umbralMedio === undefined || umbralAlto === undefined) {
    return fail(res, 400, 'MISSING_FIELDS', 'umbralBajo, umbralMedio y umbralAlto requeridos')
  }
  const exists = await prisma.matrizRiesgo.findUnique({ where: { id } })
  if (!exists) return fail(res, 404, 'NOT_FOUND', 'Matriz no encontrada')

  const updated = await prisma.matrizRiesgo.update({
    where: { id },
    data: { umbralBajo: parseFloat(umbralBajo), umbralMedio: parseFloat(umbralMedio), umbralAlto: parseFloat(umbralAlto), ...(descripcion !== undefined && { descripcion }) },
  })
  return ok(res, { matriz: updated })
}

module.exports = { listarMatrices, actualizarMatriz }
