import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import os from 'os'

// Use temp dir outside Dropbox for Vite cache to avoid file locking
const cacheDir = path.join(os.tmpdir(), 'vite-cde-openbim')

export default defineConfig({
  plugins: [react()],
  cacheDir,
  server: {
    host: true, // Listen on all local IPs (0.0.0.0) for LAN access
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
    fs: {
      allow: ['..'],
    },
  },
  optimizeDeps: {
    exclude: ['web-ifc'],
  },
  assetsInclude: ['**/*.wasm'],
})
