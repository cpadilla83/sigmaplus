const API_BASE = window.location.hostname === 'localhost'
  ? ''
  : 'https://sigmaplus-production.up.railway.app'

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
