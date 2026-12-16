import { useEffect, useRef, useState } from 'react'
import { api, type Assignment } from '../api/client'

/** "Which page": the book and page the teacher set, and a photo of the page that opens full screen. */
export default function ScorePage({ assignment, compact = false }: { assignment: Assignment; compact?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  const [zoomed, setZoomed] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const hasImage = Boolean(assignment.score_image_path)

  useEffect(() => {
    if (!hasImage) return
    let made: string | null = null
    let alive = true
    api.scoreImageUrl(assignment.id).then((u) => {
      made = u
      if (alive) setUrl(u)
      else URL.revokeObjectURL(u)
    }).catch(() => alive && setUrl(null))
    return () => {
      alive = false
      setUrl(null)
      if (made) URL.revokeObjectURL(made)
    }
  }, [assignment.id, assignment.score_image_path, hasImage])

  const { book, pages } = assignment
  if (!book && !pages && !hasImage) return null
  // Page ranges like 12–13 must stay left to right inside Hebrew text.
  const page = pages && <span className="score-pages">עמוד <bdi dir="ltr">{pages}</bdi></span>
  const where = (book || pages) && <>{book && <span className="score-book">{book}</span>}{page}</>

  return (
    <div className={`score-page ${compact ? 'is-compact' : ''}`}>
      {url && (
        <button type="button" className="score-thumb" onClick={() => { setZoomed(false); dialog.current?.showModal() }}
          aria-label="פתיחת צילום התווים במסך מלא">
          <img src={url} alt="" />
        </button>
      )}
      {where && <p className="score-where">{where}</p>}
      {url && (
        <dialog ref={dialog} className="score-viewer" aria-label={`התווים של ${assignment.piece_title}`}
          onClick={(e) => e.target === dialog.current && dialog.current.close()}>
          <div className="score-viewer-bar">
            <strong>{assignment.piece_title}</strong>
            {where && <span>{where}</span>}
            <button type="button" className="btn ghost" onClick={() => setZoomed(!zoomed)}>{zoomed ? 'התאמה למסך' : 'הגדלה'}</button>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>סגירה</button>
          </div>
          <div className={`score-viewer-body ${zoomed ? 'is-zoomed' : ''}`}>
            <img src={url} alt={`צילום התווים של ${assignment.piece_title}`} />
          </div>
        </dialog>
      )}
    </div>
  )
}
