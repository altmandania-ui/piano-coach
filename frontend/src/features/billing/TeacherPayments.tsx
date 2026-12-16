import { useCallback, useEffect, useState } from 'react'
import { billingApi, familyName, israelToday, METHOD_LABEL, shekels, type Family, type Ledger, type PaymentMethod } from '../../api/billing'
import LedgerView, { BalanceLine } from './LedgerView'

function PaymentForm({ family, onSaved }: { family: Family; onSaved: () => void }) {
  const [studentId, setStudentId] = useState(family.students[0].id)
  const [amount, setAmount] = useState(family.balance > 0 ? String(family.balance) : '')
  const [paidOn, setPaidOn] = useState(israelToday)
  const [method, setMethod] = useState<PaymentMethod>('bit')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await billingApi.addPayment({ student_id: studentId, amount: Number(amount), paid_on: paidOn, method, note: note.trim() || null })
      setNote('')
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <form className="payment-form" onSubmit={submit}>
      <h4>רישום תשלום שהתקבל</h4>
      <div className="field-row">
        <label className="field">
          <span>סכום (₪)</span>
          <input type="number" inputMode="numeric" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>תאריך</span>
          <input type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </label>
      </div>
      <fieldset className="method-picker">
        <legend>איך שולם</legend>
        {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => (
          <label key={m} className={`chip ${method === m ? 'checked' : ''}`}>
            <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} />
            {METHOD_LABEL[m]}
          </label>
        ))}
      </fieldset>
      {family.students.length > 1 && (
        <label className="field">
          <span>על שם</span>
          <select value={studentId} onChange={(e) => setStudentId(Number(e.target.value))}>
            {family.students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      <label className="field">
        <span>הערה (לא חובה)</span>
        <input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="למשל: תשלום על דצמבר" />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary">שמירת התשלום</button>
    </form>
  )
}

function DefaultPrice() {
  const [price, setPrice] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => { billingApi.getSettings().then((s) => setPrice(String(s.default_lesson_price))).catch(() => undefined) }, [])
  async function save(e: React.FormEvent) {
    e.preventDefault()
    await billingApi.setSettings(Number(price))
    setSaved(true)
  }
  return (
    <form className="panel default-price" onSubmit={save}>
      <label className="field">
        <span>מחיר שיעור רגיל (₪)</span>
        <input type="number" inputMode="numeric" min={0} required value={price} onChange={(e) => { setPrice(e.target.value); setSaved(false) }} />
        <small className="muted">לתלמידים בלי מחיר משלהם. שינוי המחיר לא משנה חיובים קודמים.</small>
      </label>
      <button className="btn">{saved ? 'נשמר' : 'שמירה'}</button>
    </form>
  )
}

/** The teacher's money screen: every family's balance, and one family's ledger at a time. */
export default function TeacherPayments() {
  const [families, setFamilies] = useState<Family[]>([])
  const [openKey, setOpenKey] = useState<number | null>(null)
  const [ledger, setLedger] = useState<Ledger | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadFamilies = useCallback(() => {
    billingApi.families().then(setFamilies).catch((e) => setError(e.message))
  }, [])
  useEffect(loadFamilies, [loadFamilies])

  const loadLedger = useCallback((key: number) => {
    billingApi.ledger(key).then(setLedger).catch((e) => setError(e.message))
  }, [])

  function toggle(key: number) {
    setLedger(null)
    if (openKey === key) return setOpenKey(null)
    setOpenKey(key)
    loadLedger(key)
  }

  function refresh() {
    loadFamilies()
    if (openKey) loadLedger(openKey)
  }

  const owed = families.reduce((sum, f) => sum + Math.max(0, f.balance), 0)

  return (
    <div className="page narrow-page payments">
      <h1>תשלומים</h1>
      <p className="muted">מעקב בלבד: התשלום עצמו נעשה מחוץ לאפליקציה.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="payments-total">סך הכול פתוח: <strong>{shekels(owed)}</strong></p>

      <ul className="family-list">
        {families.map((f) => (
          <li key={f.key} className={openKey === f.key ? 'open' : ''}>
            <button className="family-row" aria-expanded={openKey === f.key} onClick={() => toggle(f.key)}>
              <span className="family-name">
                <strong>{familyName(f)}</strong>
                {f.parent_names.length > 0 && <small className="muted">{f.parent_names.join(', ')}</small>}
              </span>
              <span className={`family-balance ${f.balance > 0 ? 'owes' : f.balance < 0 ? 'ahead' : 'settled'}`}>
                {f.charged === 0 && f.paid === 0 ? 'אין חיובים עדיין' : f.balance === 0 ? 'שולם' : `${f.balance < 0 ? 'זכות ' : ''}${shekels(f.balance)}`}
              </span>
            </button>
            {openKey === f.key && ledger && (
              <div className="family-detail">
                <BalanceLine balance={ledger.family.balance} />
                <p className="muted small">מחיר לשיעור: {ledger.family.students.map((s) => `${s.name} ${shekels(s.lesson_price)}`).join(' · ')}</p>
                <PaymentForm key={ledger.family.balance} family={ledger.family} onSaved={refresh} />
                <LedgerView ledger={ledger} onDeletePayment={async (id) => { await billingApi.deletePayment(id); refresh() }} />
              </div>
            )}
          </li>
        ))}
      </ul>
      <DefaultPrice />
    </div>
  )
}
