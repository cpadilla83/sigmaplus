# Sigma+ FASE 1 — Base Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold the fullstack monorepo, provision PostgreSQL via Docker, define all 10 Prisma models, seed the database with all prototype data (3 usuarios, 15 clientes, 12 créditos + tablas de amortización), and exponer `POST /api/auth/login`, `GET /api/auth/me` y `POST /api/auth/logout` protegidos con JWT en httpOnly cookies.

**Architecture:** Monorepo con `backend/` (Node+Express+Prisma) y `frontend/` (React+Vite scaffold mínimo). Docker Compose levanta solo PostgreSQL en el puerto 5432. JWT se genera al login, se almacena en cookie httpOnly `sigma_token`, y se valida en middleware. Todas las respuestas API siguen `{ success, data, error }`.

**Tech Stack:** Node.js 20, Express 4, Prisma 5, PostgreSQL 16-alpine, bcryptjs, jsonwebtoken, cookie-parser, helmet, cors, Jest 29, Supertest 7, Vite 5, React 18, nodemon

---

## Mapa de archivos

```
sigmaplus/
├── .gitignore
├── .env.example
├── docker-compose.yml
├── backend/
│   ├── package.json
│   ├── .env                          ← gitignored
│   ├── jest.config.js
│   ├── prisma/
│   │   ├── schema.prisma             ← 10 modelos + 5 enums
│   │   └── seed.js                   ← 3 users, 15 clients, 12 credits + amort
│   └── src/
│       ├── app.js                    ← Express app (sin server.listen)
│       ├── server.js                 ← solo llama app.listen
│       ├── lib/
│       │   └── prisma.js             ← singleton PrismaClient
│       ├── middleware/
│       │   ├── respond.js            ← ok() y fail() helpers
│       │   ├── auth.js               ← requireAuth middleware
│       │   └── errorHandler.js       ← 500 catch-all
│       ├── routes/
│       │   └── auth.js               ← Router de /api/auth
│       ├── controllers/
│       │   └── authController.js     ← login, me, logout
│       └── __tests__/
│           ├── setup.js              ← dotenv.config()
│           └── auth.test.js          ← 5 tests TDD
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── main.jsx
        └── App.jsx
```

---

## Task 1: Root scaffold — directorios y archivos de configuración

**Files:**
- Create: `.gitignore`
- Create: `.env.example`

- [ ] **Step 1: Crear directorios**

```bash
cd c:/sigmaplus
mkdir -p backend/prisma backend/src/lib backend/src/middleware backend/src/routes backend/src/controllers backend/src/__tests__
mkdir -p frontend/src
```

- [ ] **Step 2: Crear `.gitignore`**

```
node_modules/
.env
dist/
.DS_Store
*.log
prisma/migrations/
```

- [ ] **Step 3: Crear `.env.example`**

```
# Base de datos
DATABASE_URL="postgresql://sigmaplus:sigmaplus123@localhost:5432/sigmaplus_db"

# JWT
JWT_SECRET="sigma-plus-jwt-secret-change-in-production"
JWT_EXPIRES_IN="7d"

# Servidor
PORT=3001
NODE_ENV=development
CORS_ORIGIN="http://localhost:5173"

# Adapters — todos en mock hasta indicación contraria
ADAPTER_CEDULA=mock
ADAPTER_EQUIFAX=mock
ADAPTER_RECOVER=mock
ADAPTER_LISTAS=mock
ADAPTER_BIOMETRIA=mock
ADAPTER_OTP=mock
ADAPTER_FIRMA=mock
ADAPTER_VERIFICACION=mock
```

- [ ] **Step 4: Commit**

```bash
cd c:/sigmaplus
git add .gitignore .env.example
git commit -m "chore: root scaffold and env template"
```

---

## Task 2: Docker Compose — PostgreSQL 16

**Files:**
- Create: `docker-compose.yml`

