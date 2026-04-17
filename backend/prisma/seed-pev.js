const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

async function main() {
  await prisma.matrizRiesgo.createMany({
    skipDuplicates: true,
    data: [
      { variable: 'Score Equifax', umbralBajo: 600, umbralMedio: 500, umbralAlto: 400, descripcion: 'Score mínimo aceptable por nivel de riesgo' },
      { variable: 'Deuda Total USD', umbralBajo: 5000, umbralMedio: 10000, umbralAlto: 20000, descripcion: 'Deuda total en sistema financiero' },
      { variable: 'Edad Mínima', umbralBajo: 25, umbralMedio: 20, umbralAlto: 18, descripcion: 'Edad mínima del solicitante' },
      { variable: 'Ingreso Mínimo USD', umbralBajo: 600, umbralMedio: 450, umbralAlto: 300, descripcion: 'Ingreso mensual mínimo requerido' },
    ],
  })

  await prisma.listaNegra.createMany({
    skipDuplicates: true,
    data: [
      { cedula: '0001234567', nombre: 'PEDRO SANCHEZ MORA', lista: 'INTERNA', motivo: 'Fraude documentario verificado' },
      { cedula: '0009876543', nombre: 'MARIA TORRES VEGA', lista: 'OFAC', motivo: 'Sanción internacional' },
      { cedula: '0005551234', nombre: 'CARLOS RUIZ LEON', lista: 'UIAF', motivo: 'Lavado de activos' },
    ],
  })

  console.log('✓ PEV seed: 4 matrices, 3 listas negras')
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
