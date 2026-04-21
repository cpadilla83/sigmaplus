# Login con Selector de País — Diseño

> **Alcance:** Selector de país (EC/CL) en el login; el país elegido viaja como header `X-Country` en cada request y el backend lo usa para validar con las reglas correctas del país.

## Objetivo

Permitir que cada sesión opere bajo el país que el usuario elige al iniciar sesión. El backend valida documentos, textos de consentimiento y reglas de negocio según el país seleccionado — no según la variable de entorno del servidor.

---

## Arquitectura

```
Login: usuario elige EC o CL
  → localStorage.setItem('sigma_country', 'CL')
  → CountryContext.setCountry('CL') → re-fetch config con X-Country: CL
  → fetchApi() auto-inyecta X-Country en cada llamada al backend

Backend:
  resolveCountry middleware
    → lee req.headers['x-country'] || process.env.COUNTRY (fallback)
    → COUNTRIES[code] → req.countryConfig
  consentController → usa req.countryConfig.consentimiento.texto
  cedula adapter     → recibe countryConfig como tercer parámetro
```

El singleton `countryConfig` sigue existiendo como fallback cuando no se envía el header. No se elimina.

---

## Backend — Cambios

### Nuevo: `backend/src/middleware/resolveCountry.js`

Middleware que se monta globalmente (antes de las rutas). Lee `X-Country` del header, resuelve la config del país y la adjunta en `req.countryConfig`.

```js
const COUNTRIES = require('../config/countries')
const defaultConfig = require('../config/countryConfig')

function resolveCountry(req, _res, next) {
  const code = (req.headers['x-country'] || '').toUpperCase()
  req.countryConfig = COUNTRIES[code] || defaultConfig
  next()
}

module.exports = resolveCountry
```

### Modificar: `backend/src/adapters/cedula.js`

Cambia `consultarCedula(idDocumento, scenario)` → `consultarCedula(idDocumento, scenario, countryConfig)`. El tercer parámetro reemplaza el uso del singleton importado.

### Modificar: `backend/src/controllers/consentController.js`

Reemplaza los usos de `countryConfig` (import del singleton) por `req.countryConfig`.

### Modificar: `backend/src/app.js`

Monta `resolveCountry` antes de las rutas de API:

```js
const resolveCountry = require('./middleware/resolveCountry')
app.use('/api', resolveCountry)
```

### Modificar: `backend/src/routes/config.js`

`GET /api/config` usa `req.countryConfig` en lugar del singleton, así devuelve la config del país solicitado.

---

## Frontend — Cambios

### Nuevo: `frontend/src/api/utils.js`

Helper `fetchApi(url, options)` que inyecta el header `X-Country` desde `localStorage` en cada llamada:

```js
export function fetchApi(url, options = {}) {
  const country = localStorage.getItem('sigma_country') || 'EC'
  return fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Country': country,
      ...(options.headers || {}),
    },
  })
}
```

### Modificar: todos los archivos `frontend/src/api/*.js`

Reemplazar `fetch(...)` → `fetchApi(...)` en `auth.js`, `pev.js`, `config.js`.

### Modificar: `frontend/src/context/CountryContext.jsx`

- Inicializa con el país guardado en `localStorage` (`sigma_country`, default `'EC'`)
- Expone `setCountry(code)` que guarda en localStorage, actualiza estado y re-fetch el config
- `getConfig()` pasa el país como header (via `fetchApi`)

```jsx
export function CountryProvider({ children }) {
  const [config, setConfig] = useState(DEFAULT_CONFIGS[
    localStorage.getItem('sigma_country') || 'EC'
  ] || DEFAULT_CONFIG)

  function setCountry(code) {
    localStorage.setItem('sigma_country', code)
    getConfig(code)
      .then(res => { if (res.success) setConfig(res.data) })
      .catch(() => {})
  }

  // value expone también setCountry
  return (
    <CountryContext.Provider value={{ ...config, setCountry }}>
      {children}
    </CountryContext.Provider>
  )
}
```

`useCountry()` retorna `{ ...configFields, setCountry }`.

### Modificar: `frontend/src/api/config.js`

```js
import { fetchApi } from './utils'

export async function getConfig() {
  const res = await fetchApi('/api/config')
  return res.json()
}
```

### Modificar: `frontend/src/pages/Login.jsx` — Rediseño completo

**Visual:**
- Fondo `#0a0e1a` con `radial-gradient` sutil centrado detrás de la card (naranja y teal)
- Card oscura: `background: rgba(255,255,255,.04)`, `border: 1px solid rgba(255,255,255,.08)`, `backdrop-filter: blur(12px)`, ancho 400px
- Logo Σ: mismo estilo que `modal-sigma` (badge teal "+", `box-shadow` naranja)
- Título "SIGMA+" + subtítulo "Sistema de Gestión de Crédito"
- Selector de país: dos botones pill `[🇪🇨 Ecuador]` `[🇨🇱 Chile]`, el activo tiene borde teal y fondo sutil
- Inputs con fondo `rgba(255,255,255,.06)`, borde `rgba(255,255,255,.12)`, texto blanco
- Botón "Ingresar": gradiente teal→naranja (`.btn-teal`)

**Comportamiento:**
- País seleccionado por defecto: `localStorage.getItem('sigma_country') || 'EC'`
- Al hacer login exitoso: llama `setCountry(selectedCountry)` antes de navegar
- Error de credenciales se muestra dentro de la card

---

## Contrato no cambia

- `GET /api/config` sigue devolviendo el mismo JSON — ahora respeta `X-Country` header
- JWT y sesión no cambian (el país no se guarda en el token)
- La variable de entorno `COUNTRY=EC` sigue siendo el fallback cuando no hay header

---

## Sin migraciones de base de datos

El país seleccionado se almacena en `localStorage` del navegador, no en la DB.
