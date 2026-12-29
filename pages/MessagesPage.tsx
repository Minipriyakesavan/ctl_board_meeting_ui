// Every communication to the board, kept in the app: invitations, changes, notes from the chair
// or secretary, and each member's answer confirmations. Email is a copy ("Email me a copy").
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  api,
  attachmentUrl,
  type BoardMessage,
  isAdmin,
  type Persona,
  type Recipients,
  type ScheduledMeetingRow,
} from '../api'
import { ConfirmCheckbox } from './MeetingDetailPage'
import {
  AttachmentPicker,
  fileSize,
  filesProblem,
  hasRecipients,
  NO_ONE_YET,
  RecipientPicker,
  SendReview,
  useBoardMembers,
} from '../ui/EmailComposer'
import { buttonStyle, cardStyle, colors, pill } from '../ui/theme'
import { Collapsible } from '../ui/Collapsible'
import { BusyText } from '../ui/Loading'

const KIND: Record<BoardMessage['kind'], { label: string; fg: string; bg: string }> = {
  invitation: { label: 'Invitation', ...pill.blue },
  change: { label: 'Change', ...pill.amber },
  note: { label: 'Message', fg: colors.ink, bg: '#F0F2F5' },
  rsvp: { label: 'Your answer', ...pill.green },
}
const EMAIL: Record<string, string> = {
  sent: 'Emailed to you',
  not_set_up: 'Not emailed — email is not set up yet',
  no_email: 'Not emailed — no email address on your account',
  failed: 'The email could not be sent',
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

const inputStyle = {
  fontSize: 16,
  padding: '12px 14px',
  borderRadius: 10,
  border: `1px solid ${colors.borderStrong}`,
  fontFamily: 'inherit',
  fontWeight: 400,
}
const label = {
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 6,
  fontSize: 16,
  fontWeight: 600,
}

function Compose({ meetings, onSent }: { meetings: ScheduledMeetingRow[]; onSent: () => void }) {
  const members = useBoardMembers()
  const [meetingId, setMeetingId] = useState('')
  const [to, setTo] = useState<Recipients>(NO_ONE_YET)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [needsAck, setNeedsAck] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const canReview = subject.trim() && body.trim() && hasRecipients(to) && !filesProblem(files)
  const meetingTitle = meetings.find((m) => m.id === meetingId)?.title

  async function send() {
    setError('')
    setSending(true)
    try {
      const r = await api.sendMessage(
        { meeting_id: meetingId || null, subject, body, needs_ack: needsAck },
        to,
        files,
      )
      setResult(`Sent. ${r.summary}`)
      setSubject('')
      setBody('')
      setFiles([])
      setTo(NO_ONE_YET)
      setNeedsAck(false)
      setConfirmed(false)
      setReviewing(false)
      onSent()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The message could not be sent.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Collapsible title="Send a message">
      {!reviewing ? (
        <>
          <RecipientPicker members={members} value={to} onChange={setTo} />
          <label style={label}>
            About which meeting (optional)
            <select
              value={meetingId}
              onChange={(e) => setMeetingId(e.target.value)}
              style={{ ...inputStyle, minHeight: 50 }}
            >
              <option value="">Not about one meeting</option>
              {meetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
          <label style={label}>
            Subject
            <input
              value={subject}
              maxLength={256}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Dinner after the February meeting"
              style={{ ...inputStyle, minHeight: 50 }}
            />
          </label>
          <label style={label}>
            Message
            <textarea
              value={body}
              maxLength={5000}
              rows={5}
              onChange={(e) => setBody(e.target.value)}
              style={inputStyle}
            />
          </label>
          <AttachmentPicker files={files} onChange={setFiles} />
          <label
            style={{
              display: 'flex',
              gap: 12,
              alignItems: 'center',
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={needsAck}
              onChange={() => setNeedsAck(!needsAck)}
              style={{ width: 26, height: 26 }}
            />
            Ask each member to acknowledge they have read it
          </label>
          <button
            style={{ ...buttonStyle(true), alignSelf: 'flex-start', opacity: canReview ? 1 : 0.45 }}
            disabled={!canReview}
            onClick={() => (setReviewing(true), setConfirmed(false), setError(''), setResult(''))}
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
              ['Subject', subject.trim()],
              ...(meetingTitle ? ([['Meeting', meetingTitle]] as [string, string][]) : []),
              ['Message', body.trim()],
              ...(needsAck
                ? ([['Acknowledge', 'Each member is asked to acknowledge it']] as [
                    string,
                    string,
                  ][])
                : []),
            ]}
          />
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed(!confirmed)}
            label="I have checked who it goes to and the files. Send the message."
          />
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              style={{ ...buttonStyle(true), opacity: confirmed && !sending ? 1 : 0.45 }}
              disabled={!confirmed || sending}
              onClick={send}
            >
              <BusyText busy={sending} onDark>
                {sending ? 'Sending…' : 'Send message'}
              </BusyText>
            </button>
            <button style={buttonStyle(false)} onClick={() => setReviewing(false)}>
              ← Change something
            </button>
          </div>
        </>
      )}
      {result && (
        <div role="status" style={{ fontSize: 16, color: '#2E6B3A', fontWeight: 600 }}>
          {result}
        </div>
      )}
      {error && (
        <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
          {error}
        </p>
      )}
    </Collapsible>
  )
}

function MessageCard({ m, onChange }: { m: BoardMessage; onChange: () => void }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [showWho, setShowWho] = useState(false)
  const k = KIND[m.kind]
  const acked = m.recipients?.filter((r) => r.acknowledged_at).length ?? 0
  const guests = m.recipients?.filter((r) => r.guest).length ?? 0
  const members = (m.recipients?.length ?? 0) - guests

  async function act(fn: () => Promise<string>, reload: boolean) {
    setError('')
    setNote('')
    try {
      setNote(await fn())
      if (reload) onChange()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    }
  }

  return (
    <article style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span
          style={{
            fontSize: 14,
            fontWeight: 600,
            padding: '3px 11px',
            borderRadius: 14,
            color: k.fg,
            background: k.bg,
          }}
        >
          {k.label}
        </span>
        <span style={{ fontSize: 18, fontWeight: 600, flex: '1 1 300px' }}>{m.subject}</span>
      </div>
      <div style={{ fontSize: 15, color: colors.secondary }}>
        {m.kind === 'rsvp'
          ? 'Confirmation from the board app'
          : m.sent_by_me
            ? 'Sent by you'
            : `From ${m.sender}`}{' '}
        · {fmt(m.created_at)}
        {m.meeting_id && m.meeting_title && (
          <>
            {' · '}
            <Link to={`/real-meetings/${m.meeting_id}`} style={{ color: colors.primary }}>
              {m.meeting_title}
            </Link>
          </>
        )}
      </div>
      <div style={{ fontSize: 17, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{m.body}</div>
      {!!m.attachments?.length && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>
            Attached files ({m.attachments.length}) — sent with the email
          </span>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {m.attachments.map((a) => (
              <a
                key={a.id}
                href={attachmentUrl(m.id, a.id)}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  ...buttonStyle(false),
                  display: 'inline-flex',
                  alignItems: 'center',
                  textDecoration: 'none',
                  color: colors.ink,
                }}
              >
                📎 {a.name} ({fileSize(a.size)})
              </a>
            ))}
          </div>
        </div>
      )}
      {m.mine && (
        <div style={{ fontSize: 15, color: colors.secondary }}>
          {EMAIL[m.mine.email_status] ?? ''}
        </div>
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {m.needs_ack && m.mine && !m.mine.acknowledged_at && (
          <button
            style={buttonStyle(true)}
            onClick={() =>
              act(() => api.acknowledge(m.id).then(() => 'Thank you — acknowledged.'), true)
            }
          >
            I acknowledge this
          </button>
        )}
        {m.needs_ack && m.mine?.acknowledged_at && (
          <span style={{ fontSize: 15, fontWeight: 600, color: '#2E6B3A' }}>
            ✓ You acknowledged this on {fmt(m.mine.acknowledged_at)}
          </span>
        )}
        <button
          style={buttonStyle(false)}
          onClick={() =>
            act(
              () => api.emailMeCopy(m.id).then((r) => `A copy was emailed to ${r.sent_to}.`),
              false,
            )
          }
        >
          Email me a copy
        </button>
        {m.recipients && (
          <button
            style={buttonStyle(false)}
            aria-expanded={showWho}
            onClick={() => setShowWho(!showWho)}
          >
            {m.needs_ack
              ? `Acknowledged by ${acked} of ${members}${guests ? ` · ${guests} guest${guests === 1 ? '' : 's'}` : ''}`
              : `Sent to ${m.recipients.length} ${m.recipients.length === 1 ? 'person' : 'people'}`}
            {showWho ? ' ▲' : ' ▼'}
          </button>
        )}
      </div>
      {showWho && m.recipients && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {m.recipients.map((r) => (
            <div
              key={`${r.guest ? 'g' : 'm'}-${r.name}`}
              style={{
                display: 'flex',
                gap: 12,
                flexWrap: 'wrap',
                padding: '8px 0',
                borderTop: '1px solid #EEF0F3',
                fontSize: 15,
              }}
            >
              <strong style={{ flex: '1 1 200px', overflowWrap: 'anywhere' }}>
                {r.name}
                {r.guest && (
                  <span style={{ color: colors.secondary, fontWeight: 400 }}>
                    {' '}
                    · guest, email only
                  </span>
                )}
              </strong>
              <span style={{ color: colors.secondary }}>
                {r.email_status === 'sent' ? 'Emailed' : 'Not emailed'}
              </span>
              {m.needs_ack && !r.guest && (
                <span style={{ color: r.acknowledged_at ? '#2E6B3A' : '#8A5A12', fontWeight: 600 }}>
                  {r.acknowledged_at
                    ? `Acknowledged ${fmt(r.acknowledged_at)}`
                    : 'Not acknowledged yet'}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
      {note && (
        <div role="status" style={{ fontSize: 16, color: '#2E6B3A', fontWeight: 600 }}>
          {note}
        </div>
      )}
      {error && (
        <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
          {error}
        </p>
      )}
    </article>
  )
}

export function MessagesPage({ persona }: { persona: Persona }) {
  const [messages, setMessages] = useState<BoardMessage[] | null>(null)
  const [meetings, setMeetings] = useState<ScheduledMeetingRow[]>([])
  const [error, setError] = useState('')
  const admin = isAdmin(persona)

  const load = () => {
    api
      .messages()
      .then(setMessages)
      .catch(() => setError('Messages could not be loaded. Reload the page to try again.'))
  }
  useEffect(() => {
    load()
    if (admin)
      api
        .scheduledMeetings()
        .then(setMeetings)
        .catch(() => {})
  }, [admin])

  return (
    <main
      style={{
        maxWidth: 920,
        margin: '0 auto',
        padding: '32px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0 }}>Messages</h1>
      <div style={{ fontSize: 18, color: colors.secondary, lineHeight: 1.5 }}>
        Every message to the board is kept here: invitations, changes to a meeting, notes from the
        chair or secretary, and confirmations of your answers. Use “Email me a copy” to get one in
        your inbox.
      </div>
      {admin && <Compose meetings={meetings} onSent={load} />}
      {error && <div style={{ ...cardStyle, fontSize: 17 }}>{error}</div>}
      {messages && messages.length === 0 && (
        <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>No messages yet.</div>
      )}
      {messages?.map((m) => (
        <MessageCard key={m.id} m={m} onChange={load} />
      ))}
    </main>
  )
}
