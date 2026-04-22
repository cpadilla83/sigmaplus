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
