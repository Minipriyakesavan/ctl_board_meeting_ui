// CR-01: the secretary takes notes during the meeting (docs/spec/06-minutes.md, CR-01 section).
// One main task per screen. Saves every 10 seconds and when moving between items; unsaved
// text is kept in this browser (localStorage) until it is saved, and cleared on sign-out.
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  api,
  NOTES_BUFFER_PREFIX,
  saveLiveNotes,
  type ItemNotes,
  type LiveNotes,
  type NotesData,
} from '../api'
import { ConfirmCheckbox } from './MeetingDetailPage'
import { buttonStyle, cardStyle, colors } from '../ui/theme'
import { BusyText, PageLoading } from '../ui/Loading'
import { highlight, htmlToMd, mdToHtml } from '../ui/richNotes'

const SAVE_EVERY_MS = 10_000
const EMPTY_ITEM: ItemNotes = { notes: '', decisions: [], actions: [], outcome: null, ayes: [] }

type Buffer = { version: number; data: NotesData }
type SaveState = 'idle' | 'saving' | 'saved' | 'offline' | 'conflict' | 'error'

function readBuffer(key: string): Buffer | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Buffer) : null
  } catch {
    return null
  }
}

const inputStyle: CSSProperties = {
  minHeight: 50,
  padding: '0 12px',
  fontSize: 17,
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 10,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
}
const smallButton: CSSProperties = {
  minHeight: 50,
  padding: '0 16px',
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 10,
  background: '#fff',
  fontSize: 16,
  cursor: 'pointer',
}

