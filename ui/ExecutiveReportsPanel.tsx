// CR-01: executive reports on a scheduled meeting's page (docs/spec/10-reports.md).
// CEO/CFO/CIO/CGO: "My report". COO: review each report and send the pack to the chair.
// Everyone else: nothing (the API answers 404). The chair attaches the pack in the agenda editor.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  api,
  uploadConsolidatedFile,
  uploadReportFile,
  type AssistantReportSummary,
  type ReportFileView,
  type AllReports,
  type MyReport,
  type ReportDoc,
  type ReportView,
} from '../api'
import { ConfirmCheckbox } from '../pages/MeetingDetailPage'
import { StatusPill } from './StatusPill'
import { buttonStyle, colors } from './theme'
import { openFile } from './FilePreview'
import { AddToReport } from './AddToReport'
import { RecipientPicker } from './RecipientPicker'
import { reveal } from './reveal'
import { BusyText } from './Loading'
import { Collapsible } from './Collapsible'

type Person = { id: string; name: string }

const STATUS_LABEL: Record<ReportView['status'], string> = {
  requested: 'Not yet submitted',
  submitted: 'Submitted',
  returned: 'Returned',
  accepted: 'Accepted',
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
const fieldStyle: CSSProperties = {
  minHeight: 50,
  padding: '0 12px',
  fontSize: 16,
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 10,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
  maxWidth: '100%',
}

function Files({
  docs,
  uploads = [],
  onOpen,
  collectFor,
}: {
  docs: ReportDoc[]
  uploads?: ReportFileView[]
  onOpen: (id: string) => void
  collectFor?: string // a meeting id: each file also offers "Add to supporting files"
}) {
  if (!docs.length && !uploads.length)
    return <span style={{ color: colors.secondary }}>No files</span>
  const rows = [
    ...uploads.map((f) => ({
      key: `f${f.id}`,
      name: f.name,
      open: () => openFile(f.id),
      source: { file_id: f.id },
    })),
    ...docs.map((d) => ({
      key: `d${d.id}`,
      name: d.name,
      open: () => onOpen(String(d.id)),
      source: { document_id: d.id },
    })),
  ]
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows.map((r) => (
        <span
          key={r.key}
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
        >
          <button
            onClick={r.open}
            style={{ ...smallButton, color: colors.primary, textAlign: 'left' }}
          >
            Open: {r.name}
          </button>
          {collectFor && (
            <AddToReport
              meetingId={collectFor}
              source={r.source}
              name={r.name}
              style={smallButton}
            />
          )}
        </span>
      ))}
    </span>
  )
}

// A report written in Ask the assistant and already sent for this meeting, so nobody uploads it again.
function SentFromAssistant({ reports }: { reports: AssistantReportSummary[] }) {
  if (!reports.length) return null
  return (
    <>
      {reports.map((r) => (
        <div
          key={r.id}
          role="status"
          style={{
            border: '1px solid #CFE3D3',
            background: '#E2F0E4',
            color: '#2E6B3A',
            borderRadius: 12,
            padding: '14px 18px',
            fontSize: 17,
            lineHeight: 1.5,
          }}
        >
          ✓ You already sent “{r.title}” for this meeting to {r.recipient_name}
          {r.submitted && ` on ${r.submitted}`}, from Ask the assistant.
          {r.kind === 'consolidated' && ' There is nothing more to upload here for this meeting.'}
        </div>
      ))}
    </>
  )
}

