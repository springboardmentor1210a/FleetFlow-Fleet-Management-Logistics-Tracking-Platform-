export function apiBase(value, production) {
  const input = value?.trim()
  if (!input) {
    if (!production) return '/api'
    throw new Error('Set VITE_API_URL to the HTTPS backend origin before building.')
  }
  const url = new URL(input)
  if (!(url.protocol === 'https:' || (!production && url.protocol === 'http:')) ||
      url.username || url.password || url.search || url.hash ||
      !/^(\/api)*\/*$/.test(url.pathname)) {
    throw new Error('VITE_API_URL must be a backend origin with an optional /api suffix.')
  }
  return url.origin + '/api'
}

export function trackingUrl(base, origin) {
  const url = new URL(base + '/ws/tracking', origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}
