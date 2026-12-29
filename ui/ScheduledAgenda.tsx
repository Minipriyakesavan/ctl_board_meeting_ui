// CR-01: the chair's agenda for a scheduled meeting (docs/spec/03-agenda.md + CR-01 additions).
// Chair and secretary: the editor (working copy, publish, republish). Everyone else: the latest
// published version, or "not published yet" (the API answers 404 before the first publish).
import { useEffect, useState, type CSSProperties } from 'react'
import {
  api,
  type AgendaItemInput,
  type AgendaPaper,
  type DocGroup,
  type ProposalSource,
  type ProposedGroup,
  type ProposedItem,
  type ReportFileView,
  type ReportPackView,
  type ScheduledAgenda as Agenda,
  type ScheduledAgendaItem,
  type ScheduledSuggestion,
  uploadAgendaFile,
} from '../api'
import { ConfirmCheckbox } from '../pages/MeetingDetailPage'
import { AgendaUpload } from './AgendaUpload'
import { agendaTypeColor, fmMinutes } from './date'
import { StatusPill } from './StatusPill'
import { buttonStyle, cardStyle, colors } from './theme'
import { BusyText, Loading } from './Loading'
import { openFile } from './FilePreview'
import { Bot, Robot } from './Bot'
import { Collapsible } from './Collapsible'

const TYPES = ['decision', 'discussion', 'report', 'information']
const EMPTY: AgendaItemInput = { title: '', presenter: '', minutes: 15, item_type: 'discussion' }

// Design rules (CLAUDE.md): buttons at least 50px tall, radius 10px.
const smallButton: CSSProperties = {
  minHeight: 50,
  padding: '0 16px',
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 10,
  background: '#fff',
  fontSize: 15,
  cursor: 'pointer',
}
const inputStyle: CSSProperties = {
  height: 48,
  padding: '0 12px',
  fontSize: 16,
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 9,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
}
const labelStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 15 }

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function TypePill({ type }: { type: string }) {
  const ty = agendaTypeColor[type] ?? agendaTypeColor.information
  return (
    <span
      style={{
        fontSize: 14,
        fontWeight: 600,
        padding: '3px 11px',
        borderRadius: 14,
        color: ty.fg,
        background: ty.bg,
        alignSelf: 'flex-start', // a pill, not a block the height of the card
        whiteSpace: 'nowrap',
      }}
    >
      {ty.label}
    </span>
  )
}

// The form and the suggestions open above the list, away from the buttons: bring them into view.
const scrollTo = (id: string) =>
  setTimeout(() =>
    document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
  )

const SWITCH_MS = 700
// Where a suggestion came from, shown in brackets after its title.
const FROM = {
  minutes: 'MOM',
  report: 'Consolidated report',
  both: 'MOM + Consolidated report',
  agenda: 'Previous agenda',
} as const
function FromTag({ from }: { from?: keyof typeof FROM }) {
  return from ? (
    <span style={{ fontWeight: 500, color: colors.secondary }}> ({FROM[from]})</span>
  ) : null
}

function ProposedItems({
  group,
  onAgenda,
  onAdd,
  onOpen,
}: {
  group: ProposedGroup
  onAgenda: Set<string>
  onAdd: (item: ProposedItem) => Promise<unknown>
  onOpen?: (id: string) => void
}) {
  // An older meeting: its consolidated report and its minutes (MOM), to open.
  const papers = !group.ai && onOpen ? (group.sources ?? []) : []
  return (
    <>
      {!group.ai && <div style={{ fontSize: 17, fontWeight: 600 }}>{group.label}</div>}
      <div style={{ fontSize: 15, color: colors.secondary, lineHeight: 1.5 }}>
        {group.ai ? (
          <>Proposed by the assistant from the sources above. Check each item before you add it.</>
        ) : (
          'The agenda as it was held.'
        )}
      </div>
      {papers.map((p) => (
        <div
          key={`${p.kind}-${p.name}`}
          style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}
        >
          <span style={{ fontSize: 16, flex: '1 1 260px' }}>
            📄 <strong>{p.kind === 'minutes' ? 'MOM:' : 'Consolidated report:'}</strong> {p.name}
          </span>
          <button
            style={smallButton}
            aria-label={`Open ${p.name}`}
            onClick={() => openSource(p, onOpen!)}
          >
            Open
          </button>
        </div>
      ))}
      {group.items.length === 0 && (
        <div style={{ fontSize: 16, color: '#8A5A12', fontWeight: 600 }}>
          {group.ai
            ? 'The assistant could not pick out agenda items from these documents. Open them and add items with “+ Add an agenda item”.'
            : 'There are no items on record for this meeting.'}
        </div>
      )}
      {group.items.map((it, n) => (
        <div
          key={`${group.label}-${n}`}
          style={{
            border: `1px solid ${colors.border}`,
            borderRadius: 12,
            padding: '14px 16px',
            display: 'flex',
            gap: 14,
            alignItems: 'flex-start',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: colors.primaryTint,
              color: colors.primary,
              fontWeight: 600,
              fontSize: 17,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {n + 1}
          </span>
          <span style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 18, fontWeight: 600 }}>
              {it.title}
              <FromTag from={it.from} />
            </span>
            <span style={{ fontSize: 16, color: colors.secondary }}>
              {it.presenter} · {fmMinutes(it.minutes)}
              {it.start_time && ` · ${it.start_time} – ${it.end_time}`}
            </span>
            {it.why && <span style={{ fontSize: 16, lineHeight: 1.5 }}>{it.why}</span>}
          </span>
          <span style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <TypePill type={it.type} />
            {onAgenda.has(it.title.trim().toLowerCase()) ? (
              <span style={{ fontSize: 15, color: '#2E6B3A', fontWeight: 600 }}>On the agenda</span>
            ) : (
              <button
                style={smallButton}
                aria-label={`Add “${it.title}” to the agenda`}
                onClick={() => onAdd(it)}
              >
                Add
              </button>
            )}
          </span>
        </div>
      ))}
    </>
  )
}

