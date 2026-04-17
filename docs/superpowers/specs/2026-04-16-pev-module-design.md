# PEV Module — Design Spec

## Overview

Implementar el módulo PEV (Proceso de Evaluación y Verificación) completo: wizard de originación de crédito de 5 pasos con draft progresivo en BD, panel de solicitudes, y pantallas de configuración de Matrices de Riesgo y Listas Negras.

## Tech Stack

- **Frontend:** React 18 + Vite 5, React Router v6, PEVContext (React state)
- **Backend:** Node.js + Express + Prisma 5, supertest para tests
- **DB:** PostgreSQL 16 via Docker, schema extendido con `SolicitudPEV`
- **Adapters:** 8 adapters mock con escenarios configurables (`aprobado|rechazado|error`)

---

## Sección 1: Modelo de Datos y API

### Nuevo modelo Prisma: `SolicitudPEV`

```prisma
model SolicitudPEV {
  id               String   @id @default(cuid())
  paso             Int      @default(1)
  estado           EstadoPEV @default(BORRADOR)
  mockScenario     String   @default("aprobado")

  // Datos paso 1
  cedula           String?
  nombre           String?
  monto            Decimal? @db.Decimal(12,2)
  plazo            Int?

  // Resultados de adapters
  resultadoCedula     Json?
  resultadoEquifax    Json?
  resultadoRecover    Json?
  resultadoListas     Json?
  resultadoBiometria  Json?
  resultadoOtp        Json?
  resultadoFirma      Json?
  resultadoVerificacion Json?

  analistaId       String
  analista         Usuario  @relation(fields: [analistaId], references: [id])
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt
}

enum EstadoPEV {
  BORRADOR
  APROBADO
  RECHAZADO
  ERROR
}
```

### Endpoints REST `/api/pev/`

| Método   | Ruta                        | Rol requerido  | Descripción                                      |
|----------|-----------------------------|----------------|--------------------------------------------------|
| `POST`   | `/solicitudes`              | ANALISTA_PEV   | Crea draft, retorna `{ id, paso, estado }`       |
| `PATCH`  | `/solicitudes/:id/paso/1`   | ANALISTA_PEV   | Guarda datos básicos + llama adapter cédula      |
| `PATCH`  | `/solicitudes/:id/paso/2`   | ANALISTA_PEV   | Llama Equifax + RECOVER + Listas Negras          |
| `PATCH`  | `/solicitudes/:id/paso/3`   | ANALISTA_PEV   | Llama adapter biometría                          |
| `PATCH`  | `/solicitudes/:id/paso/4`   | ANALISTA_PEV   | Llama OTP + Firma + Verificación IVR             |
| `PATCH`  | `/solicitudes/:id/paso/5`   | ANALISTA_PEV   | Calcula resultado final, cierra draft            |
| `GET`    | `/solicitudes`              | cualquier auth | Lista paginada para panel (page, limit, estado)  |
| `GET`    | `/solicitudes/:id`          | cualquier auth | Detalle completo de solicitud                    |
| `GET`    | `/matrices`                 | cualquier auth | Lista matrices de riesgo                         |
| `PUT`    | `/matrices/:id`             | ADMIN          | Actualiza umbrales de una matriz                 |
| `GET`    | `/listas`                   | cualquier auth | Lista negra completa                             |
| `POST`   | `/listas`                   | ADMIN          | Agrega entrada a lista negra                     |
| `DELETE` | `/listas/:id`               | ADMIN          | Elimina entrada de lista negra                   |

**Mock scenario:** Se envía en el body del `POST /solicitudes` como `{ mockScenario: "aprobado" }` y se persiste en el draft. Todos los adapters subsiguientes lo usan.

**Respuesta estándar:** `{ success, data, error }` (patrón existente del proyecto).

---

## Sección 2: Frontend

### Estructura de archivos

