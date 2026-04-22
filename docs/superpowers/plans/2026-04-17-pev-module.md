# PEV Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete PEV credit-origination module: 5-step progressive wizard, panel de solicitudes, matrices de riesgo, and listas negras — backend REST API + React frontend.

**Architecture:** React wizard at `/pev/nueva` (single URL, PEVContext state) calls `POST /api/pev/solicitudes` (paso 1) then `PATCH .../paso/N` for steps 2-5. Each PATCH invokes the relevant mock adapter(s), persists JSON results on `SolicitudPEV`, and returns them to the UI. Paso 5 derives `APROBADA`/`RECHAZADA` from accumulated results. Role guard `requireRol` middleware protects mutating routes.

**Tech Stack:** Node 20 + Express 4 + Prisma 5.22 + supertest/Jest (backend in Docker); React 18 + React Router v6 + Vite 5 (frontend, runs locally)

> **CRITICAL — Windows/Docker constraint:** NEVER run `npx prisma` or `node prisma/…` directly on Windows. All Prisma operations run inside Docker. Prefix every `docker` command with `MSYS_NO_PATHCONV=1` in Git Bash. Run tests with `docker compose exec backend node node_modules/jest-cli/bin/jest.js --forceExit`.

**Seed users (already in DB):**
- `ana@sigmaplus.com` / `ana123` → ANALISTA_PEV
- `juan@sigmaplus.com` / `juan123` → JEFE_CARTERA
- `admin@sigmaplus.com` / `admin123` → ADMIN

---

## File Map

**Backend — new files:**
```
backend/src/adapters/cedula.js
backend/src/adapters/equifax.js
backend/src/adapters/recover.js
backend/src/adapters/listas.js
backend/src/adapters/biometria.js
backend/src/adapters/otp.js
backend/src/adapters/firma.js
backend/src/adapters/verificacion.js
backend/src/middleware/requireRol.js
backend/src/controllers/pevController.js
backend/src/controllers/matricesController.js
backend/src/controllers/listasController.js
backend/src/routes/pev.js
backend/src/__tests__/adapters.test.js
backend/src/__tests__/pev.test.js
backend/prisma/seed-pev.js
```

**Backend — modified files:**
```
backend/prisma/schema.prisma   (add fields + 2 new models)
backend/src/app.js             (mount /api/pev router)
```

**Frontend — new files:**
```
frontend/src/index.css
frontend/src/api/auth.js
frontend/src/api/pev.js
frontend/src/context/AuthContext.jsx
frontend/src/context/PEVContext.jsx
frontend/src/hooks/useAuth.js
frontend/src/hooks/usePEV.js
frontend/src/router/AppRouter.jsx
frontend/src/pages/Login.jsx
frontend/src/pages/PanelPEV.jsx
frontend/src/pages/NuevaSolicitud.jsx
frontend/src/pages/MatricesRiesgo.jsx
frontend/src/pages/ListasNegras.jsx
frontend/src/components/pev/WizardShell.jsx
frontend/src/components/pev/Paso1Datos.jsx
frontend/src/components/pev/Paso2Validacion.jsx
frontend/src/components/pev/Paso3Enrolamiento.jsx
frontend/src/components/pev/Paso4Verificacion.jsx
frontend/src/components/pev/Paso5Resultado.jsx
```

**Frontend — modified files:**
```
frontend/src/App.jsx
frontend/src/main.jsx
frontend/index.html
frontend/package.json   (add react-router-dom)
```

---

## Task 1: Schema Migration

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Create: `backend/prisma/seed-pev.js`

- [ ] **Step 1: Add fields and models to schema.prisma**

Replace the existing `SolicitudPEV` model and append two new models at the end of `backend/prisma/schema.prisma`. The existing model adds `mockScenario` and eight `Json?` result fields; the two new models go after `IntegrationLog`:

```prisma
// Replace existing SolicitudPEV model:
model SolicitudPEV {
  id           String    @id @default(cuid())
  clienteId    String
  usuarioId    String
  estado       EstadoPEV @default(INICIADA)
  mockScenario String    @default("aprobado")
  matriz       String?
  cupoOfertado Float?
  plazo        Int?
  entrada      Float?
  cuota        Float?
  tasa         Float?

  resultadoCedula       Json?
  resultadoEquifax      Json?
  resultadoRecover      Json?
  resultadoListas       Json?
  resultadoBiometria    Json?
  resultadoOtp          Json?
  resultadoFirma        Json?
  resultadoVerificacion Json?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  cliente        Cliente               @relation(fields: [clienteId], references: [id])
  usuario        Usuario               @relation(fields: [usuarioId], references: [id])
  otps           OTPToken[]
  verificaciones VerificacionDetalle[]
  credito        Credito?
}

// Append after IntegrationLog:
model MatrizRiesgo {
  id          String   @id @default(cuid())
  variable    String   @unique
  umbralBajo  Float
  umbralMedio Float
  umbralAlto  Float
  descripcion String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model ListaNegra {
  id        String   @id @default(cuid())
  cedula    String   @unique
  nombre    String
  lista     String
  motivo    String
  createdAt DateTime @default(now())
}
```

- [ ] **Step 2: Run migration in Docker**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npx prisma@5.22.0 migrate dev --name pev_schema_extensions
```

Expected output (approximate):
```
The following migration(s) have been created and applied from new schema changes:

migrations/
  └─ 20260417XXXXXX_pev_schema_extensions/
    └─ migration.sql

✔ Generated Prisma Client (v5.22.0)
```

If the command hangs on an interactive prompt, press Enter once to accept. The migration file is created and applied.

- [ ] **Step 3: Create `backend/prisma/seed-pev.js`**

```js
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
```

- [ ] **Step 4: Run seed-pev.js in backend container**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend node prisma/seed-pev.js
```

Expected output:
```
✓ PEV seed: 4 matrices, 3 listas negras
```

- [ ] **Step 5: Commit**

```bash
git add backend/prisma/schema.prisma backend/prisma/seed-pev.js
git add backend/prisma/migrations/
git commit -m "feat(schema): add PEV result fields, MatrizRiesgo, ListaNegra models"
```

---

## Task 2: Mock Adapters

**Files:**
- Create: `backend/src/adapters/cedula.js`
- Create: `backend/src/adapters/equifax.js`
- Create: `backend/src/adapters/recover.js`
- Create: `backend/src/adapters/listas.js`
- Create: `backend/src/adapters/biometria.js`
- Create: `backend/src/adapters/otp.js`
- Create: `backend/src/adapters/firma.js`
- Create: `backend/src/adapters/verificacion.js`
- Create: `backend/src/__tests__/adapters.test.js`

- [ ] **Step 1: Write `backend/src/__tests__/adapters.test.js`**

```js
const { consultarCedula } = require('../adapters/cedula')
const { consultarEquifax } = require('../adapters/equifax')
const { consultarRecover } = require('../adapters/recover')
const { consultarListas } = require('../adapters/listas')
const { enrolarBiometria } = require('../adapters/biometria')
const { enviarOTP, verificarOTP } = require('../adapters/otp')
const { registrarFirma } = require('../adapters/firma')
const { verificarIdentidad } = require('../adapters/verificacion')

describe('Adapters — escenario aprobado', () => {
  it('cedula retorna valida:true', async () => {
    const r = await consultarCedula('1234567890', 'aprobado')
    expect(r.valida).toBe(true)
    expect(r.nombres).toBeDefined()
  })
  it('equifax retorna aprobado:true y score>=600', async () => {
    const r = await consultarEquifax('1234567890', 'aprobado')
    expect(r.aprobado).toBe(true)
    expect(r.score).toBeGreaterThanOrEqual(600)
  })
  it('recover retorna enListaNegra:false', async () => {
    const r = await consultarRecover('1234567890', 'aprobado')
    expect(r.enListaNegra).toBe(false)
  })
  it('listas retorna bloqueado:false', async () => {
    const r = await consultarListas('1234567890', 'aprobado')
    expect(r.bloqueado).toBe(false)
  })
  it('biometria retorna enrolado:true', async () => {
    const r = await enrolarBiometria('1234567890', 'aprobado')
    expect(r.enrolado).toBe(true)
  })
  it('otp enviarOTP retorna enviado:true', async () => {
    const r = await enviarOTP('1234567890', 'aprobado')
    expect(r.enviado).toBe(true)
  })
  it('otp verificarOTP acepta codigo correcto', async () => {
    const r = await verificarOTP('123456', 'aprobado')
    expect(r.valido).toBe(true)
  })
  it('firma retorna firmado:true', async () => {
    const r = await registrarFirma('1234567890', 'aprobado')
    expect(r.firmado).toBe(true)
  })
  it('verificacion retorna verificado:true', async () => {
    const r = await verificarIdentidad('1234567890', 'aprobado')
    expect(r.verificado).toBe(true)
  })
})

describe('Adapters — escenario rechazado', () => {
  it('cedula retorna valida:false', async () => {
    const r = await consultarCedula('1234567890', 'rechazado')
    expect(r.valida).toBe(false)
    expect(r.motivo).toBeDefined()
  })
  it('equifax retorna aprobado:false', async () => {
    const r = await consultarEquifax('1234567890', 'rechazado')
    expect(r.aprobado).toBe(false)
  })
  it('biometria retorna enrolado:false', async () => {
    const r = await enrolarBiometria('1234567890', 'rechazado')
    expect(r.enrolado).toBe(false)
  })
  it('otp verificarOTP rechaza codigo en escenario rechazado', async () => {
    const r = await verificarOTP('123456', 'rechazado')
    expect(r.valido).toBe(false)
  })
})

describe('Adapters — escenario error', () => {
  it('cedula lanza Error', async () => {
    await expect(consultarCedula('1234567890', 'error')).rejects.toThrow()
  })
  it('equifax lanza Error', async () => {
    await expect(consultarEquifax('1234567890', 'error')).rejects.toThrow()
  })
  it('biometria lanza Error', async () => {
    await expect(enrolarBiometria('1234567890', 'error')).rejects.toThrow()
  })
})
```

