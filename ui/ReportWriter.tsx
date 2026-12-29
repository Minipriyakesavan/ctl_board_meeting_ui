// "Generate a report" in Ask the assistant: upload supporting files, let the assistant draft from them,
// edit and save the draft, then review it and send it to one or more board members.
// The draft is saved before every send, so a failed send loses nothing and "Send" can be retried.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import {
  api,
  assistantReportFileUrl,
  type AssistantReport,
  type AssistantReportEdit,
  type AssistantReportList,
  type MeetingPageReport,
} from '../api'
import { renderReport } from './markdown'
import { RecipientPicker } from './RecipientPicker'
import { ConsolidatedDate, ReportFile, consolidatedName } from './ChatReportCard'
import { buttonStyle, cardStyle, colors, pill } from './theme'
import { BusyText, Loading } from './Loading'
import { AddToReport } from './AddToReport'
import { openFile } from './FilePreview'
import { Robot } from './Bot'
import { Collapsible } from './Collapsible'

const field = {
  minHeight: 50,
  padding: '0 14px',
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 10,
  fontSize: 17,
  fontFamily: 'inherit',
  background: '#fff',
} as const
const label = {
  fontSize: 16,
  fontWeight: 600,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
} as const
const tone = { draft: pill.blue, submitted: pill.amber, read: pill.green }
const amber = {
  fontSize: 16,
  lineHeight: 1.5,
  background: '#F6EBD3',
  color: '#8A5A12',
  borderRadius: 10,
  padding: '12px 16px',
} as const
const red = { ...amber, background: '#F7E4DF', color: '#A23B2A' }

function Status({ r }: { r: { status: keyof typeof tone; status_label: string } }) {
  const t = tone[r.status]
  return (
    <span
      style={{
        fontSize: 14,
        fontWeight: 600,
        padding: '4px 12px',
        borderRadius: 14,
        color: t.fg,
        background: t.bg,
        whiteSpace: 'nowrap',
      }}
    >
      {r.status_label}
    </span>
  )
}

// The address becomes ?report=<id>: a reload or Back reopens this draft, not a new one.
const showDraftInAddress = (id: number) =>
  window.history.replaceState(
    window.history.state,
    '',
    `${import.meta.env.BASE_URL}chat?report=${id}`,
  )

export function ReportWriter({
  openId,
  meetingId = null,
}: {
  openId?: number
  meetingId?: string | null // a new report starts for this meeting
}) {
  const [list, setList] = useState<AssistantReportList | null>(null)
  const [error, setError] = useState('')
  const [current, setCurrent] = useState<number | null>(openId ?? null)
  const [newTitle, setNewTitle] = useState('')

  const load = useCallback(() => {
    api
      .assistantReports()
      .then(setList)
      .catch(() => setError('Your reports could not be loaded. Reload the page to try again.'))
  }, [])
  useEffect(load, [load])
  // Started from the invitation pop-up: named like "Add to supporting files" names its draft.
  const meetingTitle = list?.meetings.find((m) => m.id === meetingId)?.title
  useEffect(() => {
    if (meetingTitle) setNewTitle((t) => t || `Report for the ${meetingTitle}`)
  }, [meetingTitle])

  // From "Write it with the assistant" (?new=report&meeting=…): a draft already started for that
  // meeting opens again, so the link opened twice never starts a second one (23 Dec 2026).
  const reused = useRef(false)
  useEffect(() => {
    if (!meetingId || !list || reused.current) return
    reused.current = true
    const draft = list.mine.find((r) => r.status === 'draft' && r.meeting_id === meetingId)
    if (draft) {
      setCurrent(draft.id)
      showDraftInAddress(draft.id)
    }
  }, [list, meetingId])

  async function start() {
    if (!newTitle.trim()) return setError('Give the report a title first.')
    try {
      const r = await api.newAssistantReport(newTitle.trim(), meetingId)
      setNewTitle('')
      setError('')
      setCurrent(r.id)
      if (meetingId) showDraftInAddress(r.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The report could not be started.')
    }
  }

  if (current !== null)
    return (
      <ReportEditor
        id={current}
        list={list}
        onBack={() => {
          setCurrent(null)
          load()
        }}
      />
    )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 20, fontWeight: 600 }}>Start a new report</div>
        {meetingId && (
          <div style={{ fontSize: 16, fontWeight: 600 }}>
            This report is for the {meetingTitle ?? 'meeting you just answered'}. Check the title
            and press Start report.
          </div>
        )}
        <div style={{ fontSize: 16, color: colors.secondary }}>
          Upload your supporting files, and the assistant writes a first draft from them. You check
          and edit it, then send it to the person who needs it.
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            aria-label="Report title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && start()}
            placeholder="Title, e.g. Q4 2026 finance update"
            style={{ ...field, flex: '1 1 300px' }}
          />
          <button onClick={start} style={buttonStyle(true)}>
            Start report
          </button>
        </div>
      </div>
      {error && (
        <div role="alert" style={red}>
          {error}
        </div>
      )}
      {list && (
        <>
          {list.can_send_consolidated && <NextStepToMeeting meetings={reviewMeetings(list)} />}
          <ReportList
            heading="Your reports"
            empty="You have not written a report here yet."
            rows={list.mine.map((r) => ({
              ...r,
              who: r.recipient ? `To ${r.recipient_name}` : 'Not addressed yet',
            }))}
            addable
            open={setCurrent}
          />
          {(list.to_me.length > 0 || !!list.from_meeting_page?.length) && (
            <SentToMe list={list} open={setCurrent} />
          )}
        </>
      )}
    </div>
  )
}

