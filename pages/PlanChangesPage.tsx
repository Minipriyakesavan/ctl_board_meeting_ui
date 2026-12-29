import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type PlanChange } from '../api'
import { cardStyle, colors, pill } from '../ui/theme'
import { DocumentViewer } from '../ui/DocumentViewer'

export function PlanChangesPage() {
  const [changes, setChanges] = useState<PlanChange[]>([])
  const [meetingFilter, setMeetingFilter] = useState('All')
  const [viewing, setViewing] = useState<string | null>(null)

  useEffect(() => {
    api.planChanges().then(setChanges)
  }, [])

  const meetings = ['All', ...new Set(changes.map((c) => c.meeting))]
  const visible = changes.filter((c) => meetingFilter === 'All' || c.meeting === meetingFilter)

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
          Plan changes
        </h1>
        <div style={{ fontSize: 18, color: colors.secondary }}>
          Every time the board changed a target, date or budget — what it was, what it is now, and
          why.
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ fontSize: 16, fontWeight: 500 }}>Show changes made at</span>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',
            gap: 8,
            maxWidth: 820,
          }}
        >
          {meetings.map((m) => {
            const active = meetingFilter === m
            return (
              <button
                key={m}
                onClick={() => setMeetingFilter(m)}
                style={{
                  minHeight: 50,
                  padding: '0 14px',
                  borderRadius: 10,
                  border: `2px solid ${active ? colors.primary : colors.border}`,
                  background: active ? colors.primaryTint : '#fff',
                  cursor: 'pointer',
                  fontSize: 16,
                  fontWeight: 600,
                }}
              >
                {m === 'All' ? 'All meetings' : `${m} meeting`}
              </button>
            )
          })}
        </div>
      </div>

      {visible.length === 0 && (
        <div
          style={{
            background: '#fff',
            border: `1px dashed ${colors.borderStrong}`,
            borderRadius: 14,
            padding: 28,
            fontSize: 17,
            color: colors.secondary,
            textAlign: 'center',
          }}
        >
          The plan was not changed at this meeting.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {visible.map((c) => (
          <div
            key={`${c.id}-${c.field}`}
            style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  padding: '3px 11px',
                  borderRadius: 14,
                  color: pill.amber.fg,
                  background: pill.amber.bg,
                }}
              >
                Changed at the {c.meeting} meeting
              </span>
              <span style={{ fontSize: 16, color: colors.secondary }}>{c.date}</span>
            </div>
            <div style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.3 }}>{c.item_name}</div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: 12,
              }}
            >
              <div style={{ background: colors.neutral, borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 14, color: colors.secondary }}>{c.field} · was</div>
                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 600,
                    color: colors.secondary,
                    textDecoration: 'line-through',
                  }}
                >
                  {c.was}
                </div>
              </div>
              <div style={{ background: pill.amber.bg, borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 14, color: pill.amber.fg }}>{c.field} · now</div>
                <div style={{ fontSize: 20, fontWeight: 600 }}>{c.now}</div>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: colors.secondary }}>Why</div>
              <div style={{ fontSize: 17, lineHeight: 1.5 }}>{c.why}</div>
            </div>
            <div style={{ fontSize: 16, color: '#3B4046' }}>
              Proposed by {c.by_name}. Approved by the board{c.vote ? ' by vote.' : '.'}
            </div>
            {c.vote && (
              <Link
                to={`/meetings/${c.vote.meeting_id}?tab=votes`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '12px 16px',
                  borderRadius: 10,
                  border: '1px solid #C9D8EE',
                  background: colors.primaryTint,
                  textDecoration: 'none',
                  color: colors.ink,
                }}
              >
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    padding: '3px 11px',
                    borderRadius: 14,
                    color: pill.green.fg,
                    background: pill.green.bg,
                  }}
                >
                  Board vote
                </span>
                <span style={{ flex: '1 1 260px', fontSize: 16, lineHeight: 1.45 }}>
                  {c.vote.label}
                </span>
                <span style={{ fontSize: 15, fontWeight: 600, color: colors.primary }}>
                  See the vote record →
                </span>
              </Link>
            )}
            <div
              style={{
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                flexWrap: 'wrap',
                paddingTop: 12,
                borderTop: '1px solid #EEF0F3',
              }}
            >
              <button
                onClick={() => setViewing(c.source_doc)}
                style={{
                  flex: 1,
                  minWidth: 200,
                  minHeight: 48,
                  padding: 0,
                  border: 'none',
                  background: 'none',
                  color: colors.primary,
                  fontSize: 16,
                  fontWeight: 500,
                  cursor: 'pointer',
                  textAlign: 'left',
                  textDecoration: 'underline',
                }}
              >
                Source: {c.source_label} — open document
              </button>
              <Link
                to={`/plan/${c.id}`}
                style={{
                  minHeight: 48,
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0 18px',
                  border: `1px solid ${colors.borderStrong}`,
                  borderRadius: 9,
                  fontSize: 15,
                  fontWeight: 500,
                  color: colors.ink,
                  textDecoration: 'none',
                }}
              >
                See the full item →
              </Link>
            </div>
          </div>
        ))}
      </div>

      {viewing && <DocumentViewer file={viewing} onClose={() => setViewing(null)} />}
    </main>
  )
}
