// Invitations: "save the date", Yes / No / Maybe for the meeting and the dinner, and — for the
// chair and secretary — sending the invitation and seeing who is coming. Plus the pop-up that
// asks for an answer (or an acknowledgement of a change) after signing in.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  type Answer,
  api,
  type AttendanceMode,
  type BoardMessage,
  calendarUrl,
  type InvitationView,
  type Pending,
  type Recipients,
} from '../api'
import { ConfirmCheckbox } from '../pages/MeetingDetailPage'
import {
  AttachmentPicker,
  filesProblem,
  hasRecipients,
  NO_ONE_YET,
  RecipientPicker,
  SendReview,
  useBoardMembers,
} from './EmailComposer'
import { buttonStyle, cardStyle, colors, pill, shadow } from './theme'
import { BusyText } from './Loading'
import { StandInPanel } from './StandIn'
import { Collapsible } from './Collapsible'
import { AgendaAnswerForm } from './AgendaVote'
import { ReportChoice, reportDue } from './ReportChoice'
import { DragBar } from './DragBar'
import { useDrag } from './useDrag'

const WORDS: Record<Answer, string> = { yes: 'Yes', no: 'No', maybe: 'Maybe' }
const COLORS: Record<Answer, { fg: string; bg: string }> = {
  yes: pill.green,
  no: pill.red,
  maybe: pill.amber,
}

export function AnswerChoice({
  label,
  value,
  onChange,
}: {
  label: string
  value: Answer | null
  onChange: (a: Answer) => void
}) {
  return (
    <div
      role="group"
      aria-label={label}
      style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      <span style={{ fontSize: 17, fontWeight: 600 }}>{label}</span>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {(['yes', 'no', 'maybe'] as Answer[]).map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={value === a}
            onClick={() => onChange(a)}
            style={{
              minHeight: 50,
              minWidth: 96,
              padding: '0 18px',
              borderRadius: 10,
              fontSize: 17,
              fontWeight: 600,
              cursor: 'pointer',
              border: `2px solid ${value === a ? COLORS[a].fg : colors.borderStrong}`,
              background: value === a ? COLORS[a].bg : '#fff',
              color: value === a ? COLORS[a].fg : colors.ink,
            }}
          >
            {value === a ? '✓ ' : ''}
            {WORDS[a]}
          </button>
        ))}
      </div>
    </div>
  )
}

export const MODE_WORDS: Record<AttendanceMode, string> = {
  in_person: 'In person',
  virtual: 'Virtual',
}

/** Asked when the answer is Yes: will they be in the room or join online? */
export function ModeChoice({
  value,
  onChange,
}: {
  value: AttendanceMode | null
  onChange: (m: AttendanceMode) => void
}) {
  return (
    <div
      role="group"
      aria-label="How will you attend?"
      style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      <span style={{ fontSize: 17, fontWeight: 600 }}>How will you attend?</span>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {(['in_person', 'virtual'] as AttendanceMode[]).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={value === m}
            onClick={() => onChange(m)}
            style={{
              minHeight: 50,
              minWidth: 130,
              padding: '0 18px',
              borderRadius: 10,
              fontSize: 17,
              fontWeight: 600,
              cursor: 'pointer',
              border: `2px solid ${value === m ? colors.primary : colors.borderStrong}`,
              background: value === m ? colors.primaryTint : '#fff',
              color: value === m ? colors.primary : colors.ink,
            }}
          >
            {value === m ? '✓ ' : ''}
            {MODE_WORDS[m]}
          </button>
        ))}
      </div>
      {!value && (
        <span style={{ fontSize: 15, color: colors.secondary }}>
          Choose one so the secretary can plan the room and the video link.
        </span>
      )}
    </div>
  )
}

function AnswerPill({ a }: { a: Answer | null }) {
  const c = a ? COLORS[a] : { fg: colors.secondary, bg: '#F0F2F5' }
  return (
    <span
      style={{
        fontSize: 14,
        fontWeight: 600,
        padding: '3px 11px',
        borderRadius: 14,
        color: c.fg,
        background: c.bg,
        whiteSpace: 'nowrap',
      }}
    >
      {a ? WORDS[a] : 'No answer yet'}
    </span>
  )
}

const linkButton = {
  ...buttonStyle(false),
  display: 'inline-flex',
  alignItems: 'center',
  textDecoration: 'none',
  color: colors.ink,
}

