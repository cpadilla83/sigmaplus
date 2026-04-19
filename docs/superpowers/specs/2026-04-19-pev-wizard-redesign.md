# PEV Wizard Redesign — Spec

## Goal

Realinear el wizard PEV con el HTML de referencia (`sigma-plus-sistema.html`): modal con consentimiento LPDP, Paso 2 con checks progresivos, Paso 3 con formulario completo de enrolamiento, verificaciones paralelas en Paso 4, y resultado como "pre-aprobado" (sin activación en wizard). El wizard queda en 5 pasos.

## Flujo general

```
Modal (cédula → datos cliente → celular + email → LPDP → acepta en teléfono)
    ↓
Paso 1 · Datos          crearSolicitud  →  INICIADA
Paso 2 · Validación     avanzarPaso2    →  PRECALIFICADA / RECHAZADA  (+dispara verificaciones)
Paso 3 · Enrolamiento   avanzarPaso3    →  ENROLAMIENTO
Paso 4 · Verificación   avanzarPaso4    →  VERIFICACION
Paso 5 · Resultado      avanzarPaso5    →  ACTIVADA  (UI: "Pre-aprobado")
```

---

## Modal — 3 fases

**Fase 1 · Cédula**
- Campo cédula (10 dígitos) + botón "Consultar"
- Spinner → muestra nombre del cliente si cédula válida

**Fase 2 · Contacto**
- Campos celular + email aparecen tras lookup exitoso
- Label: "Requeridos para envío de consentimiento LPDP"
- Botón "Enviar consentimiento" → llama `POST /api/pev/consent` con `{ cedula, celular, email }`
- Backend guarda celular/email en `Cliente`, crea registro de consentimiento en `SolicitudPEV` provisional, envía SMS + email mock

**Fase 3 · Espera**
- Spinner pulsante + "Esperando que el cliente acepte desde su teléfono..."
- Frontend hace polling a `GET /api/pev/consent/:token` cada 2s
- Mock: el endpoint acepta automáticamente tras ~2s
- Al aceptar: ✓ verde + "Consentimiento aceptado" + botón "Iniciar PEV" activo
- "Iniciar PEV" llama `crearSolicitud` con `{ cedula, tipoCredito, mockScenario }`

---

## Paso 1 · Datos (cambios menores)

- Nombres/apellidos pre-llenados desde `resultados[1].solicitud.cliente`
- Selector tipoCredito (CUPO_PLAZO / LINEA_CREDITO) — sin cambios
- Mock scenario selector — sin cambios
- Celular/email ya en BD; no se repiten aquí
- Backend: `crearSolicitud` sin cambios

---

## Paso 2 · Validación (rediseño visual)

**UX:** El botón "Consultar Burós" desencadena una sola llamada al backend. El frontend recibe todos los resultados y los muestra progresivamente con delay de ~350ms entre checks para simular procesamiento en tiempo real.

**10 checks en orden de presentación:**
1. Rango de edad (18–78 años)
2. Profesión restringida (abogados y similares)
3. Lista negra interna
4. Fallecido — Registro Civil
5. UDF / Cuota 0 (mora >4 meses)
6. Datos repetidos (tel/correo/ref <10 registros)
7. Lista blanca preferencial
8. Equifax — score + mora + cartera castigada + demanda judicial
9. RECOVER — cartera propia + score + mora
10. Listas restrictivas

Cada check muestra: dot animado → verde (ok) / amarillo (advertencia) / rojo (fallo). Si alguno es rechazo, la animación para y muestra tarjeta de rechazo inmediatamente. Si todos pasan, aparece la oferta (cupo, entrada, plazo según tipoCredito).

**Backend — `avanzarPaso2`:** Ampliar para incluir los 7 checks nuevos (edad, profesión, lista negra, fallecido, UDF, datos repetidos, lista blanca) además de Equifax/RECOVER/Listas existentes. Los checks nuevos son mock — todos retornan ok salvo configuración especial.

La respuesta incluye:
```json
{
  "estado": "PRECALIFICADA",
  "resultadoValidaciones": { /* los 10 checks */ },
  "resultadoEquifax": { ... },
  "resultadoRecover": { ... },
  "resultadoListas": { ... },
  "oferta": { "tipo": "CUPO_PLAZO", "cupo": 4500, "entrada": 450, "plazo": 24 },
  "verificacionTier": "T1",
  "verificacionesDisparadas": [
    { "tipo": "OTP_TITULAR", "ts": "...", "estado": "ENVIADO" },
    { "tipo": "TEL_REF1", "ts": "...", "estado": "EN_PROCESO" }
  ]
}
```

`verificacionesDisparadas` se genera según el tier (T1–T5) del riesgo calculado. El frontend guarda este array en el contexto PEV para mostrarlo en Paso 4.

---

## Paso 3 · Enrolamiento (expansión mayor)

**4 secciones en scroll único:**

**A · Captura biométrica y documentos**
- Frame facial (igual que ahora) + "Capturar Rostro"
- Upload box cédula frontal (mock: clic = cargado ✓)
- Upload box cédula reverso (mock: clic = cargado ✓)

**B · Contacto y domicilio**
- Celular (pre-llenado desde modal, editable)
- Correo electrónico (pre-llenado, editable)
- Dirección domicilio
- Ciudad / Sector (grid 2 columnas)

