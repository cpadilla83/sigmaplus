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
      { variable: 'cupo_maximo', umbralBajo: 5000, umbralMedio: 10000, umbralAlto: 20000, descripcion: 'Cupo máximo CUPO_PLAZO por nivel de riesgo' },
      { variable: 'entrada_pct', umbralBajo: 0.3, umbralMedio: 0.2, umbralAlto: 0.1, descripcion: 'Porcentaje de entrada requerida' },
      { variable: 'plazo_meses', umbralBajo: 12, umbralMedio: 24, umbralAlto: 36, descripcion: 'Plazo en meses por nivel de riesgo' },
      { variable: 'tasa_anual', umbralBajo: 0.24, umbralMedio: 0.18, umbralAlto: 0.12, descripcion: 'Tasa de interés anual por nivel de riesgo' },
      { variable: 'limite_linea', umbralBajo: 3000, umbralMedio: 7000, umbralAlto: 15000, descripcion: 'Límite de LINEA_CREDITO por nivel de riesgo' },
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

  console.log('✓ PEV seed: 9 matrices, 3 listas negras')
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
