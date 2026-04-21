// frontend/src/api/utils.js
export function fetchApi(url, options = {}) {
  const country = localStorage.getItem('sigma_country') || 'EC'
  const { headers = {}, ...rest } = options
  return fetch(url, {
    credentials: 'include',
    ...rest,
    headers: {
      'X-Country': country,
      ...headers,
    },
  })
}
