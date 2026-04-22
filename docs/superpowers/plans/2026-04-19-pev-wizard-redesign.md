# PEV Wizard Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Realinear el wizard PEV con el HTML de referencia: modal con consentimiento LPDP, checks progresivos en Paso 2, formulario completo en Paso 3, verificaciones paralelas en Paso 4, y resultado pre-aprobado en Paso 5 (sin activación en el wizard).

**Architecture:** Modal de 3 fases (cédula → celular/email/LPDP → espera aceptación) antes del wizard. El wizard pasa de 6 a 5 pasos. Las verificaciones se disparan en Paso 2 y se muestran en Paso 4. No hay pasos de documentos ni activación en el PEV; ambos van al sistema de cartera futuro.

**Tech Stack:** Node 20 + Express 4 + Prisma 5.22 (backend en Docker), React 18 + Vite 5 (frontend). Tests con Jest + Supertest. Comandos Docker: `MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=pev`

---

## File Map

**Backend — crear:**
- `backend/src/adapters/sms.js` — mock SMS adapter
- `backend/src/adapters/email.js` — mock email adapter
- `backend/src/controllers/consentController.js` — POST/GET consent endpoints
- `backend/prisma/migrations/20260419000001_cliente_email_consent/migration.sql`

**Backend — modificar:**
- `backend/prisma/schema.prisma` — añadir email/direccion a Cliente, consent+tier a SolicitudPEV
- `backend/src/controllers/pevController.js` — avanzarPaso2/3/4/5 (eliminar paso5docs y paso6)
- `backend/src/routes/pev.js` — añadir consent routes, eliminar rutas paso5/6
- `backend/src/__tests__/pev.test.js` — actualizar tests para nuevo flujo

**Frontend — crear:**
- `frontend/src/components/pev/ModalLPDP.jsx` — modal 3 fases
- `frontend/src/components/pev/Paso5Resultado.jsx` — resultado pre-aprobado (reemplaza Paso5Docs + Paso6Resultado)

**Frontend — modificar:**
- `frontend/src/api/pev.js` — añadir consentLPDP(), pollConsent()
- `frontend/src/context/PEVContext.jsx` — estado consent + clienteData
- `frontend/src/pages/NuevaSolicitud.jsx` — mostrar modal antes del wizard
- `frontend/src/components/pev/WizardShell.jsx` — 5 pasos (eliminar Biometría, Documentos, Activación; renombrar Paso 3 a Enrolamiento, Paso 5 a Resultado)
- `frontend/src/components/pev/Paso1Datos.jsx` — mostrar nombres pre-llenados
- `frontend/src/components/pev/Paso2Validacion.jsx` — checks progresivos (10 checks)
- `frontend/src/components/pev/Paso3Enrolamiento.jsx` — formulario completo (biometría + docs + contacto + laboral + referencias)
- `frontend/src/components/pev/Paso4Verificacion.jsx` — dashboard de verificaciones paralelas

**Frontend — eliminar:**
- `frontend/src/components/pev/Paso5Documentos.jsx`
- `frontend/src/components/pev/Paso6Resultado.jsx`

---

## Task 1: DB Schema — añadir campos consent + email

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Create: migration via `prisma migrate dev`

- [ ] **Step 1: Añadir campos al schema**

En `backend/prisma/schema.prisma`, reemplazar el modelo `Cliente`:

```prisma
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
  direccion      String?
  celular        String?
  email          String?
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
```

Y en `SolicitudPEV`, añadir después de `resultadoVerificacion Json?`:

```prisma
  email                  String?
  consentimientoAceptado Boolean   @default(false)
  consentimientoTs       DateTime?
  verificacionTier       String?
  resultadoValidaciones  Json?
  verificacionesDisparadas Json?
```

- [ ] **Step 2: Correr migración en Docker**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npx prisma migrate dev --name cliente_email_consent
```

Esperado: `Your database is now in sync with your schema.`

- [ ] **Step 3: Regenerar cliente Prisma**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npx prisma generate
```

- [ ] **Step 4: Commit**

```bash
git add backend/prisma/schema.prisma backend/prisma/migrations/
git commit -m "feat(schema): add email/direccion to Cliente, consent+tier fields to SolicitudPEV"
```

---

## Task 2: Mock adapters SMS y Email

**Files:**
- Create: `backend/src/adapters/sms.js`
- Create: `backend/src/adapters/email.js`

- [ ] **Step 1: Crear sms.js**

```js
// backend/src/adapters/sms.js
async function enviarSMS(celular, mensaje) {
  console.log(`[SMS mock] → ${celular}: ${mensaje}`)
  return { enviado: true, ts: new Date().toISOString(), proveedor: 'mock' }
}

module.exports = { enviarSMS }
```

- [ ] **Step 2: Crear email.js**

```js
// backend/src/adapters/email.js
async function enviarEmail(email, asunto, cuerpo) {
  console.log(`[Email mock] → ${email} | ${asunto}`)
  return { enviado: true, ts: new Date().toISOString(), proveedor: 'mock' }
}

module.exports = { enviarEmail }
```

- [ ] **Step 3: Commit**

```bash
git add backend/src/adapters/sms.js backend/src/adapters/email.js
git commit -m "feat(adapters): add mock SMS and email adapters"
```

---

## Task 3: Backend — consent endpoints

**Files:**
- Create: `backend/src/controllers/consentController.js`
- Modify: `backend/src/routes/pev.js`

- [ ] **Step 1: Escribir test que falla**

Añadir al final de `backend/src/__tests__/pev.test.js`:

```js
// ── Consent LPDP ─────────────────────────────────────
describe('Consent LPDP', () => {
  it('POST /consent guarda celular y email en Cliente y retorna token', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    const res = await request(app)
      .post('/api/pev/consent')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.c1, celular: '0991234567', email: 'test@test.com', mockScenario: 'aprobado' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.token).toBe(cedulas.c1)
    expect(res.body.data.clienteNombres).toBeTruthy()
  })

  it('GET /consent/:cedula retorna aceptado tras primer llamado', async () => {
    const cookie = await loginAs('ana@sigmaplus.com', 'ana123')
    // Enviar primero
    await request(app)
      .post('/api/pev/consent')
      .set('Cookie', cookie)
      .send({ cedula: cedulas.c2, celular: '0991234568', email: 'test2@test.com', mockScenario: 'aprobado' })

    // Esperar 2.1s para que mock auto-acepte
    await new Promise(r => setTimeout(r, 2100))

    const res = await request(app)
      .get(`/api/pev/consent/${cedulas.c2}`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.data.aceptado).toBe(true)
  })
})
```

- [ ] **Step 2: Correr test para verificar que falla**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=pev 2>&1 | tail -20
```

Esperado: FAIL — `Cannot find module '../controllers/consentController'` o similar.

- [ ] **Step 3: Crear consentController.js**

```js
// backend/src/controllers/consentController.js
const prisma = require('../lib/prisma')
const { consultarCedula } = require('../adapters/cedula')
const { enviarSMS } = require('../adapters/sms')
const { enviarEmail } = require('../adapters/email')
const { ok, fail } = require('../middleware/respond')

// In-memory store: cedula → timestamp when consent was sent
const consentTimestamps = new Map()

