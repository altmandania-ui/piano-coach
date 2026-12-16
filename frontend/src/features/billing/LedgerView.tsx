import { shekels, type Ledger } from '../../api/billing'

const thisYear = new Date().getFullYear()
/** "14 בדצמ׳", with the year only when it isn't this year. */
const fmtDay = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`)
  return d.toLocaleDateString('he-IL', { day: 'numeric', month: 'short', ...(d.getFullYear() !== thisYear ? { year: 'numeric' } : {}) })
}

export function BalanceLine({ balance }: { balance: number }) {
  if (balance > 0) return <p className="balance owes">יתרה לתשלום: <strong>{shekels(balance)}</strong></p>
  if (balance < 0) return <p className="balance ahead">שולם מראש: <strong>{shekels(balance)}</strong></p>
  return <p className="balance settled">הכול שולם</p>
}

/** A family's charges and payments, newest first. The teacher can remove a payment entered by mistake. */
export default function LedgerView({ ledger, onDeletePayment }: { ledger: Ledger; onDeletePayment?: (id: number) => void }) {
  const showChild = ledger.family.students.length > 1
  if (ledger.entries.length === 0) return <p className="muted">עוד אין חיובים או תשלומים.</p>
  return (
    <table className="ledger">
      <caption className="visually-hidden">חיובים ותשלומים</caption>
      <thead>
        <tr><th scope="col">תאריך</th><th scope="col">פירוט</th><th scope="col">סכום</th>{onDeletePayment && <th scope="col"><span className="visually-hidden">פעולות</span></th>}</tr>
      </thead>
      <tbody>
        {ledger.entries.map((e, i) => (
          <tr key={i} className={e.kind}>
            <td>{fmtDay(e.on)}</td>
            <td>{e.description}{showChild && e.kind === 'charge' ? ` · ${e.student_name}` : ''}</td>
            <td className="amount" dir="ltr">{e.kind === 'payment' ? '−' : ''}{shekels(e.amount)}</td>
            {onDeletePayment && (
              <td>{e.payment_id && <button className="link-btn" onClick={() => onDeletePayment(e.payment_id!)} aria-label={`מחיקת התשלום מ-${fmtDay(e.on)}`}>מחיקה</button>}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