export function SaveTheDate({ meetingId, googleLink }: { meetingId: string; googleLink: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 17, fontWeight: 600 }}>Save the date</span>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <a href={calendarUrl(meetingId)} download style={linkButton}>
          📅 Add to Outlook or Apple Calendar
        </a>
        <a href={googleLink} target="_blank" rel="noopener noreferrer" style={linkButton}>
          📅 Add to Google Calendar
        </a>
      </div>
    </div>
  )
}

function MyAnswer({
  meetingId,
  view,
  onSaved,
}: {
  meetingId: string
  view: InvitationView
  onSaved: () => void
}) {
  const [attending, setAttending] = useState<Answer | null>(view.mine?.attending ?? null)
  const [dinner, setDinner] = useState<Answer | null>(view.mine?.dinner ?? null)
  const [mode, setMode] = useState<AttendanceMode | null>(view.mine?.mode ?? null)
  const [saved, setSaved] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [choosing, setChoosing] = useState<string | null>(null) // AI link, when a report is due
  const changed =
    attending !== (view.mine?.attending ?? null) ||
    dinner !== (view.mine?.dinner ?? null) ||
    (attending === 'yes' && mode !== (view.mine?.mode ?? null))
  const ready = !!attending && (attending !== 'yes' || !!mode)

  async function save() {
    if (!ready || !attending || busy) return
    setError('')
    setBusy(true)
    try {
      await api.answerInvitation(meetingId, attending, view.has_dinner ? dinner : null, mode)
      setSaved('Your answer is saved. A confirmation is in your Messages.')
      onSaved()
      setChoosing(await reportDue(meetingId))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your answer could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <AnswerChoice
        label="Will you attend the meeting?"
        value={attending}
        onChange={(a) => (setAttending(a), setSaved(''))}
      />
      {attending === 'yes' && (
        <ModeChoice value={mode} onChange={(m) => (setMode(m), setSaved(''))} />
      )}
      {view.has_dinner && (
        <AnswerChoice
          label="Will you come to the dinner?"
          value={dinner}
          onChange={(a) => (setDinner(a), setSaved(''))}
        />
      )}
      <button
        style={{
          ...buttonStyle(true),
          alignSelf: 'flex-start',
          opacity: ready && changed && !busy ? 1 : 0.5,
        }}
        disabled={!ready || !changed || busy}
        onClick={save}
      >
        <BusyText busy={busy} onDark>
          Save my answer
        </BusyText>
      </button>
      {saved && (
        <div role="status" style={{ fontSize: 16, color: '#2E6B3A', fontWeight: 600 }}>
          {saved}
        </div>
      )}
      {choosing && (
        <ReportChoice meetingId={meetingId} aiLink={choosing} onClose={() => setChoosing(null)} />
      )}
      {error && (
        <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
          {error}
        </p>
      )}
    </div>
  )
}

function SendInvitation({
  meetingId,
  view,
  onSent,
}: {
  meetingId: string
  view: InvitationView
  onSent: () => void
}) {
  const [open, setOpen] = useState(!view.invited_at)
  const members = useBoardMembers()
  const [to, setTo] = useState<Recipients>(NO_ONE_YET)
  const [files, setFiles] = useState<File[]>([])
  const [note, setNote] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const canReview = hasRecipients(to) && !filesProblem(files)

  async function send() {
    setError('')
    setSending(true)
    try {
      const r = await api.sendInvitation(meetingId, note, to, files)
      setResult(
        `The invitation went to ${r.sent_to} ${r.sent_to === 1 ? 'person' : 'people'}. ${r.summary}`,
      )
      setConfirmed(false)
      setNote('')
      setTo(NO_ONE_YET)
      setFiles([])
      setReviewing(false)
      setOpen(false)
      onSent()
      window.dispatchEvent(new Event(PENDING_CHANGED)) // the sender is asked too: pop-up now
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The invitation could not be sent.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div data-tour="send-invitation" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {view.invited_at && (
        <div style={{ fontSize: 16, lineHeight: 1.5 }}>
          The invitation was sent on{' '}
          <strong>
            {new Date(view.invited_at).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </strong>
          . Changes to the date, time, place or dinner (Meetings → Edit) are sent automatically to
          everyone invited.
        </div>
      )}
      {result && (
        <div
          role="status"
          style={{ fontSize: 16, color: '#2E6B3A', fontWeight: 600, lineHeight: 1.5 }}
        >
          {result}
        </div>
      )}
      {!open ? (
        <button
          style={{ ...buttonStyle(false), alignSelf: 'flex-start' }}
          onClick={() => setOpen(true)}
        >
          Send the invitation again or to more people
        </button>
      ) : !reviewing ? (
        <>
          <div style={{ fontSize: 16, lineHeight: 1.5 }}>
            Board members get the invitation in the app and by email, with the calendar file
            attached, and are asked to answer Yes, No or Maybe — and, if yes, in person or
            virtually. Guests get the same invitation by email and answer by replying.
          </div>
          <RecipientPicker members={members} value={to} onChange={setTo} />
          <label
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              fontSize: 16,
              fontWeight: 600,
            }}
          >
            A note to add (optional)
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="e.g. Lunch with the staff at noon before the meeting."
              style={{
                fontSize: 16,
                padding: 12,
                borderRadius: 10,
                border: `1px solid ${colors.borderStrong}`,
                fontFamily: 'inherit',
                fontWeight: 400,
              }}
            />
          </label>
          <AttachmentPicker files={files} onChange={setFiles} />
          {!hasRecipients(to) && (
            <div style={{ fontSize: 16, color: '#8A5A12' }}>
              Choose at least one member or add a guest email address.
            </div>
          )}
          <button
            style={{ ...buttonStyle(true), alignSelf: 'flex-start', opacity: canReview ? 1 : 0.45 }}
            disabled={!canReview}
            onClick={() => (setReviewing(true), setConfirmed(false), setError(''))}
          >
            Review before sending
          </button>
        </>
      ) : (
        <>
          <SendReview
            members={members}
            value={to}
            files={files}
            lines={[
              ['Invitation', view.dinner ? `${view.when}\n${view.dinner}` : view.when],
              ...(note.trim() ? ([['Note', note.trim()]] as [string, string][]) : []),
              ['Also attached', 'The calendar file (meeting.ics)'],
            ]}
          />
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed(!confirmed)}
            label="I have checked who it goes to and the files. Send the invitation."
          />
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              style={{ ...buttonStyle(true), opacity: confirmed && !sending ? 1 : 0.45 }}
              disabled={!confirmed || sending}
              onClick={send}
            >
              <BusyText busy={sending} onDark>
                {sending ? 'Sending…' : 'Send invitation'}
              </BusyText>
            </button>
            <button style={buttonStyle(false)} onClick={() => setReviewing(false)}>
              ← Change something
            </button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
          {error}
        </p>
      )}
    </div>
  )
}