async function enviarConsentLPDP(req, res) {
  try {
    const { cedula, celular, email, mockScenario = 'aprobado' } = req.body
    if (!cedula || !celular || !email) {
      return fail(res, 400, 'MISSING_FIELDS', 'cedula, celular y email son requeridos')
    }

    let resultadoCedula
    try {
      resultadoCedula = await consultarCedula(cedula, mockScenario)
    } catch (e) {
      return fail(res, 502, 'ADAPTER_ERROR', `Error servicio cédula: ${e.message}`)
    }

    if (!resultadoCedula.valida) {
      return fail(res, 422, 'CEDULA_INVALIDA', resultadoCedula.motivo)
    }

    // Guardar celular y email en Cliente (upsert)
    await prisma.cliente.upsert({
      where: { cedula },
      update: { celular, email },
      create: {
        cedula,
        nombres: resultadoCedula.nombres,
        apellidos: resultadoCedula.apellidos,
        tipo: 'nuevo',
        celular,
        email,
      },
    })

    const msg = 'Sigma+ solicita su autorización para el tratamiento de datos personales (LPDP). Responda SÍ para aceptar.'
    await Promise.all([
      enviarSMS(celular, msg),
      enviarEmail(email, 'Consentimiento LPDP — Sigma+', msg),
    ])

    consentTimestamps.set(cedula, Date.now())

    return ok(res, {
      token: cedula,
      clienteNombres: `${resultadoCedula.nombres} ${resultadoCedula.apellidos}`,
      enviado: true,
    })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}

async function verificarConsentLPDP(req, res) {
  const { cedula } = req.params
  const sentAt = consentTimestamps.get(cedula)
  if (!sentAt) {
    return fail(res, 404, 'NOT_FOUND', 'No se encontró consentimiento pendiente para esta cédula')
  }
  const aceptado = Date.now() - sentAt >= 2000
  return ok(res, { aceptado })
}

module.exports = { enviarConsentLPDP, verificarConsentLPDP }
```

- [ ] **Step 4: Añadir rutas en pev.js**

En `backend/src/routes/pev.js`, añadir el import y las rutas:

```js
const { Router } = require('express')
const { requireAuth } = require('../middleware/auth')
const { requireRol } = require('../middleware/requireRol')
const {
  crearSolicitud, avanzarPaso2, avanzarPaso3, avanzarPaso4, avanzarPaso5,
  listarSolicitudes, obtenerSolicitud,
} = require('../controllers/pevController')
const { enviarConsentLPDP, verificarConsentLPDP } = require('../controllers/consentController')
const { listarMatrices, actualizarMatriz } = require('../controllers/matricesController')
const { listarListas, agregarLista, eliminarLista } = require('../controllers/listasController')

const router = Router()

// Consent LPDP
router.post('/consent', requireAuth, requireRol('ANALISTA_PEV'), enviarConsentLPDP)
router.get('/consent/:cedula', requireAuth, verificarConsentLPDP)

// Solicitudes — wizard
router.post('/solicitudes', requireAuth, requireRol('ANALISTA_PEV'), crearSolicitud)
router.patch('/solicitudes/:id/paso/2', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso2)
router.patch('/solicitudes/:id/paso/3', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso3)
router.patch('/solicitudes/:id/paso/4', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso4)
router.patch('/solicitudes/:id/paso/5', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso5)

// Solicitudes — consulta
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

- [ ] **Step 5: Correr tests y verificar que pasan**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=pev 2>&1 | tail -30
```

Esperado: tests de Consent LPDP pasan. Puede haber fallos en tests de wizard (los arreglaremos en tareas siguientes).

- [ ] **Step 6: Commit**

```bash
git add backend/src/controllers/consentController.js backend/src/routes/pev.js backend/src/__tests__/pev.test.js
git commit -m "feat(backend): consent LPDP endpoints (POST /consent, GET /consent/:cedula)"
```

---

## Task 4: Backend — avanzarPaso2 con 10 checks + tier + verificaciones disparadas

**Files:**
- Modify: `backend/src/controllers/pevController.js` (función avanzarPaso2)
- Modify: `backend/src/__tests__/pev.test.js`

El objetivo es que `avanzarPaso2` retorne:
```json
{
  "estado": "PRECALIFICADA",
  "resultadoValidaciones": { "edad": {...}, "profesion": {...}, ... },
  "resultadoEquifax": {...},
  "resultadoRecover": {...},
  "resultadoListas": {...},
  "oferta": { "tipo": "CUPO_PLAZO", "cupo": 4500, "entrada": 450, "plazo": 24 },
  "verificacionTier": "T2",
  "verificacionesDisparadas": [
    { "tipo": "OTP_TITULAR", "ts": "...", "estado": "ENVIADO", "codigoMock": "123456" },
    { "tipo": "TEL_REF1", "ts": "...", "estado": "EN_PROCESO" }
  ]
}
```

La función de cálculo de tier usa el score Equifax:
- score ≥ 750 → T1 (sin verificaciones)
- score 600–749 → T2 (OTP titular + TEL REF1)
- (score < 600 es rechazado antes de llegar aquí)

- [ ] **Step 1: Añadir test de paso 2 que verifica nuevos campos**

En el `describe('Wizard PEV completo — escenario aprobado')` existente, localizar el test de paso 2 y reemplazarlo:

```js
  it('paso 2 — validación retorna 10 checks + oferta + tier + verificacionesDisparadas', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/2`)
      .set('Cookie', anaCookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('PRECALIFICADA')
    expect(res.body.data.resultadoValidaciones).toBeDefined()
    expect(res.body.data.resultadoValidaciones.edad.ok).toBe(true)
    expect(res.body.data.resultadoValidaciones.listaBlanca).toBeDefined()
    expect(res.body.data.oferta).toBeDefined()
    expect(res.body.data.verificacionTier).toMatch(/^T[1-5]$/)
    expect(Array.isArray(res.body.data.verificacionesDisparadas)).toBe(true)
  })
```

- [ ] **Step 2: Reemplazar avanzarPaso2 en pevController.js**

Reemplazar toda la función `avanzarPaso2` (líneas 75–165 del archivo original):

```js
async function avanzarPaso2(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'INICIADA') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en INICIADA para ejecutar validación')
    }

    const { cedula, nombres, apellidos, nacimiento } = solicitud.cliente
    const { mockScenario, tipoCredito } = solicitud

    // ── 7 checks locales (mock) ──────────────────────────
    const edadAnios = nacimiento
      ? Math.floor((Date.now() - new Date(nacimiento)) / (365.25 * 24 * 3600 * 1000))
      : 36 // fallback mock

    const resultadoValidaciones = {
      edad:          { ok: edadAnios >= 18 && edadAnios <= 78, detalle: `${edadAnios} años`, motivo: edadAnios < 18 || edadAnios > 78 ? 'Fuera de rango 18-78' : null },
      profesion:     { ok: true, detalle: 'No es profesión restringida', motivo: null },
      listaNegra:    { ok: true, detalle: 'Sin registros internos', motivo: null },
      fallecido:     { ok: true, detalle: 'Registro Civil: activo', motivo: null },
      udf:           { ok: true, detalle: 'Sin mora >4 meses', motivo: null },
      datosRepetidos:{ ok: true, detalle: 'Tel/correo/ref <10 registros', motivo: null },
      listaBlanca:   { ok: true, esListaBlanca: false, detalle: 'No registra — aplica Matriz estándar', motivo: null },
    }

    // Rechazo por checks locales
    const checkRechazo = Object.entries(resultadoValidaciones).find(([, v]) => !v.ok)
    if (checkRechazo) {
      await prisma.solicitudPEV.update({ where: { id }, data: { estado: 'RECHAZADA', resultadoValidaciones } })
      return ok(res, { estado: 'RECHAZADA', resultadoValidaciones, motivo: checkRechazo[1].motivo })
    }

    // ── Burós en paralelo ────────────────────────────────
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

    let rechazoMotivo = null
    if (!resultadoEquifax.aprobado) rechazoMotivo = `Score Equifax insuficiente: ${resultadoEquifax.score}`
    else if (resultadoRecover.enListaNegra) rechazoMotivo = resultadoRecover.motivo
    else if (resultadoListas.bloqueado) rechazoMotivo = `Lista ${resultadoListas.lista}: ${resultadoListas.motivo}`

    if (rechazoMotivo) {
      await prisma.solicitudPEV.update({ where: { id }, data: { estado: 'RECHAZADA', resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas } })
      return ok(res, { estado: 'RECHAZADA', resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas, oferta: null, motivo: rechazoMotivo })
    }

    // ── Calcular oferta ──────────────────────────────────
    const score = resultadoEquifax.score
    const tier = score >= 750 ? 'Alto' : score >= 600 ? 'Medio' : 'Bajo'
    const umbralKey = `umbral${tier}`

    let oferta, updateData
    if (tipoCredito === 'CUPO_PLAZO') {
      const vars = await prisma.matrizRiesgo.findMany({ where: { variable: { in: ['cupo_maximo', 'entrada_pct', 'plazo_meses', 'tasa_anual'] } } })
      const m = Object.fromEntries(vars.map(v => [v.variable, v[umbralKey]]))
      if (['cupo_maximo', 'entrada_pct', 'plazo_meses', 'tasa_anual'].some(k => m[k] == null)) {
        return fail(res, 500, 'CONFIG_ERROR', 'Faltan variables de MatrizRiesgo para CUPO_PLAZO')
      }
      const cupo = m.cupo_maximo
      const entrada = Math.round(cupo * m.entrada_pct)
      const plazo = m.plazo_meses
      const tasa = m.tasa_anual
      const principal = cupo - entrada
      const r = tasa / 12
      const cuota = Math.round(principal * r / (1 - Math.pow(1 + r, -plazo)))
      oferta = { tipo: 'CUPO_PLAZO', cupo, entrada, plazo, cuota, tasa }
      updateData = { estado: 'PRECALIFICADA', cupoOfertado: cupo, entrada, plazo, cuota, tasa, matriz: tier, resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas }
    } else {
      const vars = await prisma.matrizRiesgo.findMany({ where: { variable: { in: ['limite_linea', 'tasa_anual'] } } })
      const m = Object.fromEntries(vars.map(v => [v.variable, v[umbralKey]]))
      if (m.limite_linea == null || m.tasa_anual == null) {
        return fail(res, 500, 'CONFIG_ERROR', 'Faltan variables de MatrizRiesgo para LINEA_CREDITO')
      }
      oferta = { tipo: 'LINEA_CREDITO', cupo: m.limite_linea, tasa: m.tasa_anual }
      updateData = { estado: 'PRECALIFICADA', cupoOfertado: m.limite_linea, tasa: m.tasa_anual, matriz: tier, resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas }
    }

    // ── Calcular tier de verificación y disparar ─────────
    const verificacionTier = score >= 750 ? 'T1' : 'T2'
    const ahora = new Date().toISOString()
    const verificacionesDisparadas = []

    if (verificacionTier !== 'T1') {
      // Enviar OTP al titular
      let otpResult
      try {
        otpResult = await enviarOTP(cedula, mockScenario)
        await prisma.oTPToken.create({
          data: {
            solicitudId: id,
            codigo: otpResult.codigoMock || '123456',
            canal: 'SMS',
            expiresAt: new Date(Date.now() + 5 * 60 * 1000),
          },
        })
      } catch (e) {
        otpResult = { enviado: false, codigoMock: '123456', motivo: e.message }
      }
      verificacionesDisparadas.push({ tipo: 'OTP_TITULAR', ts: ahora, estado: 'ENVIADO', codigoMock: otpResult.codigoMock || '123456' })
      verificacionesDisparadas.push({ tipo: 'TEL_REF1', ts: ahora, estado: 'EN_PROCESO' })
    }

    updateData.verificacionTier = verificacionTier
    updateData.verificacionesDisparadas = verificacionesDisparadas

    await prisma.solicitudPEV.update({ where: { id }, data: updateData })

    return ok(res, { estado: 'PRECALIFICADA', resultadoValidaciones, resultadoEquifax, resultadoRecover, resultadoListas, oferta, verificacionTier, verificacionesDisparadas })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}
```

- [ ] **Step 3: Correr tests**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=pev 2>&1 | tail -30
```

Esperado: test de paso 2 pasa.

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/pevController.js backend/src/__tests__/pev.test.js
git commit -m "feat(backend): avanzarPaso2 with 10 validation checks, verificacionTier, verificacionesDisparadas"
```

---

## Task 5: Backend — avanzarPaso3 con formulario completo de enrolamiento

**Files:**
- Modify: `backend/src/controllers/pevController.js` (función avanzarPaso3)
- Modify: `backend/src/__tests__/pev.test.js`

- [ ] **Step 1: Actualizar test de paso 3**

Localizar el test de paso 3 en el wizard completo y reemplazarlo:

```js
  it('paso 3 — enrolamiento con datos completos retorna ENROLAMIENTO', async () => {
    const body = {
      documentos: { cedulaFrontal: true, cedulaReverso: true },
      contacto: { celular: '0991234567', email: 'c.mendoza@gmail.com', direccion: 'Av. Amazonas N32-185', ciudad: 'Quito', sector: 'La Mariscal' },
      laboral: { empresa: 'TechCorp Ecuador S.A.', cargo: 'Analista', ingreso: 1850, tiempoEmpresa: '>2años' },
      referencias: [
        { nombre: 'Patricia Morales', parentesco: 'Hermana', telefono: '+593 99 112 3344' },
        { nombre: 'Marco Quispe', parentesco: 'Amigo', telefono: '+593 98 445 6677' },
      ],
    }
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/3`)
      .set('Cookie', anaCookie)
      .send(body)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('ENROLAMIENTO')
    expect(res.body.data.resultadoBiometria.enrolado).toBe(true)
  })