function MyReportCard({
  meetingId,
  report,
  sent,
  aiLink,
  people,
  onDone,
  onOpen,
}: {
  meetingId: string
  report: MyReport
  sent: AssistantReportSummary[]
  aiLink: string // Generate a report for this meeting (a draft already started opens again)
  people: Person[]
  onDone: () => void
  onOpen: (id: string) => void
}) {
  const navigate = useNavigate()
  const chosen: ReportDoc[] = report.documents
  const [uploads, setUploads] = useState<ReportFileView[]>(report.files)
  const [uploading, setUploading] = useState(false)

  async function upload(file: File | undefined) {
    if (!file) return
    setError('')
    setUploading(true)
    try {
      const saved = await uploadReportFile(meetingId, file)
      setUploads((u) => [...u, saved])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not upload the file.')
    } finally {
      setUploading(false)
    }
  }
  const [summary, setSummary] = useState(report.summary ?? '')
  const [to, setTo] = useState<string[]>(['coo']) // "Send to": anyone may be chosen
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(
    report.status === 'requested' || report.status === 'returned',
  )
  // Sent the consolidated report from Ask the assistant: nothing more to upload here.
  const doneElsewhere = sent.some((r) => r.kind === 'consolidated')

  async function submit() {
    setError('')
    try {
      await api.submitMyReport(
        meetingId,
        chosen.map((d) => d.id),
        summary,
        uploads.map((f) => f.id),
        to,
      )
      setEditing(false)
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit your report.')
    }
  }

  return (
    <Collapsible
      title="My report for this meeting"
      extra={<StatusPill label={STATUS_LABEL[report.status]} />}
    >
      <p style={{ fontSize: 17, margin: 0, lineHeight: 1.5 }}>
        {report.sent_to_chair
          ? 'The COO has sent the reports to the chair, so reports can no longer be changed.'
          : report.status === 'accepted'
            ? 'The COO has accepted your report into the pack for the chair.'
            : report.status === 'submitted'
              ? 'Your report is with the COO. You can replace it until it is accepted.'
              : `Due on ${report.due}. Choose who it goes to — the COO, who puts the pack together for the chair, is ticked. Once you submit it, the whole board can see it in this meeting’s Documents folder.`}
      </p>
      {report.status === 'returned' && report.return_reason && (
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
          <strong>Returned:</strong> “{report.return_reason}” Make the changes, then submit again.
        </div>
      )}
      {!editing && (
        <>
          <div style={{ fontSize: 16 }}>
            <Files docs={report.documents} uploads={report.files} onOpen={onOpen} />
          </div>
          {report.summary && <p style={{ fontSize: 16, margin: 0 }}>{report.summary}</p>}
          {report.sent_to && report.status !== 'returned' && (
            <div style={{ fontSize: 16 }}>Sent to {report.sent_to}.</div>
          )}
          {report.can_submit && !doneElsewhere && (
            <button
              style={{ ...smallButton, alignSelf: 'flex-start' }}
              onClick={() => setEditing(true)}
            >
              Replace my report
            </button>
          )}
        </>
      )}
      {editing && report.can_submit && !doneElsewhere && (
        <>
          {/* Two ways to write it: the assistant, or a file of their own below. Notifications
              land on this page, so the assistant has to be offered here too (client request,
              22 Dec 2026). */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              padding: '14px 16px',
              borderRadius: 12,
              border: `1px solid ${colors.primary}`,
              background: colors.primaryTint,
            }}
          >
            <div style={{ fontSize: 17, lineHeight: 1.5 }}>
              <strong>Write it with the assistant:</strong> upload your supporting files, and the
              assistant writes a first draft for you to check, edit and send.
            </div>
            <button
              style={{ ...buttonStyle(true), alignSelf: 'flex-start' }}
              onClick={() => navigate(aiLink)}
            >
              Write my report with the assistant →
            </button>
          </div>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Or upload your own file</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label htmlFor="report-upload" style={{ fontSize: 16 }}>
              Upload from your computer (PDF, Word, Excel or PowerPoint, up to 100 MB)
            </label>
            <FileButton
              id="report-upload"
              label={uploads.length ? 'Upload another file' : 'Choose a file to upload'}
              disabled={uploading || chosen.length + uploads.length >= 5}
              busy={uploading}
              onFile={(f) => void upload(f)}
            />
            {uploads.map((f) => (
              <div
                key={f.id}
                style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <span style={{ fontSize: 16 }}>📄 {f.name} (uploaded)</span>
                <button
                  style={smallButton}
                  onClick={async () => {
                    try {
                      await api.deleteReportFile(meetingId, f.id)
                      setUploads((u) => u.filter((x) => x.id !== f.id))
                    } catch (e) {
                      setError(e instanceof Error ? e.message : 'Could not remove the file.')
                    }
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 16 }}>
            Short summary (optional, up to 500 characters)
            <textarea
              value={summary}
              maxLength={500}
              rows={3}
              onChange={(e) => setSummary(e.target.value)}
              style={{ ...fieldStyle, padding: 12, resize: 'vertical' }}
            />
          </label>
          <RecipientPicker label="Send to" people={people} value={to} onChange={setTo} />
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed((c) => !c)}
            label="I confirm this report is ready to send."
          />
          <button
            disabled={!confirmed || chosen.length + uploads.length === 0 || to.length === 0}
            onClick={submit}
            style={{
              ...buttonStyle(),
              width: 'fit-content',
              opacity: confirmed && chosen.length + uploads.length && to.length ? 1 : 0.45,
            }}
          >
            Submit my report
          </button>
        </>
      )}
      <SentFromAssistant reports={sent} />
      {error && (
        <div role="alert" style={{ color: '#A23B2A', fontSize: 16 }}>
          {error}
        </div>
      )}
    </Collapsible>
  )
}

// Reports written in Generate report and sent to me for this meeting, by who wrote them.
function FromGenerateReport({ reports }: { reports: AssistantReportSummary[] }) {
  if (!reports.length) return null
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {reports.map((r) => (
        <span
          key={r.id}
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
        >
          <span style={{ fontSize: 16, flex: '1 1 260px' }}>
            {r.author_name} sent “{r.title}” from Generate report
            {r.submitted && ` on ${r.submitted}`}.
          </span>
          <a
            href={`${import.meta.env.BASE_URL}chat?report=${r.id}`}
            aria-label={`Open ${r.title}`}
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
        </span>
      ))}
    </span>
  )
}

