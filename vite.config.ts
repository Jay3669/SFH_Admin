import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const configuredApiBaseUrl =
    env.VITE_API_BASE_URL?.trim() || 'http://localhost:3030'
  const apiTarget = new URL(configuredApiBaseUrl, 'http://localhost:6060').origin
  const apiProxy = { target: apiTarget, changeOrigin: true }

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': apiProxy,
        '/orders': apiProxy,
        '/staff': apiProxy,
        '/reports': apiProxy,
        '/settings': apiProxy,
      },
    },
  }
})
