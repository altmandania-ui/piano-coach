import { useState } from 'react'
import StudentPractice from './pages/StudentPractice'
import TeacherDashboard from './pages/TeacherDashboard'

type View = 'teacher' | 'student'

export default function App() {
  const [view, setView] = useState<View>('teacher')
  return (
    <div className="app">
      <header className="topbar">
        <h1>Piano Coach</h1>
        <nav>
          <button className={view === 'teacher' ? 'active' : ''} onClick={() => setView('teacher')}>Teacher</button>
          <button className={view === 'student' ? 'active' : ''} onClick={() => setView('student')}>Student</button>
        </nav>
      </header>
      <main>{view === 'teacher' ? <TeacherDashboard /> : <StudentPractice />}</main>
    </div>
  )
}
