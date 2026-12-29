// A report the assistant drafted from the chat, shown as a file: the writer reads it, chooses who
// gets it, ticks the confirmation and sends it (the human approval step for AI output). Sending
// also emails it as a Word file. The chat keeps only the report's number; the text comes from the
// server each time, so a draft is never copied into the browser's storage.
import { RecipientPicker } from './RecipientPicker'
import { useEffect, useState } from 'react'
import { api, type AssistantReport, assistantReportExportUrl } from '../api'
import { buttonStyle, colors } from './theme'
import { BusyText } from './Loading'

const outline = {
  ...buttonStyle(false),
  display: 'inline-flex',
  alignItems: 'center',
  textDecoration: 'none',
} as const

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// "2027-02-16" -> "Consolidated Report 16 Feb 2027" (the server names it the same way).
export const consolidatedName = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `Consolidated Report ${d} ${MONTHS[m - 1]} ${y}`
}

// The date a consolidated report is named after: the meeting's date when there is one, else
// the writer chooses it.
export function ConsolidatedDate({
  value,
  onChange,
}: {
  value: string
  onChange: (iso: string) => void
}) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 16 }}>
      <span style={{ fontWeight: 600 }}>Date of the report</span>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          minHeight: 50,
          padding: '0 14px',
          border: `1px solid ${colors.borderStrong}`,
          borderRadius: 10,
          fontSize: 17,
          fontFamily: 'inherit',
          maxWidth: 260,
        }}
      />
      <span style={{ fontSize: 15, color: colors.secondary }}>
        {value
          ? `It will be sent as “${consolidatedName(value)}”.`
          : 'Choose the date: the report is named after it.'}
      </span>
    </label>
  )
}

export function ChatReportCard({
  id,
  notes,
  onEdit,
}: {
  id: number
  notes?: string[]
  onEdit: () => void // open it in "Generate a report" to change the words or add files
}) {
  const [r, setR] = useState<AssistantReport | null>(null)
  const [recipients, setRecipients] = useState<{ id: string; name: string }[]>([])
  const [to, setTo] = useState<string[]>([])
  const [chosen, setKind] = useState<'general' | 'consolidated' | null>(null)
  const [canConsolidate, setCanConsolidate] = useState(false) // only the COO (17 Dec 2026)
  const kind = canConsolidate ? chosen : 'general'
  const [reportDate, setReportDate] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')

  useEffect(() => {
    api
      .assistantReport(id)
      .then((x) => {
        setR(x)
        setTo(x.recipients ?? (x.recipient ? [x.recipient] : []))
      })
      .catch(() => setError('This report is no longer here. It may have been deleted.'))
    api
      .assistantReports()
      .then((l) => {
        setRecipients(l.recipients)
        setCanConsolidate(!!l.can_send_consolidated)
      })
      .catch(() => {})
  }, [id])

  async function send() {
    if (!r) return
    setBusy(true)
    setError('')
    try {
      const x = await api.submitAssistantReport(
        r.id,
        { title: r.title, body: r.body, meeting_id: r.meeting_id, recipients: to },
        kind ?? undefined,
        kind === 'consolidated' ? reportDate : undefined,
      )
      setR(x)
      setSent(`Sent to ${x.recipient_name}. ${x.email ?? ''}`.trim())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The report could not be sent. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const toName = recipients
    .filter((p) => to.includes(p.id))
    .map((p) => p.name)
    .join(', ')
  const consolidatedTitle = reportDate ? consolidatedName(reportDate) : ''
  const needsDate = kind === 'consolidated' && !reportDate
  const unchecked = (r?.body.match(/\[To confirm/gi) ?? []).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
      {!!notes?.length && (
        <ul style={{ margin: 0, paddingLeft: 20, fontSize: 15, color: colors.secondary }}>
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      {error && (
        <div role="alert" style={{ fontSize: 16, color: '#A23B2A' }}>
          {error}
        </div>
      )}
      {r && (
        <>
          <ReportFile r={r} />

          {r.can_edit ? (
            <>
              {unchecked > 0 && (
                <div role="status" style={{ fontSize: 16, color: '#8A5A12' }}>
                  {unchecked} item{unchecked === 1 ? ' is' : 's are'} marked [To confirm]. Choose
                  “Read it all and change it” to fill {unchecked === 1 ? 'it' : 'them'} in first.
                </div>
              )}
              <button onClick={onEdit} style={{ ...buttonStyle(false), alignSelf: 'flex-start' }}>
                Read it all and change it
              </button>
              <RecipientPicker
                label="Who should get this report?"
                people={recipients}
                value={to}
                onChange={(ids) => {
                  setTo(ids)
                  setKind(null)
                  setConfirmed(false)
                }}
              />
              {to.length > 0 && canConsolidate && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                        name={`chat-report-kind-${r.id}`}
                        checked={kind === k}
                        onChange={() => {
                          setKind(k)
                          setConfirmed(false)
                        }}
                        style={{ width: 26, height: 26, flexShrink: 0 }}
                      />
                      {k === 'general' ? 'General report' : `Consolidated report`}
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
              {to.length > 0 && kind && !needsDate && (
                <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 17 }}>
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    style={{ width: 26, height: 26, flexShrink: 0 }}
                  />
                  I have read this report and want to send it to {toName} as{' '}
                  {kind === 'consolidated' ? `“${consolidatedTitle}”` : 'a general report'}. It will
                  be emailed to them as a Word file.
                </label>
              )}
              <button
                onClick={send}
                disabled={!to.length || !kind || needsDate || !confirmed || busy || !r.body.trim()}
                style={{
                  ...buttonStyle(true),
                  alignSelf: 'flex-start',
                  opacity:
                    !to.length || !kind || needsDate || !confirmed || busy || !r.body.trim()
                      ? 0.6
                      : 1,
                }}
              >
                <BusyText busy={!!busy} onDark>
                  {busy ? 'Sending…' : 'Send report'}
                </BusyText>
              </button>
            </>
          ) : (
            <div role="status" style={{ fontSize: 16, color: '#2E6B3A' }}>
              {sent || `Sent to ${r.recipient_name}${r.submitted ? ` on ${r.submitted}` : ''}.`}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// The report as a file: download the Word file.
// Used in the chat and for a sent report, so nobody scrolls through the whole text on the page.
export function ReportFile({
  r,
}: {
  r: Pick<AssistantReport, 'id' | 'title' | 'body'> & { meeting_title?: string | null }
}) {
  return (
    <div
      aria-label={`Report: ${r.title}`}
      style={{
        display: 'flex',
        gap: 14,
        alignItems: 'center',
        flexWrap: 'wrap',
        border: `1px solid ${colors.border}`,
        borderRadius: 12,
        padding: '14px 16px',
        background: '#fff',
      }}
    >
      <span aria-hidden style={{ fontSize: 34 }}>
        📄
      </span>
      <span style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 18, fontWeight: 600, wordBreak: 'break-word' }}>{r.title}</span>
        <span style={{ fontSize: 15, color: colors.secondary }}>
          {r.body.trim()
            ? `Report · Word file${r.meeting_title ? ` · for the ${r.meeting_title}` : ''}`
            : 'The report has no words yet.'}
        </span>
      </span>
      {r.body.trim() && (
        <a href={assistantReportExportUrl(r.id, 'docx')} style={outline}>
          Download Word
        </a>
      )}
    </div>
  )
}