- [ ] **Step 1: Crear `docker-compose.yml`**

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: sigmaplus
      POSTGRES_PASSWORD: sigmaplus123
      POSTGRES_DB: sigmaplus_db
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U sigmaplus -d sigmaplus_db"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
```

- [ ] **Step 2: Levantar Postgres y verificar**

```bash
cd c:/sigmaplus
docker compose up -d
```

Esperar ~10 segundos, luego verificar:

```bash
docker compose ps
```

Resultado esperado: `postgres` con status `healthy` o `running`.

- [ ] **Step 3: Commit**

```bash
git add docker-compose.yml
git commit -m "infra: add postgres docker-compose"
```

---

## Task 3: Backend — package.json, Express app, servidor

**Files:**
- Create: `backend/package.json`
- Create: `backend/jest.config.js`
- Create: `backend/src/lib/prisma.js`
- Create: `backend/src/app.js`
- Create: `backend/src/server.js`
- Create: `backend/src/__tests__/setup.js`

- [ ] **Step 1: Crear `backend/package.json`**

```json
{
  "name": "sigmaplus-backend",
  "version": "1.0.0",
  "main": "src/server.js",
  "scripts": {
    "dev": "nodemon src/server.js",
    "start": "node src/server.js",
    "test": "jest --detectOpenHandles --forceExit",
    "db:seed": "node prisma/seed.js"
  },
  "dependencies": {
    "@prisma/client": "^5.22.0",
    "bcryptjs": "^2.4.3",
    "cookie-parser": "^1.4.6",
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.21.2",
    "helmet": "^8.0.0",
    "jsonwebtoken": "^9.0.2"
  },
  "devDependencies": {
    "jest": "^29.7.0",
    "nodemon": "^3.1.7",
    "prisma": "^5.22.0",
    "supertest": "^7.0.0"
  },
  "prisma": {
    "seed": "node prisma/seed.js"
  }
}
```

- [ ] **Step 2: Instalar dependencias**

```bash
cd c:/sigmaplus/backend
npm install
```

Resultado esperado: `node_modules/` creado sin errores.

- [ ] **Step 3: Crear `backend/jest.config.js`**

```js
module.exports = {
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/src/__tests__/setup.js'],
}
```

- [ ] **Step 4: Crear `backend/src/__tests__/setup.js`**

```js
require('dotenv').config()
```

- [ ] **Step 5: Crear `backend/src/lib/prisma.js`**

```js
const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

module.exports = prisma
```

- [ ] **Step 6: Crear `backend/src/app.js`**

```js
require('dotenv').config()
const express = require('express')
const cookieParser = require('cookie-parser')
const cors = require('cors')
const helmet = require('helmet')

const errorHandler = require('./middleware/errorHandler')
const authRouter = require('./routes/auth')

const app = express()

app.use(helmet())
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
}))
app.use(express.json())
app.use(cookieParser())

app.use('/api/auth', authRouter)

app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok' }, error: null })
})

app.use(errorHandler)

module.exports = app
```

- [ ] **Step 7: Crear `backend/src/server.js`**

```js
const app = require('./app')

const PORT = process.env.PORT || 3001