function WhoIsComing({ view }: { view: InvitationView }) {
  // Members the invitation did not go to are not "not answered yet", unless they answered anyway.
  const all = view.answers ?? []
  const rows = all.filter((r) => r.invited !== false || r.attending)
  const left = all.filter((r) => !rows.includes(r))
  const guests = view.guests ?? []
  const count = (a: Answer | null) => rows.filter((r) => r.attending === a).length
  const yes = rows.filter((r) => r.attending === 'yes')
  const inPerson = yes.filter((r) => r.mode === 'in_person').length
  const virtual = yes.filter((r) => r.mode === 'virtual').length
  const unsaid = yes.length - inPerson - virtual
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {!rows.length && !guests.length ? (
        <div style={{ fontSize: 16, color: colors.secondary }}>No one has been invited yet.</div>
      ) : (
        <div style={{ fontSize: 16, color: colors.secondary, lineHeight: 1.5 }}>
          {count('yes')} yes ({inPerson} in person, {virtual} virtual
          {unsaid > 0 ? `, ${unsaid} not said` : ''}) · {count('no')} no · {count('maybe')} maybe ·{' '}
          {count(null)} not answered yet
          {view.has_dinner && ` · ${rows.filter((r) => r.dinner === 'yes').length} at dinner`}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {rows.map((r) => (
          <div
            key={r.user_id}
            style={{
              display: 'flex',
              gap: 12,
              alignItems: 'center',
              flexWrap: 'wrap',
              padding: '10px 0',
              borderTop: '1px solid #EEF0F3',
            }}
          >
            <span style={{ flex: '1 1 220px', fontSize: 16 }}>
              <strong>{r.name}</strong> <span style={{ color: colors.secondary }}>· {r.role}</span>
            </span>
            <span style={{ fontSize: 15, color: colors.secondary }}>Meeting</span>
            <AnswerPill a={r.attending} />
            {r.attending === 'yes' && (
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  padding: '3px 11px',
                  borderRadius: 14,
                  whiteSpace: 'nowrap',
                  ...(r.mode
                    ? { color: pill.blue.fg, background: pill.blue.bg }
                    : { color: colors.secondary, background: '#F0F2F5' }),
                }}
              >
                {r.mode ? MODE_WORDS[r.mode] : 'In person or virtual not said'}
              </span>
            )}
            {r.stand_in && (
              <span style={{ fontSize: 15, color: colors.secondary }}>
                Stand-in: <strong>{r.stand_in}</strong>
              </span>
            )}
            {view.has_dinner && (
              <>
                <span style={{ fontSize: 15, color: colors.secondary }}>Dinner</span>
                <AnswerPill a={r.dinner} />
              </>
            )}
          </div>
        ))}
      </div>
      {guests.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>
            Guests invited by email ({guests.length})
          </span>
          <span style={{ fontSize: 15, color: colors.secondary }}>
            Guests have no account in the app; they answer by replying to the email.
          </span>
          <span style={{ fontSize: 16, overflowWrap: 'anywhere' }}>{guests.join(', ')}</span>
        </div>
      )}
      {view.invited_at && left.length > 0 && (
        <div style={{ fontSize: 15, color: colors.secondary }}>
          Not invited: {left.map((r) => r.name).join(', ')}
        </div>
      )}
    </div>
  )
}