- [ ] **Step 2: Run tests — expect all to fail**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend node node_modules/jest-cli/bin/jest.js --forceExit src/__tests__/adapters.test.js
```

Expected: All tests FAIL with "Cannot find module '../adapters/cedula'"

- [ ] **Step 3: Create `backend/src/adapters/cedula.js`**

```js
const SCENARIOS = {
  aprobado: { valida: true, nombres: 'JUAN PABLO', apellidos: 'PEREZ GARCIA', tipoDoc: 'cedula' },
  rechazado: { valida: false, motivo: 'Cédula no registrada en base civil' },
}

async function consultarCedula(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio cédula no disponible')
  return SCENARIOS[scenario]
}

module.exports = { consultarCedula }
```

- [ ] **Step 4: Create `backend/src/adapters/equifax.js`**

```js
const SCENARIOS = {
  aprobado: { aprobado: true, score: 720, nivel: 'BAJO', deudaTotal: 0 },
  rechazado: { aprobado: false, score: 380, nivel: 'ALTO', deudaTotal: 18500, motivo: 'Score por debajo del mínimo aceptable' },
}

async function consultarEquifax(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Equifax no disponible')
  return SCENARIOS[scenario]
}

module.exports = { consultarEquifax }
```

- [ ] **Step 5: Create `backend/src/adapters/recover.js`**

```js
const SCENARIOS = {
  aprobado: { enListaNegra: false },
  rechazado: { enListaNegra: true, motivo: 'Cartera castigada institución anterior' },
}

async function consultarRecover(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('RECOVER no disponible')
  return SCENARIOS[scenario]
}

module.exports = { consultarRecover }
```

- [ ] **Step 6: Create `backend/src/adapters/listas.js`**

```js
const SCENARIOS = {
  aprobado: { bloqueado: false },
  rechazado: { bloqueado: true, lista: 'OFAC', motivo: 'Sanción internacional vigente' },
}

async function consultarListas(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Listas no disponible')
  return SCENARIOS[scenario]
}

module.exports = { consultarListas }
```

- [ ] **Step 7: Create `backend/src/adapters/biometria.js`**

```js
const SCENARIOS = {
  aprobado: { enrolado: true, calidadHuella: 95, huella: 'PULGAR_DERECHO' },
  rechazado: { enrolado: false, calidadHuella: 30, motivo: 'Calidad de huella insuficiente (mín 60%)' },
}

async function enrolarBiometria(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Dispositivo biométrico no disponible')
  return SCENARIOS[scenario]
}

module.exports = { enrolarBiometria }
```

- [ ] **Step 8: Create `backend/src/adapters/otp.js`**

```js
async function enviarOTP(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio OTP no disponible')
  return { enviado: true, expiracionSegundos: 300, codigoMock: '123456' }
}

async function verificarOTP(codigo, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio OTP no disponible')
  if (scenario === 'rechazado') return { valido: false, motivo: 'Código OTP incorrecto' }
  return { valido: codigo === '123456', motivo: codigo !== '123456' ? 'Código incorrecto' : null }
}

module.exports = { enviarOTP, verificarOTP }
```

- [ ] **Step 9: Create `backend/src/adapters/firma.js`**

```js
const SCENARIOS = {
  aprobado: { firmado: true, hash: 'sha256-mock-abc123def456', timestamp: new Date().toISOString() },
  rechazado: { firmado: false, motivo: 'Cliente rechazó firma digital' },
}

async function registrarFirma(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio firma no disponible')
  return SCENARIOS[scenario]
}

module.exports = { registrarFirma }
```

- [ ] **Step 10: Create `backend/src/adapters/verificacion.js`**

```js
const SCENARIOS = {
  aprobado: { verificado: true, canal: 'IVR', duracionSegundos: 45 },
  rechazado: { verificado: false, canal: 'IVR', motivo: 'No respondió llamada IVR' },
}

async function verificarIdentidad(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Servicio IVR no disponible')
  return SCENARIOS[scenario]
}

module.exports = { verificarIdentidad }
```

- [ ] **Step 11: Run tests — expect all to pass**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend node node_modules/jest-cli/bin/jest.js --forceExit src/__tests__/adapters.test.js
```

Expected: `Tests: 21 passed, 21 total`

- [ ] **Step 12: Commit**

```bash
git add backend/src/adapters/ backend/src/__tests__/adapters.test.js
git commit -m "feat(adapters): add 8 mock adapters with aprobado/rechazado/error scenarios"
```

---

## Task 3: requireRol Middleware

**Files:**
- Create: `backend/src/middleware/requireRol.js`

- [ ] **Step 1: Create `backend/src/middleware/requireRol.js`**

```js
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
```

- [ ] **Step 2: Verify requireRol is exercised by pev.test.js (written in Task 7) — no separate test file needed**

The role guard will be tested in `pev.test.js`. Continue to Task 4.

- [ ] **Step 3: Commit**

```bash
git add backend/src/middleware/requireRol.js
git commit -m "feat(middleware): add requireRol factory middleware"
```

---

## Task 4: PEV Wizard Controller

**Files:**
- Create: `backend/src/controllers/pevController.js`

All handlers follow the `ok/fail` pattern from `src/middleware/respond.js`. Import prisma from `../lib/prisma`.

- [ ] **Step 1: Create `backend/src/controllers/pevController.js` with crearSolicitud (paso 1)**

```js
const prisma = require('../lib/prisma')
const { ok, fail } = require('../middleware/respond')
const { consultarCedula } = require('../adapters/cedula')
const { consultarEquifax } = require('../adapters/equifax')
const { consultarRecover } = require('../adapters/recover')
const { consultarListas } = require('../adapters/listas')
const { enrolarBiometria } = require('../adapters/biometria')
const { enviarOTP, verificarOTP } = require('../adapters/otp')
const { registrarFirma } = require('../adapters/firma')
const { verificarIdentidad } = require('../adapters/verificacion')

async function logAdapter(adapter, operation, request, response, success, error = null) {
  await prisma.integrationLog.create({
    data: { adapter, operation, request, response, success, error, latencyMs: Math.floor(Math.random() * 80) + 20 },
  }).catch(() => {}) // non-blocking
}

// POST /api/pev/solicitudes — paso 1: datos + cédula adapter
async function crearSolicitud(req, res) {
  const { cedula, monto, plazo, mockScenario = 'aprobado' } = req.body
  if (!cedula || !monto || !plazo) {
    return fail(res, 400, 'MISSING_FIELDS', 'cedula, monto y plazo son requeridos')
  }

  let resultadoCedula
  try {
    resultadoCedula = await consultarCedula(cedula, mockScenario)
  } catch (e) {
    await logAdapter('cedula', 'consultarCedula', { cedula }, null, false, e.message)
    return fail(res, 502, 'ADAPTER_ERROR', `Error servicio cédula: ${e.message}`)
  }

  await logAdapter('cedula', 'consultarCedula', { cedula }, resultadoCedula, true)

  if (!resultadoCedula.valida) {
    return fail(res, 422, 'CEDULA_INVALIDA', resultadoCedula.motivo)
  }

  const cliente = await prisma.cliente.upsert({
    where: { cedula },
    update: {},
    create: {
      cedula,
      nombres: resultadoCedula.nombres,
      apellidos: resultadoCedula.apellidos,
      tipo: 'nuevo',
    },
  })

  const solicitud = await prisma.solicitudPEV.create({
    data: {
      clienteId: cliente.id,
      usuarioId: req.user.id,
      estado: 'INICIADA',
      cupoOfertado: parseFloat(monto),
      plazo: parseInt(plazo),
      mockScenario,
      resultadoCedula,
    },
    include: { cliente: true, usuario: { select: { id: true, nombre: true, rol: true } } },
  })

  return ok(res, { solicitud, resultadoCedula })
}
```

- [ ] **Step 2: Add avanzarPaso2 to pevController.js**

```js
// PATCH /api/pev/solicitudes/:id/paso/2 — validación buró
async function avanzarPaso2(req, res) {
  const { id } = req.params
  const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
  if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
  if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')

  const { cedula } = solicitud.cliente
  const { mockScenario } = solicitud
  let resultadoEquifax, resultadoRecover, resultadoListas

  try {
    ;[resultadoEquifax, resultadoRecover, resultadoListas] = await Promise.all([
      consultarEquifax(cedula, mockScenario),
      consultarRecover(cedula, mockScenario),
      consultarListas(cedula, mockScenario),
    ])
  } catch (e) {
    await logAdapter('equifax/recover/listas', 'validacion', { cedula }, null, false, e.message)
    return fail(res, 502, 'ADAPTER_ERROR', `Error validación: ${e.message}`)
  }

  await Promise.all([
    logAdapter('equifax', 'consultarEquifax', { cedula }, resultadoEquifax, true),
    logAdapter('recover', 'consultarRecover', { cedula }, resultadoRecover, true),
    logAdapter('listas', 'consultarListas', { cedula }, resultadoListas, true),
  ])

  const updated = await prisma.solicitudPEV.update({
    where: { id },
    data: { estado: 'PRECALIFICADA', resultadoEquifax, resultadoRecover, resultadoListas },
  })

  return ok(res, { estado: updated.estado, resultadoEquifax, resultadoRecover, resultadoListas })
}
```

