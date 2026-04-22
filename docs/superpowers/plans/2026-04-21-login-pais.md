# Login con Selector de País — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que el usuario seleccione su país (EC/CL) en el login; el país viaja como header `X-Country` en cada request y el backend valida con las reglas del país correcto.

**Architecture:** Un middleware `resolveCountry` en el backend lee el header `X-Country` y adjunta `req.countryConfig` a cada request. Los adaptadores y controllers usan `req.countryConfig` en lugar del singleton. El frontend guarda el país en `localStorage`, lo inyecta via `fetchApi()` en cada llamada, y el `CountryContext` expone `setCountry()` para actualizarlo. El login muestra un selector de país con diseño Sigma+ rediseñado.

**Tech Stack:** Node 20 + Express 4 (backend), React 18 + Vite 5 (frontend). Tests: Jest + Supertest.

---

## File Map

**Backend — crear:**
- `backend/src/middleware/resolveCountry.js` — lee `X-Country` header, adjunta `req.countryConfig`

**Backend — modificar:**
- `backend/src/app.js` — montar `resolveCountry` en `/api` + añadir `allowedHeaders` a CORS
- `backend/src/routes/config.js` — usar `req.countryConfig` en lugar de singleton
- `backend/src/adapters/cedula.js` — `consultarCedula(id, scenario, countryConfig)` — 3er parámetro
- `backend/src/controllers/consentController.js` — pasar `req.countryConfig` a cedula adapter; usar `req.countryConfig.consentimiento`
- `backend/src/__tests__/config.test.js` — añadir test para `X-Country: CL`

**Frontend — crear:**
- `frontend/src/api/utils.js` — `fetchApi()` que inyecta `X-Country` desde localStorage

**Frontend — modificar:**
- `frontend/src/api/auth.js` — usar `fetchApi`
- `frontend/src/api/config.js` — usar `fetchApi`
- `frontend/src/api/pev.js` — reemplazar `apiFetch` local con `fetchApi` de utils
- `frontend/src/context/CountryContext.jsx` — `setCountry()`, init desde localStorage
- `frontend/src/pages/Login.jsx` — rediseño completo con selector de país

---

## Task 1: Backend — resolveCountry middleware + CORS + config route

**Files:**
- Create: `backend/src/middleware/resolveCountry.js`
- Modify: `backend/src/app.js`
- Modify: `backend/src/routes/config.js`
- Modify: `backend/src/__tests__/config.test.js`

- [ ] **Step 1: Crear `backend/src/middleware/resolveCountry.js`**

```js
// backend/src/middleware/resolveCountry.js
const COUNTRIES = require('../config/countries')
const defaultConfig = require('../config/countryConfig')

function resolveCountry(req, _res, next) {
  const code = (req.headers['x-country'] || '').toUpperCase()
  req.countryConfig = COUNTRIES[code] || defaultConfig
  next()
}

module.exports = resolveCountry
```

- [ ] **Step 2: Añadir test para X-Country header en `backend/src/__tests__/config.test.js`**

Añadir un tercer `it` al describe existente:

```js
  it('retorna config de CL cuando se envía X-Country: CL', async () => {
    const res = await request(app)
      .get('/api/config')
      .set('X-Country', 'CL')

    expect(res.status).toBe(200)
    expect(res.body.data.pais).toBe('CL')
    expect(res.body.data.idDocumento.labelCorto).toBe('RUT')
    expect(res.body.data.telefono.prefijo).toBe('+56')
    expect(res.body.data.moneda.codigo).toBe('CLP')
  })
```

- [ ] **Step 3: Correr el test para verificar que falla**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=config 2>&1 | tail -15
```

Esperado: el nuevo test FAIL — la ruta aún usa el singleton, no el header.

- [ ] **Step 4: Actualizar `backend/src/routes/config.js` para usar `req.countryConfig`**

```js
// backend/src/routes/config.js
const { Router } = require('express')
const { ok } = require('../middleware/respond')

const router = Router()

router.get('/', (req, res) => {
  const { code, nombre, idDocumento, telefono, moneda, consentimiento } = req.countryConfig
  return ok(res, {
    pais: code,
    nombre,
    idDocumento,
    telefono,
    moneda,
    consentimiento: {
      ley: consentimiento.ley,
      nombreLey: consentimiento.nombreLey,
    },
  })
})

