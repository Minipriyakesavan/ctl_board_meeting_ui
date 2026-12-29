import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, type DocGroup } from '../api'
import { cardStyle, colors, pill } from '../ui/theme'
import { DocumentViewer } from '../ui/DocumentViewer'
import { openFile } from '../ui/FilePreview'
import { Loading } from '../ui/Loading'

const extColor: Record<string, { fg: string; bg: string }> = {
  PDF: { fg: '#A23B2A', bg: '#F7E4DF' },
  DOCX: { fg: '#2F5D8A', bg: '#E3ECF5' },
  DOC: { fg: '#2F5D8A', bg: '#E3ECF5' },
  XLSX: { fg: '#2E6B3A', bg: '#E2F0E4' },
  XLS: { fg: '#2E6B3A', bg: '#E2F0E4' },
  PPTX: { fg: '#8A5A12', bg: '#F6EBD3' },
}
const OTHER = 'Other'
const yearOf = (g: DocGroup | undefined) => (g?.year ? String(g.year) : OTHER)

const statusPillTone: Record<string, { label: string } & { fg: string; bg: string }> = {
  ready: { label: 'Ready for questions', ...pill.green },
  attention: { label: 'Original only', ...pill.amber },
  reading: { label: 'Reading…', ...pill.amber },
  // Uploads are kept with the meeting, not read into Ask the assistant.
  upload: { label: 'Uploaded', ...pill.blue },
  // Written in Ask the assistant and sent: opens there, not searched by the assistant.
  report: { label: 'Sent report', ...pill.green },
}

