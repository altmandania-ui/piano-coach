import type { ReactNode } from 'react'
import BrandMark from './BrandMark'

export default function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="auth-page">
      <div className="auth-hero" aria-hidden="true">
        <div className="hero-keys">
          {Array.from({ length: 14 }, (_, i) => <span key={i} className="hero-key" />)}
        </div>
      </div>
      <main className="auth-card">
        <div className="auth-brand"><BrandMark /> <span>מאמן פסנתר</span></div>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
      </main>
    </div>
  )
}