export function LiveNotesPage() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const bufferKey = NOTES_BUFFER_PREFIX + id
  const [notes, setNotes] = useState<LiveNotes | null>(null)
  const [data, setData] = useState<NotesData>({ attendance: [], items: {} })
  const [loadError, setLoadError] = useState('')
  const [current, setCurrent] = useState('')
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [savedAt, setSavedAt] = useState('')
  const [message, setMessage] = useState('')
  const [orphan, setOrphan] = useState<NotesData | null>(null)
  const [quorum, setQuorum] = useState<{ text: string; met: boolean } | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const version = useRef(0)
  const latest = useRef<NotesData>(data)
  const dirty = useRef(false)
  const saving = useRef(false)

  const load = useCallback(() => {
    api
      .liveNotes(id)
      .then((n) => {
        setNotes(n)
        setQuorum(n.quorum)
        version.current = n.version
        const buffer = readBuffer(bufferKey)
        let start = n.data
        if (buffer && !n.ended) {
          if (buffer.version === n.version) {
            start = buffer.data // unsaved typing from before a reload or a lost connection
            dirty.current = true
          } else {
            setOrphan(buffer.data) // saved elsewhere since — show this device's text, don't lose it
            localStorage.removeItem(bufferKey)
          }
        }
        latest.current = start
        setData(start)
        setCurrent((c) => c || n.items[0]?.key || n.removed[0]?.key || '')
      })
      .catch((e: Error) => setLoadError(e.message))
  }, [id, bufferKey])
  useEffect(load, [load])

  const save = useCallback(async () => {
    if (!dirty.current || saving.current) return
    saving.current = true
    setSaveState('saving')
    const sent = latest.current
    const res = await saveLiveNotes(id, version.current, sent)
    saving.current = false
    if (res.ok) {
      version.current = res.version
      setQuorum(res.quorum)
      if (latest.current === sent) {
        dirty.current = false
        localStorage.removeItem(bufferKey)
      } else {
        localStorage.setItem(
          bufferKey,
          JSON.stringify({ version: res.version, data: latest.current }),
        )
      }
      setSaveState('saved')
      setSavedAt(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))
    } else {
      setSaveState(res.reason)
      setMessage(res.message)
    }
  }, [id, bufferKey])

  useEffect(() => {
    const timer = setInterval(save, SAVE_EVERY_MS)
    window.addEventListener('online', save)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', save)
    }
  }, [save])

  function update(change: (d: NotesData) => NotesData) {
    const next = change(latest.current)
    latest.current = next
    dirty.current = true
    localStorage.setItem(bufferKey, JSON.stringify({ version: version.current, data: next }))
    setData(next)
  }

  function updateItem(key: string, change: (i: ItemNotes) => ItemNotes) {
    update((d) => ({ ...d, items: { ...d.items, [key]: change(d.items[key] ?? EMPTY_ITEM) } }))
  }

  function goTo(key: string) {
    void save()
    setCurrent(key)
  }

  async function endMeeting() {
    await save()
    if (dirty.current) {
      setSaveState('error')
      setMessage('The latest notes are not saved yet, so the meeting cannot end. Try again.')
      return
    }
    try {
      await api.endMeeting(id)
      // Next: the minutes, with "Minutes" and "Minutes approval" open (client request, 23 Dec 2026).
      navigate(`/real-meetings/${encodeURIComponent(id)}#minutes`)
    } catch (e) {
      setSaveState('error')
      setMessage(e instanceof Error ? e.message : 'Could not end the meeting.')
    }
  }

  if (loadError) {
    return (
      <main style={{ maxWidth: 900, margin: '0 auto', padding: 28, fontSize: 18 }}>
        <p>
          {loadError === 'Not found'
            ? 'Only the person taking the notes for this meeting can open them.'
            : loadError}
        </p>
        <Link to={`/real-meetings/${id}?tab=minutes`}>← Back to the meeting</Link>
      </main>
    )
  }
  if (!notes) return <PageLoading />

  const sections = [
    ...notes.items.map((s) => ({
      key: s.key,
      title: s.title,
      when: `${s.start_time} – ${s.end_time}`,
    })),
    ...notes.removed.map((s) => ({ key: s.key, title: s.title, when: 'No longer on the agenda' })),
  ]
  const index = sections.findIndex((s) => s.key === current)
  const sectionTitle = (key: string) =>
    sections.find((s) => s.key === key)?.title ?? 'An agenda item'
  const section = sections[index]
  const item = data.items[current] ?? EMPTY_ITEM
  const ended = notes.ended

  const status =
    saveState === 'offline'
      ? 'Not saved — you are offline. Keep typing; we will save when you are back online.'
      : saveState === 'conflict' || saveState === 'error'
        ? message
        : saveState === 'saving'
          ? 'Saving…'
          : savedAt
            ? `Saved at ${savedAt}`
            : 'Notes save automatically every 10 seconds.'

  return (
    <main
      style={{
        maxWidth: 960,
        margin: '0 auto',
        padding: '28px 24px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      <Link to={`/real-meetings/${id}?tab=minutes`} style={{ fontSize: 16, color: colors.primary }}>
        ← Back to the meeting
      </Link>
      <h1 style={{ fontSize: 28, fontWeight: 600, margin: 0 }}>Meeting notes</h1>

      <div
        role="status"
        style={{
          fontSize: 17,
          padding: '12px 16px',
          borderRadius: 10,
          fontWeight: saveState === 'offline' || saveState === 'conflict' ? 600 : 400,
          background:
            saveState === 'offline' || saveState === 'conflict' || saveState === 'error'
              ? '#F6EBD3'
              : '#F0F2F5',
          color:
            saveState === 'offline' || saveState === 'conflict' || saveState === 'error'
              ? '#8A5A12'
              : colors.ink,
        }}
      >
        {ended ? 'The meeting has ended, so these notes are locked.' : status}
        {saveState === 'conflict' && (
          <button
            style={{ ...smallButton, marginLeft: 12 }}
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        )}
      </div>

      {orphan && (
        <div style={{ ...cardStyle, borderColor: '#F0DFB8', background: '#FDF8EC' }}>
          <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 8 }}>
            Unsaved notes from this device (the notes were changed somewhere else first):
          </div>
          {Object.entries(orphan.items).map(([k, v]) => {
            const title = sectionTitle(k)
            const decisions = v.decisions.filter((d) => d.text.trim())
            const actions = v.actions.filter((a) => a.text.trim())
            if (!v.notes && !decisions.length && !actions.length) return null
            return (
              <div key={k} style={{ fontSize: 16, margin: '8px 0' }}>
                <strong>{title}</strong>
                {v.notes && <p style={{ whiteSpace: 'pre-wrap', margin: '4px 0' }}>{v.notes}</p>}
                {decisions.map((d) => (
                  <div key={d.id}>Decision: {d.text}</div>
                ))}
                {actions.map((a) => (
                  <div key={a.id}>
                    Action: {a.text}
                    {a.owner && ` — ${notes.people.find((p) => p.id === a.owner)?.name ?? a.owner}`}
                    {a.due && `, due ${a.due}`}
                  </div>
                ))}
              </div>
            )
          })}
          <button style={smallButton} onClick={() => setOrphan(null)}>
            I have copied what I need
          </button>
        </div>
      )}

      <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>Attendance</h2>
          {quorum && (
            <span
              style={{ fontSize: 16, fontWeight: 600, color: quorum.met ? '#2E6B3A' : '#8A5A12' }}
            >
              {quorum.text}
            </span>
          )}
        </div>
        {/* "Everyone": ticks (or clears) the whole list in one go. */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            minHeight: 50,
            fontSize: 16,
            fontWeight: 600,
            borderBottom: `1px solid ${colors.border}`,
          }}
        >
          <input
            type="checkbox"
            disabled={ended}
            checked={
              notes.people.length > 0 && notes.people.every((p) => data.attendance.includes(p.id))
            }
            onChange={(e) =>
              update((d) => ({
                ...d,
                attendance: e.target.checked ? notes.people.map((p) => p.id) : [],
              }))
            }
            style={{ width: 26, height: 26 }}
          />
          Everyone
        </label>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 8,
          }}
        >
          {notes.people.map((p) => (
            <label
              key={p.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                minHeight: 50,
                fontSize: 16,
              }}
            >
              <input
                type="checkbox"
                disabled={ended}
                checked={data.attendance.includes(p.id)}
                onChange={(e) =>
                  update((d) => ({
                    ...d,
                    attendance: e.target.checked
                      ? [...d.attendance, p.id]
                      : d.attendance.filter((x) => x !== p.id),
                  }))
                }
                style={{ width: 26, height: 26 }}
              />
              <span>
                {p.name} <span style={{ color: colors.secondary }}>({p.role})</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <nav aria-label="Agenda items" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {sections.map((s, i) => (
          <button
            key={s.key}
            onClick={() => goTo(s.key)}
            aria-current={s.key === current ? 'step' : undefined}
            style={{
              ...smallButton,
              background: s.key === current ? colors.primary : '#fff',
              color: s.key === current ? '#fff' : colors.ink,
              fontWeight: s.key === current ? 600 : 400,
            }}
          >
            {i + 1}. {s.title.length > 28 ? `${s.title.slice(0, 28)}…` : s.title}
          </button>
        ))}
      </nav>

      {section && (
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ fontSize: 15, color: colors.secondary }}>
              Item {index + 1} of {sections.length} · {section.when}
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 600, margin: '4px 0 0' }}>{section.title}</h2>
          </div>

          <NotesEditor
            key={current}
            meetingId={id}
            itemKey={current}
            title={section.title}
            value={item.notes}
            disabled={ended}
            status={status}
            saving={saveState === 'saving'}
            onSave={async () => {
              // Nothing new to send still says "Saved", so the button never looks dead.
              if (!dirty.current && !saving.current) {
                setSaveState('saved')
                setSavedAt(
                  new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
                )
              } else await save()
            }}
            onChange={(notes) => updateItem(current, (it) => ({ ...it, notes }))}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>Outcome</h3>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                aria-label="Outcome of this agenda item"
                value={item.outcome ?? ''}
                disabled={ended}
                onChange={(e) => {
                  const next = (e.target.value as ItemNotes['outcome']) || null
                  updateItem(current, (it) => ({
                    ...it,
                    outcome: next,
                    ayes: next === 'approved' || next === 'not_approved' ? (it.ayes ?? []) : [],
                  }))
                }}
                style={{ ...inputStyle, width: 'auto', minWidth: 220 }}
              >
                <option value="">— No outcome recorded</option>
                <option value="approved">Approved</option>
                <option value="not_approved">Not approved</option>
                <option value="postponed">Postponed to next meeting</option>
                <option value="na">N.A.</option>
              </select>
              {item.outcome === 'postponed' && (
                <span style={{ fontSize: 15, color: '#8A5A12', fontWeight: 600 }}>
                  This item will appear in the next meeting's agenda suggestions.
                </span>
              )}
            </div>
          </div>

          {(item.outcome === 'approved' || item.outcome === 'not_approved') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>Who voted in favour</h3>
              <div style={{ fontSize: 15, color: colors.secondary }}>
                Only voting directors who are present are listed.
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                  gap: 8,
                }}
              >
                {notes.people
                  .filter((p) => p.director && data.attendance.includes(p.id))
                  .map((p) => (
                    <label
                      key={p.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        minHeight: 44,
                        fontSize: 16,
                      }}
                    >
                      <input
                        type="checkbox"
                        disabled={ended}
                        checked={(item.ayes ?? []).includes(p.id)}
                        onChange={(e) =>
                          updateItem(current, (it) => ({
                            ...it,
                            ayes: e.target.checked
                              ? [...(it.ayes ?? []), p.id]
                              : (it.ayes ?? []).filter((x) => x !== p.id),
                          }))
                        }
                        style={{ width: 26, height: 26 }}
                      />
                      {p.name}{' '}
                      <span style={{ color: colors.secondary, fontSize: 14 }}>({p.role})</span>
                    </label>
                  ))}
              </div>
            </div>
          )}

          <div
            style={{ display: 'flex', gap: 10, justifyContent: 'space-between', flexWrap: 'wrap' }}
          >
            <button
              style={smallButton}
              disabled={index <= 0}
              onClick={() => goTo(sections[index - 1].key)}
            >
              ← Previous item
            </button>
            <button
              style={smallButton}
              disabled={index >= sections.length - 1}
              onClick={() => goTo(sections[index + 1].key)}
            >
              Next item →
            </button>
          </div>
        </section>
      )}

      {!ended && (
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>End the meeting</h2>
          <div style={{ fontSize: 16, color: colors.secondary, lineHeight: 1.5 }}>
            {notes.handed_over
              ? 'Ending locks these notes and sends them to the board secretary as the draft minutes. The secretary checks them and sends them to the chair for approval. The chair can reopen the notes until then.'
              : 'Ending locks these notes and turns them into the draft minutes. You then send the minutes to the chair for approval from the meeting page. The chair can reopen the notes until then.'}
          </div>
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed((c) => !c)}
            label="I confirm the meeting has ended."
          />
          <button
            disabled={!confirmed}
            onClick={endMeeting}
            style={{ ...buttonStyle(), width: 'fit-content', opacity: confirmed ? 1 : 0.45 }}
          >
            {notes.handed_over ? 'End meeting and send the draft minutes' : 'End meeting'}
          </button>
        </section>
      )}
    </main>
  )
}

