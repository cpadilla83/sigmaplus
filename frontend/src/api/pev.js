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

export const consentLPDP = (datos) =>
  apiFetch(`${BASE}/consent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  })

export const pollConsent = (cedula) =>
  apiFetch(`${BASE}/consent/${cedula}`)
