import {
  NOTICE_OPENED,
  markOpened,
  noticeKey,
  readOpened,
  rememberNotices,
  useOpened,
} from './ui/notices'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Header } from './ui/Header'
import { buttonStyle, colors } from './ui/theme'
import { api, clearNotesBuffers, type Persona, SESSION_ENDED } from './api'
import { LoginPage } from './pages/LoginPage'
import { HomePage } from './pages/HomePage'
import { MeetingsPage } from './pages/MeetingsPage'
import { RealMeetingPage } from './pages/RealMeetingPage'
import { LiveNotesPage } from './pages/LiveNotesPage'
import { AskAssistantPage } from './pages/AskAssistantPage'
import { DocumentsPage } from './pages/DocumentsPage'
import { MyNotesPage } from './pages/MyNotesPage'
import { PeoplePage, PersonPage } from './pages/PeoplePage'
import { SettingsPage } from './pages/SettingsPage'
import { MessagesPage } from './pages/MessagesPage'
import { ProtocolPage } from './pages/ProtocolPage'
import { LATER_KEY, PendingPopup, usePending } from './ui/Invitation'
import { FilePreviewHost } from './ui/FilePreview'
import { Robot } from './ui/Bot'
import { useDrag } from './ui/useDrag'
import { GuidedTour } from './ui/GuidedTour'

// Votes, Plan tracker, Plan changes and Reports ran on sample data, so they are hidden until there
// is real data behind them (CTL, 19 Nov 2026).
const NAV_ITEMS = [
  { to: '/', label: 'Home' },
  { to: '/meetings', label: 'Meetings' },
  { to: '/chat', label: 'Ask the assistant' },
  { to: '/documents', label: 'Documents' },
  { to: '/people', label: 'People' },
  { to: '/settings', label: 'Settings' },
]
// Board cycle (CR-01) pages: shown only when the feature is on.
const CYCLE_NAV_ITEMS = [
  { to: '/messages', label: 'Messages' },
  { to: '/protocol', label: 'Board protocol' },
]