```

- [ ] **Step 2: Reemplazar avanzarPaso3 en pevController.js**

```js
async function avanzarPaso3(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'PRECALIFICADA') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en PRECALIFICADA para enrolamiento')
    }

    const { cedula } = solicitud.cliente
    const { mockScenario } = solicitud
    const { documentos = {}, contacto = {}, laboral = {}, referencias = [] } = req.body

    let resultadoBiometria
    try {
      resultadoBiometria = await enrolarBiometria(cedula, mockScenario)
    } catch (e) {
      await logAdapter('biometria', 'enrolarBiometria', { cedula }, null, false, e.message)
      return fail(res, 502, 'ADAPTER_ERROR', `Error biometría: ${e.message}`)
    }
    await logAdapter('biometria', 'enrolarBiometria', { cedula }, resultadoBiometria, true)

    // Actualizar datos de contacto en Cliente
    if (contacto.celular || contacto.email || contacto.ciudad || contacto.direccion) {
      await prisma.cliente.update({
        where: { cedula },
        data: {
          ...(contacto.celular && { celular: contacto.celular }),
          ...(contacto.email && { email: contacto.email }),
          ...(contacto.ciudad && { ciudad: contacto.ciudad }),
          ...(contacto.direccion && { direccion: contacto.direccion }),
          ...(laboral.empresa && { empresa: laboral.empresa }),
          ...(laboral.ingreso && { ingreso: parseFloat(laboral.ingreso) }),
        },
      })
    }

    await prisma.verificacionDetalle.create({
      data: { solicitudId: id, tipo: 5, estado: resultadoBiometria.enrolado ? 'completa' : 'rechazada', resultado: JSON.stringify(resultadoBiometria) },
    })

    await prisma.solicitudPEV.update({
      where: { id },
      data: {
        estado: 'ENROLAMIENTO',
        resultadoBiometria,
        // Guardar datos de enrolamiento en campo JSON existente
        resultadoVerificacion: { documentos, contacto, laboral, referencias },
      },
    })

    return ok(res, { estado: 'ENROLAMIENTO', resultadoBiometria, documentos, contacto, laboral, referencias })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}
```

- [ ] **Step 3: Correr tests**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=pev 2>&1 | tail -30
```

