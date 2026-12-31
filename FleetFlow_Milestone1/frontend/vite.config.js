import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const apiTarget = process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000'
const projectRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')

export default defineConfig({
  plugins: [react()],
  envDir: projectRoot,
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: { '/api': { target: apiTarget, ws: true }, '/health': apiTarget }
  }
})
