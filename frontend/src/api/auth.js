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