module.exports = router
```

- [ ] **Step 5: Actualizar `backend/src/app.js` — montar middleware y añadir allowedHeaders a CORS**

```js
require('dotenv').config()
const express = require('express')
const cookieParser = require('cookie-parser')
const cors = require('cors')
const helmet = require('helmet')

const errorHandler = require('./middleware/errorHandler')
const resolveCountry = require('./middleware/resolveCountry')
const authRouter = require('./routes/auth')
const pevRouter = require('./routes/pev')
const configRouter = require('./routes/config')

const app = express()

app.use(helmet({ contentSecurityPolicy: false }))
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
  allowedHeaders: ['Content-Type', 'X-Country'],
}))
app.use(express.json())
app.use(cookieParser())

app.use('/api', resolveCountry)

app.use('/api/auth', authRouter)
app.use('/api/pev', pevRouter)
app.use('/api/config', configRouter)

app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok' }, error: null })
})

app.use(errorHandler)

module.exports = app
```

- [ ] **Step 6: Correr los tests para verificar que pasan**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test -- --testPathPattern=config 2>&1 | tail -15
```

Esperado:
```
Tests: 3 passed, 3 total
```

- [ ] **Step 7: Commit**

```bash
git add backend/src/middleware/resolveCountry.js backend/src/app.js backend/src/routes/config.js backend/src/__tests__/config.test.js
git commit -m "feat(backend): resolveCountry middleware — X-Country header drives req.countryConfig"
```

---

## Task 2: Backend — cedula adapter + consentController usan req.countryConfig

**Files:**
- Modify: `backend/src/adapters/cedula.js`
- Modify: `backend/src/controllers/consentController.js`

- [ ] **Step 1: Reemplazar `backend/src/adapters/cedula.js`**

El tercer parámetro `countryConfig` reemplaza el singleton. Los scenarios se calculan dentro de la función para usar el config correcto.

```js
// backend/src/adapters/cedula.js

async function consultarCedula(idDocumento, scenario = 'aprobado', countryConfig) {
  const label = countryConfig.idDocumento.labelCorto

  if (scenario === 'error') throw new Error(`Servicio ${label} no disponible`)

  const regex = new RegExp(countryConfig.idDocumento.regex)
  if (!regex.test(idDocumento)) {
    return { valida: false, motivo: `Formato de ${label} inválido` }
  }

  const SCENARIOS = {
    aprobado:       { valida: true,  nombres: 'JUAN PABLO', apellidos: 'PEREZ GARCIA', tipoDoc: label.toLowerCase() },
    rechazado:      { valida: true,  nombres: 'MARIA JOSE', apellidos: 'TORRES LUNA',  tipoDoc: label.toLowerCase() },
    cedula_invalida:{ valida: false, motivo: `${label} no registrada en base civil` },
  }

  return SCENARIOS[scenario] ?? SCENARIOS['aprobado']
}

module.exports = { consultarCedula }
```

- [ ] **Step 2: Reemplazar `backend/src/controllers/consentController.js`**

Eliminar el import del singleton; usar `req.countryConfig` directamente. Pasar el tercer argumento a `consultarCedula`.

