# PEV Wizard Redesign — Design Spec

## Goal

Redesign the PEV (Proceso de Enrolamiento y Vinculación) wizard to adopt the Sigma+ visual design system and implement a new credit offer flow where the system automatically calculates and presents the credit offer — the store employee no longer enters monto/plazo manually.

## Context

The wizard is operated by a **store employee** (empleado del almacén) at the point of sale, not by a credit analyst. The system makes all credit decisions automatically based on bureau results and risk matrices. The analyst review workflow is a separate, future feature.

---

## Architecture

### Credit Types

Two mutually exclusive credit types, selected by the store employee in Paso 1:

| Type | Enum | Fields populated |
|------|------|-----------------|
| Cupo con Entrada / Plazo | `CUPO_PLAZO` | cupoOfertado, entrada, plazo, cuota, tasa |
| Línea de Crédito | `LINEA_CREDITO` | cupoOfertado, tasa |

### State Machine

```
INICIADA      → PRECALIFICADA (paso 2: buró + matrices OK → oferta calculada)
              → RECHAZADA     (paso 2: buró/listas/matrices rechazan — fin del flujo)
PRECALIFICADA → ENROLAMIENTO  (paso 3: biometría + OTP enviado)
ENROLAMIENTO  → VERIFICACION  (paso 4: OTP + firma + IVR verificados)
VERIFICACION  → DESEMBOLSADA  (paso 5: confirmar desembolso)
```

### Data Model Changes

**New enum in schema.prisma:**
```prisma
enum TipoCredito {
  CUPO_PLAZO
  LINEA_CREDITO
}
```

**New field on SolicitudPEV:**
```prisma
tipoCredito TipoCredito?
```

Existing fields `cupoOfertado`, `entrada`, `plazo`, `cuota`, `tasa`, `matriz` are reused — no new columns needed.

### MatrizRiesgo Variables

The system reads `MatrizRiesgo` rows by `variable` name. Required variables per credit type:

**CUPO_PLAZO:** `cupo_maximo`, `entrada_pct`, `plazo_meses`, `tasa_anual`  
**LINEA_CREDITO:** `limite_linea`, `tasa_anual`

Each variable has `umbralBajo`, `umbralMedio`, `umbralAlto`. The system selects the umbral based on the Equifax score. If `resultadoEquifax.aprobado` is false, the solicitud is rejected without calculating an offer. Otherwise:
- score < 600 → umbralBajo
- 600 ≤ score < 750 → umbralMedio
- score ≥ 750 → umbralAlto

The seed data must include these matrix rows.

---

## Backend Changes

### Schema migration

1. Add `TipoCredito` enum
2. Add `tipoCredito TipoCredito?` to `SolicitudPEV`

### `crearSolicitud` (POST /api/pev/solicitudes)

**Remove:** `monto` and `plazo` from required fields  
**Add:** `tipoCredito` as required field (`CUPO_PLAZO` | `LINEA_CREDITO`)  
**Validation:** `cedula` and `tipoCredito` are required; `monto`/`plazo` are gone  
**Persists:** `tipoCredito` on the created `SolicitudPEV`

### `avanzarPaso2` (PATCH /api/pev/solicitudes/:id/paso/2)

Extended flow (sequential after parallel bureau calls):

1. Call `consultarEquifax`, `consultarRecover`, `consultarListas` in parallel (unchanged)
2. If any of recover.enListaNegra or listas.bloqueado → set estado `RECHAZADA`, return `{ oferta: null, motivo }`
3. Query `MatrizRiesgo` for the relevant variables based on `solicitud.tipoCredito`
4. Select umbral tier from Equifax score
5. Calculate offer:
   - CUPO_PLAZO: `cupo = umbral.cupo_maximo`, `entrada = cupo * umbral.entrada_pct`, `plazo = umbral.plazo_meses`, `cuota = (cupo - entrada) / plazo * (1 + tasa/12)`, `tasa = umbral.tasa_anual`
   - LINEA_CREDITO: `cupo = umbral.limite_linea`, `tasa = umbral.tasa_anual`
6. Update SolicitudPEV: `{ estado: 'PRECALIFICADA', cupoOfertado, entrada, plazo, cuota, tasa, matriz, resultadoEquifax, resultadoRecover, resultadoListas }`
7. Return: `{ estado, resultadoEquifax, resultadoRecover, resultadoListas, oferta: { tipo, cupo, entrada, plazo, cuota, tasa } }`

### `avanzarPaso5` (PATCH /api/pev/solicitudes/:id/paso/5)

**Changed:** No longer calculates approval (that happened in paso 2).  
**New behavior:** Confirms disbursement — validates `estado === 'VERIFICACION'`, updates to `DESEMBOLSADA`.  
Returns full solicitud with offer details for the summary screen.