```
frontend/src/
  pages/
    Login.jsx
    PanelPEV.jsx             — lista solicitudes con filtros por estado
    NuevaSolicitud.jsx       — wrapper wizard, provee PEVContext
    MatricesRiesgo.jsx       — tabla editable (ADMIN)
    ListasNegras.jsx         — tabla editable (ADMIN)

  components/pev/
    WizardShell.jsx          — barra de progreso + título del paso actual
    Paso1Datos.jsx           — formulario: cédula, nombre, monto, plazo, mockScenario
    Paso2Validacion.jsx      — semáforo con resultados Equifax/RECOVER/Listas
    Paso3Enrolamiento.jsx    — mock: botón "Capturar huella"
    Paso4Verificacion.jsx    — input código OTP + botón "Firmar"
    Paso5Resultado.jsx       — banner APROBADO / RECHAZADO / ERROR + resumen

  context/
    AuthContext.jsx          — usuario actual, rol, login/logout
    PEVContext.jsx           — solicitudId, pasoActual, datos por paso, avanzar/retroceder

  hooks/
    useAuth.js               — consume AuthContext
    usePEV.js                — consume PEVContext, expone avanzar(datos)/retroceder()

  api/
    auth.js                  — login, me, logout
    pev.js                   — todas las funciones fetch para endpoints PEV

  router/
    AppRouter.jsx            — rutas con guards de rol
```

### Routing (React Router v6)

```
/login           → Login (público)
/pev             → PanelPEV (cualquier auth)
/pev/nueva       → NuevaSolicitud (guard: ANALISTA_PEV)
/pev/matrices    → MatricesRiesgo (guard: ADMIN)
/pev/listas      → ListasNegras (guard: ADMIN)
/                → redirect a /pev
```

**Guards de rol:** Componente `<RequireRol rol="ANALISTA_PEV">` que verifica `useAuth().user.rol`; redirige a `/pev` con 403 toast si no coincide.

### Flujo del Wizard

1. Al montar `NuevaSolicitud`, llama `POST /api/pev/solicitudes` → guarda `solicitudId` en `PEVContext`
2. Renderiza `WizardShell` + componente del paso actual (`pasoActual` 1–5)
3. Cada `PasoN` llama `usePEV().avanzar(datos)` → ejecuta `PATCH .../paso/N` → actualiza contexto con respuesta del adapter
4. Si el adapter retorna error, muestra alerta inline sin avanzar de paso
5. Al completar paso 5, redirige a `/pev`

---

## Sección 3: Backend, Adapters y Testing

### Archivos nuevos en `backend/src/`

```
adapters/
  cedula.js
  equifax.js
  recover.js
  listas.js
  biometria.js
  otp.js
  firma.js
  verificacion.js

controllers/
  pevController.js
  matricesController.js
  listasController.js

routes/
  pev.js

middleware/
  requireRol.js

__tests__/
  pev.test.js
  adapters.test.js
```

### Patrón de adapter (todos siguen esta forma)

```js
const SCENARIOS = {
  aprobado: { /* datos de éxito */ },
  rechazado: { /* datos de rechazo */ },
  error: null,  // dispara throw
}

async function consultarEquifax(cedula, scenario = 'aprobado') {
  if (scenario === 'error') throw new Error('Equifax no disponible')
  return SCENARIOS[scenario]
}

module.exports = { consultarEquifax }
```

**Respuestas mock por adapter:**

| Adapter     | aprobado                                        | rechazado                                      |
|-------------|------------------------------------------------|------------------------------------------------|
| cedula      | `{ valida: true, nombre: "JUAN PEREZ" }`       | `{ valida: false, motivo: "Cédula no existe" }` |
| equifax     | `{ aprobado: true, score: 720, nivel: "BAJO" }` | `{ aprobado: false, score: 480, nivel: "ALTO" }` |
| recover     | `{ enListaNegra: false }`                      | `{ enListaNegra: true, motivo: "Fraude" }`     |
| listas      | `{ bloqueado: false }`                         | `{ bloqueado: true, lista: "OFAC" }`           |
| biometria   | `{ enrolado: true, calidadHuella: 95 }`        | `{ enrolado: false, motivo: "Baja calidad" }`  |
| otp         | `{ enviado: true, codigo: "123456" }`          | `{ enviado: false, motivo: "Número inválido" }` |
| firma       | `{ firmado: true, hash: "abc123" }`            | `{ firmado: false, motivo: "Rechazo cliente" }` |
| verificacion| `{ verificado: true, canal: "IVR" }`           | `{ verificado: false, motivo: "No coincide" }` |

