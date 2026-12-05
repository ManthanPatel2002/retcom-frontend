import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    server: {
      // Dev: browser calls /api on the Vite server, which forwards to the backend (no CORS needed).
      proxy: {
        '/api': { target: env.API_PROXY_TARGET || 'http://localhost:8000', ws: true },
      },
    },
  }
})
