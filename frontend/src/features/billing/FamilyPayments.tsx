import { useEffect, useState } from 'react'
import { billingApi, familyName, shekels, type Ledger } from '../../api/billing'
import { useAuth } from '../auth/useAuth'
import LedgerView, { BalanceLine } from './LedgerView'

/** A parent's view of what they owe: one ledger for all their children together. */
export default function FamilyPayments() {
  const { user } = useAuth()
  const [ledger, setLedger] = useState<Ledger | null>(null)
  const [error, setError] = useState<string | null>(null)
  const firstChild = user?.students[0]?.id

  useEffect(() => {
    if (firstChild) billingApi.ledger(firstChild).then(setLedger).catch((e) => setError(e.message))
  }, [firstChild])

  if (!firstChild) return <div className="page"><p className="muted">עוד לא קושרו ילדים לחשבון.</p></div>
  return (
    <div className="page narrow-page payments">
      <h1>תשלומים</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {ledger && (
        <>
          <section className="panel">
            <h2 className="family-title">{familyName(ledger.family)}</h2>
            <BalanceLine balance={ledger.family.balance} />
            <p className="muted small">
              מחיר לשיעור: {ledger.family.students.map((s) => `${s.name} ${shekels(s.lesson_price)}`).join(' · ')}.
              ביטול ביום השיעור עצמו מחויב; ביטול לפני כן לא.
            </p>
          </section>
          <section className="panel">
            <h2>פירוט</h2>
            <LedgerView ledger={ledger} />
          </section>
        </>
      )}
    </div>
  )
}