// One notes document per agenda item, a document editor (17 Dec 2026): a toolbar of icons along the
// top and the notes as a white page on a grey desk. Headings, bold, italic, underline, highlight,
// bullet and numbered lists with sub-points show as formatting while typing; "Full screen" fills
// the screen with it. The notes are saved as Markdown (see ui/richNotes.ts), which the minutes
// draft reads. "Polish" and "Describe your change" put the assistant's text into the notes; "Put my
// notes back" restores them.
const HIGHLIGHT = '#FFF2A8'
type Tool = {
  label: string
  name?: string
  icon: ReactNode
  cmd: string
  arg?: string
  state?: string
}

// Small line icons (24px grid, drawn here: no icon library). Letters for the text styles.
const svg = (...d: string[]) => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d.map((p) => (
      <path key={p} d={p} />
    ))}
  </svg>
)
const letter = (t: string, style: CSSProperties = {}) => (
  <span
    aria-hidden="true"
    style={{ fontSize: 20, lineHeight: '22px', fontFamily: 'Georgia, serif', ...style }}
  >
    {t}
  </span>
)
const ICON = {
  save: svg(
    'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z',
    'M17 21v-8H7v8',
    'M7 3v5h8',
  ),
  print: svg(
    'M6 9V2h12v7',
    'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2',
    'M6 14h12v8H6z',
  ),
  polish: svg(
    'M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z',
    'M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
  ),
  full: svg(
    'M8 3H5a2 2 0 0 0-2 2v3',
    'M21 8V5a2 2 0 0 0-2-2h-3',
    'M3 16v3a2 2 0 0 0 2 2h3',
    'M16 21h3a2 2 0 0 0 2-2v-3',
  ),
  exit: svg(
    'M8 3v3a2 2 0 0 1-2 2H3',
    'M21 8h-3a2 2 0 0 1-2-2V3',
    'M3 16h3a2 2 0 0 1 2 2v3',
    'M16 21v-3a2 2 0 0 1 2-2h3',
  ),
}
const TOOLS: Tool[][] = [
  [
    { label: 'Undo', cmd: 'undo', icon: svg('M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11') },
    { label: 'Redo', cmd: 'redo', icon: svg('m15 14 5-5-5-5', 'M20 9H9.5a5.5 5.5 0 0 0 0 11H13') },
  ],
  [
    {
      label: 'Heading',
      cmd: 'formatBlock',
      arg: 'h3',
      state: 'heading',
      icon: letter('H', { fontWeight: 700 }),
    },
    { label: 'Normal', name: 'Normal text', cmd: 'formatBlock', arg: 'div', icon: letter('T') },
  ],
  [
    { label: 'Bold', cmd: 'bold', state: 'bold', icon: letter('B', { fontWeight: 700 }) },
    { label: 'Italic', cmd: 'italic', state: 'italic', icon: letter('I', { fontStyle: 'italic' }) },
    {
      label: 'Underline',
      cmd: 'underline',
      state: 'underline',
      icon: letter('U', { textDecoration: 'underline' }),
    },
    {
      label: 'Highlight',
      cmd: 'hiliteColor',
      arg: HIGHLIGHT,
      state: 'highlight',
      icon: svg(
        'm9 11-6 6v3h9l3-3',
        'm22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4',
      ),
    },
  ],
  [
    {
      label: 'Bullets',
      cmd: 'insertUnorderedList',
      state: 'insertUnorderedList',
      icon: svg('M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'),
    },
    {
      label: 'Numbers',
      cmd: 'insertOrderedList',
      state: 'insertOrderedList',
      icon: svg(
        'M10 6h11',
        'M10 12h11',
        'M10 18h11',
        'M4 6h1v4',
        'M4 10h2',
        'M6 18H4c0-1 2-2 2-3s-1-1.5-2-1',
      ),
    },
    {
      label: 'Indent',
      cmd: 'indent',
      icon: svg('M3 5h18', 'M11 10h10', 'M11 14h10', 'M3 19h18', 'm3 9 3 3-3 3'),
    },
    {
      label: 'Outdent',
      cmd: 'outdent',
      icon: svg('M3 5h18', 'M11 10h10', 'M11 14h10', 'M3 19h18', 'm7 9-3 3 3 3'),
    },
  ],
  [
    {
      label: 'Clear',
      name: 'Clear formatting',
      cmd: 'removeFormat',
      icon: svg(
        'm7 21-4.3-4.3a1 1 0 0 1 0-1.4l9.6-9.6a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 21',
        'M22 21H7',
        'm5 11 9 9',
      ),
    },
  ],
]

