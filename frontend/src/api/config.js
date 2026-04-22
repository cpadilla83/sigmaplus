// frontend/src/api/config.js
import { fetchApi } from './utils'

export async function getConfig() {
  const res = await fetchApi('/api/config')
  return res.json()
}
