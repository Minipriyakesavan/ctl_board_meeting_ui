// CR-01: on a scheduled meeting's page — the secretary's "Take notes" entry, the chair's
// "Undo End meeting", and the minutes built from the notes. Each part renders nothing when the
// API answers 404 (not your role, or not there yet).
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  api,
  type MeetingMinutes,
  type MinutesSectionView,
  type NoteTakerView,
  type NotesStatus,
} from '../api'
import { StatusPill } from './StatusPill'
import { buttonStyle, cardStyle, colors } from './theme'
import { Collapsible } from './Collapsible'
import { mdToHtml } from './richNotes'

const linkButton: CSSProperties = {
  ...buttonStyle(),
  display: 'inline-flex',
  alignItems: 'center',
  textDecoration: 'none',
  width: 'fit-content',
}

const OUTCOME = {
  approved: 'Approved',
  not_approved: 'Not approved',
  postponed: 'Postponed to the next meeting',
  na: 'N.A.',
} as const

function time(iso: string | null): string {
  return iso
    ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : ''
}

function Section({ s, n }: { s: MinutesSectionView; n?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <h3 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
        {n ? `${n}. ` : ''}
        {s.title}
      </h3>
      {s.notes ? (
        // The notes shown with the editor's own formatting (mdToHtml escapes all text).
        <div
          className="rich-notes rich-notes-view"
          style={{
            fontSize: 17,
            lineHeight: 1.55,
            fontFamily: '"Source Serif 4", Georgia, serif',
          }}
          dangerouslySetInnerHTML={{ __html: mdToHtml(s.notes) }}
        />
      ) : (
        <p style={{ fontSize: 16, color: colors.secondary, margin: 0 }}>No notes for this item.</p>
      )}
      {s.outcome && (
        <div style={{ fontSize: 17 }}>
          <strong>Outcome:</strong> {OUTCOME[s.outcome]}
          {(s.ayes?.length ?? 0) > 0 && (
            <div style={{ fontSize: 16, marginTop: 2 }}>
              <strong>Voted in favour:</strong> {s.ayes!.join(', ')}
            </div>
          )}
        </div>
      )}
      {s.decisions.length > 0 && (
        <div style={{ fontSize: 17 }}>
          <strong>Decided:</strong>
          <ul style={{ margin: '4px 0 0' }}>
            {s.decisions.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}
      {s.actions.length > 0 && (
        <div style={{ fontSize: 17 }}>
          <strong>Actions:</strong>
          <ul style={{ margin: '4px 0 0' }}>
            {s.actions.map((a, i) => (
              <li key={i}>
                {a.text}
                {a.owner && ` — ${a.owner}`}
                {a.due &&
                  `, due ${new Date(a.due + 'T00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export function MeetingNotesPanel({
  meetingId,
  onChange,
  part,
}: {
  meetingId: string
  onChange: () => void
  part?: 'notes' | 'minutes' // the meeting steps show the notes and the minutes in different steps
}) {
  const showNotes = part !== 'minutes'
  const showMinutes = part !== 'notes'
  const [status, setStatus] = useState<NotesStatus | null>(null)
  const [minutes, setMinutes] = useState<MeetingMinutes | null>(null)
  const [error, setError] = useState('')
  // Everyone sees who takes the notes; the secretary and chair can hand it to someone else.
  const [taker, setTaker] = useState<NoteTakerView | null>(null)
  const [choice, setChoice] = useState('')
  const [handed, setHanded] = useState('')
  const navigate = useNavigate()
  // The note-taker, before sending the minutes: back to the notes page to change them (23 Dec 2026).
  async function editAgain() {
    setError('')
    try {
      await api.reopenNotes(meetingId)
      navigate(`/real-meetings/${encodeURIComponent(meetingId)}/notes`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The notes could not be reopened. Try again.')
    }
  }

  const loadStatus = useCallback(() => {
    api
      .liveNotesStatus(meetingId)
      .then((s) => {
        setStatus(s)
        setChoice(s.note_taker.id)
      })
      .catch(() => setStatus(null))
    api
      .noteTaker(meetingId)
      .then(setTaker)
      .catch(() => setTaker(null))
  }, [meetingId])

  async function handOver(userId: string | null) {
    setError('')
    setHanded('')
    try {
      const t = await api.assignNoteTaker(meetingId, userId)
      setHanded(
        t.assigned
          ? `${t.note_taker.name} now takes the notes. They have been told on their Messages page (and by email when it is set up). Everything written so far stays with the meeting.`
          : 'The secretary takes the notes again. Everything written so far stays with the meeting.',
      )
      loadStatus()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The note-taker could not be changed. Try again.')
    }
  }

  useEffect(() => {
    loadStatus()
    api
      .scheduledMinutes(meetingId)
      .then(setMinutes)
      .catch(() => setMinutes(null))
  }, [meetingId, loadStatus])

  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
      onChange()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    }
  }

  return (
    <>
      {showNotes && !status && taker && (
        <section style={{ ...cardStyle, fontSize: 17 }}>
          <b>Meeting notes:</b> {taker.note_taker.name} takes the notes for this meeting
          {taker.assigned && ` (asked by ${taker.assigned_by})`}.
        </section>
      )}
      {showNotes && status && status.agenda_published && (
        <Collapsible title="Meeting notes">
          {status.ended ? (
            <p style={{ fontSize: 17, margin: 0 }}>
              {status.ended_by || 'The secretary'} ended the meeting at {time(status.ended_at)}. The
              notes are locked and are now the draft minutes below.
            </p>
          ) : status.started ? (
            <p style={{ fontSize: 17, margin: 0 }}>{status.note_taker.name} is taking notes.</p>
          ) : (
            <p style={{ fontSize: 17, margin: 0 }}>
              No notes have been taken yet. {status.note_taker.name} will take them.
            </p>
          )}
          {status.assigned && (
            <p style={{ fontSize: 16, margin: 0, color: colors.secondary }}>
              {status.assigned_by} asked {status.note_taker.name} to take the notes for this
              meeting.
              {status.ended &&
                ' The draft minutes went to the board secretary to check and send to the chair.'}
            </p>
          )}
          {status.can_assign && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                borderTop: '1px solid #EEF0F3',
                paddingTop: 12,
              }}
            >
              <label
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                Who takes the notes
                <select
                  value={choice}
                  onChange={(e) => setChoice(e.target.value)}
                  style={{
                    minHeight: 50,
                    padding: '0 12px',
                    fontSize: 17,
                    borderRadius: 10,
                    border: `1px solid ${colors.borderStrong}`,
                    fontFamily: 'inherit',
                    maxWidth: 420,
                  }}
                >
                  {status.assignable.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.role})
                    </option>
                  ))}
                </select>
              </label>
              <div style={{ fontSize: 15, color: colors.secondary }}>
                Not on the list? Someone from outside the board needs an account first: add them on
                the People page. The notes written so far stay with the meeting.
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  disabled={choice === status.note_taker.id}
                  onClick={() => handOver(choice)}
                  style={{
                    ...buttonStyle(false),
                    opacity: choice === status.note_taker.id ? 0.5 : 1,
                  }}
                >
                  Give the notes to this person
                </button>
                {status.assigned && (
                  <button onClick={() => handOver(null)} style={buttonStyle(false)}>
                    The secretary takes the notes again
                  </button>
                )}
              </div>
            </div>
          )}
          {handed && (
            <div role="status" style={{ fontSize: 16, color: '#2E6B3A' }}>
              {handed}
            </div>
          )}
          {status.can_take_notes && (
            <Link
              data-tour="live-notes"
              to={`/real-meetings/${meetingId}/notes`}
              style={linkButton}
            >
              {status.started ? 'Continue taking notes' : 'Take notes'}
            </Link>
          )}
          {status.can_undo_end && (
            <button
              style={{ ...buttonStyle(false), width: 'fit-content' }}
              onClick={() => run(() => api.undoEndMeeting(meetingId))}
            >
              Undo “End meeting” and reopen the notes
            </button>
          )}
          {error && (
            <div role="alert" style={{ color: '#A23B2A', fontSize: 16 }}>
              {error}
            </div>
          )}
        </Collapsible>
      )}

      {showMinutes && minutes && (
        <Collapsible
          title="Minutes"
          extra={
            <StatusPill
              label={
                minutes.status === 'approved'
                  ? 'Approved'
                  : minutes.status === 'with_chair'
                    ? 'With the chair'
                    : minutes.ended
                      ? 'Draft'
                      : 'Being corrected'
              }
            />
          }
        >
          <div style={{ fontSize: 16, color: colors.secondary }}>
            Written from the board secretary’s notes taken during the meeting.
          </div>
          {status?.can_reopen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button onClick={editAgain} style={{ ...buttonStyle(false), width: 'fit-content' }}>
                ← Go back and edit the notes
              </button>
              <div style={{ fontSize: 15, color: colors.secondary }}>
                The notes open again. When you are done, end the meeting again and the minutes here
                update.
              </div>
              {error && (
                <div role="alert" style={{ color: '#A23B2A', fontSize: 16 }}>
                  {error}
                </div>
              )}
            </div>
          )}
          <div style={{ fontSize: 17, lineHeight: 1.5 }}>
            <div>
              <strong>Present:</strong> {minutes.present.join(', ') || 'Nobody recorded'}
            </div>
            <div>
              <strong>Apologies:</strong> {minutes.apologies.join(', ') || 'None'}
            </div>
            <div style={{ color: colors.secondary }}>{minutes.quorum}</div>
          </div>
          {minutes.items.map((s, i) => (
            <Section key={i} s={s} n={i + 1} />
          ))}
          {minutes.removed_items.length > 0 && (
            <>
              <h3 style={{ fontSize: 17, margin: 0, color: colors.secondary }}>
                Notes on items no longer on the agenda
              </h3>
              {minutes.removed_items.map((s, i) => (
                <Section key={`r${i}`} s={s} />
              ))}
            </>
          )}
        </Collapsible>
      )}
    </>
  )
}
