/**
 * On a computer, the GitHub Pages demo shows the app inside a phone, the way students and parents will see it.
 * The phone is an iframe of this same page (marked with ?framed), so the app inside runs at phone width.
 * Phones, and the page inside the frame, get the app directly.
 */
export function shouldFrame(): boolean {
  if (window.self !== window.top) return false
  if (new URLSearchParams(window.location.search).has('framed')) return false
  return window.matchMedia('(min-width: 720px) and (min-height: 640px)').matches
}

function framedUrl(): string {
  const url = new URL(window.location.href)
  url.searchParams.set('framed', '1')
  return url.pathname + url.search + url.hash
}

export default function PhoneFrame() {
  return (
    <div className="phone-stage" dir="rtl">
      <div className="phone-side">
        <h1>פיפו</h1>
        <p>אפליקציה לתלמידי פסנתר, להורים ולמורה. זו גרסת הדגמה עם נתונים מומצאים: בוחרים משתמש ולוחצים.</p>
        <p className="phone-side-note">השינויים נשמרים רק בלשונית הזו. בטלפון האתר נפתח בלי המסגרת.</p>
      </div>
      <div className="phone">
        <div className="phone-notch" aria-hidden="true" />
        <iframe className="phone-screen" src={framedUrl()} title="פיפו בטלפון" allow="microphone" />
      </div>
    </div>
  )
}
