import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite'

// "npm run dev:telefon": aynı Wi-Fi'deki telefondan kamera ve konumla okutma denemesi için HTTPS (kendinden imzalı sertifika).
export default defineConfig(({ mode }) => ({
  // GitHub Pages demo: https://<org>.github.io/toplanti/
  base: mode === 'demo' ? '/toplanti/' : '/',
  plugins: [react(), ...(mode === 'telefon' ? [basicSsl()] : [])],
  server: {
    port: 5180,
    proxy: { '/api': { target: 'http://localhost:5050', changeOrigin: false } },
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('@mui/x-data-grid')) return 'grid'
          if (id.includes('@mui/x-charts')) return 'charts'
          if (id.includes('leaflet')) return 'map'
          if (id.includes('node_modules')) return 'vendor'
        },
      },
    },
  },
}))