```js
// backend/src/controllers/consentController.js
const prisma = require('../lib/prisma')
const { consultarCedula } = require('../adapters/cedula')
const { enviarSMS } = require('../adapters/sms')
const { enviarEmail } = require('../adapters/email')
const { ok, fail } = require('../middleware/respond')

const consentTimestamps = new Map()

async function enviarConsentLPDP(req, res) {
  try {
    const { cedula, celular, email, mockScenario = 'aprobado' } = req.body
    if (!cedula || !celular || !email) {
      return fail(res, 400, 'MISSING_FIELDS', 'cedula, celular y email son requeridos')
    }

    let resultadoCedula
    try {
      resultadoCedula = await consultarCedula(cedula, mockScenario, req.countryConfig)
    } catch (e) {
      return fail(res, 502, 'ADAPTER_ERROR', `Error servicio cédula: ${e.message}`)
    }

    if (!resultadoCedula.valida) {
      return fail(res, 422, 'CEDULA_INVALIDA', resultadoCedula.motivo)
    }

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

    const msg = req.countryConfig.consentimiento.texto
    await Promise.all([
      enviarSMS(celular, msg),
      enviarEmail(email, `Consentimiento ${req.countryConfig.consentimiento.ley} — Sigma+`, msg),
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

- [ ] **Step 3: Correr todos los tests**

```bash
MSYS_NO_PATHCONV=1 docker compose exec backend npm test 2>&1 | tail -15
```

Esperado:
```
Test Suites: X passed
Tests:       XX passed
```

Si algún test falla porque pasa una cédula de 7 dígitos (antiguo formato de test), actualizar el fixture de test para que use 10 dígitos (`'0000000001'`).

- [ ] **Step 4: Commit**

```bash
git add backend/src/adapters/cedula.js backend/src/controllers/consentController.js
git commit -m "feat(backend): cedula adapter and consentController use req.countryConfig per request"
```

---

## Task 3: Frontend — fetchApi utility + actualizar todos los archivos api

**Files:**
- Create: `frontend/src/api/utils.js`
- Modify: `frontend/src/api/auth.js`
- Modify: `frontend/src/api/config.js`
- Modify: `frontend/src/api/pev.js`

- [ ] **Step 1: Crear `frontend/src/api/utils.js`**

```js
// frontend/src/api/utils.js
export function fetchApi(url, options = {}) {
  const country = localStorage.getItem('sigma_country') || 'EC'
  const { headers = {}, ...rest } = options
  return fetch(url, {
    credentials: 'include',
    ...rest,
    headers: {
      'X-Country': country,
      ...headers,
    },
  })
}
```

- [ ] **Step 2: Reemplazar `frontend/src/api/auth.js`**

```js
// frontend/src/api/auth.js
import { fetchApi } from './utils'

const BASE = '/api/auth'

export async function login(email, password) {
  const res = await fetchApi(`${BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  return res.json()
}

export async function me() {
  const res = await fetchApi(`${BASE}/me`)
  return res.json()
}

export async function logout() {
  const res = await fetchApi(`${BASE}/logout`, { method: 'POST' })
  return res.json()
}
```

- [ ] **Step 3: Reemplazar `frontend/src/api/config.js`**

```js
// frontend/src/api/config.js
import { fetchApi } from './utils'

export async function getConfig() {
  const res = await fetchApi('/api/config')
  return res.json()
}
```

- [ ] **Step 4: Reemplazar `frontend/src/api/pev.js`**

Eliminar el `apiFetch` local y reemplazarlo con `fetchApi` de utils:

```js
// frontend/src/api/pev.js
import { fetchApi } from './utils'

const BASE = '/api/pev'

export const crearSolicitud = (datos) =>
  fetchApi(`${BASE}/solicitudes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  }).then(r => r.json())

export const avanzarPaso = (solicitudId, paso, datos = {}) =>
  fetchApi(`${BASE}/solicitudes/${solicitudId}/paso/${paso}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  }).then(r => r.json())

export const listarSolicitudes = (params = {}) =>
  fetchApi(`${BASE}/solicitudes?${new URLSearchParams(params)}`).then(r => r.json())

export const obtenerSolicitud = (id) =>
  fetchApi(`${BASE}/solicitudes/${id}`).then(r => r.json())

export const listarMatrices = () =>
  fetchApi(`${BASE}/matrices`).then(r => r.json())

export const actualizarMatriz = (id, datos) =>
  fetchApi(`${BASE}/matrices/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  }).then(r => r.json())

export const listarListas = () =>
  fetchApi(`${BASE}/listas`).then(r => r.json())

export const agregarListaNegra = (datos) =>
  fetchApi(`${BASE}/listas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  }).then(r => r.json())

export const eliminarListaNegra = (id) =>
  fetchApi(`${BASE}/listas/${id}`, { method: 'DELETE' }).then(r => r.json())

export const consentLPDP = (datos) =>
  fetchApi(`${BASE}/consent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  }).then(r => r.json())

export const pollConsent = (cedula) =>
  fetchApi(`${BASE}/consent/${cedula}`).then(r => r.json())
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/api/utils.js frontend/src/api/auth.js frontend/src/api/config.js frontend/src/api/pev.js
git commit -m "feat(frontend): fetchApi utility injects X-Country header on every API call"
```

---

## Task 4: Frontend — CountryContext con setCountry + localStorage

**Files:**
- Modify: `frontend/src/context/CountryContext.jsx`

- [ ] **Step 1: Reemplazar `frontend/src/context/CountryContext.jsx`**

El contexto ahora incluye `setCountry(code)` y se inicializa con el país guardado en localStorage.

```jsx
// frontend/src/context/CountryContext.jsx
import { createContext, useEffect, useState } from 'react'
import { getConfig } from '../api/config'

