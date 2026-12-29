import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, isAdmin, type MeetingRow, type Persona, type ScheduledMeetingRow } from '../api'
import { cardStyle, colors } from '../ui/theme'
import { dateTile } from '../ui/date'
import { CreateMeetingModal } from '../ui/CreateMeetingModal'

type EditTarget = {
  id: string
  title: string
  meeting_date: string
  start_time: string
  location: string
  dinner_location: string
  dinner_time: string
}

export function MeetingsPage() {
  const navigate = useNavigate()
  const [meetings, setMeetings] = useState<MeetingRow[]>([])
  const [older, setOlder] = useState<MeetingRow[]>([]) // every past meeting, newest first
  const [pick, setPick] = useState('') // the past meeting chosen in the dropdown
  const [scheduled, setScheduled] = useState<ScheduledMeetingRow[]>([])
  const [cycleOn, setCycleOn] = useState(false)
  const [persona, setPersona] = useState<Persona | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null)

  function reload() {
    api.meetings().then(setMeetings)
    api
      .olderMeetings()
      .then(setOlder)
      .catch(() => {})
    api
      .scheduledMeetings()
      .then((rows) => {
        setScheduled(rows)
        setCycleOn(true)
      })
      .catch(() => {})
  }

  useEffect(() => {
    reload()
    api
      .me()
      .then(setPersona)
      .catch(() => {})
  }, [])

  const upcoming = meetings.filter((m) => m.upcoming)
  const picked = older.find((m) => m.id === pick)

  const card = (m: MeetingRow) => {
    const { mon, day } = dateTile(m.date)
    return (
      <Link
        key={m.id}
        to={`/real-meetings/${m.id}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          flexWrap: 'wrap',
          padding: '18px 22px',
          borderRadius: 14,
          border: `1px solid ${colors.border}`,
          background: '#fff',
          textDecoration: 'none',
          color: colors.ink,
        }}
      >
        <span
          style={{
            width: 64,
            height: 68,
            borderRadius: 10,
            background: m.upcoming ? colors.primary : colors.neutral,
            color: m.upcoming ? '#fff' : '#3B4046',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, letterSpacing: '.08em' }}>{mon}</span>
          <span style={{ fontSize: 26, fontWeight: 600, lineHeight: 1 }}>{day}</span>
        </span>
        <span style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 19, fontWeight: 600 }}>{m.title}</span>
          <span style={{ fontSize: 16, color: colors.secondary }}>{m.when}</span>
          <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
            {m.pills.map((p) => (
              <span
                key={p.label}
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  padding: '3px 11px',
                  borderRadius: 14,
                  color: p.fg,
                  background: p.bg,
                }}
              >
                {p.label}
              </span>
            ))}
          </span>
        </span>
        {isAdmin(persona) && cycleOn && scheduled.some((r) => r.id === m.id) && (
          <button
            onClick={(e) => {
              e.preventDefault()
              const s = scheduled.find((r) => r.id === m.id)!
              setEditTarget({
                id: s.id,
                title: s.title,
                meeting_date: s.meeting_date,
                start_time: s.start_time,
                location: s.location ?? '',
                dinner_location: s.dinner_location ?? '',
                dinner_time: s.dinner_time ?? '',
              })
            }}
            style={{
              fontSize: 15,
              fontWeight: 600,
              color: colors.primary,
              background: 'none',
              border: `1px solid ${colors.primary}`,
              borderRadius: 8,
              padding: '6px 14px',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Edit
          </button>
        )}
        <span style={{ fontSize: 16, color: colors.primary, fontWeight: 600 }}>Open →</span>
      </Link>
    )
  }

  return (
    <main
      style={{
        maxWidth: 1000,
        margin: '0 auto',
        padding: '40px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0, letterSpacing: '-.01em' }}>
            Meetings
          </h1>
          <div style={{ fontSize: 18, color: colors.secondary }}>
            The agenda, minutes and votes for every board meeting.
          </div>
        </div>
        {isAdmin(persona) && cycleOn && (
          <button
            onClick={() => setShowCreate(true)}
            style={{
              minHeight: 50,
              padding: '0 22px',
              borderRadius: 10,
              border: 'none',
              background: colors.primary,
              color: '#fff',
              fontSize: 16,
              fontWeight: 600,
              cursor: 'pointer',
              flexShrink: 0,
              marginTop: 4,
            }}
          >
            + New meeting
          </button>
        )}
      </div>
      {showCreate && (
        <CreateMeetingModal
          onClose={() => setShowCreate(false)}
          onCreate={(id) => {
            setShowCreate(false)
            // Made: step 1 is the agenda; the invitation comes after it (client request, 21 Dec 2026).
            if (id) navigate(`/real-meetings/${id}?tab=agenda`)
            else reload()
          }}
        />
      )}
      {editTarget && (
        <CreateMeetingModal
          initial={editTarget}
          onClose={() => setEditTarget(null)}
          onCreate={() => {
            setEditTarget(null)
            reload()
          }}
        />
      )}

      {meetings.length === 0 && (
        <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
          No board meetings yet. The chair sets the meeting dates.
        </div>
      )}

      {upcoming.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 21, fontWeight: 600 }}>Coming up</div>
          {upcoming.map(card)}
        </div>
      )}

      {older.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 16 }}>
            <span style={{ fontSize: 21, fontWeight: 600 }}>Past meetings</span>
            <span style={{ color: colors.secondary }}>Choose a meeting to see it here.</span>
            <select
              aria-label="Choose a past meeting"
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              style={{
                height: 50,
                maxWidth: 520,
                padding: '0 12px',
                fontSize: 16,
                fontFamily: 'inherit',
                border: `1px solid ${colors.borderStrong}`,
                borderRadius: 10,
                background: '#fff',
              }}
            >
              <option value="">Choose a meeting…</option>
              {Object.entries(
                older.reduce<Record<string, MeetingRow[]>>((acc, m) => {
                  ;(acc[m.date.slice(0, 4)] ??= []).push(m)
                  return acc
                }, {}),
              )
                .sort(([a], [b]) => Number(b) - Number(a))
                .map(([yr, rows]) => (
                  <optgroup key={yr} label={yr}>
                    {rows.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} — {m.when}
                      </option>
                    ))}
                  </optgroup>
                ))}
            </select>
          </label>
          {picked && card(picked)}
        </div>
      )}
    </main>
  )
}
