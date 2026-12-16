import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// /api calls are forwarded to the FastAPI backend during development.
// `npm run dev:phone` serves over https on the local network: phones only allow the
// microphone on https pages (the browser will warn about the self-signed certificate once).
// `npm run build:demo` makes the static GitHub Pages demo, served under /piano-coach/ (see src/demo/mock.ts).
export default defineConfig({
  base: process.env.VITE_DEMO ? '/piano-coach/' : '/',
  plugins: [react(), ...(process.env.PHONE ? [basicSsl()] : [])],
  server: {
    // API_URL points a second checkout at its own backend; the default is the usual one.
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:8000' },
  },
})
