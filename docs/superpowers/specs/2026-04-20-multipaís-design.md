# Multipaís — Diseño

> **Alcance inicial:** Ecuador (EC) y Chile (CL). Arquitectura extensible a cualquier país latinoamericano.

## Objetivo

Hacer que la plataforma Sigma+ sea configurable por país mediante una variable de entorno `COUNTRY` en el despliegue. Cada instancia opera bajo un único país. Un usuario que necesite operar en dos países tendrá dos usuarios en dos instancias distintas.

## Arquitectura

La fuente de verdad es `COUNTRY=EC` (o `CL`) en `.env` y `docker-compose.yml`. El backend carga un módulo singleton `countryConfig.js` que expone la configuración activa. El frontend la recibe via `GET /api/config` al arrancar y la provee a todos los componentes mediante `CountryContext`.

```
COUNTRY=EC en .env
      │
      ▼
countries.js ──► countryConfig.js (singleton)
      │                │
      │         consentController    (texto legal del consent LPDP/Ley19628)
      │         adapters/cedula.js   (regex validación documento)
      │         GET /api/config      (expone config al frontend)
      │
      ▼
CountryContext (React)
      │
      ▼
useCountry() ──► ModalLPDP, Paso1Datos, Paso3Enrolamiento, formatCurrency
```

**El campo `cedula` en la DB no se renombra.** Es un string genérico que almacena el número de identidad nacional. El label y la validación vienen del config, no del nombre del campo.

---

## Objeto de configuración por país

Archivo: `backend/src/config/countries.js`

```js
{
  EC: {
    code: 'EC',
    nombre: 'Ecuador',
    idDocumento: {
      label: 'Cédula de identidad',
      labelCorto: 'Cédula',
      placeholder: '0000000000',
      hint: '10 dígitos — cédula de identidad ecuatoriana',
      longitud: 10,
      regex: '^\\d{10}$',
    },
    telefono: {
      prefijo: '+593',
      placeholder: '+593 9X XXX XXXX',
    },
    moneda: {
      codigo: 'USD',
      decimales: 2,
      locale: 'es-EC',
    },
    consentimiento: {
      ley: 'LPDP',
      nombreLey: 'Ley Orgánica de Protección de Datos Personales',
      texto: 'Sigma+ solicita su autorización para el tratamiento de datos personales (LPDP). Responda SÍ para aceptar.',
    },
  },

  CL: {
    code: 'CL',
    nombre: 'Chile',
    idDocumento: {
      label: 'RUT',
      labelCorto: 'RUT',
      placeholder: '12345678-9',
      hint: 'Ej: 12345678-9 — RUT chileno',
      longitud: null,
      regex: '^\\d{7,8}-[\\dkK]$',
    },
    telefono: {
      prefijo: '+56',
      placeholder: '+56 9 XXXX XXXX',
    },
    moneda: {
      codigo: 'CLP',
      decimales: 0,
      locale: 'es-CL',
    },
    consentimiento: {
      ley: 'Ley 19.628',
      nombreLey: 'Ley sobre Protección de la Vida Privada',
      texto: 'Sigma+ solicita su autorización para el tratamiento de sus datos personales conforme a la Ley 19.628. Responda SÍ para aceptar.',
    },
  },
}
```

Este objeto es el punto de extensión para lógica de negocio futura. Campos como `tasaMaximaAnual`, `plazoMaximoMeses`, `requiereVerificacionLaboral` se agregan aquí por país cuando sea necesario.

---

## Archivos a crear/modificar

### Backend

| Archivo | Acción | Descripción |
|---|---|---|
| `backend/src/config/countries.js` | Crear | Registro de países con sus configuraciones |
| `backend/src/config/countryConfig.js` | Crear | Carga `COUNTRY` del env, valida, exporta config activa |
| `backend/src/routes/config.js` | Crear | `GET /api/config` — devuelve config del país activo |
| `backend/src/app.js` | Modificar | Registrar `router /api/config` |
| `backend/src/controllers/consentController.js` | Modificar | Usar `countryConfig.consentimiento.texto` en lugar del texto hardcoded |
| `backend/src/adapters/cedula.js` | Modificar | Usar `countryConfig.idDocumento.regex` para validar formato del documento |
| `docker-compose.yml` | Modificar | Añadir `COUNTRY: EC` en env del servicio backend |
| `backend/.env` (si existe) | Modificar | Añadir `COUNTRY=EC` |