const SOURCE_LABEL: Record<ProposalSource['kind'], string> = {
  report: 'This meeting’s consolidated report:',
  minutes: 'Previous meeting’s minutes:',
  previous_report: 'Previous meeting’s consolidated report:',
}

function openSource(s: ProposalSource, onOpen: (id: string) => void) {
  if (s.file_id) openFile(s.file_id)
  else if (s.document_id) onOpen(String(s.document_id))
  else if (s.report_id)
    window.open(`${import.meta.env.BASE_URL}chat?report=${s.report_id}`, '_blank', 'noopener')
  else if (s.meeting_id)
    window.open(
      `${import.meta.env.BASE_URL}real-meetings/${s.meeting_id}?tab=minutes`,
      '_blank',
      'noopener',
    )
}

// The assistant's suggestions for this meeting: it reads this meeting's consolidated report and
// the previous meeting's minutes, and says which it used and which are missing. The previous meeting's
// consolidated report is listed too, to open — it is not read.
function AssistantSuggestions({
  meetingId,
  onAgenda,
  onAdd,
  onOpen,
}: {
  meetingId: string
  onAgenda: Set<string>
  onAdd: (item: ProposedItem) => Promise<unknown>
  onOpen: (id: string) => void
}) {
  const [group, setGroup] = useState<ProposedGroup | null | undefined>(undefined) // undefined: loading
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)

  useEffect(() => {
    let live = true
    setError('')
    api
      .proposedAgenda(meetingId, false)
      .then((g) => live && setGroup(g[0] ?? null))
      // A long read can outlast the web server's wait; the API keeps going and remembers the
      // result, so trying again a minute later usually works.
      .catch(
        () =>
          live &&
          setError(
            'The assistant is still reading the minutes and report, or could not reach them. Try again in a minute.',
          ),
      )
    return () => {
      live = false
    }
  }, [meetingId, tries])

  if (error)
    return (
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <span role="alert" style={{ color: '#A23B2A', fontSize: 16 }}>
          {error}
        </span>
        <button style={smallButton} onClick={() => setTries((n) => n + 1)}>
          Try again
        </button>
      </div>
    )
  if (group === undefined)
    return (
      <Loading text="The assistant is reading this meeting’s consolidated report and the previous meeting’s minutes. This can take up to a minute." />
    )
  const all = group?.sources ?? []
  const sources = all.filter((s) => s.kind !== 'previous_report')
  const earlier = all.filter((s) => s.kind === 'previous_report')
  const row = (s: ProposalSource) => (
    <div
      key={`${s.kind}-${s.name}`}
      style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}
    >
      <span style={{ fontSize: 16, flex: '1 1 260px' }}>
        📄 <strong>{SOURCE_LABEL[s.kind]}</strong> {s.name}
      </span>
      <button
        style={smallButton}
        aria-label={`Open ${s.name}`}
        onClick={() => openSource(s, onOpen)}
      >
        Open
      </button>
    </div>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 17, fontWeight: 600 }}>Sources used</div>
      {sources.length === 0 ? (
        <div style={{ fontSize: 16, color: colors.secondary }}>None — nothing to read yet.</div>
      ) : (
        sources.map(row)
      )}
      {earlier.length > 0 && (
        <>
          <div style={{ fontSize: 17, fontWeight: 600, marginTop: 6 }}>For comparison</div>
          <div style={{ fontSize: 16, color: colors.secondary }}>
            Shown so you can open it. The assistant did not use it for the suggestions.
          </div>
          {earlier.map(row)}
        </>
      )}
      {(group?.missing ?? []).map((m) => (
        <div
          key={m}
          role="status"
          style={{
            fontSize: 16,
            lineHeight: 1.5,
            padding: '10px 14px',
            borderRadius: 10,
            background: '#F6EBD3',
            color: '#8A5A12',
            fontWeight: 600,
          }}
        >
          {m}
        </div>
      ))}
      {!group || sources.length === 0 ? (
        <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.5 }}>
          There is nothing for the assistant to suggest from yet. Add items with “+ Add an agenda
          item”, or upload the agenda file at the bottom of this page.
        </div>
      ) : (
        <ProposedItems group={group} onAgenda={onAgenda} onAdd={onAdd} />
      )}
    </div>
  )
}

// One older meeting's recorded agenda, opened from its report row. A short spinner when it is
// first shown, so the chair sees it arrive.
function ReportSection({
  group,
  missing,
  error,
  onRetry,
  onRemove,
  onAgenda,
  onAdd,
  onOpen,
}: {
  onOpen: (id: string) => void
  group: ProposedGroup | undefined
  missing: boolean
  error: string
  onRetry: () => void
  onRemove: () => void
  onAgenda: Set<string>
  onAdd: (item: ProposedItem) => Promise<unknown>
}) {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), SWITCH_MS)
    return () => clearTimeout(t)
  }, [])
  const ready = settled && (group || missing)
  return (
    <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 18, fontWeight: 600, flex: '1 1 300px' }}>
          Suggested items for the agenda from the consolidated report
          {group?.month && ` — ${group.month}`}
        </span>
        <button
          style={{ ...smallButton, color: '#A23B2A' }}
          aria-label={`Remove the suggested items from ${group?.label ?? 'this report'}`}
          onClick={onRemove}
        >
          Remove
        </button>
      </div>
      {error ? (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span role="alert" style={{ color: '#A23B2A', fontSize: 16 }}>
            {error}
          </span>
          <button style={smallButton} onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : !ready ? (
        <Loading text="Loading suggested items…" />
      ) : group ? (
        <ProposedItems group={group} onAgenda={onAgenda} onAdd={onAdd} onOpen={onOpen} />
      ) : (
        <div style={{ fontSize: 16, color: '#8A5A12', fontWeight: 600 }}>
          There is no agenda on record for that meeting.
        </div>
      )}
    </section>
  )
}