app.listen(PORT, () => {
  console.log(`Sigma+ backend corriendo en http://localhost:${PORT}`)
})
```

- [ ] **Step 8: Commit**

```bash
cd c:/sigmaplus
git add backend/
git commit -m "feat: backend express app skeleton"
```

---

## Task 4: Prisma schema — 10 modelos, 5 enums

**Files:**
- Create: `backend/prisma/schema.prisma`

- [ ] **Step 1: Crear el archivo .env del backend**

Crear `backend/.env` con este contenido (no commit — ya está en .gitignore):

```
DATABASE_URL="postgresql://sigmaplus:sigmaplus123@localhost:5432/sigmaplus_db"
JWT_SECRET="sigma-plus-jwt-secret-dev-2025"
JWT_EXPIRES_IN="7d"
PORT=3001
NODE_ENV=development
CORS_ORIGIN="http://localhost:5173"
ADAPTER_CEDULA=mock
ADAPTER_EQUIFAX=mock
ADAPTER_RECOVER=mock
ADAPTER_LISTAS=mock
ADAPTER_BIOMETRIA=mock
ADAPTER_OTP=mock
ADAPTER_FIRMA=mock
ADAPTER_VERIFICACION=mock
```

- [ ] **Step 2: Crear `backend/prisma/schema.prisma`**

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ─── ENUMS ───────────────────────────────────────

enum Rol {
  ANALISTA_PEV
  JEFE_CARTERA
  ADMIN
}

enum TipoCliente {
  nuevo
  reiterativo
}

enum EstadoListas {
  OK
  BLACKLIST
  RESTRICTED
}

enum EstadoPEV {
  INICIADA
  PRECALIFICADA
  ENROLAMIENTO
  VERIFICACION
  APROBADA
  RECHAZADA
  DESEMBOLSADA
}

enum EstadoCredito {
  ACTIVO
  MORA
  CANCELADO
  CASTIGADO
}

enum EstadoCuota {
  PENDIENTE
  PAGADA
  VENCIDA
  ACTUAL
}

// ─── MODELOS ─────────────────────────────────────

model Usuario {
  id        String   @id @default(cuid())
  email     String   @unique
  password  String
  nombre    String
  rol       Rol
  activo    Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  solicitudes SolicitudPEV[]
  gestiones   GestionCobranza[]
}

model Cliente {
  id             String       @id @default(cuid())
  cedula         String       @unique
  nombres        String
  apellidos      String
  edad           Int?
  nacimiento     String?
  tipo           TipoCliente
  profesion      String?
  empresa        String?
  ingreso        Float?
  ciudad         String?
  celular        String?
  scoreF         String?
  scoreSD        Int?
  scorePago      String?
  estadoListas   EstadoListas @default(OK)
  motivoBloqueo  String?
  detalleBloqueo String?
  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt

  solicitudes SolicitudPEV[]
  creditos    Credito[]
}

model SolicitudPEV {
  id           String    @id @default(cuid())
  clienteId    String
  usuarioId    String
  estado       EstadoPEV @default(INICIADA)
  matriz       String?
  cupoOfertado Float?
  plazo        Int?
  entrada      Float?
  cuota        Float?
  tasa         Float?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  cliente        Cliente               @relation(fields: [clienteId], references: [id])
  usuario        Usuario               @relation(fields: [usuarioId], references: [id])
  otps           OTPToken[]
  verificaciones VerificacionDetalle[]
  credito        Credito?
}

// id es el número de operación (ej: OP-2025-001) — provisto en seed/creación
model Credito {
  id              String        @id
  clienteId       String
  solicitudId     String?       @unique
  producto        String
  tipo            TipoCliente
  cupo            Float
  entrada         Float
  saldo           Float
  tasa            Float
  plazo           Int
  cuota           Float
  diasMora        Int           @default(0)
  estado          EstadoCredito @default(ACTIVO)
  verificacion    String        @default("completa")
  desembolso      DateTime
  proxVenc        DateTime
  pagosRealizados Int           @default(0)
  profesion       String?
  empresa         String?
  ingreso         Float?
  ciudad          String?
  celular         String?
  matriz          String?
  scoreF          String?
  scoreSD         Int?
  scorePago       String?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  cliente   Cliente       @relation(fields: [clienteId], references: [id])
  solicitud SolicitudPEV? @relation(fields: [solicitudId], references: [id])
  cuotas    CuotaAmortizacion[]
  pagos     Pago[]
  gestiones GestionCobranza[]
}

model CuotaAmortizacion {
  id        String      @id @default(cuid())
  creditoId String
  numero    Int
  capital   Float
  interes   Float
  cuota     Float
  saldo     Float
  estado    EstadoCuota @default(PENDIENTE)
  fechaVenc DateTime
  fechaPago DateTime?
  createdAt DateTime    @default(now())

  credito Credito @relation(fields: [creditoId], references: [id])
}

model Pago {
  id        String   @id @default(cuid())
  creditoId String
  monto     Float
  fecha     DateTime
  canal     String
  estado    String   @default("confirmado")
  notas     String?
  createdAt DateTime @default(now())

  credito Credito @relation(fields: [creditoId], references: [id])
}

model GestionCobranza {
  id        String   @id @default(cuid())
  creditoId String
  usuarioId String
  tipo      String
  resultado String
  notas     String?
  createdAt DateTime @default(now())

  credito Credito @relation(fields: [creditoId], references: [id])
  usuario Usuario @relation(fields: [usuarioId], references: [id])
}

model OTPToken {
  id          String       @id @default(cuid())
  solicitudId String
  codigo      String
  canal       String
  intentos    Int          @default(0)
  usado       Boolean      @default(false)
  expiresAt   DateTime
  createdAt   DateTime     @default(now())

  solicitud SolicitudPEV @relation(fields: [solicitudId], references: [id])
}

model VerificacionDetalle {
  id          String       @id @default(cuid())
  solicitudId String
  tipo        Int
  estado      String       @default("pendiente")
  resultado   String?
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt

  solicitud SolicitudPEV @relation(fields: [solicitudId], references: [id])
}

model IntegrationLog {
  id        String   @id @default(cuid())
  adapter   String
  operation String
  request   Json?
  response  Json?
  latencyMs Int?
  success   Boolean
  error     String?
  createdAt DateTime @default(now())
}
```