type Row = AssistantReportList['mine'][number] & { who: string }

// The meetings the executives sent this person reports for (not consolidated packs).
// The report's meeting; a report sent without one goes to the next upcoming meeting (client, 22 Dec 2026).
function meetingOf(
  r: { meeting_id: string | null; meeting_title?: string | null },
  list: AssistantReportList | null,
): { id: string; title: string } | null {
  if (r.meeting_id) return { id: r.meeting_id, title: r.meeting_title ?? '' }
  const next = [...(list?.meetings ?? [])].sort((a, b) => a.date.localeCompare(b.date))[0]
  return next ? { id: next.id, title: next.title } : null
}

function reviewMeetings(list: AssistantReportList): { id: string; title: string }[] {
  const seen = new Map<string, string>()
  for (const r of list.to_me) {
    if (r.kind === 'consolidated') continue
    const m = meetingOf(r, list)
    if (m) seen.set(m.id, m.title)
  }
  for (const r of list.from_meeting_page ?? [])
    if (r.kind === 'report') seen.set(r.meeting_id, r.meeting_title)
  return [...seen].map(([id, title]) => ({ id, title: title || 'meeting' }))
}

// The COO's next step after reading the executives' reports: accept them into the pack and write
// the consolidated report, on the meeting page with "Executive reports" open (client request,
// 22 Dec 2026). A plain link (no router needed), like "Open it in Generate a report".
function NextStepToMeeting({ meetings }: { meetings: { id: string; title: string }[] }) {
  if (!meetings.length) return null
  return (
    <section
      aria-label="Next step"
      style={{
        ...cardStyle,
        border: `1px solid ${colors.primary}`,
        background: colors.primaryTint,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 600 }}>Next step: accept the reports</div>
      <div style={{ fontSize: 16, lineHeight: 1.5 }}>
        When you have read the executives’ reports, go to the meeting page. There you accept each
        one into the pack (or return it with a reason), add them to your supporting files, and write
        the consolidated report for the chair.
      </div>
      {meetings.map((m) => (
        <a
          key={m.id}
          href={`${import.meta.env.BASE_URL}real-meetings/${encodeURIComponent(m.id)}#report`}
          style={{
            ...buttonStyle(true),
            alignSelf: 'flex-start',
            display: 'inline-flex',
            alignItems: 'center',
            textDecoration: 'none',
          }}
        >
          Accept the reports on the meeting page: {m.title} →
        </a>
      ))}
    </section>
  )
}

