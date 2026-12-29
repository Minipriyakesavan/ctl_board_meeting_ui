import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, isAdmin, type HomeData } from '../api'
import { CreateMeetingModal } from '../ui/CreateMeetingModal'
import { buttonStyle, cardStyle, colors, pill } from '../ui/theme'
import { Collapsible } from '../ui/Collapsible'
import { agendaTypeColor, dateTile } from '../ui/date'
import { PageLoading } from '../ui/Loading'
import { markOpened, noticeKey, useOpened } from '../ui/notices'

// The hour on this device: the board signs in morning, afternoon and evening.
export const greeting = (hour: number) =>
  hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

function ActionItem({
  action,
  onDone,
}: {
  action: HomeData['my_actions'][number]
  onDone: (id: string) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [confirmed, setConfirmed] = useState(false)

  return (
    <div style={{ border: `1px solid ${colors.border}`, borderRadius: 12, padding: '18px 20px' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 18, fontWeight: 600 }}>{action.title}</span>
          <span style={{ fontSize: 15, color: colors.secondary }}>{action.meta}</span>
        </div>
        {action.done ? (
          <span
            style={{
              fontSize: 14,
              fontWeight: 600,
              padding: '4px 12px',
              borderRadius: 14,
              color: pill.green.fg,
              background: pill.green.bg,
            }}
          >
            ✓ Done
          </span>
        ) : (
          !confirming && (
            <button
              onClick={() => setConfirming(true)}
              style={{
                minHeight: 50,
                padding: '0 22px',
                border: `1px solid ${colors.primary}`,
                borderRadius: 10,
                background: '#fff',
                color: colors.primary,
                fontSize: 16,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Mark as done
            </button>
          )
        )}
      </div>
      {confirming && !action.done && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            paddingTop: 12,
            marginTop: 12,
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          <button
            role="checkbox"
            aria-checked={confirmed}
            onClick={() => setConfirmed((c) => !c)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '14px 16px',
              borderRadius: 12,
              border: `2px solid ${confirmed ? colors.primary : colors.borderStrong}`,
              background: confirmed ? colors.primaryTint : '#fff',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <span
              style={{
                width: 26,
                height: 26,
                borderRadius: 6,
                border: `2px solid ${colors.primary}`,
                background: confirmed ? colors.primary : '#fff',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontSize: 16,
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              {confirmed ? '✓' : ''}
            </span>
            <span style={{ fontSize: 16, lineHeight: 1.45 }}>
              I confirm this action is complete.
            </span>
          </button>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={() => onDone(action.id)}
              disabled={!confirmed}
              style={{
                minHeight: 52,
                padding: '0 24px',
                border: 'none',
                borderRadius: 10,
                background: colors.primary,
                color: '#fff',
                fontSize: 16,
                fontWeight: 600,
                cursor: confirmed ? 'pointer' : 'not-allowed',
                opacity: confirmed ? 1 : 0.5,
              }}
            >
              Mark as done
            </button>
            <button
              onClick={() => {
                setConfirming(false)
                setConfirmed(false)
              }}
              style={{
                minHeight: 52,
                padding: '0 20px',
                border: `1px solid ${colors.borderStrong}`,
                borderRadius: 10,
                background: '#fff',
                fontSize: 16,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function HomePage() {
  const [data, setData] = useState<HomeData | null>(null)
  const [cycleOn, setCycleOn] = useState(false)
  const [creating, setCreating] = useState(false)
  // "No board meeting is scheduled" links here with ?new=meeting: the New meeting form opens.
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const askedNew = params.get('new') === 'meeting'
  const canCreate = !!data && isAdmin(data.persona) && cycleOn
  useEffect(() => {
    if (!askedNew || !canCreate) return
    setCreating(true)
    setParams({}, { replace: true }) // Back or refresh doesn't open it again
  }, [askedNew, canCreate, setParams])

  function load() {
    api.home().then(setData)
  }
  // Opened here, on the bell or from the side pop-up: gone from all three (23 Dec 2026).
  const opened = useOpened(data?.persona.id ?? '')
  useEffect(() => {
    load()
    // The chair sets meeting dates only with the board cycle on (the API answers 404 when off).
    api
      .scheduledMeetings()
      .then(() => setCycleOn(true))
      .catch(() => setCycleOn(false))
  }, [])

  if (!data) return <PageLoading />

  const next = data.next_meeting

  async function markDone(id: string) {
    const action = data?.my_actions.find((a) => a.id === id)
    if (action?.meeting_id && action.action_id) {
      await api.markScheduledActionDone(action.meeting_id, action.action_id)
    } else {
      await api.markActionDone(id)
    }
    setData((d) =>
      d
        ? { ...d, my_actions: d.my_actions.map((a) => (a.id === id ? { ...a, done: true } : a)) }
        : d,
    )
  }

  return (
    <main
      style={{
        maxWidth: 1040,
        margin: '0 auto',
        padding: '40px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 26,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 400px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1
            data-tour="home-title"
            style={{ fontSize: 34, fontWeight: 600, margin: 0, letterSpacing: '-.01em' }}
          >
            {greeting(new Date().getHours())}, {data.persona.name.split(' ')[0]}
          </h1>
          <div style={{ fontSize: 19, color: colors.secondary }}>
            {data.has_upcoming_meeting && next
              ? `The next board meeting is on ${next.when ?? next.date} — in ${data.days_until_next} days.`
              : next
                ? `No board meeting is scheduled yet. The last one was ${next.when ?? next.date}.`
                : 'No board meeting is scheduled yet.'}
          </div>
        </div>
        {canCreate && (
          <button
            onClick={() => setCreating(true)}
            data-tour="new-meeting"
            style={{ ...buttonStyle(), flexShrink: 0 }}
          >
            + New meeting
          </button>
        )}
      </div>
      {creating && (
        <CreateMeetingModal
          onClose={() => setCreating(false)}
          onCreate={(id) => {
            setCreating(false)
            // Made: step 1 is the agenda; the invitation comes after it (client request, 21 Dec 2026).
            if (id) navigate(`/real-meetings/${id}?tab=agenda`)
            else load()
          }}
        />
      )}

      {data.attention
        ?.filter((a) => !opened.includes(noticeKey(a)))
        .map((a) => (
          <Link
            key={a.link + a.text}
            to={a.link}
            onClick={() => markOpened(data.persona.id, a)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              flexWrap: 'wrap',
              padding: '18px 22px',
              borderRadius: 14,
              border: `2px solid ${colors.primary}`,
              background: '#fff',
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
                color: pill.amber.fg,
                background: pill.amber.bg,
              }}
            >
              Needs your attention
            </span>
            <span style={{ flex: '1 1 300px', fontSize: 18, fontWeight: 600 }}>{a.text}</span>
            <span style={{ fontSize: 16, fontWeight: 600, color: colors.primary }}>Open →</span>
          </Link>
        ))}

      {next && (
        <div
          style={{
            background: colors.primaryTint,
            border: '1px solid #C9D8EE',
            borderRadius: 14,
            padding: '24px 26px',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
            <div
              style={{
                width: 76,
                height: 80,
                borderRadius: 12,
                background: colors.primary,
                color: '#fff',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: '.08em' }}>
                {dateTile(next.date).mon}
              </span>
              <span style={{ fontSize: 32, fontWeight: 600, lineHeight: 1 }}>
                {dateTile(next.date).day}
              </span>
            </div>
            <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: colors.primary }}>
                {data.has_upcoming_meeting ? 'Next board meeting' : 'Last board meeting'}
              </div>
              <div style={{ fontSize: 22, fontWeight: 600 }}>{next.title}</div>
              <div style={{ fontSize: 16, color: '#3B4046' }}>{next.when}</div>
              {data.has_upcoming_meeting && data.board_pack.total > 0 && (
                <div style={{ fontSize: 16, color: '#3B4046' }}>
                  Board pack: {data.board_pack.in} of {data.board_pack.total} papers are in. The
                  full pack is due {data.board_pack.due}.
                </div>
              )}
              {data.has_upcoming_meeting &&
                data.board_pack.total === 0 &&
                data.board_pack.due &&
                !next.published && (
                  <div style={{ fontSize: 16, color: '#3B4046' }}>
                    The chair publishes the agenda by {data.board_pack.due}.
                  </div>
                )}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 17, fontWeight: 600 }}>
                  {data.has_upcoming_meeting ? 'On the agenda' : 'Papers from this meeting'}
                </span>
                <span style={{ fontSize: 15, color: '#3B4046' }}>
                  {data.has_upcoming_meeting
                    ? next.published
                      ? 'Published'
                      : 'Draft, not yet published'
                    : 'The agenda and papers from this meeting.'}
                </span>
              </div>
              <Link
                to={`/real-meetings/${next.id}`}
                style={{
                  minHeight: 44,
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0 14px',
                  border: `1px solid ${colors.primary}`,
                  borderRadius: 9,
                  background: '#fff',
                  color: colors.primary,
                  fontSize: 15,
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                {data.has_upcoming_meeting ? 'Open the full agenda →' : 'Open the meeting →'}
              </Link>
            </div>
            {next.agenda.map((item, i) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  flexWrap: 'wrap',
                  background: '#fff',
                  border: '1px solid #E1EAF6',
                  borderRadius: 10,
                  padding: '12px 16px',
                }}
              >
                <span
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: '50%',
                    background: colors.primaryTint,
                    color: colors.primary,
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 600,
                    fontSize: 15,
                    flexShrink: 0,
                  }}
                >
                  {i + 1}
                </span>
                <span
                  style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', gap: 2 }}
                >
                  <span style={{ fontSize: 17, fontWeight: 500 }}>{item.title}</span>
                  <span style={{ fontSize: 16, color: colors.secondary }}>
                    {item.presenter} · {item.minutes} min
                    {item.papers_updated ? ' · papers updated' : ''}
                  </span>
                  {item.papers?.map((p) => (
                    <span key={p.document_id} style={{ fontSize: 15, color: colors.secondary }}>
                      📎 {p.name}
                    </span>
                  ))}
                </span>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    padding: '3px 11px',
                    borderRadius: 14,
                    color: agendaTypeColor[item.type]?.fg ?? '#3B4046',
                    background: agendaTypeColor[item.type]?.bg ?? colors.neutral,
                  }}
                >
                  {agendaTypeColor[item.type]?.label ?? item.type}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Collapsible title="Your action items">
        <div style={{ fontSize: 16, color: colors.secondary }}>
          Agreed at board meetings. When you mark one as done, the board secretary is told.
        </div>
        {data.my_actions.length === 0 ? (
          <div style={{ fontSize: 17, color: colors.secondary }}>
            You have no action items from board meetings.
          </div>
        ) : (
          data.my_actions.map((a) => <ActionItem key={a.id} action={a} onDone={markDone} />)
        )}
      </Collapsible>

      <div
        style={{
          ...cardStyle,
          display: 'flex',
          gap: 16,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: '1 1 320px' }}>
          <div style={{ fontSize: 21, fontWeight: 600 }}>Private notes</div>
          <div style={{ fontSize: 16, color: colors.secondary }}>
            You have {data.my_notes_summary.total} note
            {data.my_notes_summary.total === 1 ? '' : 's'} and highlights.
          </div>
        </div>
        <Link
          to="/notes"
          style={{
            minHeight: 50,
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0 20px',
            border: `1px solid ${colors.primary}`,
            borderRadius: 10,
            background: '#fff',
            color: colors.primary,
            fontSize: 16,
            fontWeight: 600,
            textDecoration: 'none',
          }}
        >
          Open private notes
        </Link>
      </div>
    </main>
  )
}