function ConsolidateCard({
  meetingId,
  data,
  sent,
  received,
  people,
  onDone,
  onOpen,
}: {
  meetingId: string
  data: AllReports
  sent: AssistantReportSummary[]
  received: AssistantReportSummary[] // sent to me from Generate report for this meeting
  people: Person[]
  onDone: () => void
  onOpen: (id: string) => void
}) {
  const [returning, setReturning] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [cover, setCover] = useState<ReportFileView | null>(null)
  const [uploading, setUploading] = useState(false)
  const [note, setNote] = useState('')
  const [to, setTo] = useState<string[]>(['chair']) // "Send to": anyone may be chosen
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')

  async function uploadCover(file: File | undefined) {
    if (!file) return
    setError('')
    setUploading(true)
    try {
      setCover(await uploadConsolidatedFile(meetingId, file))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not upload the file.')
    } finally {
      setUploading(false)
    }
  }

  async function run(action: () => Promise<unknown>, fallback: string) {
    setError('')
    try {
      await action()
      setReturning(null)
      setReason('')
      setConfirmed(false)
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback)
    }
  }

  const pack = data.pack
  const notAccepted = data.requests.filter((r) => r.status !== 'accepted')

  return (
    <Collapsible
      title="Executive reports"
      extra={<StatusPill label={pack ? 'Sent' : `${data.received} of ${data.total} received`} />}
    >
      <p style={{ fontSize: 17, margin: 0, lineHeight: 1.5 }}>
        {pack
          ? `${pack.sent_by} sent the reports to the chair. They can no longer be changed.`
          : `Reports are due on ${data.due}. Accept each one or return it with a reason, then send the consolidated report to the chair.`}
      </p>

      {data.requests.map((r) => {
        const fromAssistant = received.filter((x) => x.author === r.executive)
        return (
          <div
            key={r.executive}
            style={{
              border: `1px solid ${colors.border}`,
              borderRadius: 12,
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 17 }}>
                {r.role} — {r.name}
              </strong>
              <StatusPill
                label={
                  r.status === 'requested' && fromAssistant.length
                    ? 'Sent from Generate report'
                    : STATUS_LABEL[r.status]
                }
              />
            </div>
            {r.status !== 'requested' && (
              <Files docs={r.documents} uploads={r.files} onOpen={onOpen} collectFor={meetingId} />
            )}
            <FromGenerateReport reports={fromAssistant} />
            {r.summary && <p style={{ fontSize: 16, margin: 0 }}>{r.summary}</p>}
            {r.status === 'returned' && r.return_reason && (
              <div style={{ fontSize: 16, color: '#8A5A12' }}>
                You returned it: “{r.return_reason}”
              </div>
            )}
            {!pack &&
              returning !== r.executive &&
              (r.status === 'submitted' || r.status === 'accepted') && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {r.status === 'submitted' && (
                    <button
                      style={{ ...smallButton, color: '#2E6B3A', borderColor: '#9CC7A4' }}
                      onClick={() =>
                        run(() => api.acceptReport(meetingId, r.executive), 'Could not accept.')
                      }
                    >
                      Accept into the pack
                    </button>
                  )}
                  <button style={smallButton} onClick={() => setReturning(r.executive)}>
                    Return with a reason
                  </button>
                </div>
              )}
            {returning === r.executive && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label htmlFor={`reason-${r.executive}`} style={{ fontSize: 16 }}>
                  What needs changing?
                </label>
                <textarea
                  id={`reason-${r.executive}`}
                  value={reason}
                  maxLength={500}
                  rows={2}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Please add the Q4 cash flow figures"
                  style={{ ...fieldStyle, padding: 12, resize: 'vertical' }}
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    style={smallButton}
                    disabled={!reason.trim()}
                    onClick={() =>
                      run(
                        () => api.returnReport(meetingId, r.executive, reason),
                        'Could not return.',
                      )
                    }
                  >
                    Return to {r.name}
                  </button>
                  <button style={smallButton} onClick={() => setReturning(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      })}

      {/* Sent to me for this meeting by someone without a report row (e.g. the chair). */}
      <FromGenerateReport
        reports={received.filter((x) => !data.requests.some((r) => r.executive === x.author))}
      />

      {pack || sent.some((r) => r.kind === 'consolidated') ? (
        pack && (
          <div style={{ fontSize: 16 }}>
            <strong>Consolidated report sent:</strong>{' '}
            <Files
              docs={pack.cover ? [pack.cover] : []}
              uploads={pack.cover_file ? [pack.cover_file] : []}
              onOpen={onOpen}
            />
            {pack.sent_to && <div style={{ marginTop: 6 }}>Sent to {pack.sent_to}.</div>}
            {pack.not_included.length > 0 && (
              <div style={{ color: colors.secondary, marginTop: 6 }}>
                Not included: {pack.not_included.join(', ')}
              </div>
            )}
          </div>
        )
      ) : (
        <div
          style={{
            borderTop: `1px solid ${colors.border}`,
            paddingTop: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <h3 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>Send the consolidated report</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label htmlFor="consolidated-upload" style={{ fontSize: 16 }}>
              Upload the consolidated report (PDF, Word, Excel or PowerPoint, up to 100 MB)
            </label>
            <FileButton
              id="consolidated-upload"
              label={cover ? 'Replace the consolidated report' : 'Choose the consolidated report'}
              disabled={uploading}
              busy={uploading}
              onFile={(f) => void uploadCover(f)}
            />
            {cover && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 16 }}>📄 {cover.name} (uploaded)</span>
                <button style={smallButton} onClick={() => openFile(cover.id)}>
                  Open
                </button>
              </div>
            )}
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 16 }}>
            Note (optional)
            <textarea
              value={note}
              maxLength={500}
              rows={2}
              onChange={(e) => setNote(e.target.value)}
              style={{ ...fieldStyle, padding: 12, resize: 'vertical' }}
            />
          </label>
          {notAccepted.length > 0 && (
            <div style={{ fontSize: 16, color: '#8A5A12' }}>
              Not accepted yet, so not included if you send now:{' '}
              {notAccepted.map((r) => r.role).join(', ')}
            </div>
          )}
          <RecipientPicker label="Send to" people={people} value={to} onChange={setTo} />
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed((c) => !c)}
            label="I confirm the reports are ready to send."
          />
          <button
            disabled={!confirmed || !cover || to.length === 0}
            onClick={() =>
              run(
                () => api.sendReportsToChair(meetingId, cover?.id ?? 0, note, to),
                'Could not send the reports.',
              )
            }
            style={{
              ...buttonStyle(),
              width: 'fit-content',
              opacity: confirmed && cover && to.length ? 1 : 0.45,
            }}
          >
            Send the consolidated report
          </button>
        </div>
      )}

      <SentFromAssistant reports={sent} />
      {error && (
        <div role="alert" style={{ color: '#A23B2A', fontSize: 16 }}>
          {error}
        </div>
      )}
    </Collapsible>
  )
}