function ReportList(props: {
  heading: string
  empty: string
  rows: Row[]
  open: (id: number) => void
  addable?: boolean // "Add to supporting files" next to Open on sent reports (not drafts)
}) {
  return (
    <section aria-label={props.heading}>
      <Collapsible title={props.heading} style={{ display: 'block' }}>
        {props.rows.length === 0 && (
          <div style={{ fontSize: 16, color: colors.secondary }}>{props.empty}</div>
        )}
        {props.rows.map((r) => (
          <ReportRow key={r.id} r={r} open={props.open} addable={props.addable} />
        ))}
      </Collapsible>
    </section>
  )
}

function ReportEditor(props: { id: number; list: AssistantReportList | null; onBack: () => void }) {
  const [r, setR] = useState<AssistantReport | null>(null)
  const [edit, setEdit] = useState<AssistantReportEdit | null>(null)
  const [dirty, setDirty] = useState(false)
  const [instructions, setInstructions] = useState('')
  const [notes, setNotes] = useState<string[]>([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [chosen, setKind] = useState<'general' | 'consolidated' | null>(null)
  // Only the COO writes the consolidated report (17 Dec 2026): everyone else sends a general
  // report, with no choice to make.
  const canConsolidate = props.list?.can_send_consolidated ?? false
  const kind = canConsolidate ? chosen : 'general'
  const [reportDate, setReportDate] = useState('')
  const [editingBody, setEditingBody] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [uploading, setUploading] = useState('')
  const picker = useRef<HTMLInputElement>(null)

  const take = (x: AssistantReport, keepText = false) => {
    setR(x)
    setEdit((e) =>
      keepText && e
        ? e
        : {
            title: x.title,
            body: x.body,
            meeting_id: x.meeting_id,
            recipients: x.recipients ?? (x.recipient ? [x.recipient] : []),
          },
    )
  }

  useEffect(() => {
    api
      .assistantReport(props.id)
      .then(async (x) => {
        take(x)
        // The recipient opening a sent report: the writer then sees "Read".
        // The server only counts it when the person opening it is the recipient.
        if (!x.can_edit && x.status === 'submitted') {
          const read = await api.readAssistantReport(props.id).catch(() => null)
          if (read) take(read)
        }
      })
      .catch(() =>
        setError(
          'This report cannot be opened. It may have been deleted, or it is not shared with you.',
        ),
      )
  }, [props.id])

  async function run(what: string, fn: () => Promise<AssistantReport>, keepText = false) {
    setBusy(what)
    setError('')
    setInfo('')
    try {
      const x = await fn()
      take(x, keepText)
      return x
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
      return null
    } finally {
      setBusy('')
    }
  }

  const change = (patch: Partial<AssistantReportEdit>) => {
    setEdit((e) => (e ? { ...e, ...patch } : e))
    setDirty(true)
  }

  async function save() {
    if (!edit) return null
    const x = await run('save', () => api.saveAssistantReport(props.id, edit))
    if (x) {
      setDirty(false)
      setInfo('Draft saved. Only you can see it until you send it.')
    }
    return x
  }

  if (!r || !edit)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <button onClick={props.onBack} style={{ ...buttonStyle(true), alignSelf: 'flex-start' }}>
          ← All reports
        </button>
        {error ? (
          <div role="alert" style={red}>
            {error}
          </div>
        ) : (
          <Loading />
        )}
      </div>
    )

  const recipients = props.list?.recipients ?? []
  const unchecked = (edit.body.match(/\[To confirm/gi) ?? []).length
  const meetingDate = props.list?.meetings.find((m) => m.id === edit.meeting_id)?.date ?? ''
  const consolidatedTitle = reportDate ? consolidatedName(reportDate) : ''
  const needsDate = kind === 'consolidated' && !reportDate
  const toName =
    recipients
      .filter((p) => edit.recipients.includes(p.id))
      .map((p) => p.name)
      .join(', ') || r.recipient_name
  const header = (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <button
        onClick={() => {
          if (
            dirty &&
            !window.confirm('You have changes that are not saved. Leave without saving?')
          )
            return
          props.onBack()
        }}
        style={buttonStyle(true)}
      >
        ← All reports
      </button>
      <Status r={r} />
      {r.recipient && !r.can_edit && (
        <span style={{ fontSize: 16, color: colors.secondary }}>
          {r.author_name} → {r.recipient_name}
          {r.submitted && ` · sent ${r.submitted}`}
          {r.read && ` · read ${r.read}`}
        </span>
      )}
    </div>
  )
  const files = (
    <ul style={{ margin: 0, paddingLeft: 20, fontSize: 16, lineHeight: 1.8 }}>
      {r.files.map((f) => (
        <li key={f.id}>
          <a href={assistantReportFileUrl(r.id, f.id)} download={f.name}>
            {f.name}
          </a>{' '}
          <span style={{ color: colors.secondary }}>
            ({Math.max(1, Math.round(f.size / 1024))} KB)
          </span>
          {r.can_edit && !reviewing && (
            <button
              onClick={() => run('file', () => api.removeAssistantReportFile(r.id, f.id), true)}
              aria-label={`Remove ${f.name}`}
              style={{
                marginLeft: 10,
                border: 'none',
                background: 'none',
                color: '#A23B2A',
                fontSize: 15,
                cursor: 'pointer',
                textDecoration: 'underline',
                minHeight: 50,
              }}
            >
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  )
  const messages = (
    <>
      {error && (
        <div role="alert" style={red}>
          {error}
        </div>
      )}
      {info && (
        <div role="status" style={{ ...amber, background: '#E2F0E4', color: '#2E6B3A' }}>
          {info}
        </div>
      )}
    </>
  )

  // The COO reading an executive's report for a meeting: where to accept it next.
  const joeMeeting =
    canConsolidate && r.kind !== 'consolidated' && props.list?.to_me.some((x) => x.id === r.id)
      ? meetingOf(r, props.list)
      : null
  const forJoe = joeMeeting ? [{ id: joeMeeting.id, title: joeMeeting.title || 'meeting' }] : []

  // Sent (or someone else's): read only.
  if (!r.can_edit)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {header}
        <NextStepToMeeting meetings={forJoe} />
        {/* As a file, not the whole text on the page: open the PDF or download it. */}
        <ReportFile r={r} />
        {r.files.length > 0 && (
          <div style={cardStyle}>
            <div style={{ fontSize: 17, fontWeight: 600 }}>Supporting files</div>
            {files}
          </div>
        )}
        {messages}
      </div>
    )

  if (reviewing)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {header}
        <div style={{ fontSize: 20, fontWeight: 600 }}>Check the report before you send it</div>
        <div
          style={{ ...cardStyle, fontSize: 17, display: 'flex', flexDirection: 'column', gap: 4 }}
        >
          <div>
            <b>To:</b> {toName || 'No one chosen yet'}
          </div>
          {edit.meeting_id && (
            <div>
              <b>For:</b>{' '}
              {props.list?.meetings.find((m) => m.id === edit.meeting_id)?.title ?? r.meeting_title}
            </div>
          )}
          <div>
            <b>Files:</b> {r.files.length ? r.files.map((f) => f.name).join(', ') : 'none'}
          </div>
        </div>
        <article style={{ ...cardStyle, fontSize: 17, lineHeight: 1.6 }}>
          {/* the text's own "# " title, when it has one, is the heading */}
          {!edit.body.startsWith('# ') && (
            <h2 style={{ fontSize: 22, margin: '0 0 8px' }}>{edit.title}</h2>
          )}
          {renderReport(edit.body)}
        </article>
        {unchecked > 0 && (
          <div role="status" style={amber}>
            This report still has {unchecked} item{unchecked === 1 ? '' : 's'} marked [To confirm].
            Check {unchecked === 1 ? 'it' : 'them'} before you send, or go back to editing.
          </div>
        )}
        {canConsolidate && (
          <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Send as</div>
            {(['general', 'consolidated'] as const).map((k) => (
              <label
                key={k}
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  fontSize: 16,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="report-kind"
                  checked={kind === k}
                  onChange={() => {
                    setKind(k)
                    if (k === 'consolidated' && !reportDate) setReportDate(meetingDate)
                    setConfirmed(false)
                  }}
                  style={{ width: 26, height: 26, flexShrink: 0 }}
                />
                {k === 'general' ? 'General report' : 'Consolidated report'}
              </label>
            ))}
            {kind === 'consolidated' && (
              <ConsolidatedDate
                value={reportDate}
                onChange={(d) => {
                  setReportDate(d)
                  setConfirmed(false)
                }}
              />
            )}
          </div>
        )}
        {kind && edit.meeting_id && (
          <p style={{ fontSize: 16, margin: 0, color: colors.secondary }}>
            Because it is for the{' '}
            {props.list?.meetings.find((m) => m.id === edit.meeting_id)?.title ?? 'meeting'}, the
            whole board will also see it in that meeting’s Documents folder.
          </p>
        )}
        {kind && !needsDate && (
          <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 17 }}>
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              style={{ width: 26, height: 26, flexShrink: 0 }}
            />
            I have read this report, the wording is mine to send, and I want to send it to{' '}
            {toName || 'the person I chose'}
            {kind === 'consolidated' ? ` as “${consolidatedTitle}”` : ''}.
          </label>
        )}
        {messages}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={() => {
              setReviewing(false)
              setConfirmed(false)
              setKind(null)
              setError('')
            }}
            style={buttonStyle(false)}
          >
            Back to editing
          </button>
          <button
            disabled={!kind || needsDate || !confirmed || !!busy}
            onClick={async () => {
              const x = await run('send', () =>
                api.submitAssistantReport(
                  r.id,
                  edit,
                  kind ?? undefined,
                  kind === 'consolidated' ? reportDate : undefined,
                ),
              )
              if (x) {
                setDirty(false)
                setReviewing(false)
                setKind(null)
                setInfo(
                  `Sent to ${x.recipient_name}. ${x.email ?? ''} You will see “Read” here once they open it.`,
                )
              }
            }}
            style={{
              ...buttonStyle(true),
              opacity: !kind || needsDate || !confirmed || busy ? 0.6 : 1,
            }}
          >
            <BusyText busy={busy === 'send'} onDark>
              {busy === 'send' ? 'Sending…' : error ? 'Try sending again' : 'Send report'}
            </BusyText>
          </button>
        </div>
      </div>
    )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {header}
      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={label}>
          Title
          <input
            value={edit.title}
            onChange={(e) => change({ title: e.target.value })}
            style={field}
          />
        </label>
        <label style={label}>
          For a meeting (optional)
          <select
            value={edit.meeting_id ?? ''}
            onChange={(e) => change({ meeting_id: e.target.value || null })}
            style={field}
          >
            <option value="">Not for a particular meeting</option>
            {props.list?.meetings.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} ({m.date})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 18, fontWeight: 600 }}>1. Supporting files</div>
        <div style={{ fontSize: 16, color: colors.secondary }}>
          PDF, Word, Excel or PowerPoint, up to 10 files. They go with the report, and the assistant
          reads them to write the draft. They are not added to the board documents.
        </div>
        {r.files.length > 0 && files}
        {/* A clear button, not the browser's grey "Choose Files" control (23 Dec 2026). */}
        <div>
          <input
            ref={picker}
            aria-label="Add files"
            type="file"
            multiple
            accept=".pdf,.docx,.xlsx,.xls,.pptx"
            disabled={!!busy || !!uploading}
            onChange={async (e) => {
              const chosen = [...(e.target.files ?? [])]
              e.target.value = ''
              for (const [i, f] of chosen.entries()) {
                setUploading(`Uploading ${i + 1} of ${chosen.length}: ${f.name}…`)
                if (!(await run('file', () => api.addAssistantReportFile(r.id, f), true))) break
              }
              setUploading('')
            }}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            disabled={!!busy || !!uploading}
            onClick={() => picker.current?.click()}
            style={{ ...buttonStyle(false), opacity: busy || uploading ? 0.5 : 1 }}
          >
            Add files
          </button>
        </div>
        {uploading && <Loading text={uploading} />}
      </div>

      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 18, fontWeight: 600 }}>
          <Robot />
          2. Draft with the assistant
        </div>
        <label style={label}>
          What should the report cover? (optional)
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={3}
            placeholder="e.g. Summarise Q4 cash and the capital plan for the board, in one page."
            style={{ ...field, padding: 12, lineHeight: 1.5 }}
          />
        </label>
        <button
          disabled={!!busy}
          onClick={async () => {
            if (
              edit.body.trim() &&
              !window.confirm('The assistant’s draft will replace the report text below. Go on?')
            )
              return
            if (dirty && !(await save())) return // keep the title and recipient just typed
            const x = await run('draft', () => api.draftAssistantReport(r.id, instructions))
            if (x) {
              setNotes(x.notes ?? [])
              setDirty(false)
              setEditingBody(false)
              setInfo(
                'The assistant wrote a draft below. Read it and correct anything before you send it.',
              )
            }
          }}
          style={{ ...buttonStyle(false), alignSelf: 'flex-start' }}
        >
          <BusyText busy={busy === 'draft'}>
            {busy === 'draft'
              ? 'Writing the draft… this can take a minute or two'
              : edit.body.trim()
                ? 'Draft again from the files'
                : 'Draft from the files'}
          </BusyText>
        </button>
        {notes.length > 0 && (
          <div role="status" style={amber}>
            {notes.map((n) => (
              <div key={n}>{n}</div>
            ))}
          </div>
        )}
      </div>

      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ fontSize: 18, fontWeight: 600 }}>3. The report</div>
          {edit.body.trim() && (
            <button onClick={() => setEditingBody(!editingBody)} style={buttonStyle(false)}>
              {editingBody ? 'Preview' : 'Edit text'}
            </button>
          )}
        </div>
        {edit.body.trim() && !editingBody ? (
          <article
            style={{
              fontSize: 17,
              lineHeight: 1.6,
              border: `1px solid ${colors.border}`,
              borderRadius: 10,
              padding: '14px 16px',
              background: '#fff',
            }}
          >
            {!edit.body.startsWith('# ') && (
              <h2 style={{ fontSize: 22, margin: '0 0 8px' }}>{edit.title}</h2>
            )}
            {renderReport(edit.body)}
          </article>
        ) : (
          <label style={label}>
            Report text (you can edit everything)
            <textarea
              value={edit.body}
              onChange={(e) => {
                change({ body: e.target.value })
                setEditingBody(true) // keep the text box open while typing
              }}
              rows={16}
              placeholder="Write the report here, or ask the assistant for a draft above."
              style={{
                ...field,
                padding: 12,
                lineHeight: 1.6,
                fontFamily: '"Source Serif 4", serif',
              }}
            />
          </label>
        )}
        {(editingBody || !edit.body.trim()) && (
          <div style={{ fontSize: 15, color: colors.secondary }}>
            “# ” starts the title, “## ” a heading and “- ” a list item. Anything marked [To
            confirm] needs your check.
          </div>
        )}
        <RecipientPicker
          label="Send to"
          people={recipients}
          value={edit.recipients}
          onChange={(ids) => change({ recipients: ids })}
        />
      </div>

      {messages}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button disabled={!!busy} onClick={save} style={buttonStyle(false)}>
          {busy === 'save' ? 'Saving…' : 'Save draft'}
        </button>
        <button
          disabled={!!busy}
          onClick={async () => {
            if (!edit.recipients.length) return setError('Choose who the report goes to.')
            if (!edit.body.trim())
              return setError('The report is empty. Write it, or ask the assistant for a draft.')
            if (await save()) {
              setInfo('')
              setReviewing(true)
            }
          }}
          style={buttonStyle(true)}
        >
          Review and send
        </button>
        {dirty && (
          <span style={{ fontSize: 15, color: colors.secondary }}>Changes not saved yet</span>
        )}
        <span style={{ flex: 1 }} />
        {deleting ? (
          <>
            <span style={{ fontSize: 16 }}>Delete this draft and its files?</span>
            <button
              onClick={async () => {
                try {
                  await api.deleteAssistantReport(r.id)
                  props.onBack()
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'The draft could not be deleted.')
                }
              }}
              style={{ ...buttonStyle(false), color: '#A23B2A', borderColor: '#E3A99B' }}
            >
              Yes, delete
            </button>
            <button onClick={() => setDeleting(false)} style={buttonStyle(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button onClick={() => setDeleting(true)} style={buttonStyle(false)}>
            Delete draft
          </button>
        )}
      </div>
    </div>
  )
}