- [ ] **Step 3: Add avanzarPaso3 to pevController.js**

```js
// PATCH /api/pev/solicitudes/:id/paso/3 — enrolamiento biométrico + envío OTP
async function avanzarPaso3(req, res) {
  const { id } = req.params
  const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
  if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
  if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')

  const { cedula } = solicitud.cliente
  const { mockScenario } = solicitud
  let resultadoBiometria, otpResult

  try {
    resultadoBiometria = await enrolarBiometria(cedula, mockScenario)
  } catch (e) {
    await logAdapter('biometria', 'enrolarBiometria', { cedula }, null, false, e.message)
    return fail(res, 502, 'ADAPTER_ERROR', `Error biometría: ${e.message}`)
  }

  await logAdapter('biometria', 'enrolarBiometria', { cedula }, resultadoBiometria, true)

  // Auto-send OTP so paso 4 UI can show the input immediately
  try {
    otpResult = await enviarOTP(cedula, mockScenario)
    await prisma.oTPToken.create({
      data: {
        solicitudId: id,
        codigo: otpResult.codigoMock,
        canal: 'SMS',
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    })
  } catch (e) {
    otpResult = { enviado: false, motivo: e.message }
  }

  await prisma.verificacionDetalle.create({
    data: { solicitudId: id, tipo: 5, estado: resultadoBiometria.enrolado ? 'completa' : 'rechazada', resultado: JSON.stringify(resultadoBiometria) },
  })

  const updated = await prisma.solicitudPEV.update({
    where: { id },
    data: { estado: 'ENROLAMIENTO', resultadoBiometria },
  })

  return ok(res, { estado: updated.estado, resultadoBiometria, otpEnviado: otpResult })
}
```

- [ ] **Step 4: Add avanzarPaso4 to pevController.js**

```js
// PATCH /api/pev/solicitudes/:id/paso/4 — verificación OTP + firma + IVR
// Body: { codigo: "123456" }
async function avanzarPaso4(req, res) {
  const { id } = req.params
  const { codigo } = req.body
  if (!codigo) return fail(res, 400, 'MISSING_FIELDS', 'codigo OTP requerido')

  const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
  if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
  if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')

  const { cedula } = solicitud.cliente
  const { mockScenario } = solicitud
  let resultadoOtp, resultadoFirma, resultadoVerificacion

  try {
    ;[resultadoOtp, resultadoFirma, resultadoVerificacion] = await Promise.all([
      verificarOTP(codigo, mockScenario),
      registrarFirma(cedula, mockScenario),
      verificarIdentidad(cedula, mockScenario),
    ])
  } catch (e) {
    return fail(res, 502, 'ADAPTER_ERROR', `Error verificación: ${e.message}`)
  }

  await Promise.all([
    logAdapter('otp', 'verificarOTP', { codigo: '***' }, resultadoOtp, true),
    logAdapter('firma', 'registrarFirma', { cedula }, resultadoFirma, true),
    logAdapter('verificacion', 'verificarIdentidad', { cedula }, resultadoVerificacion, true),
  ])

  // Mark OTP token as used
  await prisma.oTPToken.updateMany({
    where: { solicitudId: id, usado: false },
    data: { usado: true, intentos: { increment: 1 } },
  })

  await prisma.verificacionDetalle.createMany({
    data: [
      { solicitudId: id, tipo: 1, estado: resultadoOtp.valido ? 'completa' : 'rechazada', resultado: JSON.stringify(resultadoOtp) },
      { solicitudId: id, tipo: 2, estado: resultadoVerificacion.verificado ? 'completa' : 'rechazada', resultado: JSON.stringify(resultadoVerificacion) },
    ],
  })

  const updated = await prisma.solicitudPEV.update({
    where: { id },
    data: { estado: 'VERIFICACION', resultadoOtp, resultadoFirma, resultadoVerificacion },
  })

  return ok(res, { estado: updated.estado, resultadoOtp, resultadoFirma, resultadoVerificacion })
}
```

- [ ] **Step 5: Add avanzarPaso5 to pevController.js**

```js
// PATCH /api/pev/solicitudes/:id/paso/5 — calcular resultado final
async function avanzarPaso5(req, res) {
  const { id } = req.params
  const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
  if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
  if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')

  const { resultadoEquifax: eq, resultadoRecover: rec, resultadoListas: lis,
          resultadoBiometria: bio, resultadoOtp: otp } = solicitud

  let estadoFinal = 'APROBADA'
  let motivo = null

  if (eq && !eq.aprobado) {
    estadoFinal = 'RECHAZADA'; motivo = `Score Equifax insuficiente: ${eq.score}`
  } else if (rec && rec.enListaNegra) {
    estadoFinal = 'RECHAZADA'; motivo = rec.motivo
  } else if (lis && lis.bloqueado) {
    estadoFinal = 'RECHAZADA'; motivo = `Lista ${lis.lista}: ${lis.motivo}`
  } else if (bio && !bio.enrolado) {
    estadoFinal = 'RECHAZADA'; motivo = bio.motivo
  } else if (otp && !otp.valido) {
    estadoFinal = 'RECHAZADA'; motivo = otp.motivo
  }

  const updated = await prisma.solicitudPEV.update({
    where: { id },
    data: { estado: estadoFinal },
    include: { cliente: true, usuario: { select: { id: true, nombre: true, rol: true } } },
  })

  return ok(res, { solicitud: updated, estadoFinal, motivo })
}
```

- [ ] **Step 6: Add listarSolicitudes and obtenerSolicitud to pevController.js**

```js
// GET /api/pev/solicitudes?page=1&limit=10&estado=INICIADA
async function listarSolicitudes(req, res) {
  const page = Math.max(1, parseInt(req.query.page) || 1)
  const limit = Math.min(50, parseInt(req.query.limit) || 10)
  const where = req.query.estado ? { estado: req.query.estado } : {}

  const [total, solicitudes] = await Promise.all([
    prisma.solicitudPEV.count({ where }),
    prisma.solicitudPEV.findMany({
      where,
      include: { cliente: true, usuario: { select: { id: true, nombre: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return ok(res, { solicitudes, total, page, limit, pages: Math.ceil(total / limit) })
}

// GET /api/pev/solicitudes/:id
async function obtenerSolicitud(req, res) {
  const solicitud = await prisma.solicitudPEV.findUnique({
    where: { id: req.params.id },
    include: {
      cliente: true,
      usuario: { select: { id: true, nombre: true, rol: true } },
      otps: true,
      verificaciones: true,
    },
  })
  if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
  return ok(res, { solicitud })
}

module.exports = { crearSolicitud, avanzarPaso2, avanzarPaso3, avanzarPaso4, avanzarPaso5, listarSolicitudes, obtenerSolicitud }
```

- [ ] **Step 7: Commit**

```bash
git add backend/src/controllers/pevController.js
git commit -m "feat(pev): add wizard controller (paso 1-5, list, get)"
```

---

## Task 5: Matrices + Listas Controllers

**Files:**
- Create: `backend/src/controllers/matricesController.js`
- Create: `backend/src/controllers/listasController.js`

- [ ] **Step 1: Create `backend/src/controllers/matricesController.js`**

```js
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
```

- [ ] **Step 2: Create `backend/src/controllers/listasController.js`**

```js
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
```

- [ ] **Step 3: Commit**

```bash
git add backend/src/controllers/matricesController.js backend/src/controllers/listasController.js
git commit -m "feat(pev): add matrices and listas negras controllers"
```

---

## Task 6: Routes + app.js

**Files:**
- Create: `backend/src/routes/pev.js`
- Modify: `backend/src/app.js`

- [ ] **Step 1: Create `backend/src/routes/pev.js`**

```js
const { Router } = require('express')
const { requireAuth } = require('../middleware/auth')
const { requireRol } = require('../middleware/requireRol')
const {
  crearSolicitud, avanzarPaso2, avanzarPaso3, avanzarPaso4, avanzarPaso5,
  listarSolicitudes, obtenerSolicitud,
} = require('../controllers/pevController')
const { listarMatrices, actualizarMatriz } = require('../controllers/matricesController')
const { listarListas, agregarLista, eliminarLista } = require('../controllers/listasController')

const router = Router()

// Solicitudes — wizard
router.post('/solicitudes', requireAuth, requireRol('ANALISTA_PEV'), crearSolicitud)
router.patch('/solicitudes/:id/paso/2', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso2)
router.patch('/solicitudes/:id/paso/3', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso3)
router.patch('/solicitudes/:id/paso/4', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso4)
router.patch('/solicitudes/:id/paso/5', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso5)

// Solicitudes — consulta (todos los roles)
router.get('/solicitudes', requireAuth, listarSolicitudes)
router.get('/solicitudes/:id', requireAuth, obtenerSolicitud)

// Matrices
router.get('/matrices', requireAuth, listarMatrices)
router.put('/matrices/:id', requireAuth, requireRol('ADMIN'), actualizarMatriz)

// Listas negras
router.get('/listas', requireAuth, listarListas)
router.post('/listas', requireAuth, requireRol('ADMIN'), agregarLista)
router.delete('/listas/:id', requireAuth, requireRol('ADMIN'), eliminarLista)

module.exports = router
```

- [ ] **Step 2: Mount router in `backend/src/app.js`**

Add after the existing `app.use('/api/auth', authRouter)` line:

```js
const pevRouter = require('./routes/pev')
// ...
app.use('/api/pev', pevRouter)
```

