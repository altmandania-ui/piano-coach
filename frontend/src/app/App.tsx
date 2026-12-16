import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useParams, useSearchParams } from 'react-router'
import type { Role } from '../api/client'
import { useAuth } from '../features/auth/useAuth'
import AppLayout from './AppLayout'
import Account from '../features/account/Account'
import Children from '../features/students/Children'
import Login from '../features/auth/Login'
import MyProgress from '../features/students/MyProgress'
import Register from '../features/auth/Register'
import StudentDetail from '../features/students/StudentDetail'
import StudentList from '../features/students/StudentList'
import StudentPractice from '../features/practice/StudentPractice'
import FamilySchedule from '../features/schedule/FamilySchedule'
import TeacherSchedule from '../features/schedule/TeacherSchedule'
import TeacherToday from '../features/today/TeacherToday'
import LessonRecorder from '../features/lessons/LessonRecorder'
import FamilyPayments from '../features/billing/FamilyPayments'
import TeacherPayments from '../features/billing/TeacherPayments'
import Messages from '../features/messages/Messages'
import RecordFlow from '../features/practice/RecordFlow'
import SessionReport from '../features/reports/SessionReport'
import StudentProgress from '../features/students/StudentProgress'
import NewTask from '../features/homework/NewTask'
import TaskView from '../features/homework/TaskView'

const HOME: Record<Role, string> = { teacher: '/today', student: '/practice', parent: '/children' }

function RequireRole({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />
  return children
}

function TeacherStudentPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const tab = params.get('tab') === 'recordings' ? 'recordings' : undefined
  return <StudentDetail key={id} studentId={Number(id)} canEdit backTo="/students" showCode initialTab={tab} />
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
        <Route path="today" element={<RequireRole roles={['teacher']}><TeacherToday /></RequireRole>} />
        <Route path="lessons/:id/record" element={<RequireRole roles={['teacher']}><LessonRecorder /></RequireRole>} />
        <Route path="students" element={<RequireRole roles={['teacher']}><StudentList /></RequireRole>} />
        <Route path="students/:id" element={<RequireRole roles={['teacher']}><TeacherStudentPage /></RequireRole>} />
        <Route path="students/:id/progress" element={<RequireRole roles={['teacher']}><StudentProgress /></RequireRole>} />
        <Route path="students/:id/tasks/new" element={<RequireRole roles={['teacher']}><NewTask /></RequireRole>} />
        <Route path="students/:id/tasks/:taskId" element={<RequireRole roles={['teacher']}><TaskView /></RequireRole>} />
        <Route path="practice/record" element={<RequireRole roles={['student']}><RecordFlow /></RequireRole>} />
        <Route path="practice/tasks/:taskId" element={<RequireRole roles={['student']}><TaskView /></RequireRole>} />
        <Route path="children/:id/week" element={<RequireRole roles={['parent']}><StudentProgress /></RequireRole>} />
        <Route path="children/:id/tasks/:taskId" element={<RequireRole roles={['parent']}><TaskView /></RequireRole>} />
        <Route path="children/:id/details" element={<RequireRole roles={['parent']}><Children details /></RequireRole>} />
        <Route path="report/:sessionId" element={<SessionReport />} />
        <Route path="practice" element={<RequireRole roles={['student']}><StudentPractice /></RequireRole>} />
        <Route path="progress" element={<RequireRole roles={['student']}><MyProgress /></RequireRole>} />
        <Route path="children/:id?" element={<RequireRole roles={['parent']}><Children /></RequireRole>} />
        <Route path="schedule" element={user?.role === 'teacher' ? <TeacherSchedule /> : <FamilySchedule />} />
        <Route path="payments" element={<RequireRole roles={['teacher', 'parent']}>{user?.role === 'teacher' ? <TeacherPayments /> : <FamilyPayments />}</RequireRole>} />
        <Route path="messages/:studentId?" element={<Messages />} />
        <Route path="account" element={<Account />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