export function InvitationPanel({
  meetingId,
  onChange,
}: {
  meetingId: string
  onChange?: () => void // an answer was saved or the invitation sent (the meeting steps update)
}) {
  const [view, setView] = useState<InvitationView | null>(null)
  const changed = () => {
    load()
    onChange?.()
  }
  const load = () => {
    api
      .invitation(meetingId)
      .then(setView)
      .catch(() => setView(null))
  }
  useEffect(load, [meetingId])
  if (!view) return null

  // Before it is sent, the chair or secretary sees only the one thing to do: invite the board
  // and guests, already open (client request, 21 Dec 2026). The rest shows once it is sent.
  if (view.can_send && view.upcoming && !view.invited_at)
    return (
      <div data-tour="invitation" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Collapsible title="Invite the board and guests" defaultOpen>
          <SendInvitation meetingId={meetingId} view={view} onSent={changed} />
        </Collapsible>
      </div>
    )

  return (
    <div data-tour="invitation" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Collapsible title="When, and your answer">
        <div style={{ fontSize: 17, lineHeight: 1.6 }}>
          <div>
            <strong>When:</strong> {view.when}
          </div>
          {view.dinner && <div>{view.dinner}</div>}
        </div>
        <SaveTheDate meetingId={meetingId} googleLink={view.google_link} />
        {view.upcoming && ((view.invited_at && view.invited !== false) || view.mine) && (
          <MyAnswer key={meetingId} meetingId={meetingId} view={view} onSaved={changed} />
        )}
        {view.upcoming && !view.invited_at && !view.can_send && (
          <div style={{ fontSize: 16, color: colors.secondary }}>
            The chair or secretary will send the invitation; you can answer then.
          </div>
        )}
        {view.upcoming && view.invited_at && view.invited === false && !view.mine && (
          <div style={{ fontSize: 16, color: colors.secondary }}>
            The invitation for this meeting was not sent to you.
          </div>
        )}
      </Collapsible>
      <StandInPanel meetingId={meetingId} onChange={load} />
      {view.can_send && view.upcoming && (
        <Collapsible title="Invite the board and guests">
          <SendInvitation meetingId={meetingId} view={view} onSent={changed} />
        </Collapsible>
      )}
      {view.can_send && (
        <Collapsible title="Who is coming">
          <WhoIsComing view={view} />
        </Collapsible>
      )}
    </div>
  )
}

// --- pop-up after signing in ------------------------------------------------------------------
export const LATER_KEY = 'ctl-pending-later'
// Fired after something that may ask this person a question (e.g. they sent an invitation that
// includes them): the list reloads and the pop-up opens if there is anything new.
export const PENDING_CHANGED = 'ctl-pending-changed'

function pendingKeys(p: Pending): string[] {
  return [
    ...p.invitations.map((i) => `i-${i.meeting_id}`),
    ...(p.agendas ?? []).map((a) => `a-${a.meeting_id}-${a.version}`),
    ...p.acknowledge.map((m) => `m-${m.id}`),
  ]
}

