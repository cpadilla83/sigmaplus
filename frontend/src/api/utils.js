const API_BASE = import.meta.env.VITE_API_URL || ''

export function fetchApi(url, options = {}) {
  const country = localStorage.getItem('sigma_country') || 'EC'
  const { headers = {}, ...rest } = options
  return fetch(`${API_BASE}${url}`, {
    credentials: 'include',
    ...rest,
    headers: {
      'X-Country': country,
      ...headers,
    },
  })
}