### Frontend

| Archivo | Acción | Descripción |
|---|---|---|
| `frontend/src/api/config.js` | Crear | `getConfig()` — `GET /api/config` |
| `frontend/src/context/CountryContext.jsx` | Crear | Fetch config al arrancar, provee via context |
| `frontend/src/hooks/useCountry.js` | Crear | `useCountry()` — acceso al config desde cualquier componente |
| `frontend/src/main.jsx` | Modificar | Envolver `<App>` con `<CountryProvider>` |
| `frontend/src/components/pev/ModalLPDP.jsx` | Modificar | Hint, placeholder, maxLength desde `useCountry().idDocumento` |
| `frontend/src/components/pev/Paso1Datos.jsx` | Modificar | Label "Cédula" → `idDocumento.labelCorto` |
| `frontend/src/components/pev/Paso3Enrolamiento.jsx` | Modificar | Prefijo teléfono (`telefono.prefijo`), labels docs ("CÉDULA FRONTAL" → `idDocumento.labelCorto + " FRONTAL"`) |
| `frontend/src/components/pev/Paso2Validacion.jsx` | Modificar | `formatCurrency` usa `moneda.locale` y `moneda.decimales` |
| `frontend/src/components/pev/Paso5Resultado.jsx` | Modificar | Ídem |
| `frontend/src/pages/PanelPEV.jsx` | Modificar | Ídem |

---

## Contrato de `GET /api/config`

```json
{
  "success": true,
  "data": {
    "pais": "EC",
    "nombre": "Ecuador",
    "idDocumento": {
      "label": "Cédula de identidad",
      "labelCorto": "Cédula",
      "placeholder": "0000000000",
      "hint": "10 dígitos — cédula de identidad ecuatoriana",
      "longitud": 10,
      "regex": "^\\d{10}$"
    },
    "telefono": {
      "prefijo": "+593",
      "placeholder": "+593 9X XXX XXXX"
    },
    "moneda": {
      "codigo": "USD",
      "decimales": 2,
      "locale": "es-EC"
    },
    "consentimiento": {
      "ley": "LPDP",
      "nombreLey": "Ley Orgánica de Protección de Datos Personales"
    }
  }
}
```

El `texto` completo del consentimiento no se expone en la API — solo lo usa el backend para enviar SMS/email. El frontend muestra `nombreLey` en la UI.

---

## Validación del documento de identidad

- **Frontend:** valida largo (`longitud`) si no es `null`, y formato (`regex`) antes de enviar el formulario. Para RUT chileno (`longitud: null`) el input no tiene `maxLength` fijo.
- **Backend adapter `cedula.js`:** valida el formato con `countryConfig.idDocumento.regex` antes de consultar el servicio externo.
- **Modo mock:** el adapter valida el formato con el regex siempre (mock y producción); lo que omite en modo mock es la consulta al servicio externo real.

---

## Extensión futura

Para añadir un nuevo país (ej. Colombia):

1. Agregar objeto `CO` en `countries.js` con sus campos.
2. Actualizar `COUNTRY=CO` en el despliegue.
3. No se requieren cambios en código de componentes ni controllers.

Para añadir parámetros de lógica de negocio por país:

```js
// En el objeto de cada país:
negocio: {
  tasaMaximaAnual: 0.18,
  plazoMaximoMeses: 36,
  requiereVerificacionLaboral: true,
}
```

---

## Sin migraciones de base de datos

El campo `cedula` en la tabla `Cliente` no se renombra. La lógica de país es puramente de presentación y validación — no afecta el modelo de datos.
