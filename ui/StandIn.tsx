// Leave & stand-in (CR-01): only the board secretary uses it. She takes the live notes for the
// minutes, so when they can't attend they name a board member to take the notes. The stand-in is
// told and takes notes in "My notes". No vote, no other powers. Others see only what concerns them.
import { useEffect, useState } from 'react'
import { api, type StandIns } from '../api'
import { buttonStyle, cardStyle, colors } from './theme'
import { Collapsible } from './Collapsible'
import { BusyText } from './Loading'

const select = {
  height: 50,
  padding: '0 12px',
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 10,
  fontSize: 16,
  background: '#fff',
  minWidth: 240,
}
const box = { width: 26, height: 26, flexShrink: 0 }

function useStandIns(meetingId: string) {
  const [view, setView] = useState<StandIns | null>(null)
  const load = () => {
    api
      .standIns(meetingId)
      .then(setView)
      .catch(() => setView(null)) // 404 with FEATURE_BOARD_CYCLE off: nothing shows
  }
  useEffect(load, [meetingId])
  return { view, setView, load }
}

function ErrorLine({ text }: { text: string }) {
  return text ? (
    <div role="alert" style={{ color: '#A23B2A', fontSize: 15 }}>
      ⚠ {text}
    </div>
  ) : null
}

// On the Invitation and attendance tab.
export function StandInPanel({
  meetingId,
  onChange,
}: {
  meetingId: string
  onChange?: () => void
}) {
  const { view, setView } = useStandIns(meetingId)
  const [standIn, setStandIn] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!view) return null

  const name = (id: string) => view.people.find((p) => p.id === id)?.name ?? ''
  const who = view.can_use ? view.me : ''
  // Only the secretary uses it; the chair and the stand-in just see what was arranged.
  if (!view.can_use && view.stand_ins.length === 0) return null
  const mine = view.stand_ins.find((s) => s.member_id === view.me)

  async function run(fn: () => Promise<StandIns>) {
    setBusy(true)
    setError('')
    try {
      setView(await fn())
      setStandIn('')
      setConfirmed(false)
      onChange?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Leave and stand-in">
      <Collapsible title="Leave and stand-in">
        <div style={{ fontSize: 16, color: colors.secondary }}>
          {view.can_use
            ? 'Can’t attend? Choose the board member who will attend and take the notes for you. They are told and take the notes in their own “Private notes”. A stand-in takes notes only: they do not vote for you.'
            : 'The secretary can’t attend this meeting; a board member takes the notes instead.'}
        </div>

        {view.stand_ins.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {view.stand_ins.map((s) => (
              <div
                key={s.member_id}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  padding: '10px 0',
                  borderTop: '1px solid #EEF0F3',
                }}
              >
                <span style={{ flex: '1 1 260px', fontSize: 16 }}>
                  <strong>{s.member}</strong> can’t attend. <strong>{s.stand_in}</strong> stands in.
                </span>
                {s.can_change && view.upcoming && (
                  <button
                    onClick={() => run(() => api.removeStandIn(meetingId, s.member_id))}
                    disabled={busy}
                    style={buttonStyle(false)}
                  >
                    {s.member_id === view.me ? 'Remove my stand-in' : 'Remove stand-in'}
                  </button>
                )}
                {s.member_id === view.me && view.upcoming && (
                  <span style={{ flexBasis: '100%', fontSize: 15, color: colors.secondary }}>
                    If you can attend after all, answer Yes above: your stand-in is then removed.
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {view.upcoming && view.can_use && !mine && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 16 }}>
                Who can’t attend?
                <select value={view.me} disabled style={{ ...select, background: '#F0F2F5' }}>
                  <option value={view.me}>{name(view.me)}</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 16 }}>
                Who will attend?
                <select value={standIn} onChange={(e) => setStandIn(e.target.value)} style={select}>
                  <option value="">Choose a board member</option>
                  {view.people
                    .filter((p) => p.id !== who)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            {who && standIn && (
              <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 16 }}>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  style={box}
                />
                {`I can’t attend. ${name(standIn)} will attend and take the notes for me.`}
              </label>
            )}
            <button
              onClick={() => run(() => api.assignStandIn(meetingId, who, standIn))}
              disabled={!who || !standIn || !confirmed || busy}
              style={{
                ...buttonStyle(true),
                alignSelf: 'flex-start',
                opacity: who && standIn && confirmed ? 1 : 0.5,
              }}
            >
              <BusyText busy={busy} onDark>
                Save stand-in
              </BusyText>
            </button>
          </div>
        )}
        <ErrorLine text={error} />
      </Collapsible>
    </section>
  )
}

// Beside "My notes", for the person standing in: send the notes to the secretary.
export function StandInNotes({ meetingId }: { meetingId: string }) {
  const { view } = useStandIns(meetingId)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')
  if (!view?.standing_in_for.length) return null

  async function send() {
    setBusy(true)
    setError('')
    try {
      const r = await api.sendStandInNotes(meetingId)
      setSent(`Your saved notes were sent to ${r.sent_to}.`)
      setConfirmed(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The notes could not be sent. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-label="Standing in"
      style={{
        ...cardStyle,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        background: '#EAF0F9',
        marginBottom: 16,
      }}
    >
      <div style={{ fontSize: 17, fontWeight: 600 }}>
        You are standing in for {view.standing_in_for.join(' and ')}
      </div>
      <div style={{ fontSize: 16 }}>
        Take notes in “Private notes” and save them. Then send them to the secretary. You take notes
        only: you do not vote for them.
      </div>
      <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 16 }}>
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          style={box}
        />
        I have saved my notes and want to send them to the secretary.
      </label>
      <button
        onClick={send}
        disabled={!confirmed || busy}
        style={{ ...buttonStyle(true), alignSelf: 'flex-start', opacity: confirmed ? 1 : 0.5 }}
      >
        <BusyText busy={busy} onDark>
          Send my notes to the secretary
        </BusyText>
      </button>
      {sent && (
        <div role="status" style={{ fontSize: 16, color: '#2E6B3A' }}>
          ✓ {sent}
        </div>
      )}
      <ErrorLine text={error} />
    </section>
  )
}