Full updated `app.js`:

```js
require('dotenv').config()
const express = require('express')
const cookieParser = require('cookie-parser')
const cors = require('cors')
const helmet = require('helmet')

const errorHandler = require('./middleware/errorHandler')
const authRouter = require('./routes/auth')
const pevRouter = require('./routes/pev')

const app = express()

app.use(helmet({ contentSecurityPolicy: false }))
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
}))
app.use(express.json())
app.use(cookieParser())

app.use('/api/auth', authRouter)
app.use('/api/pev', pevRouter)

app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok' }, error: null })
})

app.use(errorHandler)

module.exports = app
```

- [ ] **Step 3: Verify backend is running (nodemon auto-restarts)**

```bash
MSYS_NO_PATHCONV=1 docker compose logs backend --tail=20
```

Expected: No crash errors. Nodemon restarted after file changes.

- [ ] **Step 4: Smoke-test health endpoint**

```bash
curl http://localhost:3001/api/health
```

Expected: `{"success":true,"data":{"status":"ok"},"error":null}`

- [ ] **Step 5: Commit**

```bash
git add backend/src/routes/pev.js backend/src/app.js
git commit -m "feat(pev): mount PEV router at /api/pev"
```

---

## Task 7: Backend Integration Tests

**Files:**
- Create: `backend/src/__tests__/pev.test.js`

- [ ] **Step 1: Write `backend/src/__tests__/pev.test.js`**

