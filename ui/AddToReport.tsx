// "Add to supporting files": a file someone sent goes into your draft in Ask the assistant →
// Generate a report (your latest draft for this meeting, or a new one), ready to write from.
import { useState, type CSSProperties } from 'react'
import { api } from '../api'
import { colors } from './theme'

export function AddToReport({
  meetingId,
  source,
  name,
  style,
}: {
  meetingId: string | null
  source: { file_id?: number; report_id?: number; document_id?: number }
  name: string
  style: CSSProperties
}) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ id: number; title: string; created: boolean } | null>(null)
  const [error, setError] = useState('')

  async function add() {
    setBusy(true)
    setError('')
    try {
      const out = await api.collectForReport(meetingId, source)
      setDone({ id: out.report.id, title: out.report.title, created: out.created })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the file.')
    } finally {
      setBusy(false)
    }
  }

  if (done)
    return (
      <span role="status" style={{ fontSize: 15, color: '#2E6B3A' }}>
        ✓ Added to {done.created ? 'a new' : 'your'} draft report “{done.title}”.{' '}
        <a
          href={`${import.meta.env.BASE_URL}chat?report=${done.id}`}
          style={{ color: colors.primary, fontWeight: 600 }}
        >
          Open it in Generate a report
        </a>
      </span>
    )
  return (
    <>
      <button
        style={style}
        disabled={busy}
        aria-label={`Add ${name} to supporting files`}
        onClick={() => void add()}
      >
        {busy ? 'Adding…' : 'Add to supporting files'}
      </button>
      {error && (
        <span role="alert" style={{ fontSize: 15, color: '#A23B2A' }}>
          {error}
        </span>
      )}
    </>
  )
}
