// CR-01: the chair approves the minutes (docs/spec/06-minutes.md, CR-01 section).
// Shown only when the API answers — it returns 404 when FEATURE_BOARD_CYCLE is off or for any
// meeting other than the 4th Board Meeting, and then this renders nothing.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type MinutesApproval } from '../api'
import { ConfirmCheckbox } from '../pages/MeetingDetailPage'
import { StatusPill } from './StatusPill'
import { buttonStyle, colors } from './theme'
import { Collapsible } from './Collapsible'

export function MinutesApprovalCard({
  meetingId,
  onChange,
}: {
  meetingId: string
  onChange: () => void
}) {
  const [m, setM] = useState<MinutesApproval | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  function load() {
    api
      .minutesApproval(meetingId)
      .then(setM)
      .catch(() => setM(null))
  }
  useEffect(load, [meetingId])

  async function run(action: () => Promise<unknown>, fallback: string) {
    setError('')
    try {
      await action()
      setConfirmed(false)
      setReason('')
      load()
      onChange()
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback)
    }
  }

  if (!m) return null

  const returned = m.status === 'draft' && !!m.return_reason
  // Who is reading decides the words (23 Dec 2026): the one who corrects the notes reads "you";
  // the chair is spoken to directly; nothing says "awaiting approval" before it was sent.
  const corrects = !!m.can_correct || m.can_send
  const pill =
    m.status === 'approved'
      ? 'Approved'
      : m.status === 'with_chair'
        ? 'With the chair'
        : returned
          ? corrects
            ? 'Returned to you'
            : `Returned to ${m.note_taker_name ?? m.secretary_name}`
          : 'Not sent yet'
  const text =
    m.status === 'approved'
      ? `${m.chair_name} (Board chair) approved these minutes. They can no longer be changed.`
      : m.status === 'with_chair'
        ? m.can_approve
          ? `${m.secretary_name} (Board secretary) sent these minutes to you. Approve them, or return them to the secretary with a reason.`
          : `${m.secretary_name} (Board secretary) sent these minutes to ${m.chair_name} (Board chair). The chair will approve them or return them with a reason.`
        : returned && !corrects
          ? `${m.note_taker_name ?? m.secretary_name} corrects the notes, ends the meeting again and sends the minutes back to ${m.chair_name} (Board chair).`
          : m.note_taker_name
            ? `${m.note_taker_name} took the notes, so the minutes are ready. ${m.secretary_name} (Board secretary) checks them and sends them to ${m.chair_name} (Board chair). If the secretary is away, the chair can approve them directly.`
            : `The minutes are ready. ${m.secretary_name} (Board secretary) sends them to ${m.chair_name} (Board chair) for approval.`

  return (
    <Collapsible id="minutes-approval" title="Minutes approval">
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <StatusPill label={pill} />
        <span style={{ flex: '1 1 320px', fontSize: 17, lineHeight: 1.5 }}>{text}</span>
      </div>

      {returned && (
        <div
          role="status"
          style={{
            border: '1px solid #F0DFB8',
            background: '#FDF8EC',
            borderRadius: 12,
            padding: '14px 18px',
            fontSize: 17,
          }}
        >
          <strong>{m.chair_name} returned these minutes:</strong> “{m.return_reason}”
          {corrects && (
            <div style={{ fontSize: 16, color: colors.secondary, marginTop: 6 }}>
              {m.notes_open
                ? 'The meeting notes are open again. Correct them, tick “I confirm the meeting has ended” and click End meeting. Then send the minutes to the chair again from here.'
                : 'Make the changes, then send them to the chair again.'}
            </div>
          )}
          {m.can_correct && (
            <Link
              to={`/real-meetings/${meetingId}/notes`}
              style={{
                ...buttonStyle(),
                display: 'inline-flex',
                alignItems: 'center',
                textDecoration: 'none',
                marginTop: 12,
              }}
            >
              Correct the notes
            </Link>
          )}
        </div>
      )}

      {m.can_send && (
        <>
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed((c) => !c)}
            label={`I have checked these minutes. Send them to ${m.chair_name} for approval.`}
          />
          <button
            onClick={() =>
              run(() => api.sendMinutesToChair(meetingId), 'Could not send the minutes.')
            }
            disabled={!confirmed}
            style={{ ...buttonStyle(), width: 'fit-content', opacity: confirmed ? 1 : 0.45 }}
          >
            Send to the chair
          </button>
        </>
      )}

      {m.can_approve && (
        <>
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed((c) => !c)}
            label="I have read these minutes and approve them as a true record of the meeting."
          />
          {m.status === 'draft' && (
            <div style={{ fontSize: 16, color: colors.secondary }}>
              The secretary has not sent these yet. Approving now records that you approved them
              directly.
            </div>
          )}
          <button
            onClick={() =>
              run(() => api.approveMinutesAsChair(meetingId), 'Could not approve the minutes.')
            }
            disabled={!confirmed}
            style={{ ...buttonStyle(), width: 'fit-content', opacity: confirmed ? 1 : 0.45 }}
          >
            Approve the minutes
          </button>
          {m.can_return !== false && m.status === 'with_chair' && (
            <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: 14 }}>
              <label
                htmlFor="return-reason"
                style={{ display: 'block', fontSize: 18, fontWeight: 600, marginBottom: 8 }}
              >
                Or return them to the secretary
              </label>
              <textarea
                id="return-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Say what needs changing, e.g. Please add the apologies"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  border: `1px solid ${colors.borderStrong}`,
                  borderRadius: 10,
                  fontSize: 16,
                  fontFamily: 'inherit',
                  resize: 'vertical',
                }}
              />
              <button
                onClick={() =>
                  run(() => api.returnMinutes(meetingId, reason), 'Could not return the minutes.')
                }
                disabled={!reason.trim()}
                style={{
                  ...buttonStyle(false),
                  width: 'fit-content',
                  marginTop: 10,
                  opacity: reason.trim() ? 1 : 0.45,
                }}
              >
                Return to the secretary
              </button>
            </div>
          )}
        </>
      )}

      {error && <div style={{ color: '#A23B2A', fontSize: 15 }}>{error}</div>}
    </Collapsible>
  )
}
