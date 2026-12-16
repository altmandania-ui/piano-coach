import { useAuth } from '../auth/useAuth'
import StudentDetail from './StudentDetail'

export default function MyProgress() {
  const { user } = useAuth()
  const id = user?.students[0]?.id
  return id ? <StudentDetail studentId={id} canEdit={false} /> : null
}
