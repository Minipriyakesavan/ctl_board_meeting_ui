import { useEffect, useMemo, useRef, useState } from 'react'
import { reveal } from './reveal'
import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type Persona } from '../api'
import { colors } from './theme'

// One step: a page, what to light up on it (the first selector found that is on screen), and what
// is said. "{m}" in the path is the next meeting; with none, the step shows on Meetings with a
// centred card. cycle: only with the board cycle on (FEATURE_BOARD_CYCLE).
// The tour only moves between pages and points: it never clicks, opens a report or a file, or
// changes anything (so no /chat?report=, /documents?file=, live notes or ?new=meeting).
export type Step = {
  path: string
  selector: string[]
  title: string
  narration: string
  cycle?: boolean
}

export function stepsFor(persona: Persona, meetingId: string | null, cycleOn: boolean): Step[] {
  const name = persona.name.split(' ')[0]
  const nav = (to: string) => [`[data-tour="nav-${to}"]`]
  const meeting = (tab: string) => `/real-meetings/{m}?tab=${tab}`

  // --- every role ---------------------------------------------------------------------------
  const messages: Step = {
    path: '/messages',
    selector: nav('messages'),
    title: 'Messages',
    narration:
      'Messages holds every invitation, change and notice sent to you, with what still needs your answer.',
    cycle: true,
  }
  const protocol: Step = {
    path: '/protocol',
    selector: nav('protocol'),
    title: 'Board protocol',
    narration: 'Board protocol holds the rules and procedures that guide every board meeting.',
    cycle: true,
  }
  const chat: Step = {
    path: '/chat',
    selector: nav('chat'),
    title: 'Ask the assistant',
    narration:
      'Ask the assistant searches all board documents and past minutes and answers your questions, showing where each answer came from.',
  }
  const documents: Step = {
    path: '/documents',
    selector: nav('documents'),
    title: 'Documents',
    narration:
      'Documents has a folder for every meeting: agendas, minutes, and every report sent for that meeting, whoever sent it.',
  }
  const people: Step = {
    path: '/people',
    selector: nav('people'),
    title: 'People',
    narration: 'People lists every board member and executive with their role and contact details.',
  }
  const settings: Step = {
    path: '/settings',
    selector: nav('settings'),
    title: 'Settings',
    narration: 'In Settings you update your profile, your email address and your password.',
  }
  const navs = [messages, protocol, chat, documents, people, settings]

  const generate = (extra: string): Step => ({
    path: '/chat',
    selector: ['[data-tour="mode-report"]'],
    title: 'Generate a report with the assistant',
    narration:
      'In Ask the assistant, choose Generate a report. Upload your supporting files, or use “Add to supporting files” on a report sent to you, and the assistant writes a first draft. You check and edit it, choose the meeting, and send it to the people you pick. ' +
      extra,
    cycle: true,
  })
  const manualCard = (narration: string): Step => ({
    path: meeting('report'), // the "My report" (or COO's "Reports to review") step
    selector: ['#report'],
    title: 'Or upload your own report',
    narration,
    cycle: true,
  })
  const manualElsewhere: Step = {
    path: '/documents',
    selector: nav('documents'),
    title: 'Reports written by hand',
    narration:
      'Executives can also upload their own file on the meeting page instead of using the assistant, and choose who it goes to. Every report sent for a meeting, either way, appears in that meeting’s Documents folder for the whole board.',
    cycle: true,
  }
  const answerInvitation: Step = {
    path: meeting('invitation'),
    selector: ['[data-tour="invitation"]', '#tab-invitation'],
    title: 'Answer the invitation',
    narration:
      'When the invitation arrives, say whether you will attend, in person or online, and whether you will come to the dinner. If you have a report due, the app then asks how you want to write it: with the assistant, or by uploading your own file.',
    cycle: true,
  }
  const voteOnAgenda: Step = {
    path: meeting('agenda-check'),
    selector: ['[data-tour="agenda-vote"]', '#tab-agenda-check', '#tab-agenda'],
    title: 'Is the agenda okay?',
    narration:
      'Once the chair publishes the agenda, tell them whether it is okay, or that it needs a change and why. The chair sees every answer and can publish a corrected version.',
    cycle: true,
  }

  // --- the chair and the secretary: running the meeting -----------------------------------
  const newMeeting: Step = {
    path: '/',
    selector: ['[data-tour="new-meeting"]'],
    title: 'Create a new meeting',
    narration:
      'Start with New meeting: the title, date, time, place and dinner. When it is created, the app takes you straight to its agenda, the first step; the invitation comes after.',
    cycle: true,
  }
  const invite: Step = {
    path: meeting('invitation'),
    selector: ['[data-tour="send-invitation"]', '#tab-invitation'],
    title: 'Invite the board',
    narration:
      'In the Invitation step, choose the members to invite, add guests and files, check and send. Here you also see who is coming, in person or online.',
    cycle: true,
  }
  const consolidatedArrives: Step = {
    path: '/',
    selector: ['[data-tour="nav-bell"]'],
    title: 'Receive the consolidated report',
    narration:
      'The executives send their reports to Joe, the COO. He consolidates them and sends you the consolidated report: it arrives on this bell as a notification, and in the meeting’s Documents folder.',
    cycle: true,
  }
  const suggest: Step = {
    path: meeting('agenda'),
    selector: ['[data-tour="suggest"]', '#tab-agenda'],
    title: 'Suggested agenda items',
    narration:
      'Suggest agenda item: the assistant reads this meeting’s consolidated report and the previous meeting’s minutes, and proposes items. Nothing is added until you choose Add.',
    cycle: true,
  }
  const addItem: Step = {
    path: meeting('agenda'),
    selector: ['[data-tour="add-item"]', '#tab-agenda'],
    title: 'Add your own items',
    narration:
      'For anything else, use “+ Add an agenda item”: the title, presenter and time. You can attach files to each item.',
    cycle: true,
  }
  const publish: Step = {
    path: meeting('agenda'),
    selector: ['[data-tour="publish"]', '#tab-agenda'],
    title: 'Publish the agenda',
    narration:
      'When the agenda is ready, tick the confirmation and publish it. The whole board is told and can read it.',
    cycle: true,
  }
  const answers: Step = {
    path: meeting('agenda-check'),
    selector: ['[aria-label="Answers about the agenda"]', '#tab-agenda-check', '#tab-agenda'],
    title: 'The board’s answers on the agenda',
    narration:
      'Each member says whether the agenda is okay or needs a change, with the reason. Their answers show in the “Answers about the agenda” step. Correct the agenda and publish again: the board gets the new version.',
    cycle: true,
  }
  const minutes: Step = {
    path: meeting('minutes'),
    selector: ['#minutes', '#tab-minutes'],
    title: 'Minutes of the meeting',
    narration:
      'After the meeting, Jessica sends you the minutes. Read them and approve them, or return them with what to change.',
    cycle: true,
  }

  let flow: Step[]
  if (persona.id === 'chair') {
    flow = [
      {
        path: '/',
        selector: ['[data-tour="home-title"]'],
        title: 'Your work as chair',
        narration: `Welcome ${name}. As chair you run each meeting from start to finish: create it, receive the consolidated report, build and publish the agenda, invite the board, take the board’s answers, and approve the minutes. Let me show you each step.`,
      },
      newMeeting,
      consolidatedArrives,
      suggest,
      addItem,
      publish,
      invite,
      answers,
      minutes,
      generate('Anyone on the board can write one this way.'),
      manualElsewhere,
      ...navs,
    ]
  } else if (persona.id === 'sec') {
    flow = [
      {
        path: '/',
        selector: ['[data-tour="home-title"]'],
        title: 'Your work as secretary',
        narration: `Welcome ${name}. As secretary you can do everything the chair does — create the meeting, build and publish the agenda, invite the board — and you also take the live notes and write the minutes.`,
      },
      newMeeting,
      suggest,
      addItem,
      publish,
      invite,
      answers,
      {
        path: meeting('meeting'), // "Take notes" is in the Meeting day step
        selector: ['[data-tour="live-notes"]', '#tab-meeting'],
        title: 'Live notes during the meeting',
        narration:
          'During the meeting, Take notes opens the live notes: one place per agenda item for discussion, decisions, votes and action items. They are saved as you type.',
        cycle: true,
      },
      {
        ...minutes,
        narration:
          'After the meeting, write the minutes from your notes and send them to C.K. for approval. If C.K. returns them, make the changes and send them again.',
      },
      generate('Anyone on the board can write one this way.'),
      manualElsewhere,
      ...navs,
    ]
  } else if (persona.id === 'coo') {
    flow = [
      {
        path: '/',
        selector: ['[data-tour="home-title"]'],
        title: 'Your work: the consolidated report',
        narration: `Welcome ${name}. Hassan, Chiranjiv, Ali and Paul — the CEO, CIO, CFO and CGO — send you their reports. You review them, put them together into one consolidated report, and send it to C.K., the chair.`,
      },
      answerInvitation,
      {
        path: meeting('report'), // the "My report" (or COO's "Reports to review") step
        selector: ['#report'],
        title: 'Review the executives’ reports',
        narration:
          'Executive reports: each report sent for this meeting shows here. Open it, then accept it into the pack, or return it with what needs changing.',
        cycle: true,
      },
      manualCard(
        'Then upload the consolidated report here, choose Send to — the chair is ticked, and you can add anyone — and send it.',
      ),
      generate(
        'For the consolidated report, choose Consolidated report and the meeting: it is named after the meeting’s date and goes into “Reports from the executives” for the chair.',
      ),
      voteOnAgenda,
      ...navs,
    ]
  } else if (['ceo', 'cfo', 'cio', 'cgo'].includes(persona.id)) {
    flow = [
      {
        path: '/',
        selector: ['[data-tour="home-title"]'],
        title: 'Your work: your report',
        narration: `Welcome ${name}. Before each meeting you send your report, usually to Joe, who consolidates the reports for the chair. Your home tells you when it is due.`,
      },
      answerInvitation,
      manualCard(
        'My report for this meeting: upload your own file, add a short summary, choose Send to — Joe is ticked, and you can add anyone — and submit. Joe puts it into the consolidated report.',
      ),
      generate('Write your report there and send it to Joe.'),
      voteOnAgenda,
      ...navs,
    ]
  } else {
    flow = [
      {
        path: '/',
        selector: ['[data-tour="home-title"]'],
        title: 'Your home',
        narration: `Welcome ${name}. Your home shows the next board meeting, what needs your answer, and your action items from earlier meetings.`,
      },
      answerInvitation,
      voteOnAgenda,
      generate('You can write one too, though members usually read the reports others send.'),
      manualElsewhere,
      ...navs,
    ]
  }
  return flow
    .filter((st) => cycleOn || !st.cycle)
    .map((st) => {
      if (!st.path.includes('{m}')) return st
      if (meetingId) return { ...st, path: st.path.replace('{m}', encodeURIComponent(meetingId)) }
      return { ...st, path: '/meetings', selector: [], narration: st.narration + NO_MEETING }
    })
}