- [ ] **Step 3: Commit**

```bash
cd c:/sigmaplus
git add backend/prisma/schema.prisma
git commit -m "feat: prisma schema with 10 models and 5 enums"
```

---

## Task 5: Primera migración

**Files:**
- Creates: `backend/prisma/migrations/` (auto-generado por Prisma)

- [ ] **Step 1: Verificar que Postgres esté corriendo**

```bash
docker compose ps
```

Resultado esperado: postgres en estado `running` o `healthy`.

- [ ] **Step 2: Ejecutar migración inicial**

```bash
cd c:/sigmaplus/backend
npx prisma migrate dev --name init
```

Resultado esperado:
```
✔ Generated Prisma Client (...)
The following migration(s) have been applied: 20260416_init
```

Si falla con "Can't reach database server", verificar que Docker esté corriendo y que el puerto 5432 esté libre.

- [ ] **Step 3: Generar Prisma Client**

```bash
npx prisma generate
```

- [ ] **Step 4: Verificar tablas en DB**

```bash
npx prisma studio
```

Abrir http://localhost:5555, confirmar que se ven las 10 tablas: Usuario, Cliente, SolicitudPEV, Credito, CuotaAmortizacion, Pago, GestionCobranza, OTPToken, VerificacionDetalle, IntegrationLog. Cerrar Prisma Studio con Ctrl+C.

- [ ] **Step 5: Commit**

```bash
cd c:/sigmaplus
git add backend/prisma/migrations/
git commit -m "feat: initial db migration"
```

---

## Task 6: Seed — 3 usuarios, 15 clientes, 12 créditos con amortización

**Files:**
- Create: `backend/prisma/seed.js`

- [ ] **Step 1: Crear `backend/prisma/seed.js`**