// A toolbar button: icon with a short word under it (older users read the word).
function ToolButton({
  label,
  name,
  icon,
  pressed,
  disabled,
  color,
  onClick,
}: {
  label: ReactNode
  name?: string
  icon: ReactNode
  pressed?: boolean
  disabled?: boolean
  color?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={pressed}
      disabled={disabled}
      // Keeps the selection in the notes when a toolbar button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        minWidth: 64,
        minHeight: 56,
        padding: '4px 8px',
        borderRadius: 10,
        border: `1px solid ${pressed ? colors.primary : 'transparent'}`,
        background: pressed ? colors.primaryTint : 'transparent',
        color: color ?? colors.ink,
        fontSize: 14,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.45 : 1,
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}

function NotesEditor({
  meetingId,
  itemKey,
  title,
  value,
  disabled,
  status,
  saving,
  onSave,
  onChange,
}: {
  meetingId: string
  itemKey: string
  title: string
  value: string
  disabled: boolean
  status: string
  saving: boolean
  onSave: () => void
  onChange: (notes: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState('')
  const [before, setBefore] = useState<string | null>(null) // the notes before the assistant wrote
  const [error, setError] = useState('')
  const [full, setFull] = useState(false)
  const [on, setOn] = useState<Record<string, boolean>>({})

  // The editor shows the saved notes; when they change from outside (opening the item, "Use
  // this", text recovered from this browser) it is filled again. While typing they already match.
  useEffect(() => {
    const el = box.current
    if (el && htmlToMd(el) !== value) el.innerHTML = mdToHtml(value)
  }, [value])

  const changed = () => box.current && onChange(htmlToMd(box.current))

  // Is the text where the cursor is highlighted? (Chrome does not report it reliably, so look.)
  const highlighted = () => {
    const sel = document.getSelection?.()
    let n: Node | null | undefined = sel?.anchorNode
    if (n?.nodeType === Node.ELEMENT_NODE) n = n.childNodes[sel!.anchorOffset] ?? n
    for (; n && n !== box.current; n = n.parentNode)
      if (n.nodeType === Node.ELEMENT_NODE && highlight(n as HTMLElement)) return true
    return false
  }

  // Which buttons show as pressed: the formatting where the cursor is.
  const showState = useCallback(() => {
    const anchor = document.getSelection?.()?.anchorNode
    if (!anchor || !box.current?.contains(anchor)) return
    const next: Record<string, boolean> = {}
    for (const t of TOOLS.flat())
      if (t.state)
        next[t.state] =
          t.state === 'heading'
            ? /^h\d$/i.test(String(document.queryCommandValue?.('formatBlock') ?? ''))
            : t.state === 'highlight'
              ? highlighted()
              : !!document.queryCommandState?.(t.state)
    setOn(next)
  }, [])
  useEffect(() => {
    document.addEventListener('selectionchange', showState)
    return () => document.removeEventListener('selectionchange', showState)
  }, [showState])

  // Full screen: Esc closes it; the page behind does not scroll.
  useEffect(() => {
    if (!full) return
    box.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', esc)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', esc)
    }
  }, [full])

  // The browser's own editing commands: they work on the selection and can be undone (Ctrl+Z).
  function format(t: Tool) {
    box.current?.focus()
    // Highlight again on highlighted text takes the highlight off.
    const arg = t.state === 'highlight' && highlighted() ? 'transparent' : t.arg
    if (arg) document.execCommand?.(t.cmd, false, arg)
    else document.execCommand?.(t.cmd)
    changed()
    showState()
  }

  // Print / PDF: the browser's own print dialog with only the notes ("Save as PDF" is in it).
  function print() {
    const w = window.open('', '_blank')
    if (!w) return
    w.document.title = title
    const h = w.document.createElement('h2')
    h.textContent = title
    const page = w.document.createElement('div')
    page.innerHTML = box.current?.innerHTML ?? ''
    w.document.body.style.cssText = 'font: 16px/1.6 "Source Serif 4", Georgia, serif; margin: 40px'
    w.document.body.append(h, page)
    w.onafterprint = () => w.close()
    w.print()
  }

  // Polish (no instruction) or "Describe your change": the answer goes straight into the notes
  // (client request, 21 Dec 2026); "Put my notes back" restores what was there. Not the browser's
  // insertHTML: inside a heading Chrome made the whole answer bold and left a stray "##" line.
  async function polish(instruction = '') {
    setBusy(true)
    setError('')
    try {
      const { text } = instruction
        ? await api.polishLiveNotes(meetingId, value, instruction, itemKey)
        : await api.polishLiveNotes(meetingId, value)
      setBefore(value)
      onChange(text)
      setAsk('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The assistant could not polish the notes.')
    } finally {
      setBusy(false)
    }
  }

  const divider = (
    <span
      aria-hidden="true"
      style={{ width: 1, alignSelf: 'stretch', margin: '6px 4px', background: colors.border }}
    />
  )
  return (
    <div
      role={full ? 'dialog' : undefined}
      aria-modal={full || undefined}
      aria-label={full ? `Notes: ${title}` : undefined}
      style={
        full
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 1000,
              background: '#fff',
              display: 'flex',
              flexDirection: 'column',
            }
          : { display: 'flex', flexDirection: 'column', gap: 8 }
      }
    >
      <div style={{ fontSize: 18, ...(full ? { padding: '12px 20px 6px' } : {}) }}>
        <span id="item-notes-label" style={{ fontWeight: 600 }}>
          Notes
        </span>
        {full && <span style={{ color: colors.secondary }}> · {title}</span>}
        {full && <div style={{ fontSize: 15, color: colors.secondary }}>{status}</div>}
        {/* Read into the minutes under this item (client request, 23 Dec 2026). */}
        <div id="item-notes-hint" style={{ fontSize: 15, color: colors.secondary, marginTop: 2 }}>
          Start a line with <b>Decision:</b> or <b>Action:</b> and it is listed under this item in
          the minutes. For an action, add the person and date:{' '}
          <i>Action: Send the figures - Ali - by Jan 30</i>.
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: full ? 1 : undefined,
          minHeight: 0,
          border: full ? undefined : `1px solid ${colors.borderStrong}`,
          borderTop: `1px solid ${colors.borderStrong}`,
          borderRadius: full ? 0 : 12,
          overflow: 'hidden',
        }}
      >
        {!disabled && (
          <div
            role="toolbar"
            aria-label="Format the notes"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 2,
              padding: '4px 8px',
              background: '#fff',
              borderBottom: `1px solid ${colors.border}`,
            }}
          >
            {TOOLS.map((tools, i) => (
              <Fragment key={i}>
                {i > 0 && divider}
                {tools.map((t) => (
                  <ToolButton
                    key={t.label}
                    label={t.label}
                    name={t.name}
                    icon={t.icon}
                    pressed={t.state ? !!on[t.state] : undefined}
                    onClick={() => format(t)}
                  />
                ))}
              </Fragment>
            ))}
            {divider}
            <ToolButton
              label={saving ? 'Saving…' : 'Save'}
              name="Save the notes now"
              icon={ICON.save}
              color={colors.primary}
              disabled={saving}
              onClick={onSave}
            />
            <ToolButton
              label="Print / PDF"
              name="Print or save as PDF"
              icon={ICON.print}
              onClick={print}
            />
            {divider}
            <ToolButton
              label={full ? 'Close' : 'Full screen'}
              name={full ? 'Close full screen' : undefined}
              icon={full ? ICON.exit : ICON.full}
              onClick={() => setFull(!full)}
            />
          </div>
        )}
        {/* The grey desk with the white page on it. */}
        <div
          style={{
            flex: full ? 1 : undefined,
            overflowY: 'auto',
            maxHeight: full ? undefined : '75vh',
            background: colors.neutral,
            padding: 'clamp(10px, 3vw, 32px)',
          }}
        >
          <div
            id="item-notes"
            ref={box}
            className="rich-notes"
            role="textbox"
            aria-multiline="true"
            aria-labelledby="item-notes-label"
            aria-describedby="item-notes-hint"
            aria-disabled={disabled || undefined}
            contentEditable={!disabled}
            suppressContentEditableWarning
            data-placeholder="Type the discussion, decisions and actions for this item, like a document."
            onInput={changed}
            // Pasted text comes in plain (no colours or fonts from other programs).
            onPaste={(e) => {
              e.preventDefault()
              document.execCommand?.('insertText', false, e.clipboardData.getData('text/plain'))
              changed()
            }}
            style={{
              maxWidth: 816, // a printed page
              minHeight: full ? 'calc(100vh - 200px)' : 520,
              margin: '0 auto',
              boxSizing: 'border-box',
              padding: 'clamp(20px, 6vw, 64px) clamp(18px, 6vw, 72px)',
              background: disabled ? '#FAFAFA' : '#fff',
              boxShadow: '0 1px 3px rgba(0,0,0,0.12), 0 4px 16px rgba(0,0,0,0.06)',
              border: `1px solid ${colors.border}`,
              fontSize: 18,
              lineHeight: 1.6,
              fontFamily: '"Source Serif 4", Georgia, serif',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
            }}
          />
        </div>
        {/* Ask the assistant, like Gmail's "Describe your change": Enter or Ask sends it. */}
        {!disabled && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (ask.trim() && !busy) void polish(ask.trim())
            }}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              padding: 10,
              background: '#fff',
              borderTop: `1px solid ${colors.border}`,
            }}
          >
            <label
              style={{
                flex: '1 1 320px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '0 14px',
                minHeight: 50,
                borderRadius: 25,
                background: colors.primaryTint,
                color: colors.primary,
              }}
            >
              {ICON.polish}
              <input
                value={ask}
                onChange={(e) => setAsk(e.target.value)}
                maxLength={1000}
                aria-label="Describe your change"
                placeholder="Describe your change, e.g. write up this item from my notes"
                style={{
                  flex: 1,
                  minWidth: 0,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  fontSize: 17,
                  color: colors.ink,
                }}
              />
            </label>
            <button
              type="submit"
              disabled={busy || !ask.trim()}
              style={{ ...buttonStyle(), opacity: busy || !ask.trim() ? 0.5 : 1 }}
            >
              <BusyText busy={busy}>{busy ? 'Writing…' : 'Ask'}</BusyText>
            </button>
            <button
              type="button"
              aria-label="Polish with the assistant"
              disabled={busy || !value.trim()}
              onClick={() => void polish()}
              style={{ ...buttonStyle(false), opacity: busy || !value.trim() ? 0.5 : 1 }}
            >
              Polish
            </button>
          </form>
        )}
      </div>
      {error && (
        <div role="alert" style={{ fontSize: 16, color: '#A23B2A' }}>
          {error}
        </div>
      )}
      {before !== null && (
        <div
          role="status"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 12,
            fontSize: 16,
            color: colors.secondary,
          }}
        >
          The assistant's text is now in the notes — please check it.
          <button
            type="button"
            style={buttonStyle(false)}
            onClick={() => {
              onChange(before)
              setBefore(null)
            }}
          >
            Put my notes back
          </button>
        </div>
      )}
    </div>
  )
}