export function DocumentsPage() {
  const [groups, setGroups] = useState<DocGroup[] | null>(null)
  const [error, setError] = useState('')
  const [viewing, setViewing] = useState<string | null>(null)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  // ?folder=… (from a meeting page): that meeting's folder, found and open.
  const [query, setQuery] = useState(params.get('folder') ?? '')
  const [year, setYear] = useState('')
  // The newest meeting of the chosen year starts open; the rest are one click away.
  const [open, setOpen] = useState<Record<string, boolean>>({})

  const load = () => {
    setError('')
    api
      .documents()
      .then((g) => {
        setGroups(g)
        const first = yearOf(g[0])
        setYear((y) => y || first)
        setOpen((o) =>
          Object.keys(o).length ? o : Object.fromEntries(g.map((x, i) => [x.group, i === 0])),
        )
      })
      .catch(() => setError('The documents could not be loaded. Try again in a moment.'))
  }
  useEffect(load, [])
  // ?file=… (a "sent you a report" notice): open that file straight away, once.
  const fileParam = Number(params.get('file'))
  useEffect(() => {
    if (!fileParam) return
    openFile(fileParam)
    setParams({}, { replace: true })
  }, [fileParam, setParams])

  // Years newest first, like the Meetings page; folders without a date go under "Other".
  const years = [...new Set((groups ?? []).map(yearOf))].sort((a, b) =>
    a === OTHER ? 1 : b === OTHER ? -1 : b.localeCompare(a),
  )
  const q = query.trim().toLowerCase()
  const inYear = (groups ?? []).filter((g) => q || yearOf(g) === year)
  const shown = inYear
    .map((g) => ({
      ...g,
      docs: q
        ? g.docs.filter(
            (d) => d.name.toLowerCase().includes(q) || g.group.toLowerCase().includes(q),
          )
        : g.docs,
    }))
    .filter((g) => g.docs.length > 0 || !q)
  const total = shown.reduce((n, g) => n + g.docs.length, 0)

  return (
    <main
      style={{
        maxWidth: 1000,
        margin: '0 auto',
        padding: '40px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 22,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0, letterSpacing: '-.01em' }}>
          Board documents
        </h1>
        <div style={{ fontSize: 18, color: colors.secondary }}>
          Every board paper, grouped by meeting. Ask the assistant can search inside all of them.
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            fontSize: 16,
            fontWeight: 600,
          }}
        >
          Year
          <select
            aria-label="Choose a year"
            value={year}
            disabled={!!q || !groups}
            onChange={(e) => {
              setYear(e.target.value)
              const firstOfYear = (groups ?? []).find((g) => yearOf(g) === e.target.value)
              if (firstOfYear) setOpen((o) => ({ ...o, [firstOfYear.group]: true }))
            }}
            style={{
              minHeight: 54,
              minWidth: 160,
              padding: '0 14px',
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: 10,
              fontSize: 17,
              fontFamily: 'inherit',
              background: '#fff',
            }}
          >
            {years.map((y) => {
              const n = (groups ?? []).filter((g) => yearOf(g) === y).length
              return (
                <option key={y} value={y}>
                  {y} ({n} meeting{n === 1 ? '' : 's'})
                </option>
              )
            })}
          </select>
        </label>
        <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column' }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by file name or meeting, e.g. budget, minutes, May 2026"
            aria-label="Search documents"
            style={{
              height: 54,
              padding: '0 16px',
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: 10,
              fontSize: 17,
            }}
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            ...cardStyle,
            fontSize: 17,
            color: '#A23B2A',
            display: 'flex',
            gap: 12,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ flex: '1 1 260px' }}>{error}</span>
          <button
            onClick={load}
            style={{
              minHeight: 50,
              padding: '0 18px',
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: 10,
              background: '#fff',
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      )}
      {groups && !q && (
        <div style={{ fontSize: 16, color: colors.secondary }}>
          {shown.length} meeting folder{shown.length === 1 ? '' : 's'} in {year}. Search looks in
          every year.
        </div>
      )}
      {!groups && !error && <Loading text="Loading the documents…" />}
      {groups && q && (
        <div role="status" style={{ fontSize: 16, color: colors.secondary }}>
          {total === 0
            ? `No documents match “${query}”.`
            : `${total} document${total === 1 ? '' : 's'} found.`}
        </div>
      )}

      {shown.map((g) => {
        const isOpen = q ? true : !!open[g.group]
        return (
          <div
            key={g.group}
            style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 4 }}
          >
            <button
              onClick={() => setOpen({ ...open, [g.group]: !isOpen })}
              aria-expanded={isOpen}
              disabled={!!q}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                background: 'none',
                border: 'none',
                padding: 0,
                minHeight: 44,
                cursor: q ? 'default' : 'pointer',
                fontFamily: 'inherit',
                textAlign: 'left',
                color: colors.ink,
              }}
            >
              <span style={{ fontSize: 20, fontWeight: 600 }}>
                {g.group}{' '}
                <span style={{ fontSize: 16, fontWeight: 400, color: colors.secondary }}>
                  · {g.docs.length} file{g.docs.length === 1 ? '' : 's'}
                </span>
              </span>
              {!q && (
                <span
                  style={{ fontSize: 15, fontWeight: 600, color: colors.primary, flexShrink: 0 }}
                >
                  {isOpen ? 'Close ▲' : 'Open ▼'}
                </span>
              )}
            </button>
            {isOpen && g.docs.length === 0 && (
              <div
                style={{
                  fontSize: 16,
                  color: colors.secondary,
                  padding: '12px 0',
                  borderTop: '1px solid #EEF0F3',
                }}
              >
                No files yet. The agenda file, reports and papers for this meeting appear here as
                they are uploaded.
              </div>
            )}
            {isOpen &&
              g.docs.map((d) => {
                const ext = extColor[d.type] ?? extColor.PDF
                const stp = d.report_id
                  ? statusPillTone.report
                  : d.file_id
                    ? statusPillTone.upload
                    : (statusPillTone[d.status] ?? statusPillTone.ready)
                return (
                  <div key={d.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 16,
                        flexWrap: 'wrap',
                        padding: '14px 0',
                        borderTop: '1px solid #EEF0F3',
                      }}
                    >
                      <span
                        style={{
                          width: 40,
                          height: 48,
                          borderRadius: 6,
                          background: ext.bg,
                          color: ext.fg,
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: 12,
                          fontWeight: 600,
                          flexShrink: 0,
                        }}
                      >
                        {d.type}
                      </span>
                      <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                        <div style={{ fontSize: 17, fontWeight: 600, wordBreak: 'break-word' }}>
                          {d.name}
                        </div>
                        {d.note && (
                          <div style={{ fontSize: 15, color: colors.secondary }}>{d.note}</div>
                        )}
                      </div>
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          padding: '4px 12px',
                          borderRadius: 14,
                          color: stp.fg,
                          background: stp.bg,
                        }}
                      >
                        {stp.label}
                      </span>
                      <button
                        onClick={() =>
                          d.report_id
                            ? navigate(`/chat?report=${d.report_id}`)
                            : d.file_id
                              ? openFile(d.file_id)
                              : setViewing(d.id)
                        }
                        aria-label={`Open ${d.name}`}
                        style={{
                          minHeight: 50,
                          padding: '0 16px',
                          border: `1px solid ${colors.borderStrong}`,
                          borderRadius: 9,
                          background: '#fff',
                          fontSize: 15,
                          cursor: 'pointer',
                        }}
                      >
                        Open
                      </button>
                    </div>
                    {d.attention_note && (
                      <div
                        style={{
                          background: pill.amber.bg,
                          color: pill.amber.fg,
                          borderRadius: 10,
                          padding: '12px 14px',
                          fontSize: 15,
                          lineHeight: 1.5,
                        }}
                      >
                        {d.attention_note}
                      </div>
                    )}
                  </div>
                )
              })}
          </div>
        )
      })}

      {viewing && <DocumentViewer file={viewing} onClose={() => setViewing(null)} />}
    </main>
  )
}
