import { defineConfig, loadEnv } from 'vite'
import { apiBase } from './src/apiUrl.js'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const apiTarget = process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000'
const projectRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    apiBase(loadEnv(mode, projectRoot).VITE_API_URL, true)
  }
  return {
    plugins: [react()],
    envDir: projectRoot,
    server: {
      host: '0.0.0.0',
      port: 5173,
      proxy: { '/api': { target: apiTarget, ws: true }, '/health': apiTarget }
    }
  }
})
