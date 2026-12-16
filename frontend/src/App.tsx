import { useState } from 'react'
import StudentPractice from './pages/StudentPractice'
import TeacherDashboard from './pages/TeacherDashboard'

type View = 'teacher' | 'student'

export default function App() {
  const [view, setView] = useState<View>('student')
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true" className="brand-mark">
            <rect width="32" height="32" rx="7" />
            <g className="keys"><rect x="5" y="7" width="6" height="18" rx="1.5" /><rect x="13" y="7" width="6" height="18" rx="1.5" /><rect x="21" y="7" width="6" height="18" rx="1.5" /></g>
            <g className="sharps"><rect x="9" y="7" width="4" height="11" rx="1" /><rect x="17" y="7" width="4" height="11" rx="1" /></g>
          </svg>
          <h1>מאמן פסנתר</h1>
        </div>
        <nav className="tabs" aria-label="תצוגה">
          <button aria-pressed={view === 'student'} onClick={() => setView('student')}>תלמיד/ה</button>
          <button aria-pressed={view === 'teacher'} onClick={() => setView('teacher')}>מורה</button>
        </nav>
      </header>
      <main>{view === 'teacher' ? <TeacherDashboard /> : <StudentPractice />}</main>
    </div>
  )
}
