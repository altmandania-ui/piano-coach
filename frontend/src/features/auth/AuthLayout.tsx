import type { ReactNode } from 'react'
import Pipo from '../../ui/Pipo'

/** Entry screens: the app's name on a framed "edition cover", the keyboard along its foot. */
export default function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="auth-page">
      <header className="auth-hero">
        <div className="cover-frame">
          <Pipo mood="cheer" size={96} className="hero-pipo" />
          <p className="cover-title">פיפו</p>
          <p className="cover-sub">המאמן שלך לפסנתר, בין שיעור לשיעור.</p>
        </div>
        <div className="hero-keys" aria-hidden="true">
          {Array.from({ length: 15 }, (_, i) => <span key={i} className="hero-key" />)}
        </div>
      </header>
      <main className="auth-card">
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
      </main>
    </div>
  )
}