// Board cycle only: everything for this person. Questions to answer (invitation, agenda,
// notices to acknowledge) open the pop-up; everything sent to them or waiting on them (reports,
// minutes, ...) is listed under the bell, each a link. With nothing at all, Messages.
// The badge counts questions and notices not yet seen; opening the list marks them seen (kept in
// this browser per person, until the next sign-in: then whatever is still waiting pops up again).
// A notice that is a message leaves the list once opened from here.
type Notice = { text: string; link: string; late: boolean; message_id?: number }
const BELL_SEEN = 'ctl-bell-seen'
const bellKey = (userId: string) => `${BELL_SEEN}-${userId}`
function readSeen(userId: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(bellKey(userId)) ?? '[]')
  } catch {
    return []
  }
}
// Side messages closed with ✕, per person: they don't pop up again (the bell still lists them).
const closedKey = (userId: string) => `ctl-toast-closed-${userId}`
function readClosed(userId: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(closedKey(userId)) ?? '[]')
  } catch {
    return []
  }
}
// Opened from the side message: counted as seen on the bell too.
function markSeen(userId: string, n: Notice) {
  const seen = readSeen(userId)
  if (!seen.includes(noticeKey(n))) {
    localStorage.setItem(bellKey(userId), JSON.stringify([...seen, noticeKey(n)]))
    window.dispatchEvent(new Event(BELL_SEEN))
  }
}
function Bell({
  userId,
  questions,
  notices: all,
  onAnswer,
  onOpened,
}: {
  userId: string
  questions: number
  notices: Notice[]
  onAnswer: () => void
  onOpened: () => void
}) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const storeKey = bellKey(userId)
  const [seen, setSeen] = useState<string[]>(() => readSeen(userId))
  useEffect(() => {
    const reread = () => setSeen(readSeen(userId))
    window.addEventListener(BELL_SEEN, reread)
    return () => window.removeEventListener(BELL_SEEN, reread)
  }, [userId])
  // Opened anywhere (Home, the side pop-up, here): no longer listed (23 Dec 2026).
  const opened = useOpened(userId)
  const notices = all.filter((n) => !opened.includes(noticeKey(n)))
  const unseen = notices.filter((n) => !seen.includes(noticeKey(n))).length
  const count = questions + unseen
  const label = count
    ? `Notifications: ${count} for you`
    : 'Notifications: nothing waiting. Open Messages.'
  function click() {
    if (!questions && !notices.length) return navigate('/messages')
    if (!notices.length) return onAnswer() // only questions: straight to the pop-up
    if (!open) {
      const keys = notices.map(noticeKey) // only what is still listed is kept
      localStorage.setItem(storeKey, JSON.stringify(keys))
      setSeen(keys)
      window.dispatchEvent(new Event(BELL_SEEN)) // the side messages close too
    }
    setOpen((o) => !o)
  }
  return (
    <div style={{ position: 'relative', flexShrink: 0, marginRight: 4 }}>
      <button
        onClick={click}
        aria-label={label}
        aria-expanded={notices.length ? open : undefined}
        title={label}
        data-tour="nav-bell"
        style={{
          position: 'relative',
          minHeight: 44, // the nav's own size (Sign out), so one row still fits at 1280px
          minWidth: 44,
          borderRadius: 8,
          border: `1px solid ${count ? colors.primary : colors.border}`,
          background: count ? colors.primaryTint : '#fff',
          cursor: 'pointer',
          fontSize: 20,
        }}
      >
        <span aria-hidden="true">🔔</span>
        {count > 0 && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: -6,
              right: -6,
              minWidth: 24,
              height: 24,
              padding: '0 6px',
              borderRadius: 12,
              background: colors.primary,
              color: '#fff',
              fontSize: 14,
              fontWeight: 700,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {count}
          </span>
        )}
      </button>
      {open && notices.length > 0 && (
        <div
          role="region"
          aria-label="Notifications"
          style={{
            position: 'absolute',
            right: 0,
            top: 52,
            zIndex: 50,
            width: 'min(420px, 90vw)',
            maxHeight: '70vh',
            overflowY: 'auto',
            background: '#fff',
            border: `1px solid ${colors.border}`,
            borderRadius: 12,
            boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 600 }}>For you</div>
          {questions > 0 && (
            <button
              onClick={() => {
                setOpen(false)
                onAnswer()
              }}
              style={{
                minHeight: 50,
                borderRadius: 10,
                border: 'none',
                background: colors.primary,
                color: '#fff',
                fontSize: 16,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Answer {questions === 1 ? 'the question' : `${questions} questions`} waiting for you
            </button>
          )}
          {notices.map((n) => (
            <Link
              key={n.link + n.text}
              to={n.link}
              onClick={() => {
                setOpen(false)
                markOpened(userId, n)
                if (n.message_id) api.acknowledge(n.message_id).then(onOpened, () => {})
              }}
              style={{
                display: 'block',
                padding: '12px 10px',
                borderTop: '1px solid #EEF0F3',
                color: n.late ? '#A23B2A' : colors.ink,
                fontSize: 16,
                textDecoration: 'none',
                lineHeight: 1.4,
              }}
            >
              {n.text} →
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

// Something new for this person while they are signed in (a report sent to them, minutes to
// read...): a message at the side, so they know without opening the bell. What was already
// there at sign-in is only counted on the bell. It stays until closed or opened.
export const POLL_MS = 30_000
export const POLL_IDLE_MS = 2 * 60_000

function NoticeToasts({
  userId,
  notices,
  onOpened,
}: {
  userId: string
  notices: Notice[]
  onOpened: () => void
}) {
  // Everything not yet opened on the bell pops up, also what came before sign-in.
  const known = useRef<Set<string>>(
    new Set([...readSeen(userId), ...readClosed(userId), ...readOpened(userId)]),
  )
  const [shown, setShown] = useState<Notice[]>([])
  const drag = useDrag<HTMLDivElement>()
  useEffect(() => rememberNotices(userId, notices), [userId, notices])
  useEffect(() => {
    const fresh = notices.filter((n) => !known.current.has(noticeKey(n)))
    fresh.forEach((n) => known.current.add(noticeKey(n)))
    if (fresh.length) setShown((s) => [...fresh, ...s].slice(0, 3))
  }, [notices])
  useEffect(() => {
    // Opened on the bell: no need to show it at the side as well.
    // Opened on Home or the bell (23 Dec 2026): gone here too.
    const drop = () => {
      const gone = [...readSeen(userId), ...readOpened(userId)]
      setShown((s) => s.filter((n) => !gone.includes(noticeKey(n))))
    }
    window.addEventListener(BELL_SEEN, drop)
    window.addEventListener(NOTICE_OPENED, drop)
    return () => {
      window.removeEventListener(BELL_SEEN, drop)
      window.removeEventListener(NOTICE_OPENED, drop)
    }
  }, [userId])
  // Closed with ✕: remembered in this browser, so it never pops up again (17 Dec 2026). Closing
  // is not reading: the bell still counts it until it is opened.
  const close = (n: Notice) => {
    const closed = readClosed(userId)
    if (!closed.includes(noticeKey(n)))
      localStorage.setItem(closedKey(userId), JSON.stringify([...closed, noticeKey(n)]))
    setShown((s) => s.filter((x) => noticeKey(x) !== noticeKey(n)))
  }
  // Already on the page it points to (e.g. "Publish the … agenda" right after creating the
  // meeting): that is as good as opening it, so it closes. The link's own ?… must be there too,
  // so Home does not count as "/?new=meeting" (the New meeting form).
  const { pathname, search } = useLocation()
  useEffect(() => {
    const isHere = (link: string) => {
      const u = new URL(link, 'http://x')
      const now = new URLSearchParams(search)
      return u.pathname === pathname && [...u.searchParams].every(([k, v]) => now.get(k) === v)
    }
    const here = shown.filter((n) => isHere(n.link))
    if (!here.length) return
    here.forEach((n) => markSeen(userId, n))
    setShown((s) => s.filter((n) => !here.includes(n)))
  }, [pathname, search, shown, userId])
  if (!shown.length) return null
  return (
    <div
      ref={drag.box}
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        right: 16,
        bottom: 16, // bottom right: the bell, the nav and Home's links stay free (23 Dec 2026)
        zIndex: 1100, // above the answer pop-up (1000), so it can still be opened or closed
        width: 'min(380px, calc(100vw - 32px))',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        ...drag.style,
      }}
    >
      {shown.map((n) => (
        <div
          key={noticeKey(n)}
          style={{
            background: '#fff',
            border: `1px solid ${colors.primary}`,
            borderLeft: `6px solid ${colors.primary}`,
            borderRadius: 12,
            boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div
            {...drag.handle}
            title="Drag to move"
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: colors.primary,
              cursor: 'move',
              touchAction: 'none',
              userSelect: 'none',
            }}
          >
            🔔 New notification <span style={{ color: colors.secondary, fontWeight: 400 }}>⠿</span>
          </div>
          <div style={{ fontSize: 16, lineHeight: 1.4, color: colors.ink }}>{n.text}</div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Link
              to={n.link}
              onClick={() => {
                close(n)
                markSeen(userId, n)
                markOpened(userId, n)
                if (n.message_id) api.acknowledge(n.message_id).then(onOpened, () => {})
              }}
              style={{
                ...buttonStyle(true),
                display: 'inline-flex',
                alignItems: 'center',
                textDecoration: 'none',
              }}
            >
              Open
            </Link>
            <button onClick={() => close(n)} style={buttonStyle(false)}>
              Close
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

function Nav({
  persona,
  onSignOut,
  cycleOn,
  onShowTour,
  bell,
}: {
  persona: Persona
  onSignOut: () => void
  cycleOn: boolean
  onShowTour: () => void
  bell: React.ReactNode
}) {
  const { pathname } = useLocation()
  // Phones: one row with a Menu button instead of the menu wrapping onto four rows.
  const [narrow, setNarrow] = useState(() => !!window.matchMedia?.('(max-width: 760px)').matches)
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    if (!window.matchMedia) return
    const mq = window.matchMedia('(max-width: 760px)')
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  useEffect(() => setMenuOpen(false), [pathname])
  const items = [
    ...NAV_ITEMS.slice(0, 2),
    ...(cycleOn ? CYCLE_NAV_ITEMS : []),
    ...NAV_ITEMS.slice(2),
  ]
  const isActive = (to: string) =>
    to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`)
  const signOutButton = (
    <button
      onClick={onSignOut}
      style={{
        background: 'none',
        border: `1px solid ${colors.border}`,
        borderRadius: 8,
        padding: '8px 14px',
        minHeight: 44,
        color: colors.primary,
        cursor: 'pointer',
        fontSize: 16,
        fontWeight: 600,
      }}
    >
      Sign out
    </button>
  )
  if (narrow) {
    const current = items.find((i) => isActive(i.to))?.label ?? ''
    return (
      <nav
        aria-label="Main menu"
        style={{
          background: '#fff',
          borderBottom: `1px solid ${colors.border}`,
          padding: '8px 16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            style={{
              minHeight: 44,
              padding: '0 14px',
              borderRadius: 8,
              border: `1px solid ${colors.borderStrong}`,
              background: menuOpen ? colors.primaryTint : '#fff',
              fontSize: 16,
              fontWeight: 600,
              color: colors.ink,
              cursor: 'pointer',
            }}
          >
            {menuOpen ? '✕ Close' : '☰ Menu'}
          </button>
          <span style={{ flex: 1, fontSize: 16, fontWeight: 600, color: colors.primary }}>
            {current}
          </span>
          {bell}
          {signOutButton}
        </div>
        {menuOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 8 }}>
            {items.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                style={{
                  padding: '14px 12px',
                  borderRadius: 8,
                  fontSize: 17,
                  fontWeight: 600,
                  textDecoration: 'none',
                  color: isActive(item.to) ? colors.primary : colors.ink,
                  background: isActive(item.to) ? colors.primaryTint : 'transparent',
                }}
              >
                {item.to === '/chat' && <Robot />}
                {item.label}
              </Link>
            ))}
            <div style={{ padding: '10px 12px', fontSize: 15, color: colors.secondary }}>
              Signed in as {persona.name} · {persona.role}
            </div>
          </div>
        )}
      </nav>
    )
  }
  const initials = persona.name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <nav
      style={{
        background: '#fff',
        borderBottom: `1px solid ${colors.border}`,
        boxShadow: '0 1px 3px rgba(17,24,39,.04)',
        padding: '0 20px',
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '0 2px',
      }}
    >
      {items.map((item) => {
        // Exact match or a real sub-route (/meetings/q4-2026), not a prefix string collision
        // like "/plan-changes" accidentally matching the "/plan" (Plan tracker) tab.
        const active = isActive(item.to)
        return (
          <Link
            key={item.to}
            to={item.to}
            data-tour={`nav-${item.to === '/' ? 'home' : item.to.slice(1)}`}
            style={{
              padding: cycleOn ? '16px 8px' : '16px 14px', // two more tabs and the bell must fit at 1280px
              borderRadius: '8px 8px 0 0',
              fontSize: 16,
              fontWeight: 600,
              color: active ? colors.primary : colors.secondary,
              background: active ? colors.primaryTint : 'transparent',
              textDecoration: 'none',
              boxShadow: active ? `inset 0 -3px 0 ${colors.primary}` : 'none',
              whiteSpace: 'nowrap',
            }}
          >
            {item.to === '/chat' && <Robot />}
            {item.label}
          </Link>
        )
      })}
      <div style={{ flex: 1, minWidth: 12 }} />
      {bell}
      <button
        onClick={onShowTour}
        style={{
          background: colors.primary,
          border: 'none',
          borderRadius: 8,
          padding: '8px 16px',
          color: '#fff',
          cursor: 'pointer',
          fontSize: 14,
          fontWeight: 600,
          flexShrink: 0,
          marginRight: 8,
          boxShadow: '0 1px 2px rgba(17,24,39,.1)',
        }}
      >
        Demo
      </button>
      {/* The initials make room for the bell when the board cycle is on. */}
      {!cycleOn && (
        <span
          style={{
            width: 30,
            height: 30,
            borderRadius: '50%',
            background: colors.primary,
            color: '#fff',
            fontSize: 13,
            fontWeight: 600,
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          {initials}
        </span>
      )}
      {/* First name only with the board cycle on: the whole menu and Sign out stay on one row
          at 1280px (23 Dec 2026); the full name and role are in the tooltip. */}
      <Link
        to="/settings"
        title={cycleOn ? `${persona.name} · ${persona.role} · Settings` : 'Settings'}
        style={{ color: colors.secondary, fontSize: 16, padding: '0 8px', whiteSpace: 'nowrap' }}
      >
        {cycleOn ? persona.name.split(' ')[0] : `${persona.name} · ${persona.role}`}
      </Link>
      {signOutButton}
    </nav>
  )
}

export default function App() {
  const [persona, setPersona] = useState<Persona | null | undefined>(undefined)
  const signedInRef = useRef(false) // was someone signed in when the session ended?
  useEffect(() => {
    signedInRef.current = !!persona
  }, [persona])
  const [showTour, setShowTour] = useState(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // One list for the pop-up and the bell. It answers only when the board cycle is on.
  const waiting = usePending(persona?.id ?? null)
  const cycleOn = waiting.pending !== null
  const reloadPending = waiting.load

  useEffect(() => {
    api
      .me()
      .then(setPersona)
      .catch(() => setPersona(null))
  }, [])

  // The session ran out while the app was open: go to sign-in and say why. Unsaved live notes
  // stay in this browser (their buffer is not cleared) and come back after signing in.
  useEffect(() => {
    function ended() {
      if (signedInRef.current) sessionStorage.setItem('ctl-session-expired', '1')
      signedInRef.current = false
      setPersona(null)
      navigate('/login', { replace: true })
    }
    window.addEventListener(SESSION_ENDED, ended)
    return () => window.removeEventListener(SESSION_ENDED, ended)
  }, [navigate])

  // Moving around the app picks up anything sent while this person is signed in; something
  // new (an invitation, a published agenda, a notice) opens the pop-up.
  useEffect(() => {
    if (persona && cycleOn) waiting.refresh()
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  // While someone is using the app, check every 30 seconds for anything new, so it arrives
  // without changing page. Only while the tab is in view and they were active in the last two
  // minutes: every request keeps the session alive, and the 30-minute idle sign-out must stay.
  // ponytail: polling; a server push (SSE) if 30 seconds ever feels too slow.
  useEffect(() => {
    if (!persona || !cycleOn) return
    let active = Date.now()
    const mark = () => {
      active = Date.now()
    }
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }))
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - active < POLL_IDLE_MS)
        waiting.refresh()
    }, POLL_MS)
    return () => {
      window.clearInterval(timer)
      events.forEach((e) => window.removeEventListener(e, mark))
    }
  }, [persona?.id, cycleOn]) // eslint-disable-line react-hooks/exhaustive-deps

  // Every sign-in asks again, also after the session ran out (not only after "Sign out").
  function signedIn(p: Persona) {
    sessionStorage.removeItem(LATER_KEY)
    // What was already shown or opened stays seen across sign-ins: only new things pop up
    // (17 Dec 2026 — the same notice kept coming back).
    setPersona(p)
  }

  async function signOut() {
    clearNotesBuffers() // even if the sign-out request fails
    sessionStorage.removeItem(LATER_KEY) // the next person is asked again
    await api.clearAssistantFiles().catch(() => {}) // files attached in the assistant chat
    await api.logout().catch(() => {})
    setPersona(null)
    navigate('/login')
  }

  if (persona === undefined) return null // checking session

  const toLogin = <Navigate to="/login" />
  const guard = (el: React.ReactElement) => (persona ? el : toLogin)

  return (
    <>
      <Header />
      {persona && (
        <Nav
          persona={persona}
          onSignOut={signOut}
          cycleOn={cycleOn}
          onShowTour={() => setShowTour(true)}
          bell={
            cycleOn && (
              <Bell
                key={persona.id}
                userId={persona.id}
                questions={waiting.count}
                notices={waiting.pending?.notices ?? []}
                onAnswer={waiting.show}
                onOpened={reloadPending}
              />
            )
          }
        />
      )}
      {persona && waiting.pending && waiting.open && (
        <PendingPopup
          pending={waiting.pending}
          first={waiting.newest}
          onDone={reloadPending}
          onLater={waiting.later}
        />
      )}
      {persona && waiting.pending?.notices && (
        <NoticeToasts
          key={persona.id}
          userId={persona.id}
          notices={waiting.pending.notices}
          onOpened={reloadPending}
        />
      )}
      {persona && <FilePreviewHost />}
      {showTour && persona && (
        <GuidedTour persona={persona} cycleOn={cycleOn} onClose={() => setShowTour(false)} />
      )}
      <Routes>
        <Route
          path="/login"
          element={persona ? <Navigate to="/" /> : <LoginPage onSignedIn={signedIn} />}
        />
        <Route path="/" element={guard(<HomePage />)} />
        <Route path="/meetings" element={guard(<MeetingsPage />)} />
        <Route path="/real-meetings/:id" element={guard(<RealMeetingPage />)} />
        <Route path="/real-meetings/:id/notes" element={guard(<LiveNotesPage />)} />
        <Route path="/chat" element={guard(<AskAssistantPage />)} />
        <Route path="/documents" element={guard(<DocumentsPage />)} />
        <Route path="/notes" element={guard(<MyNotesPage />)} />
        <Route path="/messages" element={persona ? <MessagesPage persona={persona} /> : toLogin} />
        <Route path="/protocol" element={guard(<ProtocolPage />)} />
        <Route path="/people" element={persona ? <PeoplePage persona={persona} /> : toLogin} />
        <Route path="/people/:id" element={persona ? <PersonPage persona={persona} /> : toLogin} />
        <Route
          path="/settings"
          element={persona ? <SettingsPage persona={persona} onChanged={setPersona} /> : toLogin}
        />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </>
  )
}
