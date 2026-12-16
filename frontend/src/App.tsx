import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router'
import type { Role } from './api'
import { useAuth } from './useAuth'
import AppLayout from './components/AppLayout'
import Account from './pages/Account'
import Children from './pages/Children'
import Login from './pages/Login'
import MyProgress from './pages/MyProgress'
import Register from './pages/Register'
import StudentDetail from './pages/StudentDetail'
import StudentList from './pages/StudentList'
import StudentPractice from './pages/StudentPractice'
import FamilySchedule from './pages/FamilySchedule'
import TeacherSchedule from './pages/TeacherSchedule'

const HOME: Record<Role, string> = { teacher: '/students', student: '/practice', parent: '/children' }

function RequireRole({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />
  return children
}

function TeacherStudentPage() {
  const { id } = useParams()
  return <StudentDetail key={id} studentId={Number(id)} canEdit backTo="/students" showCode />
}

export default function App() {
  const { user, loading } = useAuth()
  if (loading) return <div className="splash" aria-busy="true" />

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <Register />} />
      <Route element={<RequireRole><AppLayout /></RequireRole>}>
        <Route index element={user ? <Navigate to={HOME[user.role]} replace /> : null} />
        <Route path="students" element={<RequireRole roles={['teacher']}><StudentList /></RequireRole>} />
        <Route path="students/:id" element={<RequireRole roles={['teacher']}><TeacherStudentPage /></RequireRole>} />
        <Route path="practice" element={<RequireRole roles={['student']}><StudentPractice /></RequireRole>} />
        <Route path="progress" element={<RequireRole roles={['student']}><MyProgress /></RequireRole>} />
        <Route path="children/:id?" element={<RequireRole roles={['parent']}><Children /></RequireRole>} />
        <Route path="schedule" element={user?.role === 'teacher' ? <TeacherSchedule /> : <FamilySchedule />} />
        <Route path="account" element={<Account />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