export const CountryContext = createContext(null)

const EC_DEFAULT = {
  pais: 'EC',
  nombre: 'Ecuador',
  idDocumento: {
    label: 'Cédula de identidad',
    labelCorto: 'Cédula',
    placeholder: '0000000000',
    hint: '10 dígitos — cédula de identidad ecuatoriana',
    longitud: 10,
    regex: '^\\d{10}$',
  },
  telefono: { prefijo: '+593', placeholder: '+593 9X XXX XXXX' },
  moneda: { codigo: 'USD', decimales: 2, locale: 'es-EC' },
  consentimiento: { ley: 'LPDP', nombreLey: 'Ley Orgánica de Protección de Datos Personales' },
}

const CL_DEFAULT = {
  pais: 'CL',
  nombre: 'Chile',
  idDocumento: {
    label: 'RUT',
    labelCorto: 'RUT',
    placeholder: '12345678-9',
    hint: 'Ej: 12345678-9 — RUT chileno',
    longitud: null,
    regex: '^\\d{7,8}-[\\dkK]$',
  },
  telefono: { prefijo: '+56', placeholder: '+56 9 XXXX XXXX' },
  moneda: { codigo: 'CLP', decimales: 0, locale: 'es-CL' },
  consentimiento: { ley: 'Ley 19.628', nombreLey: 'Ley sobre Protección de la Vida Privada' },
}

const DEFAULTS = { EC: EC_DEFAULT, CL: CL_DEFAULT }

function getInitialConfig() {
  const stored = localStorage.getItem('sigma_country') || 'EC'
  return DEFAULTS[stored] || EC_DEFAULT
}

