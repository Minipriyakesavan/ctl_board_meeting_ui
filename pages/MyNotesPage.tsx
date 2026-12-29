import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type MeetingNotesSummary, type Note } from '../api'
import { buttonStyle, colors } from '../ui/theme'
import { Collapsible } from '../ui/Collapsible'
import { DocumentViewer } from '../ui/DocumentViewer'
import { Loading } from '../ui/Loading'

const kindPill: Record<string, { label: string; fg: string; bg: string }> = {
  highlight: { label: 'Highlight', fg: '#1F55A5', bg: '#EAF0F9' },
  note: { label: 'Private note', fg: '#3B4046', bg: '#F0F2F5' },
  comment: { label: 'Shared comment', fg: '#2F5D8A', bg: '#E3ECF5' },
}

const has = (q: string, ...texts: string[]) =>
  !q || texts.some((t) => t.toLowerCase().includes(q.toLowerCase()))

export function MyNotesPage() {
  const [notes, setNotes] = useState<Note[]>([])
  const [meetingNotes, setMeetingNotes] = useState<MeetingNotesSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [viewing, setViewing] = useState<string | null>(null)
  const navigate = useNavigate()

  function load() {
    Promise.all([
      api
        .notes()
        .then(setNotes)
        .catch(() => setNotes([])),
      api
        .myMeetingNotes()
        .then(setMeetingNotes)
        .catch(() => setMeetingNotes([])),
    ]).finally(() => setLoading(false))
  }
  useEffect(load, [])

  const filtered = notes.filter((n) => has(query, n.text, n.document_name, n.meeting))
  const byFile = new Map<string, Note[]>()
  for (const n of filtered) byFile.set(n.file, [...(byFile.get(n.file) ?? []), n])
  const meetings = meetingNotes
    .map((m) => ({
      ...m,
      items: m.items.filter((i) => has(query, i.text, i.title, m.meeting_title)),
      general: has(query, m.general, m.meeting_title) ? m.general : '',
    }))
    .filter((m) => m.general || m.items.length)
  const nothing = !loading && byFile.size === 0 && meetings.length === 0

  return (
    <main
      style={{
        maxWidth: 1000,
        margin: '0 auto',
        padding: '32px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0, letterSpacing: '-.01em' }}>
          Private notes
        </h1>
        <div style={{ fontSize: 18, color: colors.secondary, lineHeight: 1.5 }}>
          Your notes from meeting pages, and your highlights, private notes and the comments shared
          with you on board papers. They are not part of the official record.
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search private notes"
          aria-label="Search private notes"
          style={{
            height: 54,
            padding: '0 16px',
            border: `1px solid ${colors.borderStrong}`,
            borderRadius: 10,
            fontSize: 17,
            flex: '1 1 280px',
          }}
        />
        <button
          onClick={() => navigate('/chat')}
          style={{ ...buttonStyle(false), minHeight: 54, padding: '0 20px', fontSize: 16 }}
        >
          Ask the assistant
        </button>
      </div>

      {loading && <Loading />}
      {nothing && (
        <div
          style={{
            border: `1px dashed ${colors.borderStrong}`,
            borderRadius: 14,
            padding: 28,
            fontSize: 17,
            color: colors.secondary,
            textAlign: 'center',
            lineHeight: 1.5,
          }}
        >
          {query
            ? `No notes match "${query}".`
            : 'You have no notes yet. Write notes on a meeting page (Private notes, on the right), or open a board paper under Documents and use Highlight, Add note or Comment.'}
        </div>
      )}

      {meetings.length > 0 && (
        <h2 style={{ fontSize: 22, fontWeight: 600, margin: '8px 0 0' }}>Notes from meetings</h2>
      )}
      {meetings.map((m) => (
        <Collapsible key={m.meeting_id} title={m.meeting_title}>
          <div
            style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
          >
            <div style={{ fontSize: 15, color: colors.secondary }}>Last changed {m.updated}</div>
            <Link
              to={`/real-meetings/${m.meeting_id}`}
              style={{
                ...buttonStyle(false),
                display: 'inline-flex',
                alignItems: 'center',
                textDecoration: 'none',
                color: colors.ink,
                minHeight: 44,
              }}
            >
              Open the meeting
            </Link>
          </div>
          {m.general && (
            <div>
              <div style={{ fontSize: 15, fontWeight: 600, color: colors.secondary }}>
                General notes
              </div>
              <div style={{ fontSize: 17, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                {m.general}
              </div>
            </div>
          )}
          {m.items.map((i, k) => (
            <div key={k}>
              <div style={{ fontSize: 15, fontWeight: 600, color: colors.secondary }}>
                {i.title}
              </div>
              <div style={{ fontSize: 17, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{i.text}</div>
            </div>
          ))}
        </Collapsible>
      ))}

      {byFile.size > 0 && (
        <h2 style={{ fontSize: 22, fontWeight: 600, margin: '8px 0 0' }}>Notes on board papers</h2>
      )}
      {Array.from(byFile.entries()).map(([file, fileNotes]) => (
        <Collapsible key={file} title={fileNotes[0].document_name}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            {fileNotes[0].meeting && (
              <div style={{ fontSize: 15, color: colors.secondary }}>{fileNotes[0].meeting}</div>
            )}
            <button
              onClick={() => setViewing(file)}
              style={{
                minHeight: 44,
                padding: '0 14px',
                border: `1px solid ${colors.borderStrong}`,
                borderRadius: 9,
                background: '#fff',
                fontSize: 15,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Open document
            </button>
          </div>
          {fileNotes.map((n) => {
            const kp = kindPill[n.kind] ?? kindPill.note
            return (
              <div
                key={n.id}
                style={{
                  background: '#FAFBFC',
                  border: '1px solid #EEF0F3',
                  borderRadius: 10,
                  padding: '12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <span
                  style={{
                    alignSelf: 'flex-start',
                    fontSize: 14,
                    fontWeight: 600,
                    padding: '2px 10px',
                    borderRadius: 14,
                    color: kp.fg,
                    background: kp.bg,
                  }}
                >
                  {kp.label}
                </span>
                {n.kind !== 'highlight' && n.quote && (
                  <div
                    style={{
                      fontSize: 15,
                      color: colors.secondary,
                      borderLeft: `3px solid ${colors.border}`,
                      paddingLeft: 10,
                    }}
                  >
                    {n.quote.length > 180 ? `${n.quote.slice(0, 180)}…` : n.quote}
                  </div>
                )}
                <div style={{ fontSize: 17, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                  {n.kind === 'highlight' && n.text.length > 400
                    ? `${n.text.slice(0, 400)}…`
                    : n.text}
                </div>
                <div style={{ fontSize: 14, color: colors.secondary }}>
                  {n.author_name} · {n.at} · {n.visibility_label}
                </div>
              </div>
            )
          })}
        </Collapsible>
      ))}
      {viewing && (
        <DocumentViewer
          file={viewing}
          onClose={() => {
            setViewing(null)
            load()
          }}
        />
      )}
    </main>
  )
}