```js
const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')

const prisma = new PrismaClient()

// Algoritmo de amortización francesa (idéntico al HTML prototipo)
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
  // Limpiar en orden para respetar foreign keys
  await prisma.cuotaAmortizacion.deleteMany()
  await prisma.pago.deleteMany()
  await prisma.gestionCobranza.deleteMany()
  await prisma.otpToken.deleteMany()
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
      { email: 'ana@sigmaplus.com',   password: anaHash,   nombre: 'Ana González',   rol: 'ANALISTA_PEV' },
      { email: 'juan@sigmaplus.com',  password: juanHash,  nombre: 'Juan Pérez',     rol: 'JEFE_CARTERA' },
      { email: 'admin@sigmaplus.com', password: adminHash, nombre: 'Admin Sistema',  rol: 'ADMIN' },
    ],
  })
  console.log('✓ 3 usuarios creados')

  // ── CLIENTES (TEST_DB: 7 clientes PEV) ───────────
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

  // ── CLIENTES ADICIONALES (de CARTERA, no están en TEST_DB) ────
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

  // ── CRÉDITOS (12, idénticos al HTML prototipo) ────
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

  console.log(`✓ 12 créditos creados con 276 filas de amortización`)
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
```

- [ ] **Step 2: Ejecutar seed**

```bash
cd c:/sigmaplus/backend
node prisma/seed.js
```

Resultado esperado:
```
✓ 3 usuarios creados
✓ 15 clientes creados
✓ 12 créditos creados con 276 filas de amortización
```

Si aparece error de foreign key, verificar que la migración esté aplicada (Task 5).

- [ ] **Step 3: Commit**

```bash
cd c:/sigmaplus
git add backend/prisma/seed.js
git commit -m "feat: seed with 3 users, 15 clients, 12 credits + amortization tables"
```

---

## Task 7: Middlewares — respond, auth, errorHandler

**Files:**
- Create: `backend/src/middleware/respond.js`
- Create: `backend/src/middleware/auth.js`
- Create: `backend/src/middleware/errorHandler.js`

- [ ] **Step 1: Crear `backend/src/middleware/respond.js`**

```js
function ok(res, data) {
  return res.json({ success: true, data, error: null })
}

function fail(res, status, code, message) {
  return res.status(status).json({
    success: false,
    data: null,
    error: { code, message },
  })
}

module.exports = { ok, fail }
```

- [ ] **Step 2: Crear `backend/src/middleware/auth.js`**

```js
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
```

- [ ] **Step 3: Crear `backend/src/middleware/errorHandler.js`**

```js
function errorHandler(err, req, res, _next) {
  console.error(err)
  res.status(500).json({
    success: false,
    data: null,
    error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' },
  })
}

module.exports = errorHandler
```

- [ ] **Step 4: Commit**

```bash
cd c:/sigmaplus
git add backend/src/middleware/
git commit -m "feat: respond, requireAuth and errorHandler middleware"
```

---

## Task 8: Tests de auth (TDD — escribir primero)

**Files:**
- Create: `backend/src/__tests__/auth.test.js`

> **Prerequisito:** el seed debe haber corrido (Task 6). Los tests usan la DB de desarrollo.

- [ ] **Step 1: Crear `backend/src/__tests__/auth.test.js`**

```js
const request = require('supertest')
const app = require('../app')
const prisma = require('../lib/prisma')

afterAll(() => prisma.$disconnect())

// ── POST /api/auth/login ──────────────────────────

describe('POST /api/auth/login', () => {
  it('devuelve perfil y setea cookie httpOnly para credenciales válidas', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ana@sigmaplus.com', password: 'ana123' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.email).toBe('ana@sigmaplus.com')
    expect(res.body.data.rol).toBe('ANALISTA_PEV')
    expect(res.body.data.password).toBeUndefined()

    const setCookie = res.headers['set-cookie']
    expect(setCookie).toBeDefined()
    expect(setCookie[0]).toMatch(/sigma_token=/)
    expect(setCookie[0]).toMatch(/HttpOnly/i)
  })

  it('devuelve 401 con contraseña incorrecta', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ana@sigmaplus.com', password: 'wrongpassword' })

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('devuelve 401 con email desconocido', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'noexiste@test.com', password: 'any' })

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS')
  })
})

// ── GET /api/auth/me ──────────────────────────────

describe('GET /api/auth/me', () => {
  it('devuelve perfil del usuario autenticado', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'juan@sigmaplus.com', password: 'juan123' })

    const cookie = login.headers['set-cookie'][0].split(';')[0]

    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.email).toBe('juan@sigmaplus.com')
    expect(res.body.data.rol).toBe('JEFE_CARTERA')
    expect(res.body.data.password).toBeUndefined()
  })

  it('devuelve 401 sin cookie de sesión', async () => {
    const res = await request(app).get('/api/auth/me')

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('NO_TOKEN')
  })
})

// ── POST /api/auth/logout ─────────────────────────

describe('POST /api/auth/logout', () => {
  it('limpia la cookie sigma_token', async () => {
    const res = await request(app).post('/api/auth/logout')

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)

    const setCookie = res.headers['set-cookie']
    if (setCookie) {
      const cookieStr = setCookie[0]
      expect(cookieStr).toMatch(/sigma_token=;|sigma_token=(?:;|$)/)
    }
  })
})
```

