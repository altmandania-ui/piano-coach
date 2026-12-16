import { Navigate, useParams, NavLink } from 'react-router'
import { useAuth } from '../auth/useAuth'
import StudentDetail from './StudentDetail'

/** Parent view: their child's lessons, assignments and recordings (read only). */
export default function Children() {
  const { user } = useAuth()
  const { id } = useParams()
  const children = user?.students ?? []
  if (children.length === 0) return <div className="page"><p className="muted">עוד לא קושרו ילדים לחשבון. אפשר להוסיף ילד/ה בעמוד החשבון.</p></div>
  const current = children.find((c) => String(c.id) === id)
  if (!current) return <Navigate to={`/children/${children[0].id}`} replace />
  return (
    <>
      {children.length > 1 && (
        <nav className="child-switch" aria-label="בחירת ילד/ה">
          {children.map((c) => <NavLink key={c.id} to={`/children/${c.id}`}>{c.name}</NavLink>)}
        </nav>
      )}
      <StudentDetail key={current.id} studentId={current.id} canEdit={false} />
    </>
  )
}