export function CountryProvider({ children }) {
  const [config, setConfig] = useState(getInitialConfig)

  function setCountry(code) {
    localStorage.setItem('sigma_country', code)
    getConfig()
      .then(res => { if (res.success) setConfig(res.data) })
      .catch(() => { setConfig(DEFAULTS[code] || EC_DEFAULT) })
  }

  useEffect(() => {
    getConfig()
      .then(res => { if (res.success) setConfig(res.data) })
      .catch(() => {})
  }, [])

  return (
    <CountryContext.Provider value={{ ...config, setCountry }}>
      {children}
    </CountryContext.Provider>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/context/CountryContext.jsx
git commit -m "feat(frontend): CountryContext exposes setCountry(), initialises from localStorage"
```

---

## Task 5: Frontend — Rediseño de Login con selector de país

**Files:**
- Modify: `frontend/src/pages/Login.jsx`

- [ ] **Step 1: Reemplazar `frontend/src/pages/Login.jsx`**

```jsx
// frontend/src/pages/Login.jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { login } from '../api/auth'
import { useAuth } from '../hooks/useAuth'
import { useCountry } from '../hooks/useCountry'

const PAISES = [
  { code: 'EC', nombre: 'Ecuador', bandera: '🇪🇨' },
  { code: 'CL', nombre: 'Chile',   bandera: '🇨🇱' },
]

export default function Login() {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState(null)
  const [loading, setLoading]   = useState(false)
  const [pais, setPais]         = useState(
    localStorage.getItem('sigma_country') || 'EC'
  )

  const { setUser }    = useAuth()
  const { setCountry } = useCountry()
  const navigate       = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true); setError(null)
    setCountry(pais)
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
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh',
      background: '#0a0e1a',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Glow background */}
      <div style={{
        position: 'absolute', top: '30%', left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 600, height: 600, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(232,68,10,.12) 0%, rgba(60,182,182,.07) 50%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      <div style={{
        position: 'relative', zIndex: 1,
        width: 400,
        background: 'rgba(255,255,255,.04)',
        border: '1px solid rgba(255,255,255,.08)',
        borderRadius: 16,
        padding: '36px 32px',
        backdropFilter: 'blur(12px)',
      }}>

        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div style={{
            position: 'relative',
            width: 48, height: 48,
            background: 'linear-gradient(135deg, #e8440a, #b83308)',
            borderRadius: 12,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 26, color: '#fff', fontWeight: 700,
            boxShadow: '0 3px 14px rgba(232,68,10,.45)',
            flexShrink: 0,
          }}>
            Σ
            <span style={{
              position: 'absolute', top: -4, right: -4,
              background: '#3cb6b6', color: '#fff',
              fontSize: 11, fontWeight: 700,
              borderRadius: '50%', width: 16, height: 16,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 1px 4px rgba(60,182,182,.5)',
            }}>+</span>
          </div>
          <div>
            <div style={{ color: '#fff', fontWeight: 800, fontSize: 18, letterSpacing: 1 }}>SIGMA+</div>
            <div style={{ color: 'rgba(255,255,255,.45)', fontSize: 11 }}>Sistema de Gestión de Crédito</div>
          </div>
        </div>

        {/* Selector de país */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ color: 'rgba(255,255,255,.5)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: .5, marginBottom: 8 }}>País</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {PAISES.map(p => (
              <button
                key={p.code}
                type="button"
                onClick={() => setPais(p.code)}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: pais === p.code
                    ? '1.5px solid #3cb6b6'
                    : '1.5px solid rgba(255,255,255,.1)',
                  background: pais === p.code
                    ? 'rgba(60,182,182,.12)'
                    : 'rgba(255,255,255,.03)',
                  color: pais === p.code ? '#3cb6b6' : 'rgba(255,255,255,.55)',
                  fontWeight: 600, fontSize: 13,
                  cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  transition: 'all .15s',
                }}
              >
                <span style={{ fontSize: 18 }}>{p.bandera}</span>
                {p.nombre}
              </button>
            ))}
          </div>
        </div>

        {/* Form */}
        {error && (
          <div style={{
            background: 'rgba(239,68,68,.12)',
            border: '1px solid rgba(239,68,68,.3)',
            borderRadius: 8, padding: '10px 12px',
            color: '#fca5a5', fontSize: 13,
            marginBottom: 16,
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', color: 'rgba(255,255,255,.5)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: .5, marginBottom: 6 }}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required autoFocus
              placeholder="usuario@empresa.com"
              style={{
                width: '100%', boxSizing: 'border-box',
                background: 'rgba(255,255,255,.06)',
                border: '1px solid rgba(255,255,255,.12)',
                borderRadius: 8, padding: '10px 12px',
                color: '#fff', fontSize: 14,
                outline: 'none',
              }}
              onFocus={e => e.target.style.borderColor = '#3cb6b6'}
              onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,.12)'}
            />
          </div>

          <div style={{ marginBottom: 24 }}>
            <label style={{ display: 'block', color: 'rgba(255,255,255,.5)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: .5, marginBottom: 6 }}>
              Contraseña
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              style={{
                width: '100%', boxSizing: 'border-box',
                background: 'rgba(255,255,255,.06)',
                border: '1px solid rgba(255,255,255,.12)',
                borderRadius: 8, padding: '10px 12px',
                color: '#fff', fontSize: 14,
                outline: 'none',
              }}
              onFocus={e => e.target.style.borderColor = '#3cb6b6'}
              onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,.12)'}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              padding: '11px',
              borderRadius: 8,
              border: 'none',
              background: loading
                ? 'rgba(255,255,255,.1)'
                : 'linear-gradient(135deg, #3cb6b6, #e8440a)',
              color: '#fff',
              fontWeight: 700, fontSize: 15,
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              boxShadow: loading ? 'none' : '0 2px 12px rgba(232,68,10,.3)',
              transition: 'opacity .15s',
            }}
          >
            {loading ? <><span className="spinner" style={{ borderTopColor: '#fff' }} /> Ingresando...</> : 'Ingresar →'}
          </button>
        </form>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/pages/Login.jsx
git commit -m "feat(frontend): Login redesign with Sigma+ branding and country selector"
```

---

## Verificación final

- [ ] **Probar login EC:** abrir `http://localhost:5173`, seleccionar 🇪🇨 Ecuador, ingresar credenciales. El modal PEV debe mostrar "Cédula", hint "10 dígitos", prefijo "+593".
- [ ] **Probar login CL:** volver al login, seleccionar 🇨🇱 Chile, ingresar credenciales. El modal PEV debe mostrar "RUT", hint "Ej: 12345678-9", prefijo "+56".
- [ ] **Verificar backend:** en `GET /api/config` con `X-Country: CL` debe retornar `pais: "CL"`.
- [ ] **Verificar persistencia:** recargar la página — el país debe mantenerse (localStorage).