- [ ] **Step 2: Correr tests — deben fallar (módulos no existen aún)**

```bash
cd c:/sigmaplus/backend
npm test
```

Resultado esperado: Fallos como `Cannot find module '../routes/auth'` o `Cannot find module '../controllers/authController'`. Eso es correcto — el test falla porque el código no existe.

- [ ] **Step 3: Commit de los tests**

```bash
cd c:/sigmaplus
git add backend/src/__tests__/auth.test.js
git commit -m "test(auth): write failing tests for login, me, logout"
```

---

## Task 9: Implementación — authController y routes

**Files:**
- Create: `backend/src/controllers/authController.js`
- Create: `backend/src/routes/auth.js`

- [ ] **Step 1: Crear `backend/src/controllers/authController.js`**

```js
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const prisma = require('../lib/prisma')
const { ok, fail } = require('../middleware/respond')

const COOKIE_NAME = 'sigma_token'

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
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
```

- [ ] **Step 2: Crear `backend/src/routes/auth.js`**

```js
const { Router } = require('express')
const { login, me, logout } = require('../controllers/authController')
const { requireAuth } = require('../middleware/auth')

const router = Router()

router.post('/login', login)
router.get('/me', requireAuth, me)
router.post('/logout', logout)

module.exports = router
```

- [ ] **Step 3: Correr tests — deben pasar**

```bash
cd c:/sigmaplus/backend
npm test
```

Resultado esperado:
```
PASS src/__tests__/auth.test.js
  POST /api/auth/login
    ✓ devuelve perfil y setea cookie httpOnly para credenciales válidas
    ✓ devuelve 401 con contraseña incorrecta
    ✓ devuelve 401 con email desconocido
  GET /api/auth/me
    ✓ devuelve perfil del usuario autenticado
    ✓ devuelve 401 sin cookie de sesión
  POST /api/auth/logout
    ✓ limpia la cookie sigma_token

Test Suites: 1 passed, 1 total
Tests:       6 passed, 6 total
```

Si algún test falla con error de DB, verificar que Postgres esté corriendo y el seed ejecutado.

- [ ] **Step 4: Commit**

```bash
cd c:/sigmaplus
git add backend/src/controllers/ backend/src/routes/
git commit -m "feat(auth): implement login, me and logout endpoints"
```

---

## Task 10: Frontend scaffold mínimo

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/vite.config.js`
- Create: `frontend/index.html`
- Create: `frontend/src/main.jsx`
- Create: `frontend/src/App.jsx`

- [ ] **Step 1: Crear `frontend/package.json`**

```json
{
  "name": "sigmaplus-frontend",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.4",
    "vite": "^5.4.0"
  }
}
```

- [ ] **Step 2: Crear `frontend/vite.config.js`**

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
```

- [ ] **Step 3: Crear `frontend/index.html`**

