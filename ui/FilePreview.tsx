// Uploaded files (agenda file, supporting papers, executive and consolidated reports) open in the
// same viewer as the Documents section: their original pages, with Highlight, Add note and Comment.
// Any screen opens one with openFile(id); <FilePreviewHost /> in App shows it.
import { useEffect, useState } from 'react'
import { DocumentViewer } from './DocumentViewer'

const OPEN_FILE = 'ctl-open-file'

export function openFile(id: number) {
  window.dispatchEvent(new CustomEvent<number>(OPEN_FILE, { detail: id }))
}

export function FilePreviewHost() {
  const [id, setId] = useState<number | null>(null)
  useEffect(() => {
    const open = (e: Event) => setId((e as CustomEvent<number>).detail)
    window.addEventListener(OPEN_FILE, open)
    return () => window.removeEventListener(OPEN_FILE, open)
  }, [])
  return id === null ? null : (
    <DocumentViewer key={id} file={`f-${id}`} onClose={() => setId(null)} />
  )
}