const NO_MEETING = ' Once a meeting is set up, you will see this on its page.'

function say(text: string) {
  if (!window.speechSynthesis) return
  const u = new SpeechSynthesisUtterance(text)
  u.rate = 0.95
  // Chrome bug: after navigation, speechSynthesis can be paused or have a stale queue.
  // Cancel + resume + a 50ms gap before speak() is the reliable workaround.
  speechSynthesis.cancel()
  speechSynthesis.resume()
  setTimeout(() => {
    speechSynthesis.resume() // second resume in case Chrome re-paused
    speechSynthesis.speak(u)
  }, 50)
}

export function GuidedTour({
  persona,
  cycleOn,
  onClose,
}: {
  persona: Persona
  cycleOn: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  // The next meeting, for the steps on its page (undefined while it loads; null: none).
  const [meetingId, setMeetingId] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    api
      .home()
      // The next meeting, or with none coming up the last one: every step still has a page.
      .then((h) => setMeetingId(h.next_meeting?.id ?? null))
      .catch(() => setMeetingId(null))
  }, [])
  const steps = useMemo(
    () => stepsFor(persona, meetingId ?? null, cycleOn),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [persona.id, meetingId, cycleOn],
  )
  const [step, setStep] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [muted, setMuted] = useState(false)
  const mutedRef = useRef(false)

  // Chrome silently pauses speechSynthesis after ~15 s of inactivity; resume it every second.
  useEffect(() => {
    const id = setInterval(() => {
      if (window.speechSynthesis?.paused) window.speechSynthesis.resume()
    }, 1000)
    return () => clearInterval(id)
  }, [])

  // ESC to close. onClose is new on every App render (each page change): read it from a ref, so
  // this effect runs once — re-running it cancelled the voice in the middle of a step.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.speechSynthesis?.cancel()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.speechSynthesis?.cancel()
    }
  }, [])

  // Navigate + poll for target element + speak on each step
  useEffect(() => {
    if (meetingId === undefined) return // wait for the meeting
    const { path, selector, narration } = steps[step]
    navigate(path)
    setRect(null)

    // Cards load from the API, so wait up to 5 seconds. A hidden tab's element is there but has
    // no size: only something on screen counts.
    const deadline = Date.now() + 5000
    // The tab bar shows before the agenda loads: give the main target 2.5s before a fallback counts.
    const fallbackAt = Date.now() + 2500
    let pollTimer: ReturnType<typeof setTimeout> | null = null
    let speakTimer: ReturnType<typeof setTimeout> | null = null

    // Speak straight away: the voice doesn't wait for the spotlight, which can take up to 5s
    // (or never come, e.g. no Invitation tab on a past meeting).
    if (!mutedRef.current && window.speechSynthesis) {
      speakTimer = setTimeout(() => say(narration), 250)
    }

    function onScreen(): Element | null {
      const tries = Date.now() < fallbackAt ? selector.slice(0, 1) : selector
      for (const sel of tries) {
        const found = document.querySelector(sel)
        reveal(found) // inside a closed card: open it first (it shows on the next try)
        const r = found?.getBoundingClientRect()
        if (found && r && r.width > 0 && r.height > 0) return found
      }
      return null
    }

    function poll() {
      const el = selector.length ? onScreen() : null
      if (el) {
        const r = el.getBoundingClientRect()
        setRect(r)
        el.scrollIntoView({ block: 'center' })
        setRect(el.getBoundingClientRect()) // where it is after scrolling
      } else if (selector.length && Date.now() < deadline) {
        pollTimer = setTimeout(poll, 100)
      } // else: no spotlight, the card stays in the centre
    }

    poll()

    return () => {
      // Cleanup cancels both timers and any in-flight speech for this step.
      // This also prevents React Strict Mode's double-invoke from firing speak() twice.
      if (pollTimer) clearTimeout(pollTimer)
      if (speakTimer) clearTimeout(speakTimer)
      window.speechSynthesis?.cancel()
    }
  }, [step, steps, navigate, meetingId])

  function go(dir: 1 | -1) {
    window.speechSynthesis?.cancel()
    setStep((s) => Math.max(0, Math.min(steps.length - 1, s + dir)))
  }

  function toggleMute() {
    mutedRef.current = !mutedRef.current
    setMuted(mutedRef.current)
    if (mutedRef.current) {
      window.speechSynthesis?.cancel()
    } else {
      if (window.speechSynthesis) setTimeout(() => say(steps[step].narration), 150)
    }
  }

  const current = steps[step]
  const pad = 8
  const cardW = 360

  // Card below the spotlight, else above it, else (a tall card fills the screen) in the bottom
  // corner over it. Anchoring the bottom keeps Next on screen whatever the narration's length.
  let cardPos: CSSProperties
  if (rect) {
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - cardW - 12))
    const below = window.innerHeight - rect.bottom - pad - 24
    const above = rect.top - pad - 24
    cardPos =
      below >= 280
        ? { top: rect.bottom + pad + 12, left, maxHeight: below, overflowY: 'auto' }
        : above >= 280
          ? {
              bottom: window.innerHeight - rect.top + pad + 12,
              left,
              maxHeight: above,
              overflowY: 'auto',
            }
          : { bottom: 12, right: 12 }
  } else {
    cardPos = { top: '50%', left: '50%', transform: 'translate(-50%,-50%)' }
  }

  return (
    <>
      {/* Full-page interaction blocker (tour controls are above this via z-index) */}
      <div style={{ position: 'fixed', inset: 0, zIndex: 9000 }} />

      {/* Spotlight ring (box-shadow creates the dark surround) */}
      {rect ? (
        <div
          style={{
            position: 'fixed',
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            borderRadius: 10,
            boxShadow: '0 0 0 9999px rgba(0,0,0,.55)',
            zIndex: 9001,
            pointerEvents: 'none',
            transition: 'top .35s ease,left .35s ease,width .35s ease,height .35s ease',
          }}
        />
      ) : (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,.55)',
            zIndex: 9001,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Tour card */}
      <div
        style={{
          position: 'fixed',
          ...cardPos,
          width: cardW,
          maxWidth: 'calc(100vw - 24px)',
          background: '#fff',
          borderRadius: 14,
          boxShadow: '0 12px 40px rgba(0,0,0,.3)',
          padding: '20px 24px',
          zIndex: 9002,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: colors.secondary,
            textTransform: 'uppercase',
            letterSpacing: '.08em',
            marginBottom: 8,
          }}
        >
          Step {step + 1} of {steps.length}
        </div>
        <div style={{ fontSize: 19, fontWeight: 700, marginBottom: 10, color: colors.ink }}>
          {current.title}
        </div>
        <p style={{ fontSize: 14, color: colors.secondary, margin: '0 0 18px', lineHeight: 1.6 }}>
          {current.narration}
        </p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {step > 0 && (
            <button onClick={() => go(-1)} style={btnSx('ghost')}>
              Back
            </button>
          )}
          <div style={{ flex: 1 }} />
          {/* The label says what a click does: the voice plays unless it was stopped */}
          <button onClick={toggleMute} style={btnSx('ghost')} aria-pressed={!muted}>
            {muted ? '🔊 Play voice' : '🔇 Stop voice'}
          </button>
          {step < steps.length - 1 ? (
            <button onClick={() => go(1)} style={btnSx('primary')}>
              Next
            </button>
          ) : (
            <button
              onClick={() => {
                window.speechSynthesis?.cancel()
                onClose()
              }}
              style={btnSx('primary')}
            >
              Done
            </button>
          )}
          <button
            onClick={() => {
              window.speechSynthesis?.cancel()
              onClose()
            }}
            style={{ ...btnSx('ghost'), padding: '8px 10px' }}
            title="Close tour"
          >
            ×
          </button>
        </div>
      </div>
    </>
  )
}

function btnSx(v: 'primary' | 'ghost'): CSSProperties {
  return {
    padding: '8px 16px',
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    border: v === 'primary' ? 'none' : `1px solid ${colors.border}`,
    background: v === 'primary' ? colors.primary : '#fff',
    color: v === 'primary' ? '#fff' : colors.secondary,
  }
}