function ReportRow({
  r,
  open,
  addable,
}: {
  r: Row
  open: (id: number) => void
  addable?: boolean
}) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        flexWrap: 'wrap',
        padding: '10px 0',
        borderTop: '1px solid #EEF0F3',
      }}
    >
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 600, wordBreak: 'break-word' }}>{r.title}</div>
        <div style={{ fontSize: 15, color: colors.secondary }}>
          {r.kind && (r.kind === 'consolidated' ? 'Consolidated report · ' : 'General report · ')}
          {r.who}
          {r.meeting_title && ` · for the ${r.meeting_title}`}
          {r.submitted && ` · sent ${r.submitted}`}
        </div>
      </div>
      <Status r={r} />
      <button onClick={() => open(r.id)} aria-label={`Open ${r.title}`} style={buttonStyle(false)}>
        Open
      </button>
      {addable && r.status !== 'draft' && (
        <AddToReport
          meetingId={r.meeting_id}
          source={{ report_id: r.id }}
          name={r.title}
          style={buttonStyle(false)}
        />
      )}
    </div>
  )
}

// Everything sent to this person, newest first: reports written here (Generate report) and the
// ones sent from a meeting page, in one history (client request, 16 Dec 2026).
function SentToMe({ list, open }: { list: AssistantReportList; open: (id: number) => void }) {
  const items = [
    ...list.to_me.map((r) => ({
      at: r.sent_at ?? '',
      key: `r${r.id}`,
      node: <ReportRow r={{ ...r, who: `From ${r.author_name}` }} open={open} addable />,
    })),
    ...(list.from_meeting_page ?? []).map((r, n) => ({
      at: r.sent_at ?? '',
      key: `m${r.meeting_id}-${r.kind}-${r.sender}-${n}`,
      node: <MeetingPageRow r={r} />,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <section aria-label="Sent to you">
      <Collapsible title="Sent to you" style={{ display: 'block' }}>
        {items.map((i) => (
          <Fragment key={i.key}>{i.node}</Fragment>
        ))}
      </Collapsible>
    </section>
  )
}

function MeetingPageRow({ r }: { r: MeetingPageReport }) {
  const [read, setRead] = useState(r.read) // opening the file marks it read on the server
  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        flexWrap: 'wrap',
        padding: '10px 0',
        borderTop: '1px solid #EEF0F3',
      }}
    >
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>
          {r.kind === 'pack' ? 'Consolidated report' : 'Executive report'}
        </div>
        <div style={{ fontSize: 15, color: colors.secondary }}>
          From {r.sender_name} · for the {r.meeting_title}
          {r.sent && ` · sent ${r.sent}`}
        </div>
      </div>
      <Status
        r={
          read
            ? { status: 'read', status_label: 'Read' }
            : { status: 'submitted', status_label: 'Sent — not yet read' }
        }
      />
      {r.file_id != null && (
        <button
          onClick={() => {
            openFile(r.file_id!)
            setRead(true)
          }}
          aria-label={`Open the report from ${r.sender_name}`}
          style={buttonStyle(false)}
        >
          Open
        </button>
      )}
      {r.file_id != null && (
        <AddToReport
          meetingId={r.meeting_id}
          source={{ file_id: r.file_id }}
          name={`the report from ${r.sender_name}`}
          style={buttonStyle(false)}
        />
      )}
    </div>
  )
}
