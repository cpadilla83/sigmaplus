// frontend/src/api/config.js
export async function getConfig() {
  const res = await fetch('/api/config')
  return res.json()
}
