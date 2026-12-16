import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// /api calls are forwarded to the FastAPI backend during development.
// `npm run dev:phone` serves over https on the local network: phones only allow the
// microphone on https pages (the browser will warn about the self-signed certificate once).
export default defineConfig({
  plugins: [react(), ...(process.env.PHONE ? [basicSsl()] : [])],
  server: {
    proxy: { '/api': 'http://localhost:8000' },
  },
})