function PendingInvite({
  item,
  onDone,
}: {
  item: Pending['invitations'][number]
  onDone: () => void
}) {
  const [attending, setAttending] = useState<Answer | null>(null)
  const [dinner, setDinner] = useState<Answer | null>(null)
  const [mode, setMode] = useState<AttendanceMode | null>(null)
  const [error, setError] = useState('')
  const [choosing, setChoosing] = useState<string | null>(null) // AI link, when a report is due
  const [busy, setBusy] = useState(false)
  const ready = !!attending && (attending !== 'yes' || !!mode)
  async function save() {
    if (!ready || !attending || busy) return
    setBusy(true)
    try {
      await api.answerInvitation(item.meeting_id, attending, item.dinner ? dinner : null, mode)
      const link = await reportDue(item.meeting_id)
      if (link) setChoosing(link)
      else onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your answer could not be saved.')
    } finally {
      setBusy(false)
    }
  }
  if (choosing)
    return <ReportChoice meetingId={item.meeting_id} aiLink={choosing} onClose={onDone} inline />
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ fontSize: 20, fontWeight: 600 }}>You are invited to the {item.title}</div>
      <div style={{ fontSize: 17, lineHeight: 1.6 }}>
        <div>{item.when}</div>
        {item.dinner && <div>{item.dinner}</div>}
      </div>
      <AnswerChoice
        label="Will you attend the meeting?"
        value={attending}
        onChange={setAttending}
      />
      {attending === 'yes' && <ModeChoice value={mode} onChange={setMode} />}
      {item.dinner && (
        <AnswerChoice label="Will you come to the dinner?" value={dinner} onChange={setDinner} />
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button
          style={{ ...buttonStyle(true), opacity: ready && !busy ? 1 : 0.5 }}
          disabled={!ready || busy}
          onClick={save}
        >
          <BusyText busy={busy} onDark>
            Save my answer
          </BusyText>
        </button>
        <Link to={`/real-meetings/${item.meeting_id}`} onClick={onDone} style={{ ...linkButton }}>
          Open the meeting
        </Link>
      </div>
      {error && (
        <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
          {error}
        </p>
      )}
    </div>
  )
}

function waitingCount(p: Pending): number {
  return p.invitations.length + (p.agendas ?? []).length + p.acknowledge.length
}

function PendingAgenda({
  item,
  onDone,
}: {
  item: NonNullable<Pending['agendas']>[number]
  onDone: () => void
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ fontSize: 20, fontWeight: 600 }}>Is the agenda for the {item.title} okay?</div>
      <div style={{ fontSize: 16, color: colors.secondary }}>
        {item.when} · version {item.version}
      </div>
      <ol style={{ margin: 0, paddingLeft: 22, fontSize: 16, lineHeight: 1.6 }}>
        {item.items.map((i, n) => (
          <li key={n}>
            <span style={{ color: colors.secondary }}>{i.time}</span> {i.title}
            {i.presenter && <span style={{ color: colors.secondary }}> · {i.presenter}</span>}
          </li>
        ))}
      </ol>
      <AgendaAnswerForm meetingId={item.meeting_id} version={item.version} onSaved={onDone} />
      <Link
        to={`/real-meetings/${item.meeting_id}`}
        onClick={onDone}
        style={{ ...linkButton, alignSelf: 'flex-start' }}
      >
        Open the agenda
      </Link>
    </div>
  )
}

function PendingAck({ msg, onDone }: { msg: BoardMessage; onDone: () => void }) {
  const [error, setError] = useState('')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 20, fontWeight: 600 }}>{msg.subject}</div>
      <div style={{ fontSize: 15, color: colors.secondary }}>From {msg.sender}</div>
      <div style={{ fontSize: 17, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{msg.body}</div>
      <button
        style={{ ...buttonStyle(true), alignSelf: 'flex-start' }}
        onClick={() =>
          api
            .acknowledge(msg.id)
            .then(onDone)
            .catch((e) => setError(e instanceof Error ? e.message : 'Could not save.'))
        }
      >
        I acknowledge this
      </button>
      {error && (
        <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
          {error}
        </p>
      )}
    </div>
  )
}

/** What the pop-up and the bell ask about, shared by both. The pop-up opens by itself only once,
 * at sign-in (not after "Remind me later", which App clears at the next sign-in); after that only
 * the bell opens it, so a refresh never interrupts someone mid-task. */
// The pop-up's questions already shown in this browser, per person (only what is still waiting).
const shownKey = (userId: string) => `ctl-popup-shown-${userId}`
function readShown(userId: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(shownKey(userId)) ?? '[]')
  } catch {
    return []
  }
}
function writeShown(userId: string, keys: string[]) {
  localStorage.setItem(shownKey(userId), JSON.stringify(keys))
}

