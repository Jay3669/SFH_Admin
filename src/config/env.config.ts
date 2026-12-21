const configuredApiBaseUrl =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:3030'
const normalizedApiBaseUrl = configuredApiBaseUrl.replace(/\/+$/, '').replace(/\/api$/i, '')
const apiBaseUrl = import.meta.env.DEV ? '' : normalizedApiBaseUrl

export const envConfig = {
  apiBaseUrl: apiBaseUrl.replace(/\/$/, ''),
} as const
