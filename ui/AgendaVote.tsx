// "Is this agenda okay?" (CR-01): once the chair publishes the agenda and the invitation is sent,
// the invited board members answer Yes, or No with what should change. The chair and the
// secretary write the agenda, so they are not asked; they see every answer. A new version asks again.
import { useEffect, useState, type ReactNode } from 'react'
import { api, type AgendaVoteView } from '../api'
import { buttonStyle, colors, pill } from './theme'
import { BusyText } from './Loading'
import { Collapsible } from './Collapsible'

const choice = (on: boolean, tone: 'yes' | 'no') => ({
  minHeight: 50,
  minWidth: 120,
  padding: '0 20px',
  borderRadius: 10,
  fontSize: 17,
  fontWeight: 600,
  cursor: 'pointer',
  border: on ? 'none' : `1px solid ${colors.borderStrong}`,
  background: on ? (tone === 'yes' ? pill.green.fg : pill.red.fg) : '#fff',
  color: on ? '#fff' : colors.ink,
})

// The answer itself: Yes, or No with a reason; ticked to confirm before it is sent.
export function AgendaAnswerForm({
  meetingId,
  version,
  mine,
  onSaved,
}: {
  meetingId: string
  version: number
  mine?: { vote: 'yes' | 'no'; reason: string | null } | null
  onSaved: (v: AgendaVoteView) => void
}) {
  const [vote, setVote] = useState<'yes' | 'no' | null>(mine?.vote ?? null)
  const [reason, setReason] = useState(mine?.reason ?? '')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ready = !!vote && (vote === 'yes' || reason.trim() !== '') && confirmed && !busy

  async function send() {
    if (!ready || !vote) return
    setBusy(true)
    setError('')
    try {
      onSaved(await api.answerAgenda(meetingId, version, vote, vote === 'no' ? reason : null))
      setConfirmed(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your answer could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        role="group"
        aria-label="Is this agenda okay?"
        style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
      >
        <button
          aria-pressed={vote === 'yes'}
          onClick={() => setVote('yes')}
          style={choice(vote === 'yes', 'yes')}
        >
          {vote === 'yes' ? '✓ ' : ''}Yes, it is okay
        </button>
        <button
          aria-pressed={vote === 'no'}
          onClick={() => setVote('no')}
          style={choice(vote === 'no', 'no')}
        >
          {vote === 'no' ? '✓ ' : ''}No, it needs a change
        </button>
      </div>
      {vote === 'no' && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 16 }}>
          What should change? (needed)
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="e.g. Add an item on the ESOP price; give the budget 30 minutes"
            style={{
              padding: 12,
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: 10,
              fontSize: 16,
              fontFamily: 'inherit',
            }}
          />
        </label>
      )}
      {vote && (
        <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 16 }}>
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            style={{ width: 26, height: 26, flexShrink: 0 }}
          />
          {vote === 'yes'
            ? 'I have read the agenda and it is okay.'
            : 'I have read the agenda and it needs the change above.'}
        </label>
      )}
      <button
        onClick={send}
        disabled={!ready}
        style={{ ...buttonStyle(true), alignSelf: 'flex-start', opacity: ready ? 1 : 0.5 }}
      >
        <BusyText busy={busy} onDark>
          Send my answer
        </BusyText>
      </button>
      {error && (
        <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
          ⚠ {error}
        </p>
      )}
    </div>
  )
}

// On the meeting's Agenda tab: members answer; the chair and the secretary see the answers.
export function AgendaVotePanel({
  meetingId,
  empty = null,
  onChange,
}: {
  meetingId: string
  empty?: ReactNode // shown when there is nothing to answer or read yet (its own tab)
  onChange?: () => void // an answer was saved (the meeting steps tick this step)
}) {
  const [view, setView] = useState<AgendaVoteView | null>(null)
  const [changing, setChanging] = useState(false)
  useEffect(() => {
    api
      .agendaVote(meetingId)
      .then(setView)
      .catch(() => setView(null)) // 404 with the board cycle off: nothing shows
  }, [meetingId])
  if (!view || view.version === null) return <>{empty}</>

  if (view.results) {
    const r = view.results
    return (
      <section aria-label="Answers about the agenda">
        <Collapsible title={`Is the agenda okay? Answers for version ${view.version}`}>
          {!view.invitation_sent ? (
            <div style={{ fontSize: 16, color: colors.secondary }}>
              Members are asked once the invitation is sent.
            </div>
          ) : (
            <>
              <div style={{ fontSize: 16, color: colors.secondary }}>
                {r.yes} okay · {r.no} need a change · {r.waiting} not answered yet
              </div>
              {r.rows.map((row, n) => (
                <div
                  key={row.user_id}
                  style={{
                    display: 'flex',
                    gap: 12,
                    flexWrap: 'wrap',
                    padding: '8px 0',
                    borderTop: '1px solid #EEF0F3',
                    fontSize: 16,
                  }}
                >
                  <strong style={{ flex: '1 1 200px' }}>
                    {n + 1}. {row.name}
                  </strong>
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      padding: '3px 11px',
                      borderRadius: 14,
                      ...(row.vote === 'yes'
                        ? { color: pill.green.fg, background: pill.green.bg }
                        : row.vote === 'no'
                          ? { color: pill.red.fg, background: pill.red.bg }
                          : { color: colors.secondary, background: '#F0F2F5' }),
                    }}
                  >
                    {row.vote === 'yes'
                      ? 'Okay'
                      : row.vote === 'no'
                        ? 'Needs a change'
                        : 'Not answered'}
                  </span>
                  {row.reason && <div style={{ flexBasis: '100%' }}>“{row.reason}”</div>}
                </div>
              ))}
            </>
          )}
        </Collapsible>
      </section>
    )
  }

  if (!view.can_vote) return <>{empty}</>
  return (
    <section data-tour="agenda-vote" aria-label="Is this agenda okay?">
      <Collapsible title="Is this agenda okay?">
        {view.mine && !changing ? (
          <>
            <div style={{ fontSize: 16 }}>
              You said version {view.version}{' '}
              {view.mine.vote === 'yes' ? 'is okay.' : `needs a change: “${view.mine.reason}”`}
            </div>
            {view.upcoming && (
              <button
                onClick={() => setChanging(true)}
                style={{ ...buttonStyle(false), alignSelf: 'flex-start' }}
              >
                Change my answer
              </button>
            )}
          </>
        ) : view.upcoming ? (
          <>
            <div style={{ fontSize: 16, color: colors.secondary }}>
              Read the agenda on the Agenda tab, then tell the chair whether it is okay. If not, say
              what should change.
            </div>
            <AgendaAnswerForm
              meetingId={meetingId}
              version={view.version}
              mine={view.mine}
              onSaved={(v) => {
                setView(v)
                onChange?.()
                setChanging(false)
              }}
            />
          </>
        ) : null}
      </Collapsible>
    </section>
  )
}