export function usePending(userId: string | null) {
  const [pending, setPending] = useState<Pending | null>(null)
  const [open, setOpen] = useState(false)
  const [newest, setNewest] = useState<string | null>(null) // shown first in the pop-up
  // What this person has already been shown: only something new opens the pop-up mid-session.
  const seen = useRef<Set<string>>(new Set())
  // A failed refresh keeps what was there; only the first load failing means "board cycle off".
  const load = useCallback(() => {
    api
      .pending()
      .then((p) => {
        pendingKeys(p).forEach((k) => seen.current.add(k))
        setPending(p)
      })
      .catch(() => setPending((p) => p))
  }, [])
  // Moving around the app, or after sending an invitation: anything new opens the pop-up.
  const refresh = useCallback(() => {
    api
      .pending()
      .then((p) => {
        const keys = pendingKeys(p)
        const fresh = keys.filter((k) => !seen.current.has(k))
        keys.forEach((k) => seen.current.add(k))
        if (userId) writeShown(userId, keys)
        setPending(p)
        if (fresh.length) {
          setNewest(fresh[fresh.length - 1])
          sessionStorage.removeItem(LATER_KEY)
          setOpen(true)
        }
      })
      .catch(() => setPending((p) => p))
  }, [userId])
  useEffect(() => {
    setPending(null)
    setOpen(false)
    seen.current = new Set()
    if (!userId) return
    let live = true
    api
      .pending()
      .then((p) => {
        if (!live) return
        const keys = pendingKeys(p)
        seen.current = new Set(keys)
        setPending(p)
        // Opens by itself only for something not shown before in this browser; the rest waits
        // on the bell (17 Dec 2026 — the same pop-up came back at every sign-in).
        const shown = readShown(userId)
        const fresh = keys.filter((k) => !shown.includes(k))
        const opens = fresh.length > 0 && sessionStorage.getItem(LATER_KEY) !== '1'
        if (opens) setNewest(fresh[fresh.length - 1])
        setOpen(opens)
        writeShown(userId, keys)
      })
      .catch(() => {})
    window.addEventListener(PENDING_CHANGED, refresh)
    return () => {
      live = false
      window.removeEventListener(PENDING_CHANGED, refresh)
    }
  }, [userId, refresh])
  return {
    pending,
    open,
    newest,
    load,
    refresh,
    count: pending ? waitingCount(pending) : 0,
    later: () => {
      sessionStorage.setItem(LATER_KEY, '1')
      setOpen(false)
    },
    show: () => {
      sessionStorage.removeItem(LATER_KEY)
      setOpen(true)
    },
  }
}

export function PendingPopup({
  pending,
  onDone,
  onLater,
  first = null,
}: {
  pending: Pending
  onDone: () => void
  onLater: () => void
  first?: string | null // what just arrived: shown before the rest
}) {
  // In order: what just arrived, then attendance, then the agenda, then notices to acknowledge.
  const agendas = pending.agendas ?? []
  const newAck = pending.acknowledge.find((m) => `m-${m.id}` === first)
  const newInvite = pending.invitations.find((i) => `i-${i.meeting_id}` === first)
  const newAgenda = agendas.find((a) => `a-${a.meeting_id}-${a.version}` === first)
  const invite = newAck || newAgenda ? undefined : (newInvite ?? pending.invitations[0])
  const agenda = newAck ? undefined : (newAgenda ?? agendas[0])
  const ack = newAck ?? pending.acknowledge[0]
  const drag = useDrag<HTMLDivElement>()
  if (!invite && !agenda && !ack) return null
  const left = waitingCount(pending)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Please answer"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 20,
      }}
    >
      <div
        ref={drag.box}
        style={{
          ...cardStyle,
          width: '100%',
          maxWidth: 600,
          maxHeight: '90vh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          boxShadow: shadow.lg,
          ...drag.style,
        }}
      >
        <DragBar handle={drag.handle} />
        {invite ? (
          <PendingInvite key={invite.meeting_id} item={invite} onDone={onDone} />
        ) : agenda ? (
          <PendingAgenda
            key={`${agenda.meeting_id}-${agenda.version}`}
            item={agenda}
            onDone={onDone}
          />
        ) : (
          <PendingAck key={ack!.id} msg={ack!} onDone={onDone} />
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 15, color: colors.secondary }}>
            {left > 1 ? `${left - 1} more after this` : ''}
          </span>
          <button style={{ ...buttonStyle(false) }} onClick={onLater}>
            Remind me later
          </button>
        </div>
      </div>
    </div>
  )
}