---

## Frontend Changes

### Design System (`index.css`)

Replace current dark-navy tokens with Sigma+ design system:

| Token | Value |
|-------|-------|
| Primary (orange) | `#E8440A` |
| Secondary (teal) | `#3CB6B6` |
| Dark sidebar | `#111827` |
| Background | `#f9fafb` |
| Font | DM Sans (body), DM Mono (numbers/codes) |

Add component styles: `.stepper`, `.step`, `.step-dot`, `.offer-card`, `.rejected-card`, `.otp-boxes`, `.otp-box`, `.bio-frame`, `.vr` (validation row), `.offer-pill`.

### `Paso1Datos.jsx`

**Remove:** `monto` (number input), `plazo` (number input)  
**Add:** `tipoCredito` as card-style selector (two cards: CUPO_PLAZO / LINEA_CREDITO)  
**Keep:** `cedula` input, `mockScenario` selector  
**Layout:** Sidebar stepper + main content area with DM Sans styling

### `Paso2Validacion.jsx`

**Add:** Offer card section below bureau semáforo rows  
**If PRECALIFICADA + tipoCredito === CUPO_PLAZO:** Show `.offer-card` with cupo, entrada, plazo, cuota, tasa pills  
**If PRECALIFICADA + tipoCredito === LINEA_CREDITO:** Show `.offer-card` with límite and tasa pills  
**If RECHAZADA:** Show `.rejected-card` with motivo; hide "Continuar" button; show "Nueva Solicitud" button  
**Data source:** `resultados.paso2.oferta` from PEVContext

### `Paso3Biometria.jsx`

**Add:** `.bio-frame` with animated scanner icon (CSS keyframe pulse on border-color)  
**Change OTP input:** Replace single `<input>` with 6 individual `.otp-box` divs using `onKeyDown` to auto-advance focus  

### `Paso4Verificacion.jsx`

**Update:** Show three verification rows (OTP ✓, Firma ✓, Identidad ✓) as `.firma-card` components with green badges

### `Paso5Resultado.jsx`

**Change:** From "approve/reject" to disbursement confirmation  
**If DESEMBOLSADA:** Show `.result-hero` (green banner) + summary rows (tipo, monto, entrada, cuota, plazo or límite+tasa)  
**Keep:** Error state + "Nueva Solicitud" button

### `PEVContext.jsx`

**`avanzarPaso1`:** Send `{ cedula, tipoCredito, mockScenario }` — remove monto/plazo  
**`avanzarPaso(5)`:** Receives disbursement confirmation response; stores in `resultados.paso5`

---

## Visual Design

All wizard steps share the same layout shell:

```
┌─────────────────────────────────────────────┐
│  Sidebar (220px dark)  │  Main content       │
│  sigma+ logo           │  Step title         │
│  Stepper (5 steps)     │  Step content       │
│  done=teal, cur=orange │  Actions (right)    │
└─────────────────────────────────────────────┘
```

Stepper states: `done` (teal dot + checkmark), `cur` (orange dot + glow), `pend` (dark dot + gray text)

---

## Testing

### Backend

- `crearSolicitud` with `tipoCredito: 'CUPO_PLAZO'` — no monto/plazo → 201 OK
- `crearSolicitud` without `tipoCredito` → 400 MISSING_FIELDS
- `avanzarPaso2` aprobado CUPO_PLAZO → estado PRECALIFICADA + oferta with cupo/entrada/plazo/cuota/tasa
- `avanzarPaso2` aprobado LINEA_CREDITO → estado PRECALIFICADA + oferta with cupo/tasa only
- `avanzarPaso2` rechazado (mock rechazado) → estado RECHAZADA + oferta null
- `avanzarPaso5` on VERIFICACION → estado DESEMBOLSADA
- `avanzarPaso5` on non-VERIFICACION → 422 INVALID_STATE

### Frontend

- Paso 1: selecting LINEA_CREDITO card highlights it and deselects CUPO_PLAZO
- Paso 2: offer card shows correct fields per tipo
- Paso 2 rechazado: "Continuar" button hidden, "Nueva Solicitud" visible
- OTP boxes: typing digit auto-advances to next box; backspace returns to previous
- Paso 5: summary shows correct offer breakdown

---

## Seed Data

Add `MatrizRiesgo` rows to seed file (upsert by `variable`):

| variable | umbralBajo | umbralMedio | umbralAlto |
|----------|-----------|------------|-----------|
| cupo_maximo | 3000 | 8000 | 15000 |
| entrada_pct | 0.15 | 0.10 | 0.05 |
| plazo_meses | 36 | 24 | 18 |
| tasa_anual | 0.24 | 0.20 | 0.16 |
| limite_linea | 2000 | 5000 | 10000 |
