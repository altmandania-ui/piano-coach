import { useEffect, useState } from 'react'
import { studioApi, type Location } from '../../api/studio'

/** Where lessons happen, with one-tap navigation. Shows nothing until the teacher has entered an address. */
export default function LocationCard({ compact = false }: { compact?: boolean }) {
  const [location, setLocation] = useState<Location | null>(null)
  useEffect(() => { studioApi.location().then(setLocation).catch(() => undefined) }, [])
  if (!location?.address) return null
  return (
    <section className={compact ? 'location compact' : 'panel location'} aria-label="איפה השיעורים">
      {!compact && <h3>איפה השיעורים</h3>}
      <p className="location-address">{location.address}</p>
      {location.address_note && <p className="muted small">{location.address_note}</p>}
      <div className="form-actions">
        <a className="btn small" href={location.waze_url!} target="_blank" rel="noreferrer">ניווט ב-Waze</a>
        <a className="btn small ghost" href={location.maps_url!} target="_blank" rel="noreferrer">Google Maps</a>
      </div>
    </section>
  )
}

/** The teacher enters the address once. */
export function LocationForm() {
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    studioApi.location().then((l) => { setAddress(l.address ?? ''); setNote(l.address_note ?? '') }).catch(() => undefined)
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    try {
      await studioApi.setLocation(address, note)
      setSaved(true)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <form className="panel stack-form" onSubmit={save}>
      <h3>כתובת השיעורים</h3>
      <p className="muted small">המשפחות רואות אותה ליד השיעורים, עם כפתור ניווט ב-Waze וב-Google Maps.</p>
      <label className="field">
        <span>כתובת</span>
        <input maxLength={200} value={address} onChange={(e) => { setAddress(e.target.value); setSaved(false) }} placeholder="רחוב, מספר, עיר" autoComplete="street-address" />
      </label>
      <label className="field">
        <span>הערה (לא חובה)</span>
        <input maxLength={200} value={note} onChange={(e) => { setNote(e.target.value); setSaved(false) }} placeholder="למשל: קומה 2, הדלת השמאלית" />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn">{saved ? 'נשמר' : 'שמירת הכתובת'}</button>
    </form>
  )
}
