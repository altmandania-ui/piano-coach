import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/noto-sans-hebrew'
import './index.css'
import { BrowserRouter } from 'react-router'
import App from './app/App.tsx'
import { AuthProvider } from './features/auth/AuthProvider.tsx'

const root = createRoot(document.getElementById('root')!)

async function start() {
  // The GitHub Pages demo, opened on a computer, shows the app inside a phone.
  if (import.meta.env.VITE_DEMO) {
    const { default: PhoneFrame, shouldFrame } = await import('./demo/PhoneFrame')
    if (shouldFrame()) {
      await import('./demo/phone-frame.css')
      root.render(<PhoneFrame />)
      return
    }
  }
  root.render(
    <StrictMode>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>,
  )
}
start()