// Older meetings' items for the reports the chair selected (nothing until they choose one), one
// card per report in the order chosen. Nothing is added to the agenda until "Add".
function FromTheReports({
  meetingId,
  selected,
  onRemove,
  onAgenda,
  onAdd,
  onOpen,
}: {
  meetingId: string
  selected: string[]
  onOpen: (id: string) => void
  onRemove: (key: string) => void
  onAgenda: Set<string>
  onAdd: (item: ProposedItem) => Promise<unknown>
}) {
  const [older, setOlder] = useState<ProposedGroup[] | null>(null)
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)
  const needed = selected.length > 0

  // Loaded once, the first time a report is selected.
  useEffect(() => {
    if (!needed || older) return
    let live = true
    setError('')
    api
      .proposedAgenda(meetingId, true)
      .then((g) => live && setOlder(g))
      .catch(() => live && setError('Could not load the older meetings.'))
    return () => {
      live = false
    }
  }, [meetingId, needed, older, tries])

  if (!needed) return null
  return (
    <div id="from-the-reports" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {selected.map((key) => (
        <ReportSection
          key={key} // each report gets its own loader when it is added
          group={older?.find((g) => g.key === key)}
          missing={older !== null}
          error={error}
          onRetry={() => setTries((n) => n + 1)}
          onRemove={() => onRemove(key)}
          onAgenda={onAgenda}
          onAdd={onAdd}
          onOpen={onOpen}
        />
      ))}
    </div>
  )
}

// "j" -> Joe Warino, Jessica Donley, Judy Huang (a first or last name starts with what was typed).
const startsWith = (typed: string) => (name: string) => {
  const q = typed.trim().toLowerCase()
  return (
    !q ||
    name.toLowerCase().startsWith(q) ||
    name
      .toLowerCase()
      .split(/\s+/)
      .some((w) => w.startsWith(q))
  )
}

function ItemForm({
  initial,
  saveLabel,
  onSave,
  onCancel,
}: {
  initial: AgendaItemInput
  saveLabel: string
  onSave: (item: AgendaItemInput) => Promise<void>
  onCancel: () => void
}) {
  const [f, setF] = useState(initial)
  const ready = f.title.trim() && f.presenter.trim() && f.minutes > 0
  // Presenter: everyone in the app plus "Everyone"; typing the first letters narrows the list
  // (first or last name starting with them — the browser alone matches letters anywhere), and
  // any other name can still be typed.
  const [people, setPeople] = useState<string[]>([])
  useEffect(() => {
    api
      .users()
      .then((u) => setPeople(u.filter((x) => x.active).map((x) => x.name)))
      .catch(() => setPeople([]))
  }, [])
  return (
    <div
      style={{
        ...cardStyle,
        display: 'grid',
        gap: 12,
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
      }}
    >
      <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>
        Title
        <input
          autoFocus
          value={f.title}
          onChange={(e) => setF({ ...f, title: e.target.value })}
          style={inputStyle}
        />
      </label>
      <label style={labelStyle}>
        Presenter
        <input
          value={f.presenter}
          onChange={(e) => setF({ ...f, presenter: e.target.value })}
          placeholder="Type or choose a name"
          list="agenda-presenters"
          autoComplete="off"
          style={inputStyle}
        />
        <datalist id="agenda-presenters">
          {['Everyone', ...people].filter(startsWith(f.presenter)).map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </label>
      <label style={labelStyle}>
        Minutes
        <input
          type="number"
          min={1}
          max={240}
          value={f.minutes}
          onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })}
          style={inputStyle}
        />
      </label>
      <label style={labelStyle}>
        Type
        <select
          value={f.item_type}
          onChange={(e) => setF({ ...f, item_type: e.target.value })}
          style={inputStyle}
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {agendaTypeColor[t].label}
            </option>
          ))}
        </select>
      </label>
      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10 }}>
        <button
          onClick={() => onSave(f)}
          disabled={!ready}
          style={{ ...buttonStyle(), opacity: ready ? 1 : 0.45 }}
        >
          {saveLabel}
        </button>
        <button onClick={onCancel} style={buttonStyle(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}

// Linked papers (from the executive report pack) under an agenda item, each with "Open".
function Papers({
  papers,
  onOpen,
  onRemove,
}: {
  papers?: AgendaPaper[]
  onOpen: (id: string) => void
  onRemove?: (p: AgendaPaper) => void
}) {
  if (!papers?.length) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
      {papers.map((p) => (
        <div
          key={p.file_id != null ? `f${p.file_id}` : `d${p.document_id}`}
          style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
        >
          <span style={{ fontSize: 15 }}>📎 {p.name}</span>
          <button
            style={smallButton}
            onClick={() =>
              p.file_id != null ? openFile(p.file_id) : onOpen(String(p.document_id))
            }
          >
            Open
          </button>
          {onRemove && (
            <button style={smallButton} onClick={() => onRemove(p)}>
              Detach
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

function ReadOnlyList({
  items,
  onOpen,
}: {
  items: ScheduledAgendaItem[]
  onOpen: (id: string) => void
}) {
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
      {items.map((item, i) => (
        <li
          key={`${item.id}-${i}`}
          style={{ ...cardStyle, padding: '16px 20px', display: 'flex', gap: 16, flexWrap: 'wrap' }}
        >
          <span style={{ fontSize: 15, color: colors.secondary, minWidth: 130 }}>
            {item.start_time} – {item.end_time}
          </span>
          <span style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 18, fontWeight: 600 }}>
              {i + 1}. {item.title}
            </span>
            <span style={{ fontSize: 15, color: colors.secondary }}>
              {item.presenter} · {fmMinutes(item.minutes)}
            </span>
          </span>
          <TypePill type={item.type} />
          <Papers papers={item.papers} onOpen={onOpen} />
        </li>
      ))}
    </ol>
  )
}

function Versions({
  meetingId,
  agenda,
  onOpen,
}: {
  meetingId: string
  agenda: Agenda
  onOpen: (id: string) => void
}) {
  const [viewing, setViewing] = useState<{ version: number; items: ScheduledAgendaItem[] } | null>(
    null,
  )
  if (agenda.versions.length === 0) return null
  return (
    <Collapsible title="Published versions">
      {[...agenda.versions].reverse().map((v) => (
        <div
          key={v.version}
          style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}
        >
          <span style={{ fontSize: 16 }}>
            Version {v.version} — published {formatDate(v.published_at)} by {v.published_by}
            {v.version === agenda.published_version ? ' (current)' : ''}
          </span>
          <button
            style={smallButton}
            onClick={async () =>
              setViewing(
                viewing?.version === v.version
                  ? null
                  : await api.agendaVersion(meetingId, v.version),
              )
            }
          >
            {viewing?.version === v.version ? 'Hide' : 'View'}
          </button>
        </div>
      ))}
      {viewing && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 16, color: colors.secondary }}>Version {viewing.version}:</div>
          <ReadOnlyList items={viewing.items} onOpen={onOpen} />
        </div>
      )}
    </Collapsible>
  )
}