Esperado: test de paso 3 pasa.

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/pevController.js backend/src/__tests__/pev.test.js
git commit -m "feat(backend): avanzarPaso3 accepts full enrollment data (contact, employment, references)"
```

---

## Task 6: Backend — avanzarPaso4 con verificaciones paralelas

**Files:**
- Modify: `backend/src/controllers/pevController.js` (función avanzarPaso4)
- Modify: `backend/src/__tests__/pev.test.js`

En el nuevo paso 4, para tier T1: no se requiere OTP, se retorna VERIFICACION directamente. Para tier T2+: se valida el código OTP y se retornan los estados de todas las verificaciones.

- [ ] **Step 1: Actualizar test de paso 4**

```js
  it('paso 4 — verificación OTP retorna VERIFICACION con estados de verificaciones', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/4`)
      .set('Cookie', anaCookie)
      .send({ codigo: '123456' })

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('VERIFICACION')
    expect(Array.isArray(res.body.data.verificaciones)).toBe(true)
  })
```

- [ ] **Step 2: Reemplazar avanzarPaso4 en pevController.js**

```js
async function avanzarPaso4(req, res) {
  try {
    const { id } = req.params
    const { codigo } = req.body

    const solicitud = await prisma.solicitudPEV.findUnique({ where: { id }, include: { cliente: true } })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'ENROLAMIENTO') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en ENROLAMIENTO para verificación')
    }

    const verificacionTier = solicitud.verificacionTier || 'T1'
    const verificacionesDisparadas = solicitud.verificacionesDisparadas || []

    // Para T1 no se requiere OTP
    if (verificacionTier !== 'T1') {
      if (!codigo) return fail(res, 400, 'MISSING_FIELDS', 'codigo OTP requerido para este tier de verificación')

      let resultadoOtp
      try {
        resultadoOtp = await verificarOTP(codigo, solicitud.mockScenario)
      } catch (e) {
        return fail(res, 502, 'ADAPTER_ERROR', `Error verificación OTP: ${e.message}`)
      }
      await logAdapter('otp', 'verificarOTP', { codigo: '***' }, resultadoOtp, true)

      if (!resultadoOtp.valido) {
        return fail(res, 422, 'OTP_INVALIDO', resultadoOtp.motivo || 'Código OTP inválido')
      }

      await prisma.oTPToken.updateMany({
        where: { solicitudId: id, usado: false },
        data: { usado: true, intentos: { increment: 1 } },
      })

      await prisma.verificacionDetalle.create({
        data: { solicitudId: id, tipo: 1, estado: 'completa', resultado: JSON.stringify(resultadoOtp) },
      })
    }

    // Marcar todas las verificacionesDisparadas como COMPLETADA
    const verificaciones = verificacionesDisparadas.map(v => ({ ...v, estado: 'COMPLETADA' }))

    await prisma.solicitudPEV.update({
      where: { id },
      data: { estado: 'VERIFICACION', verificacionesDisparadas: verificaciones },
    })

    return ok(res, { estado: 'VERIFICACION', verificacionTier, verificaciones })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}
```

- [ ] **Step 3: Correr tests**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=pev 2>&1 | tail -30
```

Esperado: test de paso 4 pasa.

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/pevController.js backend/src/__tests__/pev.test.js
git commit -m "feat(backend): avanzarPaso4 with parallel verification status, T1 no-OTP flow"
```

---

## Task 7: Backend — nuevo avanzarPaso5 (resultado pre-aprobado) y eliminar paso5docs/paso6

**Files:**
- Modify: `backend/src/controllers/pevController.js` (reemplazar avanzarPaso5, eliminar avanzarPaso6)
- Modify: `backend/src/routes/pev.js` (ya actualizado en Task 3)
- Modify: `backend/src/__tests__/pev.test.js`

- [ ] **Step 1: Actualizar test de paso 5 (resultado)**

```js
  it('paso 5 — resultado pre-aprobado retorna ACTIVADA con oferta', async () => {
    const res = await request(app)
      .patch(`/api/pev/solicitudes/${solicitudId}/paso/5`)
      .set('Cookie', anaCookie)

    expect(res.status).toBe(200)
    expect(res.body.data.estado).toBe('ACTIVADA')
    expect(res.body.data.oferta).toBeDefined()
    expect(res.body.data.codigoOperacion).toBeTruthy()
  })
```

- [ ] **Step 2: Reemplazar avanzarPaso5 en pevController.js**

Reemplazar las funciones `avanzarPaso5` y `avanzarPaso6` existentes (ambas) con una sola nueva `avanzarPaso5`:

```js
// PATCH /api/pev/solicitudes/:id/paso/5 — resultado pre-aprobado
async function avanzarPaso5(req, res) {
  try {
    const { id } = req.params
    const solicitud = await prisma.solicitudPEV.findUnique({
      where: { id },
      include: { cliente: true, usuario: { select: { id: true, nombre: true, rol: true } } },
    })
    if (!solicitud) return fail(res, 404, 'NOT_FOUND', 'Solicitud no encontrada')
    if (solicitud.usuarioId !== req.user.id) return fail(res, 403, 'FORBIDDEN', 'Sin permiso')
    if (solicitud.estado !== 'VERIFICACION') {
      return fail(res, 422, 'INVALID_STATE', 'La solicitud debe estar en VERIFICACION para obtener resultado')
    }

    const { tipoCredito, cupoOfertado, entrada, plazo, tasa, matriz } = solicitud

    if (tipoCredito === 'CUPO_PLAZO') {
      if (cupoOfertado == null || entrada == null || plazo == null) {
        return fail(res, 422, 'INVALID_STATE', 'Solicitud sin oferta calculada — complete el paso 2 primero')
      }
    } else {
      if (cupoOfertado == null) {
        return fail(res, 422, 'INVALID_STATE', 'Solicitud sin oferta calculada — complete el paso 2 primero')
      }
    }

    const oferta = tipoCredito === 'CUPO_PLAZO'
      ? { tipo: 'CUPO_PLAZO', cupo: cupoOfertado, entrada, plazo }
      : { tipo: 'LINEA_CREDITO', cupo: cupoOfertado }

    const codigoOperacion = `PEV-${new Date().getFullYear()}-${id.slice(-8).toUpperCase()}`

    await prisma.solicitudPEV.update({ where: { id }, data: { estado: 'ACTIVADA' } })

    return ok(res, {
      estado: 'ACTIVADA',
      oferta,
      codigoOperacion,
      cliente: { nombres: solicitud.cliente.nombres, apellidos: solicitud.cliente.apellidos, cedula: solicitud.cliente.cedula },
      matriz,
    })
  } catch (e) {
    return fail(res, 500, 'DB_ERROR', e.message)
  }
}
```

- [ ] **Step 3: Actualizar module.exports en pevController.js**

Al final del archivo, asegurarse de que `module.exports` NO incluye `avanzarPaso6`:

```js
module.exports = {
  crearSolicitud, avanzarPaso2, avanzarPaso3, avanzarPaso4, avanzarPaso5,
  listarSolicitudes, obtenerSolicitud,
}
```

- [ ] **Step 4: Eliminar tests obsoletos de paso5docs y paso6**

En `pev.test.js`, eliminar los describes/tests que prueben paso 5 (documentos) y paso 6 (activación). Los nuevos tests de paso 5 ya están en el wizard completo del paso anterior.

- [ ] **Step 5: Correr todos los tests**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=pev 2>&1 | tail -40
```

Esperado: todos los tests pasan. El wizard completo corre de paso 1 a paso 5.

- [ ] **Step 6: Commit**

```bash
git add backend/src/controllers/pevController.js backend/src/__tests__/pev.test.js
git commit -m "feat(backend): avanzarPaso5 as pre-approval result (VERIFICACION→ACTIVADA), remove paso5docs and paso6"
```

---

## Task 8: Frontend — API layer (consent endpoints)

**Files:**
- Modify: `frontend/src/api/pev.js`

- [ ] **Step 1: Añadir funciones consent**

Añadir al final de `frontend/src/api/pev.js`:

```js
export const consentLPDP = (datos) =>
  apiFetch(`${BASE}/consent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  })

export const pollConsent = (cedula) =>
  apiFetch(`${BASE}/consent/${cedula}`)
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/api/pev.js
git commit -m "feat(frontend): add consentLPDP and pollConsent API functions"
```

---

## Task 9: Frontend — PEVContext con estado de consent

**Files:**
- Modify: `frontend/src/context/PEVContext.jsx`

- [ ] **Step 1: Reemplazar PEVContext.jsx**

```jsx
import { createContext, useState } from 'react'
import { crearSolicitud as apiCrear, avanzarPaso as apiAvanzar, consentLPDP as apiConsent, pollConsent as apiPollConsent } from '../api/pev'

export const PEVContext = createContext(null)

export function PEVProvider({ children }) {
  const [solicitudId, setSolicitudId] = useState(null)
  const [tipoCredito, setTipoCredito] = useState(null)
  const [pasoActual, setPasoActual] = useState(1)
  const [resultados, setResultados] = useState({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Consent state
  const [consentCompleto, setConsentCompleto] = useState(false)
  const [clienteData, setClienteData] = useState(null) // { nombres, cedula, celular, email }

  async function enviarConsent(datos) {
    setLoading(true); setError(null)
    try {
      const res = await apiConsent(datos)
      if (!res.success) { setError(res.error?.message || 'Error'); return false }
      setClienteData({ nombres: res.data.clienteNombres, cedula: datos.cedula, celular: datos.celular, email: datos.email })
      return res.data.token
    } catch (e) {
      setError(e.message || 'Error de conexión')
      return false
    } finally {
      setLoading(false)
    }
  }

  async function verificarConsent(cedula) {
    try {
      const res = await apiPollConsent(cedula)
      return res.success && res.data.aceptado
    } catch {
      return false
    }
  }

  function completarConsent() {
    setConsentCompleto(true)
  }

  async function avanzarPaso1(datos) {
    setLoading(true); setError(null)
    try {
      const res = await apiCrear(datos)
      if (!res.success) { setError(res.error?.message || 'Error'); return false }
      setSolicitudId(res.data.solicitud.id)
      setTipoCredito(res.data.solicitud.tipoCredito)
      setResultados(prev => ({ ...prev, 1: res.data }))
      setPasoActual(2)
      return true
    } catch (e) {
      setError(e.message || 'Error de conexión')
      return false
    } finally {
      setLoading(false)
    }
  }

  async function avanzarPaso(n, datos = {}) {
    setLoading(true); setError(null)
    try {
      const res = await apiAvanzar(solicitudId, n, datos)
      if (!res.success) { setError(res.error?.message || 'Error'); return false }
      setResultados(prev => ({ ...prev, [n]: res.data }))
      return true
    } catch (e) {
      setError(e.message || 'Error de conexión')
      return false
    } finally {
      setLoading(false)
    }
  }

  function siguientePaso() { setError(null); setPasoActual(p => p + 1) }
  function retroceder() { if (pasoActual > 1) { setError(null); setPasoActual(p => p - 1) } }

  function reset() {
    setSolicitudId(null); setTipoCredito(null); setPasoActual(1); setResultados({})
    setError(null); setConsentCompleto(false); setClienteData(null)
  }

  return (
    <PEVContext.Provider value={{
      solicitudId, tipoCredito, pasoActual, resultados, loading, error,
      consentCompleto, clienteData,
      enviarConsent, verificarConsent, completarConsent,
      avanzarPaso1, avanzarPaso, siguientePaso, retroceder, reset,
    }}>
      {children}
    </PEVContext.Provider>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/context/PEVContext.jsx
git commit -m "feat(frontend): PEVContext with consent flow state (enviarConsent, verificarConsent, completarConsent)"
```

---

## Task 10: Frontend — ModalLPDP (3 fases)

**Files:**
- Create: `frontend/src/components/pev/ModalLPDP.jsx`

- [ ] **Step 1: Crear ModalLPDP.jsx**

```jsx
import { useEffect, useRef, useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

export default function ModalLPDP({ onClose }) {
  const { enviarConsent, verificarConsent, completarConsent, clienteData, loading, error } = usePEV()
  const [fase, setFase] = useState('cedula') // 'cedula' | 'contacto' | 'espera'
  const [cedula, setCedula] = useState('')
  const [celular, setCelular] = useState('')
  const [email, setEmail] = useState('')
  const [mockScenario, setMockScenario] = useState('aprobado')
  const pollRef = useRef(null)

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [])

  async function handleBuscar() {
    if (cedula.length !== 10) return
    // Avanzar a fase contacto — la búsqueda real ocurre al enviar consent
    setFase('contacto')
  }

  async function handleEnviarConsent() {
    const token = await enviarConsent({ cedula, celular, email, mockScenario })
    if (!token) return
    setFase('espera')
    pollRef.current = setInterval(async () => {
      const aceptado = await verificarConsent(token)
      if (aceptado) {
        clearInterval(pollRef.current)
        completarConsent()
      }
    }, 2000)
  }

  return (
    <div className="modal-overlay">
      <div className="modal-box">
        <div className="modal-header">
          <div className="modal-logo-row">
            <div className="modal-sigma">Σ</div>
            <div>
              <div className="modal-brand">SIGMA+</div>
              <div className="modal-brand-sub">Biometric</div>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          {fase === 'cedula' && (
            <>
              <div className="modal-title">Nueva solicitud PEV</div>
              <div className="modal-sub">Ingrese la cédula — el sistema calculará el cupo automáticamente</div>
              {error && <div className="alert alert-error">{error}</div>}
              <div className="cedula-wrap">
                <span className="cedula-ic">👤</span>
                <input
                  className="form-input cedula-input"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="0000000000"
                  value={cedula}
                  onChange={e => setCedula(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={e => e.key === 'Enter' && cedula.length === 10 && handleBuscar()}
                />
              </div>
              <div className="cedula-hint">10 dígitos — cédula de identidad ecuatoriana</div>
              <div className="mock-badge">
                ⚠️ Escenario:&nbsp;
                <select value={mockScenario} onChange={e => setMockScenario(e.target.value)} style={{ background: 'transparent', border: 'none', fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>
                  <option value="aprobado">Aprobado</option>
                  <option value="rechazado">Rechazado</option>
                </select>
              </div>
              <div className="modal-actions">
                <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
                <button className="btn btn-primary" onClick={handleBuscar} disabled={cedula.length !== 10 || loading}>
                  {loading ? <><span className="spinner" /> Consultando...</> : 'Consultar →'}
                </button>
              </div>
            </>
          )}

          {fase === 'contacto' && (
            <>
              <div className="modal-title">Datos de contacto</div>
              <div className="modal-sub">Requeridos para enviar el consentimiento de Ley de Protección de Datos</div>
              {error && <div className="alert alert-error">{error}</div>}
              <div className="form-group">
                <label className="form-label">Número de celular</label>
                <input className="form-input" type="tel" placeholder="+593 9X XXX XXXX" value={celular} onChange={e => setCelular(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Correo electrónico</label>
                <input className="form-input" type="email" placeholder="cliente@correo.com" value={email} onChange={e => setEmail(e.target.value)} />
              </div>
              <div className="modal-actions">
                <button className="btn btn-secondary" onClick={() => setFase('cedula')}>← Atrás</button>
                <button className="btn btn-primary" onClick={handleEnviarConsent} disabled={!celular || !email || loading}>
                  {loading ? <><span className="spinner" /> Enviando...</> : 'Enviar consentimiento →'}
                </button>
              </div>
            </>
          )}

          {fase === 'espera' && (
            <>
              <div className="modal-title">Esperando aceptación</div>
              <div className="modal-sub" style={{ textAlign: 'center', padding: '24px 0' }}>
                <span className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
                <p style={{ marginTop: 16, color: 'var(--text-muted)' }}>
                  Se envió SMS y correo a <strong>{clienteData?.nombres || cedula}</strong>.<br />
                  Esperando que el cliente acepte desde su teléfono...
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Añadir estilos del modal a index.css**

En `frontend/src/index.css`, añadir al final:

```css
/* ── Modal LPDP ── */
.modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.5); backdrop-filter: blur(4px); z-index: 500; display: flex; align-items: center; justify-content: center; padding: 16px; animation: fadeIn .2s ease; }
.modal-box { background: var(--white); border-radius: 16px; width: 100%; max-width: 400px; box-shadow: 0 24px 64px rgba(0,0,0,.2); overflow: hidden; }
.modal-header { padding: 20px 20px 0; display: flex; align-items: flex-start; justify-content: space-between; }
.modal-logo-row { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; }
.modal-sigma { width: 34px; height: 34px; background: linear-gradient(135deg,var(--orange),#c73808); border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 700; color: #fff; }
.modal-brand { font-size: 13px; font-weight: 700; }
.modal-brand-sub { font-size: 9px; color: var(--teal); letter-spacing: 1.5px; text-transform: uppercase; }
.modal-close-btn { width: 28px; height: 28px; border-radius: 7px; background: var(--bg-2); border: none; cursor: pointer; font-size: 14px; color: var(--text-muted); display: flex; align-items: center; justify-content: center; }
.modal-body { padding: 0 20px 20px; }
.modal-title { font-size: 17px; font-weight: 700; margin-bottom: 4px; }
.modal-sub { font-size: 12.5px; color: var(--text-muted); margin-bottom: 18px; }
.modal-actions { display: flex; gap: 8px; margin-top: 16px; }
.modal-actions .btn { flex: 1; height: 42px; }
.cedula-wrap { position: relative; margin-bottom: 8px; }
.cedula-input { padding-left: 42px !important; font-size: 16px; font-weight: 600; height: 48px; letter-spacing: .5px; font-family: var(--font-mono); }
.cedula-ic { position: absolute; left: 13px; top: 50%; transform: translateY(-50%); font-size: 16px; pointer-events: none; }
.cedula-hint { font-size: 11px; color: var(--text-light); margin-bottom: 16px; }
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/pev/ModalLPDP.jsx frontend/src/index.css
git commit -m "feat(frontend): ModalLPDP with 3-phase consent flow (cedula → contacto → espera)"
```

---

## Task 11: Frontend — NuevaSolicitud y WizardShell actualizados

**Files:**
- Modify: `frontend/src/pages/NuevaSolicitud.jsx`
- Modify: `frontend/src/components/pev/WizardShell.jsx`

- [ ] **Step 1: Reemplazar NuevaSolicitud.jsx**

```jsx
import { useNavigate } from 'react-router-dom'
import { PEVProvider } from '../context/PEVContext'
import { usePEV } from '../hooks/usePEV'
import ModalLPDP from '../components/pev/ModalLPDP'
import WizardShell from '../components/pev/WizardShell'
import Paso1Datos from '../components/pev/Paso1Datos'
import Paso2Validacion from '../components/pev/Paso2Validacion'
import Paso3Enrolamiento from '../components/pev/Paso3Enrolamiento'
import Paso4Verificacion from '../components/pev/Paso4Verificacion'
import Paso5Resultado from '../components/pev/Paso5Resultado'

const COMPONENTES = { 1: Paso1Datos, 2: Paso2Validacion, 3: Paso3Enrolamiento, 4: Paso4Verificacion, 5: Paso5Resultado }

function WizardContent() {
  const { pasoActual, consentCompleto, reset } = usePEV()
  const navigate = useNavigate()

  function handleClose() { reset(); navigate('/pev') }

  if (!consentCompleto) {
    return <ModalLPDP onClose={handleClose} />
  }

  const PasoComponent = COMPONENTES[pasoActual]
  return (
    <WizardShell pasoActual={pasoActual}>
      <PasoComponent />
    </WizardShell>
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

- [ ] **Step 2: Reemplazar WizardShell.jsx**

```jsx
const PASOS = [
  { n: 1, label: 'Datos' },
  { n: 2, label: 'Validación' },
  { n: 3, label: 'Enrolamiento' },
  { n: 4, label: 'Verificación' },
  { n: 5, label: 'Resultado' },
]

export default function WizardShell({ pasoActual, children }) {
  return (
    <div className="pev-layout">
      <aside className="pev-sidebar">
        <div className="pev-logo">sigma<span>+</span></div>
        <nav className="stepper">
          {PASOS.map(({ n, label }) => {
            const done = n < pasoActual
            const cur = n === pasoActual
            const dotClass = done ? 'stepper-dot-done' : cur ? 'stepper-dot-cur' : 'stepper-dot-pend'
            const nameClass = done ? 'stepper-name-done' : cur ? 'stepper-name-cur' : 'stepper-name-pend'
            return (
              <div key={n} className="stepper-step">
                <div className={`stepper-dot ${dotClass}`}>{done ? '✓' : n}</div>
                <div className="stepper-label">
                  <div className="stepper-num">Paso {n}</div>
                  <div className={`stepper-name ${nameClass}`}>{label}</div>
                </div>
              </div>
            )
          })}
        </nav>
      </aside>
      <main className="pev-main">
        {children}
      </main>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/pages/NuevaSolicitud.jsx frontend/src/components/pev/WizardShell.jsx
git commit -m "feat(frontend): NuevaSolicitud shows ModalLPDP before wizard; WizardShell to 5 steps"
```

---

## Task 12: Frontend — Paso1Datos con nombres pre-llenados

**Files:**
- Modify: `frontend/src/components/pev/Paso1Datos.jsx`

- [ ] **Step 1: Reemplazar Paso1Datos.jsx**

```jsx
import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

export default function Paso1Datos() {
  const { avanzarPaso1, loading, error, clienteData } = usePEV()
  const [tipoCredito, setTipoCredito] = useState('CUPO_PLAZO')
  const [mockScenario, setMockScenario] = useState('aprobado')

  async function handleSubmit(e) {
    e.preventDefault()
    await avanzarPaso1({ cedula: clienteData.cedula, tipoCredito, mockScenario })
  }

  return (
    <>
      <h1 className="pev-step-title">Datos del Solicitante</h1>
      <p className="pev-step-sub">{clienteData?.nombres || 'Solicitante'}</p>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="mock-badge">
        ⚠️ Escenario mock:&nbsp;
        <select value={mockScenario} onChange={e => setMockScenario(e.target.value)} style={{ background: 'transparent', border: 'none', color: '#92400e', fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>
          <option value="aprobado">Aprobado</option>
          <option value="rechazado">Rechazado</option>
          <option value="error">Error de servicio</option>
        </select>
      </div>

      <div className="pev-section-label">Información del cliente</div>
      <div className="summary-row">
        <span className="sr-label">Cédula</span>
        <span className="sr-val" style={{ fontFamily: 'var(--font-mono)' }}>{clienteData?.cedula}</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">Nombre</span>
        <span className="sr-val">{clienteData?.nombres}</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">Celular</span>
        <span className="sr-val">{clienteData?.celular}</span>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="pev-section-label" style={{ marginTop: 20 }}>Tipo de crédito</div>
        <div className="tipo-grid">
          <div className={`tipo-card${tipoCredito === 'CUPO_PLAZO' ? ' tipo-card-sel' : ''}`} onClick={() => setTipoCredito('CUPO_PLAZO')}>
            <div className="tipo-card-icon">💳</div>
            <div className="tipo-card-name">Cupo con Entrada / Plazo</div>
            <div className="tipo-card-desc">Crédito a cuotas con entrada inicial y plazo fijo</div>
          </div>
          <div className={`tipo-card${tipoCredito === 'LINEA_CREDITO' ? ' tipo-card-sel' : ''}`} onClick={() => setTipoCredito('LINEA_CREDITO')}>
            <div className="tipo-card-icon">🔄</div>
            <div className="tipo-card-name">Línea de Crédito</div>
            <div className="tipo-card-desc">Crédito rotativo con límite disponible renovable</div>
          </div>
        </div>

        <div className="pev-actions">
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? <><span className="spinner" /> Procesando...</> : 'Continuar →'}
          </button>
        </div>
      </form>
    </>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/pev/Paso1Datos.jsx
git commit -m "feat(frontend): Paso1Datos shows pre-filled client data from consent modal"
```

---

## Task 13: Frontend — Paso2Validacion con checks progresivos

**Files:**
- Modify: `frontend/src/components/pev/Paso2Validacion.jsx`

- [ ] **Step 1: Reemplazar Paso2Validacion.jsx completo**

```jsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePEV } from '../../hooks/usePEV'

function formatCurrency(n) {
  return n != null ? `$${Number(n).toLocaleString('es-EC', { minimumFractionDigits: 2 })}` : '—'
}

const CHECK_LABELS = {
  edad:           'Rango de edad (18–78 años)',
  profesion:      'Profesión restringida',
  listaNegra:     'Lista negra interna',
  fallecido:      'Fallecido — Registro Civil',
  udf:            'UDF / Cuota 0 (mora >4 meses)',
  datosRepetidos: 'Datos repetidos',
  listaBlanca:    'Lista blanca preferencial',
  equifax:        'Equifax — score, mora, cartera, demanda',
  recover:        'RECOVER — cartera propia, score, mora',
  listas:         'Listas restrictivas',
}

function buildChecks(data) {
  if (!data) return []
  const rv = data.resultadoValidaciones || {}
  const eq = data.resultadoEquifax
  const rc = data.resultadoRecover
  const ls = data.resultadoListas
  return [
    { key: 'edad',           ok: rv.edad?.ok ?? true,           detalle: rv.edad?.detalle || '' },
    { key: 'profesion',      ok: rv.profesion?.ok ?? true,       detalle: rv.profesion?.detalle || '' },
    { key: 'listaNegra',     ok: rv.listaNegra?.ok ?? true,      detalle: rv.listaNegra?.detalle || '' },
    { key: 'fallecido',      ok: rv.fallecido?.ok ?? true,       detalle: rv.fallecido?.detalle || '' },
    { key: 'udf',            ok: rv.udf?.ok ?? true,             detalle: rv.udf?.detalle || '' },
    { key: 'datosRepetidos', ok: rv.datosRepetidos?.ok ?? true,  detalle: rv.datosRepetidos?.detalle || '' },
    { key: 'listaBlanca',    ok: rv.listaBlanca?.ok ?? true,     detalle: rv.listaBlanca?.detalle || '' },
    { key: 'equifax',        ok: eq?.aprobado ?? false,          detalle: eq ? `Score ${eq.score}` : '' },
    { key: 'recover',        ok: !(rc?.enListaNegra),            detalle: rc?.enListaNegra ? rc.motivo : 'Sin antecedentes' },
    { key: 'listas',         ok: !(ls?.bloqueado),               detalle: ls?.bloqueado ? `${ls.lista}: ${ls.motivo}` : 'No figura en listas' },
  ]
}

export default function Paso2Validacion() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados, reset } = usePEV()
  const navigate = useNavigate()

  const [consultado, setConsultado] = useState(!!resultados[2])
  const [visibles, setVisibles] = useState(resultados[2] ? 10 : 0) // cuántos checks mostrar

  async function handleValidar() {
    const ok = await avanzarPaso(2)
    if (ok) {
      setConsultado(true)
      setVisibles(0)
    }
  }

  const r = resultados[2]
  const checks = buildChecks(r)
  const rechazado = r?.estado === 'RECHAZADA'

  // Mostrar checks progresivamente tras consultar
  useEffect(() => {
    if (!consultado || visibles >= checks.length) return
    const t = setTimeout(() => setVisibles(v => v + 1), 350)
    return () => clearTimeout(t)
  }, [consultado, visibles, checks.length])

  const todosVisibles = visibles >= checks.length

  if (!consultado) {
    return (
      <>
        <h1 className="pev-step-title">Validación del Solicitante</h1>
        <p className="pev-step-sub">Se consultará Equifax, RECOVER y listas restrictivas</p>
        {error && <div className="alert alert-error">{error}</div>}
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <button className="btn btn-primary" onClick={handleValidar} disabled={loading}>
            {loading ? <><span className="spinner" /> Consultando burós...</> : 'Consultar Burós'}
          </button>
        </div>
      </>
    )
  }

  return (
    <>
      <h1 className="pev-step-title">Validación del Solicitante</h1>
      <p className="pev-step-sub">Verificando {checks.length} criterios en tiempo real</p>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="pev-section-label">Validaciones</div>
      {checks.slice(0, visibles).map(c => (
        <div key={c.key} className="vr" style={{ animation: 'fadeIn .3s ease' }}>
          <div className={`vr-dot ${c.ok ? 'vr-dot-ok' : 'vr-dot-fail'}`} />
          <span className="vr-label">{CHECK_LABELS[c.key]}</span>
          <span className="vr-val">{c.detalle}</span>
          <span className={`tag ${c.ok ? 'tag-ok' : 'tag-fail'}`}>{c.ok ? '✓ OK' : '✗ Fallo'}</span>
        </div>
      ))}
      {!todosVisibles && (
        <div style={{ textAlign: 'center', padding: '8px 0' }}><span className="spinner" /></div>
      )}

      {todosVisibles && rechazado && (
        <div className="rejected-card" style={{ marginTop: 16 }}>
          <div className="rc-icon">✗</div>
          <div className="rc-title">Solicitud Rechazada</div>
          <div className="rc-reason">{r?.motivo}</div>
        </div>
      )}

      {todosVisibles && !rechazado && r?.oferta && (
        <>
          <div className="pev-section-label" style={{ marginTop: 20 }}>Oferta de Crédito</div>
          <div className="offer-card">
            <div className="oc-label">Cupo Aprobado</div>
            <div className="oc-tipo">{r.oferta.tipo === 'CUPO_PLAZO' ? '💳 Crédito con Entrada / Plazo' : '🔄 Línea de Crédito Rotativa'}</div>
            <div className="oc-amount">{formatCurrency(r.oferta.cupo)}</div>
            <div className="offer-pills">
              {r.oferta.tipo === 'CUPO_PLAZO' ? (
                <>
                  <span className="offer-pill">Entrada: {formatCurrency(r.oferta.entrada)}</span>
                  <span className="offer-pill">Plazo: {r.oferta.plazo} meses</span>
                </>
              ) : (
                <>
                  <span className="offer-pill">Disponible: {formatCurrency(r.oferta.cupo)}</span>
                  <span className="offer-pill">Renovable automáticamente</span>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {todosVisibles && (
        <div className="pev-actions-between" style={{ marginTop: 16 }}>
          <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
          {rechazado
            ? <button className="btn btn-primary" onClick={() => { reset(); navigate('/pev/nueva') }}>Nueva Solicitud</button>
            : <button className="btn btn-primary" onClick={siguientePaso}>Continuar →</button>
          }
        </div>
      )}
    </>
  )
}
```

- [ ] **Step 2: Añadir clases CSS para tags en index.css**

En `frontend/src/index.css`, añadir si no existen:

```css
.tag-ok   { display:inline-flex; align-items:center; font-size:10.5px; font-weight:600; padding:2px 8px; border-radius:20px; background:var(--green-lt); color:var(--green-dk); }
.tag-fail { display:inline-flex; align-items:center; font-size:10.5px; font-weight:600; padding:2px 8px; border-radius:20px; background:var(--red-lt); color:var(--red-dk); }
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/pev/Paso2Validacion.jsx frontend/src/index.css
git commit -m "feat(frontend): Paso2Validacion with 10 progressive animated checks"
```

---

## Task 14: Frontend — Paso3Enrolamiento con formulario completo

**Files:**
- Modify: `frontend/src/components/pev/Paso3Enrolamiento.jsx`

- [ ] **Step 1: Reemplazar Paso3Enrolamiento.jsx completo**

```jsx
import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

function SectionLabel({ children, style }) {
  return <div className="pev-section-label" style={style}>{children}</div>
}

function UploadBox({ label, done, onUpload }) {
  return (
    <div className="fld">
      <div className="flbl">{label}</div>
      <div className={`upload-box${done ? ' upload-box-ok' : ''}`} onClick={onUpload} style={{ cursor: 'pointer', textAlign: 'center', padding: 14 }}>
        {done
          ? <><div style={{ fontSize: 22 }}>✅</div><div style={{ fontSize: 12, color: 'var(--teal)', fontWeight: 500 }}>Cargado correctamente</div></>
          : <><div style={{ fontSize: 22 }}>📷</div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tomar foto o subir</div></>
        }
      </div>
    </div>
  )
}

export default function Paso3Enrolamiento() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados, clienteData } = usePEV()
  const [capturado, setCapturado] = useState(!!resultados[3])

  // Documentos
  const [cedulaFrontal, setCedulaFrontal] = useState(false)
  const [cedulaReverso, setCedulaReverso] = useState(false)

  // Contacto
  const [celular, setCelular] = useState(clienteData?.celular || '')
  const [correo, setCorreo] = useState(clienteData?.email || '')
  const [direccion, setDireccion] = useState('')
  const [ciudad, setCiudad] = useState('')
  const [sector, setSector] = useState('')

  // Laboral
  const [empresa, setEmpresa] = useState('')
  const [cargo, setCargo] = useState('')
  const [ingreso, setIngreso] = useState('')
  const [tiempoEmpresa, setTiempoEmpresa] = useState('>2años')

  // Referencias
  const [ref1, setRef1] = useState({ nombre: '', parentesco: '', telefono: '' })
  const [ref2, setRef2] = useState({ nombre: '', parentesco: '', telefono: '' })

  const r = resultados[3]

  const puedeContin = capturado ||
    (resultados[3]?.resultadoBiometria?.enrolado &&
      ref1.nombre && ref1.telefono && ref2.nombre && ref2.telefono)

  async function handleCapturar() {
    const ok = await avanzarPaso(3, {
      documentos: { cedulaFrontal, cedulaReverso },
      contacto: { celular, email: correo, direccion, ciudad, sector },
      laboral: { empresa, cargo, ingreso: parseFloat(ingreso) || 0, tiempoEmpresa },
      referencias: [
        { nombre: ref1.nombre, parentesco: ref1.parentesco, telefono: ref1.telefono },
        { nombre: ref2.nombre, parentesco: ref2.parentesco, telefono: ref2.telefono },
      ],
    })
    if (ok) setCapturado(true)
  }

  if (capturado) {
    return (
      <>
        <h1 className="pev-step-title">Enrolamiento Biométrico</h1>
        <p className="pev-step-sub">Datos capturados correctamente</p>
        <div className="bio-frame">
          <div className="bio-scanner">✅</div>
          <div className="bio-status">
            <strong>{r?.resultadoBiometria?.enrolado ? 'Enrolamiento Exitoso' : 'Error en Biometría'}</strong>
            {r?.resultadoBiometria?.enrolado
              ? `Confianza: ${r.resultadoBiometria.confianza}% — Liveness OK`
              : r?.resultadoBiometria?.motivo}
          </div>
        </div>
        {r?.otpEnviado?.enviado && (
          <div className="alert alert-info">
            Verificaciones iniciadas en paralelo.
            {r.otpEnviado?.codigoMock && <> OTP Mock: <strong>{r.otpEnviado.codigoMock}</strong></>}
          </div>
        )}
        <div className="pev-actions">
          <button className="btn btn-primary" onClick={siguientePaso}>Ir a Verificación →</button>
        </div>
      </>
    )
  }

  return (
    <>
      <h1 className="pev-step-title">Enrolamiento Biométrico</h1>
      <p className="pev-step-sub">Captura facial, documentos y datos del solicitante</p>
      {error && <div className="alert alert-error">{error}</div>}

      {/* A — Biometría */}
      <SectionLabel>Captura facial y documentos</SectionLabel>
      <div className="bio-frame" style={{ marginBottom: 14 }}>
        <div className="bio-scanner">🤳</div>
        <div className="bio-status">
          <strong>Listo para captura facial</strong>
          Solicite al cliente mirar directamente a la cámara
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
        <UploadBox label="CÉDULA FRONTAL" done={cedulaFrontal} onUpload={() => setCedulaFrontal(true)} />
        <UploadBox label="CÉDULA REVERSO" done={cedulaReverso} onUpload={() => setCedulaReverso(true)} />
      </div>

      {/* B — Contacto */}
      <SectionLabel>Contacto y domicilio</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label className="form-label">Celular</label>
          <input className="form-input" value={celular} onChange={e => setCelular(e.target.value)} placeholder="+593 9X XXX XXXX" />
        </div>
        <div className="form-group">
          <label className="form-label">Correo electrónico</label>
          <input className="form-input" type="email" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="cliente@correo.com" />
        </div>
      </div>
      <div className="form-group">
        <label className="form-label">Dirección domicilio</label>
        <input className="form-input" value={direccion} onChange={e => setDireccion(e.target.value)} placeholder="Av. Principal N32-185" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label className="form-label">Ciudad</label>
          <input className="form-input" value={ciudad} onChange={e => setCiudad(e.target.value)} placeholder="Quito" />
        </div>
        <div className="form-group">
          <label className="form-label">Sector</label>
          <input className="form-input" value={sector} onChange={e => setSector(e.target.value)} placeholder="La Mariscal" />
        </div>
      </div>

      {/* C — Laboral */}
      <SectionLabel style={{ marginTop: 8 }}>Datos laborales</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label className="form-label">Empresa</label>
          <input className="form-input" value={empresa} onChange={e => setEmpresa(e.target.value)} placeholder="Nombre de empresa" />
        </div>
        <div className="form-group">
          <label className="form-label">Cargo</label>
          <input className="form-input" value={cargo} onChange={e => setCargo(e.target.value)} placeholder="Cargo actual" />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label className="form-label">Ingreso mensual</label>
          <input className="form-input" type="number" value={ingreso} onChange={e => setIngreso(e.target.value)} placeholder="0.00" />
        </div>
        <div className="form-group">
          <label className="form-label">Tiempo en empresa</label>
          <select className="form-input" value={tiempoEmpresa} onChange={e => setTiempoEmpresa(e.target.value)}>
            <option value=">2años">Más de 2 años</option>
            <option value="1-2años">1-2 años</option>
            <option value="6-12meses">6-12 meses</option>
            <option value="<6meses">Menos de 6 meses</option>
          </select>
        </div>
      </div>

      {/* D — Referencias */}
      <SectionLabel style={{ marginTop: 8 }}>Referencias personales <span style={{ fontWeight: 400, fontSize: 11 }}>(2 requeridas)</span></SectionLabel>
      {[{ state: ref1, set: setRef1, n: 1 }, { state: ref2, set: setRef2, n: 2 }].map(({ state, set, n }) => (
        <div key={n} style={{ background: 'var(--bg-2)', borderRadius: 8, padding: 12, marginBottom: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Referencia {n}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Nombre</label>
              <input className="form-input" value={state.nombre} onChange={e => set(s => ({ ...s, nombre: e.target.value }))} placeholder="Nombre completo" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Parentesco</label>
              <input className="form-input" value={state.parentesco} onChange={e => set(s => ({ ...s, parentesco: e.target.value }))} placeholder="Hermano/a, Amigo/a..." />
            </div>
          </div>
          <div className="form-group" style={{ marginTop: 10, marginBottom: 0 }}>
            <label className="form-label">Teléfono</label>
            <input className="form-input" value={state.telefono} onChange={e => set(s => ({ ...s, telefono: e.target.value }))} placeholder="+593 9X XXX XXXX" />
          </div>
        </div>
      ))}

      <div className="pev-actions-between" style={{ marginTop: 16 }}>
        <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
        <button className="btn btn-primary" onClick={handleCapturar} disabled={loading || !ref1.nombre || !ref1.telefono || !ref2.nombre || !ref2.telefono}>
          {loading ? <><span className="spinner" /> Capturando...</> : 'Capturar y Continuar →'}
        </button>
      </div>
    </>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/pev/Paso3Enrolamiento.jsx
git commit -m "feat(frontend): Paso3Enrolamiento full form (biometrics, docs, contact, employment, references)"
```

---

## Task 15: Frontend — Paso4Verificacion con dashboard de verificaciones paralelas

**Files:**
- Modify: `frontend/src/components/pev/Paso4Verificacion.jsx`

- [ ] **Step 1: Reemplazar Paso4Verificacion.jsx completo**

```jsx
import { useEffect, useRef, useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

function OTPInput({ value, onChange }) {
  const refs = useRef([])
  function handleKeyDown(i, e) {
    if (e.key === 'Backspace') {
      e.preventDefault()
      onChange(value.slice(0, i) + value.slice(i + 1))
      if (i > 0) refs.current[i - 1]?.focus()
    } else if (/^\d$/.test(e.key)) {
      e.preventDefault()
      const nv = (value.slice(0, i) + e.key + value.slice(i + 1)).slice(0, 6)
      onChange(nv)
      if (i < 5) refs.current[i + 1]?.focus()
    }
  }
  return (
    <div className="otp-boxes">
      {[0,1,2,3,4,5].map(i => (
        <input key={i} ref={el => refs.current[i] = el} type="text" inputMode="numeric" maxLength={1}
          value={value[i] || ''} onChange={() => {}} onKeyDown={e => handleKeyDown(i, e)}
          onClick={() => refs.current[i]?.select()}
          className={`otp-box${value[i] ? ' otp-box-filled' : i === value.length ? ' otp-box-active' : ''}`} />
      ))}
    </div>
  )
}

const VERIF_LABELS = {
  OTP_TITULAR: 'OTP al titular',
  TEL_REF1: 'Verificación ref. 1',
  TEL_REF2: 'Verificación ref. 2',
  DOMICILIO: 'Verificación domicilio',
  LABORAL: 'Verificación laboral',
}

export default function Paso4Verificacion() {
  const { avanzarPaso, siguientePaso, loading, error, resultados } = usePEV()
  const [codigo, setCodigo] = useState('')
  const [verificado, setVerificado] = useState(!!resultados[4])
  const [visiblesVerif, setVisiblesVerif] = useState(0)

  const r = resultados[4]
  const r2 = resultados[2]
  const tier = r2?.verificacionTier || 'T1'
  const verificaciones = r?.verificaciones || r2?.verificacionesDisparadas || []
  const necesitaOTP = tier !== 'T1'

  // Mostrar verificaciones progresivamente al entrar al paso
  useEffect(() => {
    if (verificado || verificaciones.length === 0) return
    if (visiblesVerif >= verificaciones.length) return
    const t = setTimeout(() => setVisiblesVerif(v => v + 1), 600)
    return () => clearTimeout(t)
  }, [visiblesVerif, verificaciones.length, verificado])

  async function handleVerificar(e) {
    e.preventDefault()
    const ok = await avanzarPaso(4, necesitaOTP ? { codigo } : {})
    if (ok) setVerificado(true)
  }

  if (verificado) {
    return (
      <>
        <h1 className="pev-step-title">Verificación OTP y Firma</h1>
        <p className="pev-step-sub">Verificaciones completadas</p>
        <div className="pev-section-label">Estado de verificaciones</div>
        {(r?.verificaciones || []).map((v, i) => (
          <div key={i} className="firma-card">
            <div className="firma-icon">✅</div>
            <div>
              <div className="firma-label">{VERIF_LABELS[v.tipo] || v.tipo}</div>
              <div className="firma-sub">Completada</div>
            </div>
            <span className="badge-ok">OK</span>
          </div>
        ))}
        {tier === 'T1' && (
          <div className="alert alert-info">Sin verificaciones adicionales requeridas para este perfil (Tier T1).</div>
        )}
        <div className="pev-actions">
          <button className="btn btn-primary" onClick={siguientePaso}>Ver Resultado →</button>
        </div>
      </>
    )
  }

  return (
    <>
      <h1 className="pev-step-title">Verificación</h1>
      <p className="pev-step-sub">Tier de verificación: <strong>{tier}</strong> — verificaciones iniciadas en paralelo desde Paso 2</p>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="pev-section-label">Estado de verificaciones</div>

      {tier === 'T1' && (
        <div className="alert alert-info">Sin verificaciones adicionales requeridas para este perfil.</div>
      )}

      {verificaciones.slice(0, visiblesVerif).map((v, i) => (
        <div key={i} className="firma-card" style={{ animation: 'fadeIn .3s ease' }}>
          <div className="firma-icon">{v.estado === 'COMPLETADA' ? '✅' : '🟡'}</div>
          <div>
            <div className="firma-label">{VERIF_LABELS[v.tipo] || v.tipo}</div>
            <div className="firma-sub">{v.estado === 'COMPLETADA' ? 'Completada' : v.estado === 'EN_PROCESO' ? 'En proceso...' : 'Enviado'}</div>
          </div>
          <span className={v.estado === 'COMPLETADA' ? 'badge-ok' : 'badge-pending'}>{v.estado === 'COMPLETADA' ? 'OK' : '...'}</span>
        </div>
      ))}

      {visiblesVerif < verificaciones.length && (
        <div style={{ textAlign: 'center', padding: '8px 0' }}><span className="spinner" /></div>
      )}

      {visiblesVerif >= verificaciones.length && necesitaOTP && (
        <form onSubmit={handleVerificar} style={{ marginTop: 16 }}>
          <div className="pev-section-label">Código OTP del titular</div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8, textAlign: 'center' }}>
            Código enviado al celular del cliente. En modo mock: <strong>123456</strong>.
          </p>
          <OTPInput value={codigo} onChange={setCodigo} />
          <div className="pev-actions">
            <button className="btn btn-primary" type="submit" disabled={loading || codigo.length < 6}>
              {loading ? <><span className="spinner" /> Verificando...</> : 'Verificar OTP →'}
            </button>
          </div>
        </form>
      )}

      {visiblesVerif >= verificaciones.length && !necesitaOTP && (
        <form onSubmit={handleVerificar} style={{ marginTop: 16 }}>
          <div className="pev-actions">
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? <><span className="spinner" /> Procesando...</> : 'Continuar →'}
            </button>
          </div>
        </form>
      )}
    </>
  )
}
```

- [ ] **Step 2: Añadir badge-pending a index.css**

```css
.badge-pending { display:inline-flex; align-items:center; font-size:10px; font-weight:600; padding:2px 8px; border-radius:20px; background:var(--yellow-lt); color:var(--yellow-dk); }
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/pev/Paso4Verificacion.jsx frontend/src/index.css
git commit -m "feat(frontend): Paso4Verificacion with animated parallel verification dashboard + T1 no-OTP flow"
```

---

## Task 16: Frontend — Paso5Resultado (pre-aprobado) y limpieza

**Files:**
- Create: `frontend/src/components/pev/Paso5Resultado.jsx`
- Delete: `frontend/src/components/pev/Paso5Documentos.jsx`
- Delete: `frontend/src/components/pev/Paso6Resultado.jsx`

- [ ] **Step 1: Crear Paso5Resultado.jsx**

```jsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePEV } from '../../hooks/usePEV'

function formatCurrency(n) {
  return n != null ? `$${Number(n).toLocaleString('es-EC', { minimumFractionDigits: 2 })}` : '—'
}

const PROXIMOS = [
  { n: 1, color: 'var(--yellow)', title: 'Firma de contrato digital', sub: 'Correo o firma presencial' },
  { n: 2, color: 'var(--teal)', title: 'Entrega de documentos', sub: 'Pagaré y tabla de amortización' },
  { n: 3, color: 'var(--dark)', title: 'Activación en sistema de cartera', sub: 'Transferencia o presencial' },
]

export default function Paso5Resultado() {
  const { avanzarPaso, resultados, solicitudId, reset, error } = usePEV()
  const [procesado, setProcesado] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!procesado) {
      avanzarPaso(5).then(ok => { if (ok) setProcesado(true) })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const r = resultados[5]
  const r2 = resultados[2]

  if (!procesado) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        {error ? (
          <>
            <p style={{ color: 'var(--danger)', marginBottom: 16 }}>{error}</p>
            <button className="btn btn-primary" onClick={() => avanzarPaso(5).then(ok => { if (ok) setProcesado(true) })}>
              Reintentar
            </button>
          </>
        ) : (
          <>
            <span className="spinner" style={{ width: 40, height: 40, borderWidth: 3, borderColor: 'rgba(232,68,10,.3)', borderTopColor: 'var(--orange)' }} />
            <p style={{ marginTop: 16, color: 'var(--text-muted)' }}>Generando resultado...</p>
          </>
        )}
      </div>
    )
  }

  const oferta = r?.oferta
  const esCupoPlazo = oferta?.tipo === 'CUPO_PLAZO'

  return (
    <>
      <div className="result-hero">
        <div className="rh-badge">✓ Crédito Pre-Aprobado</div>
        <div className="rh-name">{r?.cliente?.nombres} {r?.cliente?.apellidos} · CI {r?.cliente?.cedula}</div>
        <div className="rh-amount">{formatCurrency(oferta?.cupo)}</div>
        <div className="rh-sub">Matriz {r?.matriz} · {r?.codigoOperacion}</div>
        <div className="rh-chips">
          {esCupoPlazo && (
            <>
              <div className="rh-chip"><strong>{oferta?.plazo} meses</strong><span>Plazo</span></div>
              <div className="rh-chip"><strong>{formatCurrency(oferta?.entrada)}</strong><span>Entrada</span></div>
            </>
          )}
          {!esCupoPlazo && (
            <div className="rh-chip"><strong>Línea renovable</strong><span>Tipo</span></div>
          )}
        </div>
      </div>

      <div className="pev-section-label">Scores y validaciones</div>
      <div className="summary-row">
        <span className="sr-label">Equifax</span>
        <span className="sr-val" style={{ color: 'var(--green-dk)', fontWeight: 600 }}>{r2?.resultadoEquifax?.score} pts</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">RECOVER</span>
        <span className="sr-val" style={{ color: 'var(--green-dk)', fontWeight: 600 }}>Aprobado</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">Biometría</span>
        <span className="sr-val" style={{ color: 'var(--green-dk)', fontWeight: 600 }}>{resultados[3]?.resultadoBiometria?.confianza}%</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">OTP</span>
        <span className="sr-val" style={{ color: 'var(--green-dk)', fontWeight: 600 }}>Confirmado</span>
      </div>

      <div className="pev-section-label" style={{ marginTop: 20 }}>Próximos pasos</div>
      {PROXIMOS.map(p => (
        <div key={p.n} className="nstep" style={{ marginBottom: 8 }}>
          <div className="nstep-n" style={{ background: p.color }}>{p.n}</div>
          <div className="nstep-i">
            <div className="nstep-t">{p.title}</div>
            <div className="nstep-s">{p.sub}</div>
          </div>
          <span className="tag-gray">Pendiente</span>
        </div>
      ))}

      <div className="pev-actions" style={{ marginTop: 24 }}>
        <button className="btn btn-secondary" onClick={() => { reset(); navigate('/pev') }}>Ver Panel</button>
        <button className="btn btn-primary" onClick={() => { reset(); navigate('/pev/nueva') }}>Nueva Solicitud</button>
      </div>
    </>
  )
}
```

- [ ] **Step 2: Eliminar archivos obsoletos**

```bash
rm frontend/src/components/pev/Paso5Documentos.jsx
rm frontend/src/components/pev/Paso6Resultado.jsx
```

- [ ] **Step 3: Añadir estilos resultado a index.css**

En `frontend/src/index.css`, añadir si no existen:

```css
/* ── Result Hero ── */
.result-hero { background: linear-gradient(135deg,var(--dark),#1F2937 60%,#162032); border-radius: 16px; padding: 24px 20px; color: #fff; text-align: center; margin-bottom: 16px; position: relative; overflow: hidden; }
.rh-badge { display:inline-flex; align-items:center; gap:5px; background:rgba(16,185,129,.2); border:1px solid rgba(16,185,129,.3); color:#6EE7B7; border-radius:20px; padding:4px 11px; font-size:10.5px; font-weight:600; letter-spacing:.5px; text-transform:uppercase; margin-bottom:11px; }
.rh-name { font-size:11.5px; color:rgba(255,255,255,.5); margin-bottom:7px; }
.rh-amount { font-size:38px; font-weight:700; letter-spacing:-1.5px; line-height:1; margin-bottom:4px; }
.rh-sub { font-size:11px; color:rgba(255,255,255,.45); margin-bottom:12px; }
.rh-chips { display:flex; justify-content:center; gap:6px; flex-wrap:wrap; }
.rh-chip { background:rgba(255,255,255,.07); border:1px solid rgba(255,255,255,.12); border-radius:7px; padding:5px 10px; font-size:11px; text-align:center; }
.rh-chip strong { font-weight:700; color:#fff; display:block; }
.rh-chip span { color:rgba(255,255,255,.45); font-size:9.5px; display:block; margin-top:1px; }
/* next steps */
.nstep { display:flex; align-items:center; gap:11px; padding:10px 12px; background:var(--bg-2); border-radius:10px; }
.nstep-n { width:24px; height:24px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:700; color:#fff; flex-shrink:0; }
.nstep-i { flex:1; min-width:0; }
.nstep-t { font-size:12.5px; font-weight:500; }
.nstep-s { font-size:10.5px; color:var(--text-muted); }
.tag-gray { display:inline-flex; align-items:center; font-size:10.5px; font-weight:600; padding:2px 8px; border-radius:20px; background:var(--bg-2); color:var(--text-muted); border:1px solid var(--border); }
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/pev/Paso5Resultado.jsx frontend/src/index.css
git rm frontend/src/components/pev/Paso5Documentos.jsx frontend/src/components/pev/Paso6Resultado.jsx
git commit -m "feat(frontend): Paso5Resultado pre-aprobado hero; remove Paso5Documentos and Paso6Resultado"
```

---

## Verificación final

- [ ] **Levantar frontend y verificar flujo completo**

```bash
# En terminal separada
cd frontend && npm run dev
```

Flujo a verificar:
1. Ir a `/pev/nueva` → aparece ModalLPDP
2. Ingresar cédula de 10 dígitos → clic Consultar → avanza a fase contacto
3. Ingresar celular + email → Enviar consentimiento → spinner → auto-acepta en ~2s
4. Wizard inicia en Paso 1 con nombre pre-llenado
5. Seleccionar tipo de crédito → Continuar
6. Paso 2: clic "Consultar Burós" → checks aparecen uno a uno → oferta visible
7. Paso 3: llenar referencias → Capturar y Continuar
8. Paso 4: verificaciones aparecen animadas → ingresar OTP 123456 → Verificar
9. Paso 5: spinner → hero pre-aprobado con cupo, código de operación, próximos pasos

- [ ] **Correr tests backend finales**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=pev 2>&1 | tail -20
```

Esperado: todos los tests pasan.

- [ ] **Commit final de verificación**

```bash
git add -A
git commit -m "chore: verify PEV wizard redesign complete (5 steps, LPDP consent, progressive checks)"
```