```js
const request = require('supertest')
const app = require('../app')
const prisma = require('../lib/prisma')

afterAll(() => prisma.$disconnect())

// Helper: login and return cookie string
async function loginAs(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password })
  expect(res.status).toBe(200)
  return res.headers['set-cookie'][0].split(';')[0]
}

// ── POST /api/pev/solicitudes ─────────────────────────

describe('POST /api/pev/solicitudes', () => {
  it('ANALISTA_PEV crea solicitud en escenario aprobado', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990001111', monto: 5000, plazo: 24, mockScenario: 'aprobado' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.solicitud.estado).toBe('INICIADA')
    expect(res.body.data.resultadoCedula.valida).toBe(true)
    // clean up
    await prisma.solicitudPEV.delete({ where: { id: res.body.data.solicitud.id } })
  })

  it('retorna 422 cuando cédula es inválida (escenario rechazado)', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990002222', monto: 5000, plazo: 24, mockScenario: 'rechazado' })

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('CEDULA_INVALIDA')
  })

  it('JEFE_CARTERA recibe 403', async () => {
    const cookie = await loginAs('juan@sigmaplus.com', 'juan123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990003333', monto: 5000, plazo: 24 })

    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('FORBIDDEN')
  })
})

// ── Full wizard flow (aprobado) ───────────────────────

describe('Wizard PEV completo — escenario aprobado', () => {
  let solicitudId
  let cookie

  beforeAll(async () => {
    cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990004444', monto: 3000, plazo: 12, mockScenario: 'aprobado' })
    solicitudId = res.body.data.solicitud.id
  })

  afterAll(async () => {
    if (solicitudId) await prisma.solicitudPEV.delete({ where: { id: solicitudId } }).catch(() => {})
  })

  it('paso 2 — validación: estado queda PRECALIFICADA', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/2`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('PRECALIFICADA')
    expect(res.body.data.resultadoEquifax.aprobado).toBe(true)
  })

  it('paso 3 — biometría: estado queda ENROLAMIENTO', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/3`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('ENROLAMIENTO')
    expect(res.body.data.resultadoBiometria.enrolado).toBe(true)
  })

  it('paso 4 — verificación: estado queda VERIFICACION', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/4`)
      .set('Cookie', cookie)
      .send({ codigo: '123456' })

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('VERIFICACION')
    expect(res.body.data.resultadoOtp.valido).toBe(true)
  })

  it('paso 5 — resultado: estado queda APROBADA', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/5`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estadoFinal).toBe('APROBADA')
    expect(res.body.data.motivo).toBeNull()
  })
})

// ── Full wizard flow (rechazado) ──────────────────────

describe('Wizard PEV completo — escenario rechazado', () => {
  let solicitudId
  let cookie

  beforeAll(async () => {
    cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/solicitudes')
      .set('Cookie', cookie)
      .send({ cedula: '9990005555', monto: 2000, plazo: 6, mockScenario: 'aprobado' })
    solicitudId = res.body.data.solicitud.id
    // set mockScenario to rechazado on the record for subsequent steps
    await prisma.solicitudPEV.update({ where: { id: solicitudId }, data: { mockScenario: 'rechazado' } })
  })

  afterAll(async () => {
    if (solicitudId) await prisma.solicitudPEV.delete({ where: { id: solicitudId } }).catch(() => {})
  })

  it('paso 2 — validación rechaza: estado queda PRECALIFICADA (almacena resultado)', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/2`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.resultadoEquifax.aprobado).toBe(false)
  })

  it('paso 5 — resultado final es RECHAZADA', async () => {
    // Skip pasos 3 y 4 in this test for brevity; paso 5 reads stored results
    await request(app).patch(`/api/pev/solicitudes/${solicitudId}/paso/3`).set('Cookie', cookie)
    await request(app).patch(`/api/pev/solicitudes/${solicitudId}/paso/4`).set('Cookie', cookie).send({ codigo: '000000' })

    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/5`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estadoFinal).toBe('RECHAZADA')
    expect(res.body.data.motivo).toBeTruthy()
  })
})

// ── GET /api/pev/solicitudes ──────────────────────────

describe('GET /api/pev/solicitudes', () => {
  it('retorna lista paginada para usuario autenticado', async () => {
    const cookie = await loginAs('juan@sigmaplus.com', 'juan123')
    const res = await request(app).get('/api/pev/solicitudes').set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.solicitudes).toBeInstanceOf(Array)
    expect(res.body.data.total).toBeDefined()
  })
})

// ── Matrices y Listas ─────────────────────────────────

describe('GET /api/pev/matrices', () => {
  it('retorna matrices seeded', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app).get('/api/pev/matrices').set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.matrices.length).toBeGreaterThanOrEqual(4)
  })
})

describe('PUT /api/pev/matrices/:id', () => {
  it('ADMIN puede actualizar umbrales', async () => {
    const cookie = await loginAs('admin@sigmaplus.com', 'admin123')
    const listRes = await request(app).get('/api/pev/matrices').set('Cookie', cookie)
    const matrizId = listRes.body.data.matrices[0].id

    const res = await request(app)
      .put(`/api/pev/matrices/${matrizId}`)
      .set('Cookie', cookie)
      .send({ umbralBajo: 610, umbralMedio: 510, umbralAlto: 410 })

    expect(res.status).toBe(200)
    expect(res.body.data.matriz.umbralBajo).toBe(610)
  })

  it('ANALISTA_PEV recibe 403', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .put('/api/pev/matrices/any-id')
      .set('Cookie', cookie)
      .send({ umbralBajo: 600, umbralMedio: 500, umbralAlto: 400 })

    expect(res.status).toBe(403)
  })
})

describe('POST /api/pev/listas', () => {
  it('ADMIN agrega entrada a lista negra', async () => {
    const cookie = await loginAs('admin@sigmaplus.com', 'admin123')
    const res = await request(app)
      .post('/api/pev/listas')
      .set('Cookie', cookie)
      .send({ cedula: '9998887776', nombre: 'TEST USUARIO', lista: 'INTERNA', motivo: 'Test' })

    expect(res.status).toBe(200)
    expect(res.body.data.entrada.cedula).toBe('9998887776')

    // cleanup
    await prisma.listaNegra.delete({ where: { id: res.body.data.entrada.id } })
  })

  it('ANALISTA_PEV recibe 403', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/listas')
      .set('Cookie', cookie)
      .send({ cedula: '9998887775', nombre: 'X', lista: 'INTERNA', motivo: 'X' })

    expect(res.status).toBe(403)
  })
})
```

- [ ] **Step 2: Run tests — expect all to fail (routes not registered yet is fine if Task 6 was done first)**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend node node_modules/jest-cli/bin/jest.js --forceExit src/__tests__/pev.test.js
```

Expected: Tests should pass if Tasks 1-6 are complete. Fix any failures before continuing.

- [ ] **Step 3: Run all backend tests to confirm no regressions**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend node node_modules/jest-cli/bin/jest.js --forceExit
```

Expected: All auth tests + adapter tests + pev tests pass.

- [ ] **Step 4: Commit**

```bash
git add backend/src/__tests__/pev.test.js
git commit -m "test(pev): add integration tests for wizard, matrices, listas"
```

---

## Task 8: Frontend Setup — Packages, CSS, Auth Layer

**Files:**
- Modify: `frontend/package.json` (add react-router-dom)
- Modify: `frontend/index.html`
- Create: `frontend/src/index.css`
- Create: `frontend/src/api/auth.js`
- Create: `frontend/src/context/AuthContext.jsx`
- Create: `frontend/src/hooks/useAuth.js`

- [ ] **Step 1: Install react-router-dom**

Run from the `frontend/` directory on Windows (not in Docker):

```bash
cd frontend && npm install react-router-dom
```

Expected: `react-router-dom` added to `node_modules` and `package.json`.

- [ ] **Step 2: Update `frontend/index.html` title**

Replace the `<title>` tag content:

```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Sigma+ Sistema</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

- [ ] **Step 3: Create `frontend/src/index.css`**

```css
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

:root {
  --bg: #0a1628;
  --surface: #0f2041;
  --surface-2: #1e3a5f;
  --border: rgba(255,255,255,0.1);
  --primary: #2563eb;
  --primary-hover: #3b82f6;
  --text: #f1f5f9;
  --text-muted: #94a3b8;
  --success: #22c55e;
  --danger: #ef4444;
  --warning: #f59e0b;
  --radius: 8px;
  --font: 'Segoe UI', system-ui, sans-serif;
}

body {
  background: var(--bg);
  color: var(--text);
  font-family: var(--font);
  font-size: 14px;
  min-height: 100vh;
}

a { color: var(--primary); text-decoration: none; }

/* Layout */
.page { max-width: 1100px; margin: 0 auto; padding: 24px 16px; }
.page-wide { max-width: 1400px; margin: 0 auto; padding: 24px 16px; }

/* Card */
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 24px;
}

/* Nav */
.nav {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 0 24px;
  display: flex;
  align-items: center;
  gap: 24px;
  height: 56px;
}
.nav-brand { font-weight: 700; font-size: 18px; color: var(--text); letter-spacing: 0.5px; }
.nav-link { color: var(--text-muted); padding: 4px 8px; border-radius: 4px; transition: color 0.15s; }
.nav-link:hover, .nav-link.active { color: var(--text); background: var(--surface-2); }
.nav-spacer { flex: 1; }
.nav-user { color: var(--text-muted); font-size: 13px; }

/* Buttons */
.btn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 8px 16px; border-radius: var(--radius);
  font-size: 14px; font-weight: 500; cursor: pointer;
  border: none; transition: background 0.15s, opacity 0.15s;
}
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-primary { background: var(--primary); color: #fff; }
.btn-primary:hover:not(:disabled) { background: var(--primary-hover); }
.btn-secondary { background: var(--surface-2); color: var(--text); border: 1px solid var(--border); }
.btn-secondary:hover:not(:disabled) { background: #2a4a7f; }
.btn-danger { background: var(--danger); color: #fff; }
.btn-danger:hover:not(:disabled) { background: #dc2626; }
.btn-sm { padding: 5px 10px; font-size: 12px; }

/* Form */
.form-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
.form-label { font-size: 12px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; }
.form-input, .form-select {
  background: var(--surface-2); border: 1px solid var(--border);
  color: var(--text); padding: 9px 12px; border-radius: var(--radius);
  font-size: 14px; width: 100%;
}
.form-input:focus, .form-select:focus { outline: none; border-color: var(--primary); }
.form-input::placeholder { color: var(--text-muted); }

/* Table */
.table { width: 100%; border-collapse: collapse; }
.table th { text-align: left; padding: 10px 12px; font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid var(--border); }
.table td { padding: 12px; border-bottom: 1px solid rgba(255,255,255,0.05); vertical-align: middle; }
.table tr:hover td { background: rgba(255,255,255,0.02); }

/* Badges */
.badge { display: inline-block; padding: 2px 8px; border-radius: 20px; font-size: 11px; font-weight: 600; }
.badge-iniciada { background: rgba(148,163,184,0.15); color: #94a3b8; }
.badge-precalificada { background: rgba(59,130,246,0.15); color: #60a5fa; }
.badge-enrolamiento { background: rgba(245,158,11,0.2); color: #fbbf24; }
.badge-verificacion { background: rgba(139,92,246,0.2); color: #a78bfa; }
.badge-aprobada { background: rgba(34,197,94,0.15); color: #4ade80; }
.badge-rechazada { background: rgba(239,68,68,0.15); color: #f87171; }

/* Alert */
.alert { padding: 12px 16px; border-radius: var(--radius); font-size: 13px; margin-bottom: 16px; }
.alert-error { background: rgba(239,68,68,0.1); border: 1px solid rgba(239,68,68,0.3); color: #fca5a5; }
.alert-success { background: rgba(34,197,94,0.1); border: 1px solid rgba(34,197,94,0.3); color: #86efac; }
.alert-info { background: rgba(59,130,246,0.1); border: 1px solid rgba(59,130,246,0.3); color: #93c5fd; }

/* Spinner */
.spinner {
  width: 20px; height: 20px;
  border: 2px solid rgba(255,255,255,0.2);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
  display: inline-block;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* Semáforo (paso 2) */
.semaforo { display: flex; align-items: center; gap: 12px; padding: 14px; background: var(--surface-2); border-radius: var(--radius); margin-bottom: 10px; }
.semaforo-dot { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; }
.semaforo-ok { background: var(--success); }
.semaforo-fail { background: var(--danger); }
.semaforo-label { font-weight: 600; font-size: 13px; }
.semaforo-detail { font-size: 12px; color: var(--text-muted); }

/* Modal */
.modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 100; }
.modal { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 24px; min-width: 360px; max-width: 480px; width: 90%; }
.modal-title { font-size: 16px; font-weight: 700; margin-bottom: 16px; }
.modal-actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 20px; }
```

- [ ] **Step 4: Create `frontend/src/api/auth.js`**

```js
const BASE = '/api/auth'

export async function login(email, password) {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  })
  return res.json()
}

export async function me() {
  const res = await fetch(`${BASE}/me`, { credentials: 'include' })
  return res.json()
}

export async function logout() {
  const res = await fetch(`${BASE}/logout`, { method: 'POST', credentials: 'include' })
  return res.json()
}
```

- [ ] **Step 5: Create `frontend/src/context/AuthContext.jsx`**

```jsx
import { createContext, useState, useEffect } from 'react'
import { me, logout as apiLogout } from '../api/auth'

export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = loading, null = not logged in

  useEffect(() => {
    me().then(res => {
      setUser(res.success ? res.data : null)
    }).catch(() => setUser(null))
  }, [])

  async function signOut() {
    await apiLogout()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, setUser, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}
```

- [ ] **Step 6: Create `frontend/src/hooks/useAuth.js`**

```js
import { useContext } from 'react'
import { AuthContext } from '../context/AuthContext'

export function useAuth() {
  return useContext(AuthContext)
}
```

- [ ] **Step 7: Commit**

```bash
git add frontend/package.json frontend/package-lock.json frontend/index.html
git add frontend/src/index.css frontend/src/api/auth.js
git add frontend/src/context/AuthContext.jsx frontend/src/hooks/useAuth.js
git commit -m "feat(frontend): setup CSS design system, auth context and API layer"
```

---

## Task 9: Frontend PEV Context + API Layer

**Files:**
- Create: `frontend/src/api/pev.js`
- Create: `frontend/src/context/PEVContext.jsx`
- Create: `frontend/src/hooks/usePEV.js`

- [ ] **Step 1: Create `frontend/src/api/pev.js`**

```js
const BASE = '/api/pev'

async function apiFetch(url, options = {}) {
  const res = await fetch(url, { credentials: 'include', ...options })
  return res.json()
}

export const crearSolicitud = (datos) =>
  apiFetch(`${BASE}/solicitudes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  })

export const avanzarPaso = (solicitudId, paso, datos = {}) =>
  apiFetch(`${BASE}/solicitudes/${solicitudId}/paso/${paso}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  })

export const listarSolicitudes = (params = {}) =>
  apiFetch(`${BASE}/solicitudes?${new URLSearchParams(params)}`)

export const obtenerSolicitud = (id) =>
  apiFetch(`${BASE}/solicitudes/${id}`)

export const listarMatrices = () =>
  apiFetch(`${BASE}/matrices`)

export const actualizarMatriz = (id, datos) =>
  apiFetch(`${BASE}/matrices/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  })

export const listarListas = () =>
  apiFetch(`${BASE}/listas`)

export const agregarListaNegra = (datos) =>
  apiFetch(`${BASE}/listas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  })

export const eliminarListaNegra = (id) =>
  apiFetch(`${BASE}/listas/${id}`, { method: 'DELETE' })
```

- [ ] **Step 2: Create `frontend/src/context/PEVContext.jsx`**

```jsx
import { createContext, useState } from 'react'
import { crearSolicitud as apiCrear, avanzarPaso as apiAvanzar } from '../api/pev'

export const PEVContext = createContext(null)

export function PEVProvider({ children }) {
  const [solicitudId, setSolicitudId] = useState(null)
  const [pasoActual, setPasoActual] = useState(1)
  const [resultados, setResultados] = useState({}) // keyed by paso number
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function avanzarPaso1(datos) {
    setLoading(true); setError(null)
    const res = await apiCrear(datos)
    setLoading(false)
    if (!res.success) { setError(res.error?.message || 'Error'); return false }
    setSolicitudId(res.data.solicitud.id)
    setResultados(prev => ({ ...prev, 1: res.data }))
    setPasoActual(2)
    return true
  }

  // avanzarPaso calls the API and stores the result but does NOT increment the step.
  // Call siguientePaso() separately once the user has seen the results and confirms.
  async function avanzarPaso(n, datos = {}) {
    setLoading(true); setError(null)
    const res = await apiAvanzar(solicitudId, n, datos)
    setLoading(false)
    if (!res.success) { setError(res.error?.message || 'Error'); return false }
    setResultados(prev => ({ ...prev, [n]: res.data }))
    return true
  }

  function siguientePaso() {
    setError(null)
    setPasoActual(p => p + 1)
  }

  function retroceder() {
    if (pasoActual > 1) { setError(null); setPasoActual(p => p - 1) }
  }

  function reset() {
    setSolicitudId(null); setPasoActual(1); setResultados({}); setError(null)
  }

  return (
    <PEVContext.Provider value={{ solicitudId, pasoActual, resultados, loading, error, avanzarPaso1, avanzarPaso, siguientePaso, retroceder, reset }}>
      {children}
    </PEVContext.Provider>
  )
}
```

- [ ] **Step 3: Create `frontend/src/hooks/usePEV.js`**

```js
import { useContext } from 'react'
import { PEVContext } from '../context/PEVContext'

export function usePEV() {
  return useContext(PEVContext)
}
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/api/pev.js frontend/src/context/PEVContext.jsx frontend/src/hooks/usePEV.js
git commit -m "feat(frontend): add PEV context, API layer"
```

---

## Task 10: Frontend Router, Login, App

**Files:**
- Create: `frontend/src/router/AppRouter.jsx`
- Create: `frontend/src/pages/Login.jsx`
- Modify: `frontend/src/App.jsx`
- Modify: `frontend/src/main.jsx`

- [ ] **Step 1: Create `frontend/src/router/AppRouter.jsx`**

```jsx
import { BrowserRouter, Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Login from '../pages/Login'
import PanelPEV from '../pages/PanelPEV'
import NuevaSolicitud from '../pages/NuevaSolicitud'
import MatricesRiesgo from '../pages/MatricesRiesgo'
import ListasNegras from '../pages/ListasNegras'

function Nav() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await signOut()
    navigate('/login')
  }

  return (
    <nav className="nav">
      <span className="nav-brand">Sigma+</span>
      <NavLink to="/pev" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>Panel PEV</NavLink>
      {user?.rol === 'ANALISTA_PEV' && (
        <NavLink to="/pev/nueva" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>Nueva Solicitud</NavLink>
      )}
      {user?.rol === 'ADMIN' && (
        <>
          <NavLink to="/pev/matrices" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>Matrices</NavLink>
          <NavLink to="/pev/listas" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>Listas Negras</NavLink>
        </>
      )}
      <span className="nav-spacer" />
      <span className="nav-user">{user?.nombre} · {user?.rol}</span>
      <button className="btn btn-secondary btn-sm" onClick={handleLogout}>Salir</button>
    </nav>
  )
}

function RequireAuth({ children }) {
  const { user } = useAuth()
  if (user === undefined) return <div style={{ padding: 24 }}>Cargando...</div>
  if (!user) return <Navigate to="/login" replace />
  return children
}

function RequireRol({ rol, children }) {
  const { user } = useAuth()
  if (!user || user.rol !== rol) return <Navigate to="/pev" replace />
  return children
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={
          <RequireAuth>
            <>
              <Nav />
              <Routes>
                <Route path="/pev" element={<PanelPEV />} />
                <Route path="/pev/nueva" element={
                  <RequireRol rol="ANALISTA_PEV"><NuevaSolicitud /></RequireRol>
                } />
                <Route path="/pev/matrices" element={
                  <RequireRol rol="ADMIN"><MatricesRiesgo /></RequireRol>
                } />
                <Route path="/pev/listas" element={
                  <RequireRol rol="ADMIN"><ListasNegras /></RequireRol>
                } />
                <Route path="*" element={<Navigate to="/pev" replace />} />
              </Routes>
            </>
          </RequireAuth>
        } />
      </Routes>
    </BrowserRouter>
  )
}
```

- [ ] **Step 2: Create `frontend/src/pages/Login.jsx`**

```jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { login } from '../api/auth'
import { useAuth } from '../hooks/useAuth'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const { setUser } = useAuth()
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true); setError(null)
    const res = await login(email, password)
    setLoading(false)
    if (res.success) {
      setUser(res.data)
      navigate('/pev')
    } else {
      setError(res.error?.message || 'Credenciales incorrectas')
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
      <div className="card" style={{ width: 360 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Sigma+</h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>Sistema de Gestión de Crédito</p>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input className="form-input" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoFocus />
          </div>
          <div className="form-group">
            <label className="form-label">Contraseña</label>
            <input className="form-input" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
          </div>
          <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: '100%', marginTop: 8 }}>
            {loading ? <span className="spinner" /> : 'Ingresar'}
          </button>
        </form>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Update `frontend/src/App.jsx`**

```jsx
import AppRouter from './router/AppRouter'
import { AuthProvider } from './context/AuthContext'

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  )
}
```

- [ ] **Step 4: Update `frontend/src/main.jsx` to import CSS**

```jsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import App from './App'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
```

- [ ] **Step 5: Start frontend dev server and verify login works**

```bash
cd frontend && npm run dev
```

Open http://localhost:5173 — should redirect to `/login`. Log in with `ana@sigmaplus.com` / `ana123`. Should redirect to `/pev` (which will show a placeholder until Task 11).

- [ ] **Step 6: Commit**

```bash
git add frontend/src/router/ frontend/src/pages/Login.jsx
git add frontend/src/App.jsx frontend/src/main.jsx
git commit -m "feat(frontend): add router, login page, auth integration"
```

---

## Task 11: Frontend Wizard Components

**Files:**
- Create: `frontend/src/components/pev/WizardShell.jsx`
- Create: `frontend/src/components/pev/Paso1Datos.jsx`
- Create: `frontend/src/components/pev/Paso2Validacion.jsx`
- Create: `frontend/src/components/pev/Paso3Enrolamiento.jsx`
- Create: `frontend/src/components/pev/Paso4Verificacion.jsx`
- Create: `frontend/src/components/pev/Paso5Resultado.jsx`
- Create: `frontend/src/pages/NuevaSolicitud.jsx`

- [ ] **Step 1: Create `frontend/src/components/pev/WizardShell.jsx`**

```jsx
const PASOS = ['Datos', 'Validación', 'Enrolamiento', 'Verificación', 'Resultado']

export default function WizardShell({ pasoActual, children }) {
  return (
    <div>
      {/* Progress bar */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 32 }}>
        {PASOS.map((nombre, i) => {
          const n = i + 1
          const done = n < pasoActual
          const active = n === pasoActual
          return (
            <div key={n} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <div style={{
                width: 36, height: 36, borderRadius: '50%',
                background: done ? 'var(--success)' : active ? 'var(--primary)' : 'var(--surface-2)',
                border: active ? '2px solid var(--primary-hover)' : '2px solid var(--border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 700, fontSize: 14,
                color: done || active ? '#fff' : 'var(--text-muted)',
              }}>
                {done ? '✓' : n}
              </div>
              <span style={{ fontSize: 11, color: active ? 'var(--text)' : 'var(--text-muted)', textAlign: 'center' }}>
                {nombre}
              </span>
            </div>
          )
        })}
      </div>
      {children}
    </div>
  )
}
```

- [ ] **Step 2: Create `frontend/src/components/pev/Paso1Datos.jsx`**

```jsx
import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

export default function Paso1Datos() {
  const { avanzarPaso1, loading, error } = usePEV()
  const [form, setForm] = useState({ cedula: '', monto: '', plazo: '', mockScenario: 'aprobado' })

  function set(k, v) { setForm(prev => ({ ...prev, [k]: v })) }

  async function handleSubmit(e) {
    e.preventDefault()
    await avanzarPaso1({ cedula: form.cedula, monto: parseFloat(form.monto), plazo: parseInt(form.plazo), mockScenario: form.mockScenario })
  }

  return (
    <div className="card">
      <h2 style={{ marginBottom: 20, fontSize: 18 }}>Paso 1 — Datos del Solicitante</h2>
      {error && <div className="alert alert-error">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}>
            <label className="form-label">Número de Cédula</label>
            <input className="form-input" value={form.cedula} onChange={e => set('cedula', e.target.value)} placeholder="0000000000" required />
          </div>
          <div className="form-group">
            <label className="form-label">Monto Solicitado (USD)</label>
            <input className="form-input" type="number" min="100" step="100" value={form.monto} onChange={e => set('monto', e.target.value)} placeholder="5000" required />
          </div>
          <div className="form-group">
            <label className="form-label">Plazo (meses)</label>
            <input className="form-input" type="number" min="3" max="60" value={form.plazo} onChange={e => set('plazo', e.target.value)} placeholder="24" required />
          </div>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}>
            <label className="form-label">Escenario Mock</label>
            <select className="form-select" value={form.mockScenario} onChange={e => set('mockScenario', e.target.value)}>
              <option value="aprobado">Aprobado</option>
              <option value="rechazado">Rechazado</option>
              <option value="error">Error de servicio</option>
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? <><span className="spinner" /> Consultando cédula...</> : 'Continuar →'}
          </button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 3: Create `frontend/src/components/pev/Paso2Validacion.jsx`**

```jsx
import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

function Semaforo({ label, ok, detalle }) {
  return (
    <div className="semaforo">
      <div className={`semaforo-dot ${ok ? 'semaforo-ok' : 'semaforo-fail'}`} />
      <div>
        <div className="semaforo-label">{label}</div>
        {detalle && <div className="semaforo-detail">{detalle}</div>}
      </div>
    </div>
  )
}

export default function Paso2Validacion() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados } = usePEV()
  const [validado, setValidado] = useState(false)

  async function handleValidar() {
    const ok = await avanzarPaso(2)
    if (ok) setValidado(true)
  }

  const r = resultados[2]

  return (
    <div className="card">
      <h2 style={{ marginBottom: 20, fontSize: 18 }}>Paso 2 — Validación Buró</h2>
      {error && <div className="alert alert-error">{error}</div>}

      {!validado ? (
        <div style={{ textAlign: 'center', padding: '32px 0' }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>Se consultará Equifax, RECOVER y Listas Negras</p>
          <button className="btn btn-primary" onClick={handleValidar} disabled={loading}>
            {loading ? <><span className="spinner" /> Consultando burós...</> : 'Consultar Burós'}
          </button>
        </div>
      ) : (
        <>
          <Semaforo label="Equifax" ok={r.resultadoEquifax?.aprobado} detalle={`Score: ${r.resultadoEquifax?.score} — Nivel: ${r.resultadoEquifax?.nivel}${!r.resultadoEquifax?.aprobado ? ` — ${r.resultadoEquifax?.motivo}` : ''}`} />
          <Semaforo label="RECOVER" ok={!r.resultadoRecover?.enListaNegra} detalle={r.resultadoRecover?.enListaNegra ? r.resultadoRecover.motivo : 'Sin antecedentes'} />
          <Semaforo label="Listas Negras" ok={!r.resultadoListas?.bloqueado} detalle={r.resultadoListas?.bloqueado ? `${r.resultadoListas.lista}: ${r.resultadoListas.motivo}` : 'No figura en listas'} />

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}>
            <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
            <button className="btn btn-primary" onClick={siguientePaso}>Continuar →</button>
          </div>
        </>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Create `frontend/src/components/pev/Paso3Enrolamiento.jsx`**

```jsx
import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

export default function Paso3Enrolamiento() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados } = usePEV()
  const [capturado, setCapturado] = useState(false)

  async function handleCapturar() {
    const ok = await avanzarPaso(3)
    if (ok) setCapturado(true)
  }

  const r = resultados[3]

  return (
    <div className="card">
      <h2 style={{ marginBottom: 20, fontSize: 18 }}>Paso 3 — Enrolamiento Biométrico</h2>
      {error && <div className="alert alert-error">{error}</div>}

      {!capturado ? (
        <div style={{ textAlign: 'center', padding: '32px 0' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>👆</div>
          <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>Solicite al cliente colocar el pulgar derecho en el lector</p>
          <button className="btn btn-primary" onClick={handleCapturar} disabled={loading}>
            {loading ? <><span className="spinner" /> Capturando...</> : 'Capturar Huella'}
          </button>
        </div>
      ) : (
        <>
          <div className={`alert ${r.resultadoBiometria?.enrolado ? 'alert-success' : 'alert-error'}`}>
            {r.resultadoBiometria?.enrolado
              ? `✓ Huella capturada — Calidad: ${r.resultadoBiometria.calidadHuella}% (${r.resultadoBiometria.huella})`
              : `✗ ${r.resultadoBiometria?.motivo}`}
          </div>
          {r.otpEnviado?.enviado && (
            <div className="alert alert-info">OTP enviado por SMS — caduca en {r.otpEnviado.expiracionSegundos}s</div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
            <button className="btn btn-primary" onClick={siguientePaso}>Continuar →</button>
          </div>
        </>
      )}
    </div>
  )
}
```

- [ ] **Step 5: Create `frontend/src/components/pev/Paso4Verificacion.jsx`**

```jsx
import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

export default function Paso4Verificacion() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados } = usePEV()
  const [codigo, setCodigo] = useState('')
  const [verificado, setVerificado] = useState(false)

  async function handleVerificar(e) {
    e.preventDefault()
    const ok = await avanzarPaso(4, { codigo })
    if (ok) setVerificado(true)
  }

  const r = resultados[4]

  return (
    <div className="card">
      <h2 style={{ marginBottom: 20, fontSize: 18 }}>Paso 4 — Verificación OTP / IVR</h2>
      {error && <div className="alert alert-error">{error}</div>}

      {!verificado ? (
        <form onSubmit={handleVerificar}>
          <div className="alert alert-info" style={{ marginBottom: 20 }}>
            Se envió código OTP al celular registrado. En modo mock el código es <strong>123456</strong>.
          </div>
          <div className="form-group">
            <label className="form-label">Código OTP</label>
            <input className="form-input" value={codigo} onChange={e => setCodigo(e.target.value)} placeholder="123456" maxLength={6} required style={{ letterSpacing: 8, fontSize: 20, textAlign: 'center' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
            <button className="btn btn-primary" type="submit" disabled={loading || codigo.length < 4}>
              {loading ? <><span className="spinner" /> Verificando...</> : 'Verificar OTP'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className={`alert ${r.resultadoOtp?.valido ? 'alert-success' : 'alert-error'}`}>
            OTP: {r.resultadoOtp?.valido ? '✓ Válido' : `✗ ${r.resultadoOtp?.motivo}`}
          </div>
          <div className={`alert ${r.resultadoFirma?.firmado ? 'alert-success' : 'alert-error'}`}>
            Firma Digital: {r.resultadoFirma?.firmado ? `✓ Registrada (hash: ${r.resultadoFirma.hash.slice(0, 16)}...)` : `✗ ${r.resultadoFirma?.motivo}`}
          </div>
          <div className={`alert ${r.resultadoVerificacion?.verificado ? 'alert-success' : 'alert-error'}`}>
            IVR: {r.resultadoVerificacion?.verificado ? `✓ Verificado (${r.resultadoVerificacion.canal}, ${r.resultadoVerificacion.duracionSegundos}s)` : `✗ ${r.resultadoVerificacion?.motivo}`}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
            <button className="btn btn-primary" onClick={siguientePaso}>Ver Resultado →</button>
          </div>
        </>
      )}
    </div>
  )
}
```

- [ ] **Step 6: Create `frontend/src/components/pev/Paso5Resultado.jsx`**

```jsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePEV } from '../../hooks/usePEV'

export default function Paso5Resultado() {
  const { avanzarPaso, resultados, solicitudId, reset } = usePEV()
  const [calculado, setCalculado] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!calculado) {
      avanzarPaso(5).then(ok => { if (ok) setCalculado(true) })
    }
  }, []) // eslint-disable-line

  const r = resultados[5]

  if (!calculado) return (
    <div className="card" style={{ textAlign: 'center', padding: 48 }}>
      <span className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }} />
      <p style={{ marginTop: 16, color: 'var(--text-muted)' }}>Calculando resultado final...</p>
    </div>
  )

  const aprobado = r?.estadoFinal === 'APROBADA'

  function handleNueva() { reset(); navigate('/pev/nueva') }
  function handlePanel() { reset(); navigate('/pev') }

  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <div style={{
        fontSize: 64, marginBottom: 16,
        color: aprobado ? 'var(--success)' : 'var(--danger)',
      }}>
        {aprobado ? '✓' : '✗'}
      </div>
      <h2 style={{ fontSize: 28, fontWeight: 700, color: aprobado ? 'var(--success)' : 'var(--danger)', marginBottom: 8 }}>
        {aprobado ? 'SOLICITUD APROBADA' : 'SOLICITUD RECHAZADA'}
      </h2>
      {r?.motivo && (
        <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>Motivo: {r.motivo}</p>
      )}

      <div style={{ background: 'var(--surface-2)', borderRadius: 'var(--radius)', padding: 16, marginBottom: 24, textAlign: 'left' }}>
        <table className="table">
          <tbody>
            <tr><td style={{ color: 'var(--text-muted)' }}>ID Solicitud</td><td>{solicitudId}</td></tr>
            <tr><td style={{ color: 'var(--text-muted)' }}>Estado Final</td><td><span className={`badge badge-${r?.estadoFinal?.toLowerCase()}`}>{r?.estadoFinal}</span></td></tr>
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <button className="btn btn-secondary" onClick={handlePanel}>Ver Panel</button>
        <button className="btn btn-primary" onClick={handleNueva}>Nueva Solicitud</button>
      </div>
    </div>
  )
}
```

- [ ] **Step 7: Create `frontend/src/pages/NuevaSolicitud.jsx`**

```jsx
import { PEVProvider } from '../context/PEVContext'
import { usePEV } from '../hooks/usePEV'
import WizardShell from '../components/pev/WizardShell'
import Paso1Datos from '../components/pev/Paso1Datos'
import Paso2Validacion from '../components/pev/Paso2Validacion'
import Paso3Enrolamiento from '../components/pev/Paso3Enrolamiento'
import Paso4Verificacion from '../components/pev/Paso4Verificacion'
import Paso5Resultado from '../components/pev/Paso5Resultado'

const COMPONENTES = { 1: Paso1Datos, 2: Paso2Validacion, 3: Paso3Enrolamiento, 4: Paso4Verificacion, 5: Paso5Resultado }

function WizardContent() {
  const { pasoActual } = usePEV()
  const PasoComponent = COMPONENTES[pasoActual]
  return (
    <div className="page" style={{ maxWidth: 640 }}>
      <h1 style={{ marginBottom: 24, fontSize: 20 }}>Nueva Solicitud PEV</h1>
      <WizardShell pasoActual={pasoActual}>
        <PasoComponent />
      </WizardShell>
    </div>
  )
}

export default function NuevaSolicitud() {
  return (
    <PEVProvider>
      <WizardContent />
    </PEVProvider>
  )
}
```

- [ ] **Step 8: Test wizard end-to-end in browser**

Navigate to http://localhost:5173/pev/nueva (logged in as ANALISTA_PEV). Walk through all 5 steps with `mockScenario = aprobado`. Confirm result banner shows "SOLICITUD APROBADA". Then repeat with `mockScenario = rechazado` and confirm "SOLICITUD RECHAZADA".

- [ ] **Step 9: Commit**

```bash
git add frontend/src/components/ frontend/src/pages/NuevaSolicitud.jsx
git commit -m "feat(frontend): add PEV wizard (5 steps + shell)"
```

---

## Task 12: Frontend Panel + Admin Pages

**Files:**
- Create: `frontend/src/pages/PanelPEV.jsx`
- Create: `frontend/src/pages/MatricesRiesgo.jsx`
- Create: `frontend/src/pages/ListasNegras.jsx`

- [ ] **Step 1: Create `frontend/src/pages/PanelPEV.jsx`**

```jsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listarSolicitudes } from '../api/pev'
import { useAuth } from '../hooks/useAuth'

const ESTADOS = ['', 'INICIADA', 'PRECALIFICADA', 'ENROLAMIENTO', 'VERIFICACION', 'APROBADA', 'RECHAZADA']

export default function PanelPEV() {
  const [data, setData] = useState(null)
  const [estadoFiltro, setEstadoFiltro] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const { user } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    setLoading(true)
    listarSolicitudes({ page, limit: 10, ...(estadoFiltro && { estado: estadoFiltro }) })
      .then(res => { if (res.success) setData(res.data) })
      .finally(() => setLoading(false))
  }, [page, estadoFiltro])

  return (
    <div className="page-wide">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 20 }}>Panel PEV</h1>
        {user?.rol === 'ANALISTA_PEV' && (
          <button className="btn btn-primary" onClick={() => navigate('/pev/nueva')}>+ Nueva Solicitud</button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {ESTADOS.map(e => (
          <button key={e} className={`btn btn-sm ${estadoFiltro === e ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setEstadoFiltro(e); setPage(1) }}>
            {e || 'Todos'}
          </button>
        ))}
      </div>

      <div className="card" style={{ padding: 0 }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center' }}><span className="spinner" /></div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>ID</th><th>Cédula</th><th>Cliente</th><th>Monto</th><th>Plazo</th>
                <th>Estado</th><th>Analista</th><th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {data?.solicitudes?.length === 0 ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 32 }}>No hay solicitudes</td></tr>
              ) : data?.solicitudes?.map(s => (
                <tr key={s.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.id.slice(0, 8)}…</td>
                  <td>{s.cliente?.cedula}</td>
                  <td>{s.cliente?.nombres} {s.cliente?.apellidos}</td>
                  <td>${s.cupoOfertado?.toLocaleString()}</td>
                  <td>{s.plazo}m</td>
                  <td><span className={`badge badge-${s.estado?.toLowerCase()}`}>{s.estado}</span></td>
                  <td>{s.usuario?.nombre}</td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(s.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {data && data.pages > 1 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'center' }}>
          <button className="btn btn-secondary btn-sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>‹ Ant</button>
          <span style={{ padding: '5px 12px', color: 'var(--text-muted)' }}>{page} / {data.pages}</span>
          <button className="btn btn-secondary btn-sm" disabled={page === data.pages} onClick={() => setPage(p => p + 1)}>Sig ›</button>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Create `frontend/src/pages/MatricesRiesgo.jsx`**

```jsx
import { useEffect, useState } from 'react'
import { listarMatrices, actualizarMatriz } from '../api/pev'

function EditModal({ matriz, onClose, onSaved }) {
  const [form, setForm] = useState({ umbralBajo: matriz.umbralBajo, umbralMedio: matriz.umbralMedio, umbralAlto: matriz.umbralAlto, descripcion: matriz.descripcion || '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  function set(k, v) { setForm(prev => ({ ...prev, [k]: v })) }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    const res = await actualizarMatriz(matriz.id, { umbralBajo: parseFloat(form.umbralBajo), umbralMedio: parseFloat(form.umbralMedio), umbralAlto: parseFloat(form.umbralAlto), descripcion: form.descripcion })
    setSaving(false)
    if (res.success) onSaved(res.data.matriz)
    else setError(res.error?.message || 'Error')
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 className="modal-title">Editar Matriz — {matriz.variable}</h3>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSave}>
          {['umbralBajo', 'umbralMedio', 'umbralAlto'].map(k => (
            <div className="form-group" key={k}>
              <label className="form-label">{k === 'umbralBajo' ? 'Umbral Bajo' : k === 'umbralMedio' ? 'Umbral Medio' : 'Umbral Alto'}</label>
              <input className="form-input" type="number" step="any" value={form[k]} onChange={e => set(k, e.target.value)} required />
            </div>
          ))}
          <div className="form-group">
            <label className="form-label">Descripción</label>
            <input className="form-input" value={form.descripcion} onChange={e => set('descripcion', e.target.value)} />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function MatricesRiesgo() {
  const [matrices, setMatrices] = useState([])
  const [editando, setEditando] = useState(null)

  useEffect(() => {
    listarMatrices().then(res => { if (res.success) setMatrices(res.data.matrices) })
  }, [])

  function handleSaved(updated) {
    setMatrices(prev => prev.map(m => m.id === updated.id ? updated : m))
    setEditando(null)
  }

  return (
    <div className="page">
      <h1 style={{ marginBottom: 24, fontSize: 20 }}>Matrices de Riesgo</h1>
      <div className="card" style={{ padding: 0 }}>
        <table className="table">
          <thead>
            <tr><th>Variable</th><th>Umbral Bajo</th><th>Umbral Medio</th><th>Umbral Alto</th><th>Descripción</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            {matrices.map(m => (
              <tr key={m.id}>
                <td style={{ fontWeight: 600 }}>{m.variable}</td>
                <td style={{ color: 'var(--success)' }}>{m.umbralBajo}</td>
                <td style={{ color: 'var(--warning)' }}>{m.umbralMedio}</td>
                <td style={{ color: 'var(--danger)' }}>{m.umbralAlto}</td>
                <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{m.descripcion}</td>
                <td><button className="btn btn-secondary btn-sm" onClick={() => setEditando(m)}>Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editando && <EditModal matriz={editando} onClose={() => setEditando(null)} onSaved={handleSaved} />}
    </div>
  )
}
```

- [ ] **Step 3: Create `frontend/src/pages/ListasNegras.jsx`**

```jsx
import { useEffect, useState } from 'react'
import { listarListas, agregarListaNegra, eliminarListaNegra } from '../api/pev'

function AgregarModal({ onClose, onAdded }) {
  const [form, setForm] = useState({ cedula: '', nombre: '', lista: 'INTERNA', motivo: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  function set(k, v) { setForm(prev => ({ ...prev, [k]: v })) }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    const res = await agregarListaNegra(form)
    setSaving(false)
    if (res.success) onAdded(res.data.entrada)
    else setError(res.error?.message || 'Error')
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 className="modal-title">Agregar a Lista Negra</h3>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSave}>
          <div className="form-group">
            <label className="form-label">Cédula</label>
            <input className="form-input" value={form.cedula} onChange={e => set('cedula', e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label">Nombre Completo</label>
            <input className="form-input" value={form.nombre} onChange={e => set('nombre', e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label">Lista</label>
            <select className="form-select" value={form.lista} onChange={e => set('lista', e.target.value)}>
              <option value="INTERNA">INTERNA</option>
              <option value="OFAC">OFAC</option>
              <option value="UIAF">UIAF</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Motivo</label>
            <input className="form-input" value={form.motivo} onChange={e => set('motivo', e.target.value)} required />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Guardando...' : 'Agregar'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function ListasNegras() {
  const [entradas, setEntradas] = useState([])
  const [mostrando, setMostrando] = useState(false)

  useEffect(() => {
    listarListas().then(res => { if (res.success) setEntradas(res.data.entradas) })
  }, [])

  async function handleEliminar(id) {
    if (!confirm('¿Eliminar esta entrada de la lista negra?')) return
    const res = await eliminarListaNegra(id)
    if (res.success) setEntradas(prev => prev.filter(e => e.id !== id))
  }

  return (
    <div className="page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 20 }}>Listas Negras</h1>
        <button className="btn btn-primary" onClick={() => setMostrando(true)}>+ Agregar</button>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <table className="table">
          <thead>
            <tr><th>Cédula</th><th>Nombre</th><th>Lista</th><th>Motivo</th><th>Fecha</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            {entradas.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 32 }}>Sin entradas</td></tr>
            ) : entradas.map(e => (
              <tr key={e.id}>
                <td style={{ fontFamily: 'monospace' }}>{e.cedula}</td>
                <td>{e.nombre}</td>
                <td><span className="badge badge-rechazada">{e.lista}</span></td>
                <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{e.motivo}</td>
                <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(e.createdAt).toLocaleDateString()}</td>
                <td><button className="btn btn-danger btn-sm" onClick={() => handleEliminar(e.id)}>Eliminar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mostrando && (
        <AgregarModal
          onClose={() => setMostrando(false)}
          onAdded={entrada => { setEntradas(prev => [entrada, ...prev]); setMostrando(false) }}
        />
      )}
    </div>
  )
}
```

- [ ] **Step 4: Test all pages in browser**

Log in as each role and verify:
- `ana@sigmaplus.com` (ANALISTA_PEV): Panel shows, "Nueva Solicitud" nav link visible. Matrices/Listas links not shown.
- `admin@sigmaplus.com` (ADMIN): Panel shows, Matrices/Listas nav links visible. "/pev/nueva" redirects to "/pev".
- `juan@sigmaplus.com` (JEFE_CARTERA): Only Panel shown.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/PanelPEV.jsx frontend/src/pages/MatricesRiesgo.jsx frontend/src/pages/ListasNegras.jsx
git commit -m "feat(frontend): add PanelPEV, MatricesRiesgo, ListasNegras pages"
```

---

## Final Verification

- [ ] Run all backend tests:
  ```bash
  MSYS_NO_PATHCONV=1 docker compose exec backend node node_modules/jest-cli/bin/jest.js --forceExit
  ```
  Expected: All tests in adapters.test.js, auth.test.js, pev.test.js pass.

- [ ] Verify full wizard flow (aprobado + rechazado) works in browser.

- [ ] Confirm ADMIN can edit matrices and add/remove listas negras entries.
