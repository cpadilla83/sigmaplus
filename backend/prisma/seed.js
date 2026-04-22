const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')

const prisma = new PrismaClient()

function genAmort(credit) {
  const principal = credit.cupo - credit.entrada
  const r = (credit.tasa / 100) / 12
  const rows = []
  let saldo = principal
  const base = new Date(credit.desembolso)

  for (let i = 1; i <= credit.plazo; i++) {
    const interes = Math.round(saldo * r)
    const capital = credit.cuota - interes
    saldo = Math.max(0, saldo - capital)

    let estado
    if (i < credit.pagosRealizados + 1) {
      estado = 'PAGADA'
    } else if (i === credit.pagosRealizados + 1) {
      estado = credit.diasMora > 0 ? 'VENCIDA' : 'ACTUAL'
    } else {
      estado = 'PENDIENTE'
    }

    const fechaVenc = new Date(base)
    fechaVenc.setMonth(fechaVenc.getMonth() + i)

    rows.push({ numero: i, capital, interes, cuota: credit.cuota, saldo, estado, fechaVenc })
  }
  return rows
}

async function main() {
  await prisma.cuotaAmortizacion.deleteMany()
  await prisma.pago.deleteMany()
  await prisma.gestionCobranza.deleteMany()
  await prisma.oTPToken.deleteMany()
  await prisma.verificacionDetalle.deleteMany()
  await prisma.solicitudPEV.deleteMany()
  await prisma.credito.deleteMany()
  await prisma.cliente.deleteMany()
  await prisma.usuario.deleteMany()

  // ── USUARIOS ──────────────────────────────────────
  const [anaHash, juanHash, adminHash] = await Promise.all([
    bcrypt.hash('ana123', 10),
    bcrypt.hash('juan123', 10),
    bcrypt.hash('admin123', 10),
  ])

  await prisma.usuario.createMany({
    data: [
      { email: 'ana@sigmaplus.com',   password: anaHash,   nombre: 'Ana González',  rol: 'ANALISTA_PEV' },
      { email: 'juan@sigmaplus.com',  password: juanHash,  nombre: 'Juan Pérez',    rol: 'JEFE_CARTERA' },
      { email: 'admin@sigmaplus.com', password: adminHash, nombre: 'Admin Sistema', rol: 'ADMIN' },
    ],
  })
  console.log('✓ 3 usuarios creados')

  // ── CLIENTES PEV ──────────────────────────────────
  const clientesPEV = [
    {
      cedula: '1712345678', nombres: 'Carlos Alberto', apellidos: 'Mendoza Flores',
      edad: 36, nacimiento: '15/03/1988', tipo: 'nuevo',
      profesion: 'Empleado privado', empresa: 'TechCorp Ecuador S.A.',
      ingreso: 1850, ciudad: 'Quito', celular: '+593 98 765 4321',
      scoreF: 'A', scoreSD: 3, estadoListas: 'OK',
    },
    {
      cedula: '1709876543', nombres: 'María Elena', apellidos: 'Rodríguez Vega',
      edad: 42, nacimiento: '08/07/1982', tipo: 'reiterativo',
      profesion: 'Independiente', empresa: 'Negocio propio',
      ingreso: 2200, ciudad: 'Guayaquil', celular: '+593 97 654 3210',
      scoreF: 'B', scorePago: 'R2', estadoListas: 'OK',
    },
    {
      cedula: '1756789012', nombres: 'Carmen Isabel', apellidos: 'Salcedo Torres',
      edad: 31, nacimiento: '14/05/1993', tipo: 'nuevo',
      profesion: 'Empleada pública', empresa: 'IESS',
      ingreso: 1600, ciudad: 'Cuenca', celular: '+593 96 543 2109',
      scoreF: 'B', scoreSD: 2, estadoListas: 'OK',
    },
    {
      cedula: '1734567890', nombres: 'Roberto Andrés', apellidos: 'Vásquez Mora',
      edad: 48, nacimiento: '09/09/1976', tipo: 'reiterativo',
      profesion: 'Independiente', empresa: 'Transportes Vásquez',
      ingreso: 1400, ciudad: 'Ambato', celular: '+593 98 321 0987',
      scoreF: 'C', scorePago: 'R3', estadoListas: 'OK',
    },
    {
      cedula: '1765432198', nombres: 'Luis Fernando', apellidos: 'Torres Quiñonez',
      edad: 29, nacimiento: '22/11/1995', tipo: 'nuevo',
      profesion: 'Empleado privado',
      estadoListas: 'BLACKLIST',
      motivoBloqueo: 'UDF — Cuota 0 impaga',
      detalleBloqueo: 'Más de 4 meses sin pagar la cuota inicial. Registro bloqueado automáticamente por el sistema de control UDF.',
    },
    {
      cedula: '1798765432', nombres: 'Jorge Luis', apellidos: 'Paredes Suárez',
      edad: 55, nacimiento: '03/04/1969', tipo: 'nuevo',
      profesion: 'Abogado(a)',
      estadoListas: 'RESTRICTED',
      motivoBloqueo: 'Profesión restringida: Abogado',
      detalleBloqueo: 'Los solicitantes con actividad jurídica no califican para este producto según política interna vigente.',
    },
    {
      cedula: '1743210987', nombres: 'Andrea Sofía', apellidos: 'Jiménez Castro',
      edad: 81, nacimiento: '12/01/1943', tipo: 'nuevo',
      profesion: 'Jubilada',
      estadoListas: 'RESTRICTED',
      motivoBloqueo: 'Edad fuera del rango permitido',
      detalleBloqueo: 'El solicitante tiene 81 años. El producto acepta solicitantes entre 18 y 78 años únicamente.',
    },
  ]

  // ── CLIENTES CARTERA ──────────────────────────────
  const clientesCartera = [
    {
      cedula: '0987654321', nombres: 'Lucía Fernanda', apellidos: 'Andrade Ríos',
      tipo: 'nuevo', profesion: 'Empleada privada', empresa: 'Banco del Pacífico',
      ingreso: 2800, ciudad: 'Quito', celular: '+593 95 432 1098',
      scoreF: 'A', scoreSD: 1, estadoListas: 'OK',
    },
    {
      cedula: '1102938475', nombres: 'Diego Sebastián', apellidos: 'Paredes León',
      tipo: 'nuevo', profesion: 'Empleado privado', empresa: 'Empresa XYZ',
      ingreso: 1200, ciudad: 'Quito', celular: '+593 99 876 5432',
      scoreF: 'C', scoreSD: 3, estadoListas: 'OK',
    },
    {
      cedula: '0901234567', nombres: 'Patricia', apellidos: 'Morales Cárdenas',
      tipo: 'reiterativo', profesion: 'Comerciante', empresa: 'Almacén Morales',
      ingreso: 3100, ciudad: 'Machala', celular: '+593 98 765 0123',
      scoreF: 'B', scorePago: 'R1', estadoListas: 'OK',
    },
    {
      cedula: '1345678901', nombres: 'Marco Vinicio', apellidos: 'Quispe Tapia',
      tipo: 'nuevo', profesion: 'Independiente', empresa: 'Trabajo informal',
      ingreso: 900, ciudad: 'Loja', celular: '+593 97 654 3456',
      scoreF: 'D', scoreSD: 2, estadoListas: 'OK',
    },
    {
      cedula: '0712345678', nombres: 'Ana Cristina', apellidos: 'Jiménez Vargas',
      tipo: 'nuevo', profesion: 'Empleada privada', empresa: 'Claro Ecuador',
      ingreso: 2100, ciudad: 'Quito', celular: '+593 98 234 5678',
      scoreF: 'B', scoreSD: 2, estadoListas: 'OK',
    },
    {
      cedula: '1567890123', nombres: 'Fernando Augusto', apellidos: 'Lara Peña',
      tipo: 'reiterativo', profesion: 'Empleado público', empresa: 'Municipio de Quito',
      ingreso: 3500, ciudad: 'Quito', celular: '+593 96 789 0123',
      scoreF: 'A', scorePago: 'R2', estadoListas: 'OK',
    },
    {
      cedula: '0801234567', nombres: 'Gabriela Susana', apellidos: 'Mora Tello',
      tipo: 'nuevo', profesion: 'Ama de casa', empresa: '—',
      ingreso: 800, ciudad: 'Riobamba', celular: '+593 99 012 3456',
      scoreF: 'C', scoreSD: 4, estadoListas: 'OK',
    },
    {
      cedula: '1890123456', nombres: 'Andrés Patricio', apellidos: 'Narváez Castro',
      tipo: 'reiterativo', profesion: 'Empleado privado', empresa: 'Corporación Favorita',
      ingreso: 2400, ciudad: 'Quito', celular: '+593 98 901 2345',
      scoreF: 'A', scorePago: 'R3', estadoListas: 'OK',
    },
  ]

  for (const c of [...clientesPEV, ...clientesCartera]) {
    await prisma.cliente.create({ data: c })
  }
  console.log(`✓ ${clientesPEV.length + clientesCartera.length} clientes creados`)

  // ── CRÉDITOS ──────────────────────────────────────
  const CREDITOS = [
    {
      id: 'OP-2025-001', cedula: '1712345678',
      producto: 'Crédito de consumo', tipo: 'nuevo', matriz: 'M1',
      scoreF: 'A', scoreSD: 3,
      cupo: 3500, entrada: 350, saldo: 3150, tasa: 17.8, plazo: 24, cuota: 168,
      desembolso: '2025-01-15', proxVenc: '2025-02-15', diasMora: 0,
      estado: 'ACTIVO', verificacion: 'completa',
      profesion: 'Empleado privado', empresa: 'TechCorp Ecuador S.A.',
      ingreso: 1850, ciudad: 'Quito', celular: '+593 98 765 4321',
      pagosRealizados: 1,
    },
    {
      id: 'OP-2025-002', cedula: '1709876543',
      producto: 'Crédito de consumo', tipo: 'reiterativo', matriz: 'M2',
      scoreF: 'B', scorePago: 'R2',
      cupo: 5500, entrada: 825, saldo: 4675, tasa: 17.8, plazo: 24, cuota: 252,
      desembolso: '2025-01-10', proxVenc: '2025-02-10', diasMora: 0,
      estado: 'ACTIVO', verificacion: 'completa',
      profesion: 'Independiente', empresa: 'Negocio propio',
      ingreso: 2200, ciudad: 'Guayaquil', celular: '+593 97 654 3210',
      pagosRealizados: 1,
    },
    {
      id: 'OP-2025-003', cedula: '1756789012',
      producto: 'Microcrédito', tipo: 'nuevo', matriz: 'M1',
      scoreF: 'B', scoreSD: 2,
      cupo: 4500, entrada: 450, saldo: 3870, tasa: 17.8, plazo: 24, cuota: 214,
      desembolso: '2025-01-08', proxVenc: '2025-02-08', diasMora: 0,
      estado: 'ACTIVO', verificacion: 'completa',
      profesion: 'Empleada pública', empresa: 'IESS',
      ingreso: 1600, ciudad: 'Cuenca', celular: '+593 96 543 2109',
      pagosRealizados: 1,
    },
    {
      id: 'OP-2025-004', cedula: '1734567890',
      producto: 'Crédito vehicular', tipo: 'reiterativo', matriz: 'M2',
      scoreF: 'C', scorePago: 'R3',
      cupo: 3000, entrada: 600, saldo: 2800, tasa: 19.2, plazo: 18, cuota: 182,
      desembolso: '2024-11-20', proxVenc: '2024-12-20', diasMora: 68,
      estado: 'MORA', verificacion: 'completa',
      profesion: 'Independiente', empresa: 'Transportes Vásquez',
      ingreso: 1400, ciudad: 'Ambato', celular: '+593 98 321 0987',
      pagosRealizados: 1,
    },
    {
      id: 'OP-2025-005', cedula: '0987654321',
      producto: 'Crédito de consumo', tipo: 'nuevo', matriz: 'M1',
      scoreF: 'A', scoreSD: 1,
      cupo: 5000, entrada: 500, saldo: 4700, tasa: 16.5, plazo: 36, cuota: 173,
      desembolso: '2025-01-05', proxVenc: '2025-02-05', diasMora: 0,
      estado: 'ACTIVO', verificacion: 'pendiente',
      profesion: 'Empleada privada', empresa: 'Banco del Pacífico',
      ingreso: 2800, ciudad: 'Quito', celular: '+593 95 432 1098',
      pagosRealizados: 1,
    },
    {
      id: 'OP-2025-006', cedula: '1102938475',
      producto: 'Crédito de consumo', tipo: 'nuevo', matriz: 'M1',
      scoreF: 'C', scoreSD: 3,
      cupo: 2000, entrada: 300, saldo: 1900, tasa: 19.2, plazo: 18, cuota: 122,
      desembolso: '2025-01-18', proxVenc: '2025-01-28', diasMora: 0,
      estado: 'ACTIVO', verificacion: 'completa',
      profesion: 'Empleado privado', empresa: 'Empresa XYZ',
      ingreso: 1200, ciudad: 'Quito', celular: '+593 99 876 5432',
      pagosRealizados: 0,
    },
    {
      id: 'OP-2024-098', cedula: '0901234567',
      producto: 'Microcrédito', tipo: 'reiterativo', matriz: 'M2',
      scoreF: 'B', scorePago: 'R1',
      cupo: 6500, entrada: 975, saldo: 5200, tasa: 17.8, plazo: 24, cuota: 296,
      desembolso: '2024-12-01', proxVenc: '2025-01-30', diasMora: 25,
      estado: 'MORA', verificacion: 'completa',
      profesion: 'Comerciante', empresa: 'Almacén Morales',
      ingreso: 3100, ciudad: 'Machala', celular: '+593 98 765 0123',
      pagosRealizados: 1,
    },
    {
      id: 'OP-2024-087', cedula: '1345678901',
      producto: 'Crédito de consumo', tipo: 'nuevo', matriz: 'M1',
      scoreF: 'D', scoreSD: 2,
      cupo: 1500, entrada: 225, saldo: 1350, tasa: 21.0, plazo: 12, cuota: 132,
      desembolso: '2024-12-15', proxVenc: '2025-01-29', diasMora: 18,
      estado: 'MORA', verificacion: 'completa',
      profesion: 'Independiente', empresa: 'Trabajo informal',
      ingreso: 900, ciudad: 'Loja', celular: '+593 97 654 3456',
      pagosRealizados: 1,
    },
    {
      id: 'OP-2024-076', cedula: '0712345678',
      producto: 'Crédito de consumo', tipo: 'nuevo', matriz: 'M1',
      scoreF: 'B', scoreSD: 2,
      cupo: 4500, entrada: 450, saldo: 3900, tasa: 17.8, plazo: 24, cuota: 214,
      desembolso: '2024-11-10', proxVenc: '2025-02-10', diasMora: 0,
      estado: 'ACTIVO', verificacion: 'completa',
      profesion: 'Empleada privada', empresa: 'Claro Ecuador',
      ingreso: 2100, ciudad: 'Quito', celular: '+593 98 234 5678',
      pagosRealizados: 3,
    },
    {
      id: 'OP-2024-065', cedula: '1567890123',
      producto: 'Crédito vehicular', tipo: 'reiterativo', matriz: 'M2',
      scoreF: 'A', scorePago: 'R2',
      cupo: 7000, entrada: 1050, saldo: 5600, tasa: 17.8, plazo: 36, cuota: 229,
      desembolso: '2024-10-01', proxVenc: '2025-02-01', diasMora: 0,
      estado: 'ACTIVO', verificacion: 'completa',
      profesion: 'Empleado público', empresa: 'Municipio de Quito',
      ingreso: 3500, ciudad: 'Quito', celular: '+593 96 789 0123',
      pagosRealizados: 4,
    },
    {
      id: 'OP-2024-054', cedula: '0801234567',
      producto: 'Crédito de consumo', tipo: 'nuevo', matriz: 'M1',
      scoreF: 'C', scoreSD: 4,
      cupo: 1200, entrada: 240, saldo: 960, tasa: 19.2, plazo: 12, cuota: 92,
      desembolso: '2024-12-20', proxVenc: '2025-01-28', diasMora: 12,
      estado: 'MORA', verificacion: 'completa',
      profesion: 'Ama de casa', empresa: '—',
      ingreso: 800, ciudad: 'Riobamba', celular: '+593 99 012 3456',
      pagosRealizados: 1,
    },
    {
      id: 'OP-2024-043', cedula: '1890123456',
      producto: 'Crédito de consumo', tipo: 'reiterativo', matriz: 'M2',
      scoreF: 'A', scorePago: 'R3',
      cupo: 5500, entrada: 825, saldo: 4400, tasa: 17.8, plazo: 24, cuota: 252,
      desembolso: '2024-09-15', proxVenc: '2025-02-15', diasMora: 0,
      estado: 'ACTIVO', verificacion: 'completa',
      profesion: 'Empleado privado', empresa: 'Corporación Favorita',
      ingreso: 2400, ciudad: 'Quito', celular: '+593 98 901 2345',
      pagosRealizados: 5,
    },
  ]

  for (const c of CREDITOS) {
    const cliente = await prisma.cliente.findUnique({ where: { cedula: c.cedula } })
    if (!cliente) {
      console.error(`⚠ Cliente no encontrado para cédula ${c.cedula}`)
      continue
    }

    await prisma.credito.create({
      data: {
        id: c.id,
        clienteId: cliente.id,
        producto: c.producto,
        tipo: c.tipo,
        cupo: c.cupo,
        entrada: c.entrada,
        saldo: c.saldo,
        tasa: c.tasa,
        plazo: c.plazo,
        cuota: c.cuota,
        diasMora: c.diasMora,
        estado: c.estado,
        verificacion: c.verificacion,
        desembolso: new Date(c.desembolso),
        proxVenc: new Date(c.proxVenc),
        pagosRealizados: c.pagosRealizados,
        profesion: c.profesion,
        empresa: c.empresa,
        ingreso: c.ingreso,
        ciudad: c.ciudad,
        celular: c.celular,
        matriz: c.matriz,
        scoreF: c.scoreF,
        scoreSD: c.scoreSD ?? null,
        scorePago: c.scorePago ?? null,
        cuotas: {
          create: genAmort(c).map(r => ({
            numero: r.numero,
            capital: r.capital,
            interes: r.interes,
            cuota: r.cuota,
            saldo: r.saldo,
            estado: r.estado,
            fechaVenc: r.fechaVenc,
          })),
        },
      },
    })
  }

  console.log('✓ 12 créditos creados con tablas de amortización')

  // ── MATRICES DE RIESGO ────────────────────────────
  const matrizData = [
    { variable: 'cupo_maximo',  umbralBajo: 3000, umbralMedio: 8000,  umbralAlto: 15000, descripcion: 'Cupo máximo aprobado (CUPO_PLAZO)' },
    { variable: 'entrada_pct',  umbralBajo: 0.15, umbralMedio: 0.10,  umbralAlto: 0.05,  descripcion: 'Porcentaje de entrada inicial (CUPO_PLAZO)' },
    { variable: 'plazo_meses',  umbralBajo: 36,   umbralMedio: 24,    umbralAlto: 18,    descripcion: 'Plazo en meses (CUPO_PLAZO)' },
    { variable: 'tasa_anual',   umbralBajo: 0.16, umbralMedio: 0.16,  umbralAlto: 0.16,  descripcion: 'Tasa de interés anual (ambos tipos) — máx. BCE consumo' },
    { variable: 'limite_linea', umbralBajo: 2000, umbralMedio: 5000,  umbralAlto: 10000, descripcion: 'Límite de línea de crédito (LINEA_CREDITO)' },
  ]
  for (const m of matrizData) {
    await prisma.matrizRiesgo.upsert({ where: { variable: m.variable }, update: m, create: m })
  }
  console.log('✓ 5 matrices de riesgo creadas')
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