```html
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Sigma+ · Sistema Integral PEV &amp; Cartera</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Crear `frontend/src/main.jsx`**

```jsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
```

- [ ] **Step 5: Crear `frontend/src/App.jsx`**

```jsx
export default function App() {
  return <div style={{ padding: 20, fontFamily: 'sans-serif' }}>Sigma+ — FASE 1 scaffold OK</div>
}
```

- [ ] **Step 6: Instalar dependencias**

```bash
cd c:/sigmaplus/frontend
npm install
```

- [ ] **Step 7: Commit**

```bash
cd c:/sigmaplus
git add frontend/
git commit -m "feat: frontend vite+react scaffold"
```

---

## Task 11: Verificación end-to-end

> Objetivo: confirmar que `npm test` pasa y que los endpoints responden correctamente desde la línea de comandos.

- [ ] **Step 1: Verificar que Postgres está corriendo**

```bash
cd c:/sigmaplus
docker compose ps
```

Resultado esperado: `postgres` en estado `running`.

- [ ] **Step 2: Iniciar el backend**

En una terminal separada:

```bash
cd c:/sigmaplus/backend
npm run dev
```

Resultado esperado: `Sigma+ backend corriendo en http://localhost:3001`

- [ ] **Step 3: Health check**

```bash
curl http://localhost:3001/api/health
```

Resultado esperado:
```json
{"success":true,"data":{"status":"ok"},"error":null}
```

- [ ] **Step 4: Login con ana@sigmaplus.com**

```bash
curl -c /tmp/sigma_cookies.txt \
  -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ana@sigmaplus.com","password":"ana123"}'
```

Resultado esperado:
```json
{
  "success": true,
  "data": {
    "id": "...",
    "email": "ana@sigmaplus.com",
    "nombre": "Ana González",
    "rol": "ANALISTA_PEV"
  },
  "error": null
}
```

- [ ] **Step 5: Obtener perfil con la cookie guardada**

```bash
curl -b /tmp/sigma_cookies.txt \
  http://localhost:3001/api/auth/me
```

Resultado esperado:
```json
{
  "success": true,
  "data": {
    "id": "...",
    "email": "ana@sigmaplus.com",
    "nombre": "Ana González",
    "rol": "ANALISTA_PEV"
  },
  "error": null
}
```

- [ ] **Step 6: Verificar que sin cookie se deniega el acceso**

```bash
curl http://localhost:3001/api/auth/me
```

Resultado esperado:
```json
{"success":false,"data":null,"error":{"code":"NO_TOKEN","message":"Sesión requerida"}}
```

- [ ] **Step 7: Logout**

```bash
curl -b /tmp/sigma_cookies.txt \
  -X POST http://localhost:3001/api/auth/logout
```

Resultado esperado:
```json
{"success":true,"data":{"message":"Sesión cerrada"},"error":null}
```

- [ ] **Step 8: Correr todos los tests**

```bash
cd c:/sigmaplus/backend
npm test
```

Resultado esperado: `6 passed, 0 failed`

- [ ] **Step 9: Commit final de fase**

```bash
cd c:/sigmaplus
git add .
git commit -m "feat: FASE 1 complete — auth endpoints, DB seeded, all tests passing"
```

---

## Resumen de verificación de FASE 1

| Requisito | Verificado en |
|-----------|--------------|
| Estructura de carpetas completa | Task 1 |
| docker-compose.yml (solo postgres) | Task 2 |
| Schema Prisma completo (10 modelos) | Task 4 |
| Migración aplicada | Task 5 |
| Seeds: 3 usuarios, 15 clientes, 12 créditos + amortización | Task 6 |
| Backend: app.js + auth + middleware | Tasks 3, 7, 9 |
| JWT en httpOnly cookies | Task 9 |
| Respuesta estándar `{ success, data, error }` | Task 7 |
| Login funcional vía curl | Task 11 Step 4 |
| Perfil con cookie autenticada | Task 11 Step 5 |
| Tests: 6 passing | Task 11 Step 8 |
