import type { ReactNode } from 'react'
import { DEMO } from '../../api/client'
import Avatar from '../../ui/pipo/Avatar'
import wordmark from '../../assets/pipo-ui/wordmark.svg'

/**
 * Entry screens, Figma "Pipo / Welcome • כניסה": the wordmark, Pipo jumping in a spotlight with notes and confetti,
 * and a light sheet rising over the lavender with the title and whatever the screen asks for.
 */
export default function AuthLayout({ title, subtitle, children, footnote }: {
  title: string; subtitle: string; children: ReactNode; footnote?: ReactNode
}) {
  return (
    <div className="auth-page entry-page">
      <header className="entry-hero">
        <div className="entry-top">
          <img className="entry-wordmark" src={wordmark} width={104} height={44} alt="Pipo" />
          {DEMO && <span className="entry-demo">גרסת הדגמה</span>}
        </div>
        <div className="entry-stage" aria-hidden="true">
          <span className="entry-spotlight" />
          <span className="entry-shadow" />
          <Avatar state="jump" size={230} className="entry-pipo is-hop" />
          <span className="entry-note is-a">♫</span>
          <span className="entry-note is-b">♪</span>
          <i className="entry-dot is-a" /><i className="entry-dot is-b" /><i className="entry-dot is-c" /><i className="entry-dot is-d" />
        </div>
      </header>
      <main className="entry-sheet">
        <h1>{title}</h1>
        <p className="entry-sub">{subtitle}</p>
        {children}
        {footnote && <p className="entry-footnote">{footnote}</p>}
      </main>
    </div>
  )
}