**C · Datos laborales**
- Empresa / Cargo (grid 2 columnas)
- Ingreso mensual
- Tiempo en empresa (select: >2 años / 1-2 años / 6-12 meses / <6 meses)

**D · Referencias personales** (2 requeridas)
- Referencia 1: Nombre, Parentesco, Teléfono
- Referencia 2: Nombre, Parentesco, Teléfono

**Validación para habilitar "Continuar":** biometría capturada + ambas referencias con nombre y teléfono.

**Backend — `avanzarPaso3`:**
- Recibe: `{ resultadoBiometria, documentos, contacto, laboral, referencias }`
- Guarda todo en `resultados[3]` (JSON en SolicitudPEV)
- Actualiza `Cliente` con `{ celular, email, direccion }` si se modificaron
- Retorna estado ENROLAMIENTO

---

## Paso 4 · Verificación (rediseño completo)

Al montar el componente, llama `avanzarPaso4` sin body. El backend retorna los estados actualizados de `verificacionesDisparadas`.

**Panel de verificaciones** (cards por verificación activa según tier):

| Verificación | Tiers activos | Mock estado al llegar |
|---|---|---|
| OTP al titular | T2–T5 | ENVIADO (pendiente ingreso) |
| Tel. referencia 1 | T2–T5 | COMPLETADA (mock) |
| Tel. referencia 2 | T3–T5 | COMPLETADA (mock) |
| Domicilio | T4–T5 | COMPLETADA (mock) |
| Laboral | T3–T5 | COMPLETADA (mock) |

El frontend muestra cada card con animación escalonada (~600ms entre cada una): 🟡 En progreso → 🟢 Completada.

**Ingreso OTP** (visible si tier T2–T5):
- Cajas OTP 6 dígitos, aparecen cuando el check OTP está activo
- Mock: `123456`
- Al confirmar, OTP_TITULAR pasa a COMPLETADA

**Tier T1 (riesgo bajo):** No se requieren verificaciones adicionales. El panel muestra "Sin verificaciones requeridas para este perfil" y el botón "Continuar →" está activo de inmediato.

**Botón "Continuar →":** activo cuando OTP confirmado (si tier ≥ T2) y verificaciones mínimas completadas.

**Backend — `avanzarPaso4`:**
- Lee `verificacionesDisparadas` guardadas en `resultados[2]`
- Valida el código OTP recibido
- Retorna estados de todas las verificaciones (mock: todas COMPLETADA)
- Actualiza estado a VERIFICACION

---

## Paso 5 · Resultado

`avanzarPaso5` se llama al montar (auto). Establece estado = `ACTIVADA`.

**UI:**
- Badge "✓ Crédito Pre-Aprobado" (verde)
- Nombre del cliente + CI
- Cupo aprobado (monto grande)
- Chips: Plazo + Entrada (CUPO_PLAZO) / "Línea renovable" (LINEA_CREDITO)
- **Sección "Scores y validaciones":** score Equifax, RECOVER, biometría %, OTP, verificaciones
- **Código de operación:** `PEV-YYYY-XXXXXX` (generado del ID de solicitud)
- **Próximos pasos** (informativo, no accionable):
  1. Completar referencias pendientes
  2. Firma de contrato digital
  3. Entrega de documentos
  4. Activación en sistema de cartera

**Backend — `avanzarPaso5`:** sin cambios de lógica (calcula oferta, establece ACTIVADA). Eliminar el check de DOCUMENTADO en guard de estado.

---

## Cambios de schema (1 migración)

**`Cliente`** — añadir campos:
```prisma
celular   String?
email     String?
direccion String?
```

**`SolicitudPEV`** — añadir campos:
```prisma
celular                 String?
email                   String?
consentimientoAceptado  Boolean   @default(false)
consentimientoTs        DateTime?
verificacionTier        String?
```

---

## Nuevos adapters

**`backend/src/adapters/sms.js`**
```js
async function enviarSMS(celular, mensaje) { /* mock: log + return { enviado: true, ts } */ }
```

**`backend/src/adapters/email.js`**
```js
async function enviarEmail(email, asunto, cuerpo) { /* mock: log + return { enviado: true, ts } */ }
```

---

## Nuevos endpoints

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/pev/consent` | Envía LPDP (SMS + email), guarda celular/email en Cliente |
| GET | `/api/pev/consent/:token` | Polling de aceptación (mock: acepta tras 2s) |

El `token` es la **cédula** (disponible desde Fase 1 del modal, antes de crear la solicitud).

---

## Eliminados

- `avanzarPaso5` (documentos) → removido del controller y rutas
- `avanzarPaso6` (activación) → removido del controller y rutas
- `Paso5Documentos.jsx` → eliminado
- `Paso6Resultado.jsx` → reemplazado por nuevo `Paso5Resultado.jsx`
- Estado `DOCUMENTADO` ya no se usa en el flujo (se mantiene en enum para no romper migraciones)
- WizardShell: de 6 pasos a 5

---

## Adapters de terceros (futuro)

Los adapters `sms.js` y `email.js` están diseñados para ser reemplazados con implementaciones reales cuando se reciba documentación de las APIs. La interfaz (`enviarSMS(celular, mensaje)`, `enviarEmail(email, asunto, cuerpo)`) no cambia.

Las verificaciones telefónicas (`verificacion.js`) se ampliarán de mock a integración real con el proveedor de IVR/operadora.
