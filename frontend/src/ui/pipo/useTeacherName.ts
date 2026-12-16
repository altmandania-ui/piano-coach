import { useEffect, useState } from 'react'
import { studioApi } from '../../api/studio'
import { firstName } from './format'

let cached: Promise<string> | null = null

/** The teacher's first name ("ילנה"), for lines like "המשימה של ילנה"; "המורה" until it is known. */
export function useTeacherName(): string {
  const [name, setName] = useState('המורה')
  useEffect(() => {
    cached ??= studioApi.location().then((l) => firstName(l.teacher_name) || 'המורה').catch(() => 'המורה')
    let live = true
    cached.then((n) => { if (live) setName(n) })
    return () => { live = false }
  }, [])
  return name
}
