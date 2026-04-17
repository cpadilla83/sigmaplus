const BASE = '/api/auth'

export async function login(email, password) {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  })
  return res.json()
}

export async function me() {
  const res = await fetch(`${BASE}/me`, { credentials: 'include' })
  return res.json()
}

export async function logout() {
  const res = await fetch(`${BASE}/logout`, { method: 'POST', credentials: 'include' })
  return res.json()
}
