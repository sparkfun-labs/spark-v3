import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // In dev, the API is served by `wrangler dev` (port 8787)
  server: { proxy: { '/api': 'http://localhost:8787' } },
})