// A clear button instead of the browser's grey "Choose File" control. The input keeps its id so
// the label above still points at it.
function FileButton({
  id,
  label,
  disabled,
  busy = false,
  onFile,
}: {
  id: string
  label: string
  disabled: boolean
  busy?: boolean // uploading: a turning circle and "Uploading…" on the button itself
  onFile: (f: File | undefined) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        id={id}
        type="file"
        accept=".pdf,.docx,.xlsx,.xls,.pptx"
        disabled={disabled}
        onChange={(e) => {
          onFile(e.target.files?.[0])
          e.target.value = ''
        }}
        style={{ display: 'none' }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => ref.current?.click()}
        style={{
          ...buttonStyle(),
          alignSelf: 'flex-start',
          opacity: disabled && !busy ? 0.5 : 1,
        }}
      >
        <BusyText busy={busy} onDark>
          {busy ? 'Uploading…' : label}
        </BusyText>
      </button>
    </>
  )
}

export const scrollToReport = () => {
  const el = document.getElementById('report')
  reveal(el) // its cards start closed
  el?.scrollIntoView?.({ behavior: 'smooth' })
}

export function ExecutiveReportsPanel({
  meetingId,
  onOpen,
  onChange,
}: {
  meetingId: string
  onOpen: (id: string) => void
  onChange: () => void
}) {
  const [mine, setMine] = useState<MyReport | null>(null)
  const [all, setAll] = useState<AllReports | null>(null)
  const [sent, setSent] = useState<AssistantReportSummary[]>([])
  const [draftId, setDraftId] = useState<number | null>(null) // a Generate a report draft for it
  const [received, setReceived] = useState<AssistantReportSummary[]>([])
  const [people, setPeople] = useState<Person[]>([]) // for "Send to"

  function load() {
    api
      .myReport(meetingId)
      .then(setMine)
      .catch(() => setMine(null))
    api
      .allReports(meetingId)
      .then(setAll)
      .catch(() => setAll(null))
    api
      .assistantReports()
      .then((l) => {
        setSent(l.mine.filter((r) => r.meeting_id === meetingId && r.status !== 'draft'))
        const drafts = l.mine.filter((r) => r.meeting_id === meetingId && r.status === 'draft')
        setDraftId(drafts.length ? drafts[drafts.length - 1].id : null)
        setReceived(l.to_me.filter((r) => r.meeting_id === meetingId && r.status !== 'draft'))
        setPeople(l.recipients)
      })
      .catch(() => setSent([]))
  }
  useEffect(load, [meetingId])
  // "Upload my own file" after answering the invitation lands here with #report.
  const ready = !!(mine || all)
  useEffect(() => {
    if (ready && window.location.hash === '#report') scrollToReport()
  }, [ready])

  const done = () => {
    load()
    onChange()
  }
  if (mine) {
    return (
      <div id="report">
        <MyReportCard
          key={`${mine.status}-${mine.submitted_at}`}
          meetingId={meetingId}
          report={mine}
          sent={sent}
          aiLink={
            draftId
              ? `/chat?report=${draftId}`
              : `/chat?new=report&meeting=${encodeURIComponent(meetingId)}`
          }
          people={people}
          onDone={done}
          onOpen={onOpen}
        />
      </div>
    )
  }
  if (all) {
    return (
      <div id="report">
        <ConsolidateCard
          key={all.pack ? `sent-${all.pack.sent_at}` : 'open'}
          meetingId={meetingId}
          data={all}
          sent={sent}
          received={received}
          people={people}
          onDone={done}
          onOpen={onOpen}
        />
      </div>
    )
  }
  return null
}