### Lógica de resultado final (paso 5)

```
APROBADO  → cedula.valida && equifax.aprobado && !recover.enListaNegra &&
            !listas.bloqueado && biometria.enrolado && otp verificado && firma.firmado
RECHAZADO → alguna validación falló (sin excepción)
ERROR     → algún adapter lanzó excepción
```

### `requireRol` middleware

```js
function requireRol(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.rol))
      return fail(res, 403, 'FORBIDDEN', 'Sin permiso para esta acción')
    next()
  }
}
```

### Testing

**`adapters.test.js`** — tests unitarios puros:
- Cada adapter retorna datos correctos para `aprobado` y `rechazado`
- Cada adapter lanza Error para `error`

**`pev.test.js`** — integración con supertest + Prisma real:
- `POST /solicitudes` → crea draft (como ANALISTA_PEV)
- `PATCH .../paso/1` → avanza y persiste resultado cédula
- `PATCH .../paso/2` → avanza y persiste resultados validación
- `PATCH .../paso/3` → avanza biometría
- `PATCH .../paso/4` → avanza OTP+firma
- `PATCH .../paso/5` → estado final = APROBADO (scenario aprobado)
- `PATCH .../paso/5` → estado final = RECHAZADO (scenario rechazado)
- `GET /solicitudes` → lista paginada
- `POST /solicitudes` como JEFE_CARTERA → 403
- `PUT /matrices/:id` como ANALISTA_PEV → 403
- `DELETE /listas/:id` como ADMIN → 200

---

## Pantallas y comportamiento UI

### Panel PEV (`/pev`)
- Tabla con columnas: ID, Cédula, Nombre, Monto, Estado (badge color), Analista, Fecha
- Filtro por estado (todos / BORRADOR / APROBADO / RECHAZADO / ERROR)
- Botón "Nueva Solicitud" visible solo para ANALISTA_PEV
- Paginación: 10 filas por página

### Wizard (`/pev/nueva`)
- Header fijo con barra de progreso (5 círculos numerados)
- Paso 1 — Datos: inputs cédula, nombre, monto (decimal), plazo (meses), selector mockScenario
- Paso 2 — Validación: tarjetas semáforo verde/rojo para Equifax, RECOVER, Listas
- Paso 3 — Enrolamiento: botón "Capturar Huella" → spinner → resultado
- Paso 4 — Verificación: input "Código OTP" (placeholder "123456") + botón "Firma Digital" + resultado verificación IVR
- Paso 5 — Resultado: banner grande APROBADO (verde) / RECHAZADO (rojo) / ERROR (amarillo) + tabla resumen de todos los pasos
- Botón "Atrás" en pasos 2-4 (no retrocede en BD, solo en estado local)

### Matrices de Riesgo (`/pev/matrices`)
- Tabla con columnas: Variable, Umbral Bajo, Umbral Medio, Umbral Alto, Acciones
- Solo ADMIN ve botón "Editar" por fila → modal con inputs numéricos
- `PUT /api/pev/matrices/:id` al confirmar

### Listas Negras (`/pev/listas`)
- Tabla con columnas: Cédula, Nombre, Lista (OFAC/INTERNA/etc), Motivo, Fecha, Acciones
- Solo ADMIN ve botones "Agregar" y "Eliminar"
- `POST /api/pev/listas` y `DELETE /api/pev/listas/:id`

---

## Decisiones de diseño

- **Draft progresivo:** `SolicitudPEV` persiste en BD desde el paso 1. Si el browser se cierra, el analista puede retomar buscando el draft en el panel.
- **mockScenario en BD:** El escenario se guarda en el draft para que todos los pasos del mismo wizard sean consistentes (no mezcla aprobado/rechazado).
- **Sin OTP real:** El mock de OTP acepta cualquier código que coincida con `"123456"` en escenario `aprobado`. En `rechazado`, cualquier código falla.
- **Roles en backend y frontend:** `requireRol` middleware en todas las rutas mutantes; guards React en el router para UX limpia.
- **MatrizRiesgo y ListaNegra:** Modelos ya existentes en el schema Prisma — solo se exponen via nuevos controllers.
