import type { ReactNode } from 'react'
import BrandMark from '../../ui/BrandMark'

/** Entry screens: the app's name on a framed "edition cover", the keyboard along its foot. */
export default function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="auth-page">
      <header className="auth-hero">
        <div className="cover-frame">
          <BrandMark />
          <p className="cover-title">מאמן פסנתר</p>
          <p className="cover-sub">תרגול, שיעורים והתקדמות, בין שיעור לשיעור.</p>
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