export function ScheduledAgenda({
  meetingId,
  publishBy,
  onChange,
  onOpen,
  hideTitle,
}: {
  meetingId: string
  publishBy?: string
  onChange: () => void
  onOpen: (id: string) => void
  hideTitle?: boolean
}) {
  const [agenda, setAgenda] = useState<Agenda | null>(null)
  const [notPublished, setNotPublished] = useState(false)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<number | null>(null)
  const [removing, setRemoving] = useState<number | null>(null)
  // "Suggest agenda item": this meeting and the one before it (null = the panel is closed) …
  const [suggestions, setSuggestions] = useState<ScheduledSuggestion[] | null>(null)
  // … and, only when asked, older meetings added below them (null = not shown).
  const [older, setOlder] = useState<ScheduledSuggestion[] | null>(null)
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  // Older reports chosen in the list, in the order chosen; each gets a card below.
  const [selectedReports, setSelectedReports] = useState<string[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const [leadDays, setLeadDays] = useState('')
  const [error, setError] = useState('')
  const [pack, setPack] = useState<ReportPackView | null>(null)
  // Consolidated reports written in Ask the assistant and sent for this meeting: the same rows,
  // and the same rule for who sees them, as the meeting's Documents folder.
  const [written, setWritten] = useState<DocGroup['docs']>([])
  const [attachTo, setAttachTo] = useState<Record<number, string>>({})
  const [chairFiles, setChairFiles] = useState<ReportFileView[]>([])
  const [attachToChair, setAttachToChair] = useState<Record<number, string>>({})
  const [uploading, setUploading] = useState(false)
  // After publishing: "Add supporting documents or an agenda file" opens those cards again.
  const [showFiles, setShowFiles] = useState(false)

  function load() {
    api
      .scheduledAgenda(meetingId)
      .then((a) => {
        setAgenda(a)
        setNotPublished(false)
        setLeadDays(String(a.lead_days ?? ''))
        setChairFiles(a.chair_files ?? [])
        if (a.can_edit)
          api
            .reportPack(meetingId)
            .then(setPack)
            .catch(() => setPack(null))
        if (a.can_edit)
          api
            .documents()
            .then((groups) =>
              setWritten(
                groups
                  .filter((g) => g.meeting_id === meetingId)
                  .flatMap((g) => g.docs.filter((d) => d.report_id && d.kind === 'consolidated')),
              ),
            )
            .catch(() => setWritten([]))
      })
      .catch(() => {
        setAgenda(null)
        setNotPublished(true)
      })
  }
  useEffect(load, [meetingId])

  async function run(action: () => Promise<unknown>, fallback: string) {
    setError('')
    try {
      await action()
      setConfirmed(false)
      load()
      onChange()
      // Open suggestion lists follow the agenda (e.g. a report detached shows up again).
      if (suggestions) setSuggestions(await api.scheduledSuggestions(meetingId, false))
      if (older) setOlder(await api.scheduledSuggestions(meetingId, true))
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback)
      return false
    }
  }

  async function loadSuggestions() {
    setLoadingSuggestions(true)
    setError('')
    try {
      setSuggestions(await api.scheduledSuggestions(meetingId, false))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the suggestions.')
    } finally {
      setLoadingSuggestions(false)
    }
  }

  async function toggleOlder() {
    if (older) {
      setOlder(null)
      setSelectedReports([])
      return
    }
    setLoadingOlder(true)
    setError('')
    try {
      setOlder(await api.scheduledSuggestions(meetingId, true))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the older meetings.')
    } finally {
      setLoadingOlder(false)
    }
  }

  const addProposed = (it: ProposedItem) =>
    run(
      () =>
        api.addScheduledItem(meetingId, {
          title: it.title,
          presenter: it.presenter,
          minutes: it.minutes,
          item_type: it.type,
        }),
      'Could not add the item.',
    )

  // One suggestion row: Add / Not needed; consolidated reports also Open, and older reports
  // "Show suggested items" (their recorded agenda, shown as a card below the list).
  const suggestionRow = (s: ScheduledSuggestion) => {
    const olderKey = s.id.startsWith('o-') ? s.id.slice(2) : null
    const isSelected = olderKey !== null && selectedReports.includes(olderKey)
    const paper = s.paper
    return (
      <div
        key={s.id}
        style={{
          background: '#fff',
          borderRadius: 12,
          padding: isSelected ? '13px 15px' : '14px 16px',
          border: isSelected ? `2px solid ${colors.primary}` : undefined,
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 17, fontWeight: 600 }}>
            {s.title}
            <FromTag from={s.from} />
          </span>
          <span style={{ fontSize: 15, color: colors.secondary }}>
            {s.presenter} · {fmMinutes(s.minutes)} · {s.why}
          </span>
          {(paper || olderKey) && (
            <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {paper && (
                <button
                  style={smallButton}
                  aria-label={`Open ${paper.name}`}
                  onClick={() =>
                    paper.file_id ? openFile(paper.file_id) : onOpen(String(paper.document_id))
                  }
                >
                  Open
                </button>
              )}
              {olderKey &&
                (isSelected ? (
                  <>
                    <span style={{ fontSize: 15, fontWeight: 600, color: colors.primary }}>
                      Selected — shown below
                    </span>
                    <button
                      style={{ ...smallButton, color: '#A23B2A' }}
                      aria-label={`Remove ${s.title} from below`}
                      onClick={() => setSelectedReports((cur) => cur.filter((k) => k !== olderKey))}
                    >
                      Remove
                    </button>
                  </>
                ) : (
                  <button
                    style={smallButton}
                    aria-label={`Show suggested items from ${s.title}`}
                    onClick={() => {
                      setSelectedReports((cur) => [...cur, olderKey]) // added as the next card
                      setTimeout(() =>
                        document
                          .getElementById('from-the-reports')
                          ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
                      )
                    }}
                  >
                    Show suggested items
                  </button>
                ))}
            </span>
          )}
        </span>
        <TypePill type={s.type} />
        {s.on_agenda ? (
          <span style={{ fontSize: 15, color: '#2E6B3A', fontWeight: 600 }}>On the agenda</span>
        ) : (
          <>
            <button
              style={smallButton}
              aria-label={`Add “${s.title}” to the agenda`}
              // run() refreshes the lists, so an added item drops out (or shows "On the agenda").
              onClick={() =>
                run(() => api.acceptScheduledSuggestion(meetingId, s.id), 'Could not add the item.')
              }
            >
              Add
            </button>
            <button
              style={smallButton}
              onClick={() => {
                const drop = (cur: ScheduledSuggestion[] | null) =>
                  cur?.filter((x) => x.id !== s.id) ?? null
                setSuggestions(drop)
                setOlder(drop)
              }}
            >
              Not needed
            </button>
          </>
        )}
      </div>
    )
  }

  if (notPublished) {
    return (
      <div style={{ ...cardStyle, fontSize: 17, lineHeight: 1.5 }}>
        The agenda has not been published yet.
        {publishBy && (
          <>
            {' '}
            The chair publishes it by <strong>{publishBy}</strong>.
          </>
        )}
      </div>
    )
  }
  if (!agenda) return null

  if (!agenda.can_edit) {
    const current = agenda.versions.find((v) => v.version === agenda.published_version)
    return (
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {!hideTitle && <div style={{ fontSize: 20, fontWeight: 600 }}>Agenda</div>}
          <StatusPill label="Agenda published" />
          {current && (
            <span style={{ fontSize: 15, color: colors.secondary }}>
              Version {current.version}, published {formatDate(current.published_at)} by{' '}
              {current.published_by}
            </span>
          )}
        </div>
        <ReadOnlyList items={agenda.items} onOpen={onOpen} />
        {agenda.versions.length > 1 && (
          <Versions meetingId={meetingId} agenda={agenda} onOpen={onOpen} />
        )}
      </section>
    )
  }

  // ---- Locked: the minutes are approved, so the agenda is part of the record ----
  if (agenda.locked) {
    return (
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {!hideTitle && <div style={{ fontSize: 20, fontWeight: 600 }}>Agenda</div>}
          <StatusPill label="Agenda locked" />
        </div>
        <div style={{ ...cardStyle, fontSize: 17, lineHeight: 1.5 }}>
          The minutes are approved, so this agenda is locked as part of the record.
        </div>
        <ReadOnlyList items={agenda.items} onOpen={onOpen} />
        <Versions meetingId={meetingId} agenda={agenda} onOpen={onOpen} />
      </section>
    )
  }

  // ---- Editor (chair and secretary) ----
  const total = agenda.items.reduce((s, i) => s + i.minutes, 0)
  const length = agenda.meeting_length ?? 180
  const over = total > length
  const published = agenda.published_version != null
  const pending = !!agenda.has_unpublished_changes
  const status = !published
    ? 'Draft, not yet published'
    : pending
      ? 'Changes not yet published'
      : 'Agenda published'
  const nextVersion = (agenda.published_version ?? 0) + 1
  const filesOpen = !published || pending || showFiles
  const input = (i: ScheduledAgendaItem): AgendaItemInput => ({
    title: i.title,
    presenter: i.presenter,
    minutes: i.minutes,
    item_type: i.type,
  })

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {!hideTitle && <div style={{ fontSize: 20, fontWeight: 600 }}>Agenda</div>}

      {/* Opened from the buttons below the list: the form and the suggestions show up here, on top. */}
      {adding && (
        <div id="agenda-add-form">
          <ItemForm
            initial={EMPTY}
            saveLabel="Add to the agenda"
            onCancel={() => setAdding(false)}
            onSave={async (item) => {
              if (await run(() => api.addScheduledItem(meetingId, item), 'Could not add the item.'))
                setAdding(false)
            }}
          />
        </div>
      )}

      {!suggestions && loadingSuggestions && <Loading text="Loading suggested items…" />}

      {suggestions && (
        <div
          id="agenda-suggestions"
          style={{
            background: colors.primaryTint,
            border: '1px solid #C9D8EE',
            borderRadius: 14,
            padding: '20px 22px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ fontSize: 19, fontWeight: 600 }}>
            <Robot />
            <span>Suggested items</span>
          </div>
          <div style={{ fontSize: 16, lineHeight: 1.5 }}>
            The assistant suggests items from this meeting’s consolidated report and the previous
            meeting’s minutes (MoM). The previous meeting’s consolidated report is shown so you can
            open it. Choose “Add” to put an item on this agenda — nothing is added until you do.
          </div>
          <AssistantSuggestions
            meetingId={meetingId}
            onAgenda={new Set(agenda.items.map((i) => i.title.trim().toLowerCase()))}
            onAdd={addProposed}
            onOpen={onOpen}
          />
          {suggestions.length > 0 && (
            <>
              <div style={{ fontSize: 17, fontWeight: 600 }}>
                The consolidated report and the previous meeting’s agenda
              </div>
              {suggestions.map(suggestionRow)}
            </>
          )}
          <button
            style={{ ...smallButton, alignSelf: 'flex-start' }}
            disabled={loadingOlder}
            aria-expanded={older !== null}
            onClick={toggleOlder}
          >
            {older ? 'Hide older meetings' : 'Show older meetings'}
          </button>
          {loadingOlder && <Loading text="Loading older meetings…" />}
          {older && (
            <>
              <div style={{ fontSize: 17, fontWeight: 600 }}>Older meetings</div>
              <div style={{ fontSize: 15, color: colors.secondary, lineHeight: 1.5 }}>
                Each earlier meeting’s consolidated report and its MOM, newest first.
              </div>
              {older.length === 0 ? (
                <div style={{ fontSize: 16, color: colors.secondary }}>
                  Nothing from older meetings.
                </div>
              ) : (
                older.map(suggestionRow)
              )}
            </>
          )}
        </div>
      )}

      <FromTheReports
        meetingId={meetingId}
        selected={selectedReports}
        onRemove={(key) => setSelectedReports((cur) => cur.filter((k) => k !== key))}
        onAgenda={new Set(agenda.items.map((i) => i.title.trim().toLowerCase()))}
        onAdd={addProposed}
        onOpen={onOpen}
      />

      {error && (
        <div role="alert" style={{ color: '#A23B2A', fontSize: 16 }}>
          {error}
        </div>
      )}

      <Collapsible
        title={`Agenda items (${agenda.items.length})`}
        // An item added (e.g. "Add" on a suggestion): open, so it shows (client request, 22 Dec 2026).
        openOn={agenda.items.length}
      >
        {agenda.items.length === 0 && !adding && (
          <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
            The agenda is empty. Use “Suggest agenda item” or “+ Add an agenda item” to start, or
            upload the agenda file at the bottom of this page.
          </div>
        )}
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
          {agenda.items.map((item, i) =>
            editing === item.id ? (
              <li key={item.id}>
                <ItemForm
                  initial={input(item)}
                  saveLabel="Save changes"
                  onCancel={() => setEditing(null)}
                  onSave={async (f) => {
                    if (
                      await run(
                        () => api.updateScheduledItem(meetingId, item.id, f),
                        'Could not save the item.',
                      )
                    )
                      setEditing(null)
                  }}
                />
              </li>
            ) : (
              <li
                key={item.id}
                style={{
                  ...cardStyle,
                  padding: '16px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 15, color: colors.secondary, minWidth: 130 }}>
                    {item.start_time} – {item.end_time}
                  </span>
                  <span
                    style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 4 }}
                  >
                    <span style={{ fontSize: 18, fontWeight: 600 }}>
                      {i + 1}. {item.title}
                    </span>
                    <span style={{ fontSize: 15, color: colors.secondary }}>
                      {item.presenter} · {fmMinutes(item.minutes)}
                    </span>
                  </span>
                  <TypePill type={item.type} />
                </div>
                <Papers
                  papers={item.papers}
                  onOpen={onOpen}
                  onRemove={(p) =>
                    run(() => api.detachPaper(meetingId, item.id, p), 'Could not detach.')
                  }
                />
                {removing === item.id ? (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 16 }}>Remove this item from the agenda?</span>
                    <button
                      style={{ ...smallButton, color: '#A23B2A', borderColor: '#E3A99B' }}
                      onClick={async () => {
                        await run(
                          () => api.deleteScheduledItem(meetingId, item.id),
                          'Could not remove the item.',
                        )
                        setRemoving(null)
                      }}
                    >
                      Yes, remove it
                    </button>
                    <button style={smallButton} onClick={() => setRemoving(null)}>
                      Keep it
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      style={smallButton}
                      disabled={i === 0}
                      aria-label={`Move "${item.title}" up`}
                      onClick={() =>
                        run(() => api.moveScheduledItem(meetingId, i, i - 1), 'Could not move.')
                      }
                    >
                      ↑ Move up
                    </button>
                    <button
                      style={smallButton}
                      disabled={i === agenda.items.length - 1}
                      aria-label={`Move "${item.title}" down`}
                      onClick={() =>
                        run(() => api.moveScheduledItem(meetingId, i, i + 1), 'Could not move.')
                      }
                    >
                      ↓ Move down
                    </button>
                    <button style={smallButton} onClick={() => setEditing(item.id)}>
                      Edit
                    </button>
                    <button
                      style={{ ...smallButton, color: '#A23B2A' }}
                      onClick={() => setRemoving(item.id)}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </li>
            ),
          )}
        </ol>
      </Collapsible>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button
          data-tour="suggest"
          style={buttonStyle()}
          disabled={loadingSuggestions}
          onClick={() => {
            if (suggestions) {
              setSuggestions(null)
              setOlder(null)
              setSelectedReports([])
            } else loadSuggestions().then(() => scrollTo('agenda-suggestions'))
          }}
        >
          <Bot />
          {suggestions ? 'Hide suggestions' : 'Suggest agenda item'}
        </button>
        <button
          data-tour="add-item"
          style={buttonStyle()}
          onClick={() => {
            setAdding((a) => !a)
            scrollTo('agenda-add-form')
          }}
        >
          + Add an agenda item
        </button>
      </div>

      <Collapsible title="Status and time" extra={<StatusPill label={status} />}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 16, flex: '1 1 300px', lineHeight: 1.5 }}>
              {!published
                ? 'The board sees it once you publish.'
                : pending
                  ? `The board still sees version ${agenda.published_version}. Publish again to share your changes.`
                  : `The board can read version ${agenda.published_version}.`}
            </span>
          </div>
          {!published && agenda.publish && (
            <div
              role={agenda.publish.late ? 'alert' : undefined}
              style={{
                fontSize: 17,
                padding: '12px 16px',
                borderRadius: 10,
                background: agenda.publish.late ? '#F6EBD3' : '#F0F2F5',
                color: agenda.publish.late ? '#8A5A12' : colors.ink,
                fontWeight: agenda.publish.late ? 600 : 400,
              }}
            >
              {agenda.publish.text}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label style={labelStyle}>
              Days before the meeting the board gets the agenda
              <input
                type="number"
                min={1}
                max={90}
                value={leadDays}
                onChange={(e) => setLeadDays(e.target.value)}
                style={{ ...inputStyle, width: 120 }}
              />
            </label>
            <button
              style={smallButton}
              disabled={Number(leadDays) === agenda.lead_days}
              onClick={() =>
                run(() => api.setAgendaLeadDays(meetingId, Number(leadDays)), 'Could not save.')
              }
            >
              Save
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 17, fontWeight: 600 }}>
              Total time: {fmMinutes(total)} of {fmMinutes(length)}
            </span>
            <span style={{ fontSize: 16, fontWeight: 600, color: over ? '#A23B2A' : '#2E6B3A' }}>
              {over
                ? `${fmMinutes(total - length)} over the meeting length`
                : `${fmMinutes(length - total)} to spare`}
            </span>
          </div>
          <div style={{ height: 12, borderRadius: 6, background: '#EEF0F3', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, (total / length) * 100)}%`,
                background: over ? '#A23B2A' : colors.primary,
              }}
            />
          </div>
        </div>
      </Collapsible>

      <Collapsible title="Reports from the executives">
        {written.map((r) => (
          <div
            key={r.id}
            style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
          >
            <span style={{ fontSize: 16, flex: '1 1 260px' }}>
              📄 {r.name} — {r.note}
            </span>
            <a
              href={`${import.meta.env.BASE_URL}chat?report=${r.report_id}`}
              style={{
                ...smallButton,
                display: 'inline-flex',
                alignItems: 'center',
                textDecoration: 'none',
                color: colors.primary,
              }}
            >
              Open
            </a>
          </div>
        ))}
        {!pack ? (
          !written.length && (
            <div style={{ fontSize: 16, color: colors.secondary }}>
              Not yet received. The COO sends the consolidated report when it is ready.
            </div>
          )
        ) : (
          <>
            <div style={{ fontSize: 16, color: colors.secondary }}>
              Sent by {pack.sent_by} on {formatDate(pack.sent_at)}.
              {pack.not_included.length > 0 && ` Not included: ${pack.not_included.join(', ')}.`}
              {pack.note && ` Note: “${pack.note}”`}
            </div>
            {pack.files.map((f) => (
              <div
                key={`f${f.id}`}
                style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <span style={{ fontSize: 16, flex: '1 1 260px' }}>📄 {f.name} (uploaded)</span>
                <button style={smallButton} onClick={() => openFile(f.id)}>
                  Open
                </button>
                {agenda.items.length > 0 && (
                  <>
                    <select
                      aria-label={`Agenda item to attach ${f.name} to`}
                      value={attachTo[-f.id] ?? ''}
                      onChange={(e) => setAttachTo({ ...attachTo, [-f.id]: e.target.value })}
                      style={{ ...inputStyle, maxWidth: 280 }}
                    >
                      <option value="">Attach to item…</option>
                      {agenda.items.map((it, n) => (
                        <option key={it.id} value={it.id}>
                          {n + 1}. {it.title}
                        </option>
                      ))}
                    </select>
                    <button
                      style={smallButton}
                      disabled={!attachTo[-f.id]}
                      onClick={() =>
                        run(
                          () =>
                            api.attachPaper(meetingId, Number(attachTo[-f.id]), { file_id: f.id }),
                          'Could not attach the report.',
                        )
                      }
                    >
                      Attach
                    </button>
                  </>
                )}
              </div>
            ))}
            {pack.documents.map((d) => (
              <div
                key={d.id}
                style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <span style={{ fontSize: 16, flex: '1 1 260px' }}>📄 {d.name}</span>
                <button style={smallButton} onClick={() => onOpen(String(d.id))}>
                  Open
                </button>
                {agenda.items.length > 0 && (
                  <>
                    <select
                      aria-label={`Agenda item to attach ${d.name} to`}
                      value={attachTo[d.id] ?? ''}
                      onChange={(e) => setAttachTo({ ...attachTo, [d.id]: e.target.value })}
                      style={{ ...inputStyle, maxWidth: 280 }}
                    >
                      <option value="">Attach to item…</option>
                      {agenda.items.map((it, n) => (
                        <option key={it.id} value={it.id}>
                          {n + 1}. {it.title}
                        </option>
                      ))}
                    </select>
                    <button
                      style={smallButton}
                      disabled={!attachTo[d.id]}
                      onClick={() =>
                        run(
                          () =>
                            api.attachPaper(meetingId, Number(attachTo[d.id]), {
                              document_id: d.id,
                            }),
                          'Could not attach the report.',
                        )
                      }
                    >
                      Attach
                    </button>
                  </>
                )}
              </div>
            ))}
          </>
        )}
      </Collapsible>

      {/* Published and unchanged: files and the agenda upload stay out of the way until asked. */}
      {filesOpen ? (
        <>
          <Collapsible title="Supporting documents">
            {agenda.items.length === 0 && (
              <div style={{ fontSize: 16, color: '#8A5A12', fontWeight: 600 }}>
                Add an agenda item first (“+ Add an agenda item”), then attach files to it.
              </div>
            )}
            <div style={{ fontSize: 16, color: colors.secondary, lineHeight: 1.5 }}>
              Upload PDF, Word, Excel or PowerPoint files to attach to individual agenda items. Max
              100 MB.
            </div>
            {chairFiles.map((f) => (
              <div
                key={f.id}
                style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <span style={{ fontSize: 16, flex: '1 1 260px' }}>📄 {f.name}</span>
                <button style={smallButton} onClick={() => openFile(f.id)}>
                  Open
                </button>
                {agenda.items.length > 0 && (
                  <>
                    <select
                      aria-label={`Agenda item to attach ${f.name} to`}
                      value={attachToChair[f.id] ?? ''}
                      onChange={(e) =>
                        setAttachToChair({ ...attachToChair, [f.id]: e.target.value })
                      }
                      style={{ ...inputStyle, maxWidth: 280 }}
                    >
                      <option value="">Attach to item…</option>
                      {agenda.items.map((it, n) => (
                        <option key={it.id} value={it.id}>
                          {n + 1}. {it.title}
                        </option>
                      ))}
                    </select>
                    <button
                      style={smallButton}
                      disabled={!attachToChair[f.id]}
                      onClick={() =>
                        run(
                          () =>
                            api.attachPaper(meetingId, Number(attachToChair[f.id]), {
                              file_id: f.id,
                            }),
                          'Could not attach the document.',
                        )
                      }
                    >
                      Attach
                    </button>
                  </>
                )}
                <button
                  style={{ ...smallButton, color: '#A23B2A' }}
                  onClick={() =>
                    run(async () => {
                      await api.deleteAgendaFile(meetingId, f.id)
                      setChairFiles((cur) => cur.filter((x) => x.id !== f.id))
                    }, 'Could not delete the file.')
                  }
                >
                  Delete
                </button>
              </div>
            ))}
            <div>
              <label style={{ cursor: 'pointer' }}>
                <input
                  type="file"
                  accept=".pdf,.docx,.xlsx,.xls,.pptx"
                  style={{ display: 'none' }}
                  disabled={uploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    setUploading(true)
                    setError('')
                    try {
                      const saved = await uploadAgendaFile(meetingId, file)
                      setChairFiles((cur) => [...cur, saved])
                    } catch (ex) {
                      setError(ex instanceof Error ? ex.message : 'Upload failed.')
                    } finally {
                      setUploading(false)
                      e.target.value = ''
                    }
                  }}
                />
                <span
                  style={{
                    ...buttonStyle(),
                    display: 'inline-flex',
                    alignItems: 'center',
                    opacity: uploading ? 0.6 : 1,
                  }}
                >
                  <BusyText busy={uploading} onDark>
                    {uploading ? 'Uploading…' : '+ Upload a supporting document'}
                  </BusyText>
                </span>
              </label>
            </div>
          </Collapsible>
          <AgendaUpload
            meetingId={meetingId}
            existingCount={agenda.items.length}
            onAdded={() => {
              load()
              onChange()
            }}
          />
        </>
      ) : (
        <button
          style={{ ...smallButton, alignSelf: 'flex-start' }}
          onClick={() => setShowFiles(true)}
        >
          Add supporting documents or an agenda file
        </button>
      )}

      <Collapsible
        tour="publish"
        title={published ? 'Publish the changes' : 'Publish the agenda'}
        // Items not published yet (new, or changed since): open, so it is clear to publish here
        // (client request, 21 Dec 2026).
        openWhen={agenda.items.length > 0 && (!published || pending)}
        // Published and nothing changed: greyed out until something is edited (17 Dec 2026).
        style={
          published && !pending
            ? { background: colors.neutral, color: colors.secondary }
            : undefined
        }
      >
        {agenda.items.length === 0 ? (
          <div style={{ fontSize: 16, color: colors.secondary }}>
            Add at least one item before publishing.
          </div>
        ) : published && !pending ? (
          <>
            <div style={{ fontSize: 16, color: colors.secondary }}>
              Version {agenda.published_version} is published and nothing has changed since. Edit
              the agenda to publish again.
            </div>
            <button
              disabled
              style={{
                ...buttonStyle(),
                width: 'fit-content',
                background: colors.border, // grey; text keeps 4.5:1 contrast
                borderColor: colors.border,
                color: colors.secondary,
                cursor: 'not-allowed',
              }}
            >
              Published
            </button>
          </>
        ) : (
          <>
            <div style={{ fontSize: 16, color: colors.secondary, lineHeight: 1.5 }}>
              Everyone on the board can read it on the meeting page and on Home straight away.
              Emails are not sent yet. {published && 'The earlier version stays available to read.'}
            </div>
            <ConfirmCheckbox
              checked={confirmed}
              onToggle={() => setConfirmed((c) => !c)}
              label={
                published
                  ? `I confirm these changes are ready to send to the board as version ${nextVersion}.`
                  : 'I confirm this agenda is ready to send to the board.'
              }
            />
            <button
              disabled={!confirmed}
              style={{ ...buttonStyle(), width: 'fit-content', opacity: confirmed ? 1 : 0.45 }}
              onClick={() =>
                run(() => api.publishScheduledAgenda(meetingId), 'Could not publish the agenda.')
              }
            >
              {published ? `Publish version ${nextVersion}` : 'Publish agenda'}
            </button>
          </>
        )}
      </Collapsible>

      <Versions meetingId={meetingId} agenda={agenda} onOpen={onOpen} />
    </section>
  )
}
