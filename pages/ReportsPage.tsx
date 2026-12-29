import { useEffect, useState } from 'react'
import { api, type Persona, type Report, type ReportFilters } from '../api'
import { buttonStyle, cardStyle, colors } from '../ui/theme'

type ReportType = { id: string; title: string; description: string }
type Step = 1 | 2 | 3 | 4

const DESCRIPTIONS: Record<string, string> = {
  progress: 'Every plan item, its status and the latest update.',
  changes: 'What changed, why, and who approved it.',
  actions: 'Who has agreed to do what, and by when.',
  brief: 'One page: what happened since the last meeting and what needs deciding next.',
}

function Radio({ on }: { on: boolean }) {
  return (
    <span
      style={{
        width: 26,
        height: 26,
        borderRadius: '50%',
        border: `2px solid ${colors.primary}`,
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
      }}
    >
      {on && (
        <span style={{ width: 12, height: 12, borderRadius: '50%', background: colors.primary }} />
      )}
    </span>
  )
}

function Check({ on }: { on: boolean }) {
  return (
    <span
      style={{
        width: 26,
        height: 26,
        borderRadius: 6,
        border: `2px solid ${colors.primary}`,
        background: on ? colors.primary : '#fff',
        color: '#fff',
        display: 'grid',
        placeItems: 'center',
        fontSize: 16,
        flexShrink: 0,
      }}
    >
      {on ? '✓' : ''}
    </span>
  )
}

function Chip({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        minHeight: 50,
        padding: '0 16px',
        borderRadius: 10,
        border: `2px solid ${on ? colors.primary : colors.border}`,
        background: on ? colors.primaryTint : '#fff',
        fontSize: 16,
        fontWeight: 500,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <Check on={on} />
      {label}
    </button>
  )
}

function ReportPaper({ report }: { report: Report }) {
  return (
    <div
      style={{
        flex: '1 1 480px',
        background: '#E6E9EE',
        borderRadius: 14,
        padding: 20,
      }}
    >
      <div
        style={{
          background: '#fff',
          boxShadow: '0 1px 3px rgba(0,0,0,.14)',
          borderRadius: 3,
          padding: '36px 40px',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          minHeight: 500,
        }}
      >
        <div
          style={{ fontSize: 14, fontWeight: 600, letterSpacing: '.08em', color: colors.primary }}
        >
          CTL LTD · BOARD REPORT
        </div>
        <div style={{ fontSize: 26, fontWeight: 600 }}>{report.title}</div>
        <div style={{ fontSize: 15, color: colors.secondary, marginBottom: 8 }}>
          {report.subtitle}
        </div>
        <div style={{ fontSize: 19, fontWeight: 600 }}>Plan items ({report.count})</div>
        {report.rows.length === 0 ? (
          <div style={{ fontSize: 17, color: colors.secondary }}>
            Nothing matches these filters. Go back and choose fewer filters.
          </div>
        ) : (
          report.rows.map((r, i) => (
            <div
              key={i}
              style={{ padding: '10px 0', borderTop: i === 0 ? undefined : '1px solid #EEF0F3' }}
            >
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 17, fontWeight: 600 }}>{r.title}</span>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    padding: '2px 10px',
                    borderRadius: 14,
                    color: r.fg,
                    background: r.bg,
                  }}
                >
                  {r.pill}
                </span>
              </div>
              {r.meta && (
                <div style={{ fontSize: 14, color: colors.secondary, marginTop: 2 }}>{r.meta}</div>
              )}
              {r.body && (
                <div style={{ fontSize: 16, lineHeight: 1.5, marginTop: 4 }}>{r.body}</div>
              )}
            </div>
          ))
        )}
        <div
          style={{
            marginTop: 'auto',
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 12,
            color: '#8A8F95',
          }}
        >
          <span>Made from the real CTL board documents</span>
          <span>Confidential · Board use only</span>
        </div>
      </div>
    </div>
  )
}

export function ReportsPage() {
  const [types, setTypes] = useState<ReportType[]>([])
  const [filters, setFilters] = useState<ReportFilters | null>(null)
  const [personas, setPersonas] = useState<Persona[]>([])
  const [me, setMe] = useState<Persona | null>(null)
  const [step, setStep] = useState<Step>(1)
  const [maxStep, setMaxStep] = useState<Step>(1)
  const [type, setType] = useState<string | null>(null)
  const [period, setPeriod] = useState('last')
  const [areas, setAreas] = useState<string[]>([])
  const [statuses, setStatuses] = useState<string[]>([])
  const [owner, setOwner] = useState('All')
  const [report, setReport] = useState<Report | null>(null)
  const [recipients, setRecipients] = useState<string[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const [sentMessage, setSentMessage] = useState<string | null>(null)
  const [downloaded, setDownloaded] = useState(false)

  useEffect(() => {
    api.reportTypes().then(setTypes)
    api.reportFilters().then(setFilters)
    api.personas().then(setPersonas)
    api.me().then(setMe)
  }, [])

  // Live "N items" count in the filters step, refetched whenever a filter changes.
  useEffect(() => {
    if (step === 2 && type) api.report(type, { period, areas, statuses, owner }).then(setReport)
  }, [step, type, period, areas, statuses, owner])

  function toggle(list: string[], set: (v: string[]) => void, value: string) {
    set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value])
  }

  function goStep(n: Step) {
    if (n <= maxStep) setStep(n)
  }

  function next() {
    const n = (step + 1) as Step
    setStep(n)
    setMaxStep((m) => (n > m ? n : m))
  }

  async function download() {
    if (!type) return
    const a = document.createElement('a')
    a.href = api.reportPdfUrl(type, { period, areas, statuses, owner })
    a.click() // same-origin GET with Content-Disposition: attachment — a real one-click download
    setDownloaded(true)
    setTimeout(() => setDownloaded(false), 2500)
  }

  async function send() {
    if (!recipients.length || !confirmed) return
    const res = await api.sendReport(type!, recipients)
    setSentMessage(res.message)
  }

  function startOver() {
    setStep(1)
    setMaxStep(1)
    setType(null)
    setReport(null)
    setRecipients([])
    setConfirmed(false)
    setSentMessage(null)
  }

  const steps: { n: Step; label: string }[] = [
    { n: 1, label: 'Report type' },
    { n: 2, label: 'Filters' },
    { n: 3, label: 'Read it' },
    { n: 4, label: 'Share' },
  ]
  const filterSummary = [
    ['Period', filters?.periods.find((p) => p.id === period)?.label ?? ''],
    ['Areas', areas.length ? areas.join(', ') : 'All'],
    [
      'Status',
      statuses.length
        ? statuses.map((s) => filters?.statuses.find((x) => x.id === s)?.label).join(', ')
        : 'All',
    ],
    [
      'Person',
      owner === 'All' ? 'Everyone' : (filters?.owners.find((o) => o.id === owner)?.name ?? ''),
    ],
  ]

  return (
    <main
      style={{
        maxWidth: 1040,
        margin: '0 auto',
        padding: '40px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 22,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0, letterSpacing: '-.01em' }}>
          Make a report
        </h1>
        <div style={{ fontSize: 18, color: colors.secondary }}>
          Choose what you want to see. The report is made from the latest board documents.
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {steps.map((s) => {
          const current = step === s.n
          const done = s.n < maxStep
          const locked = s.n > maxStep
          return (
            <button
              key={s.n}
              onClick={() => goStep(s.n)}
              disabled={locked}
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                border: `2px solid ${current ? colors.primary : colors.border}`,
                background: current ? colors.primaryTint : '#fff',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                cursor: locked ? 'not-allowed' : 'pointer',
                opacity: locked ? 0.45 : 1,
              }}
            >
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  flexShrink: 0,
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 15,
                  fontWeight: 600,
                  background: current ? colors.primary : done ? '#E1EAF6' : '#EEF0F3',
                  color: current ? '#fff' : colors.primary,
                }}
              >
                {done ? '✓' : s.n}
              </span>
              <span style={{ fontSize: 16, fontWeight: 600 }}>{s.label}</span>
            </button>
          )
        })}
      </div>

      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>
            Step 1 · What kind of report?
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
              gap: 14,
            }}
          >
            {types.map((t) => {
              const on = type === t.id
              return (
                <button
                  key={t.id}
                  onClick={() => setType(t.id)}
                  style={{
                    textAlign: 'left',
                    padding: 22,
                    borderRadius: 14,
                    border: `2px solid ${on ? colors.primary : colors.border}`,
                    background: on ? colors.primaryTint : '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    gap: 14,
                    alignItems: 'flex-start',
                  }}
                >
                  <Radio on={on} />
                  <span>
                    <div style={{ fontSize: 20, fontWeight: 600 }}>{t.title}</div>
                    <div style={{ fontSize: 16, color: colors.secondary, marginTop: 6 }}>
                      {DESCRIPTIONS[t.id] ?? t.description}
                    </div>
                  </span>
                </button>
              )
            })}
          </div>
          <button
            onClick={next}
            disabled={!type}
            style={{ ...buttonStyle(), width: 'fit-content', opacity: type ? 1 : 0.45 }}
          >
            Next: Choose filters →
          </button>
        </div>
      )}

      {step === 2 && filters && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>
            Step 2 · What should it include?
          </h2>
          <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 22 }}>
            {/* Action items have no real meeting date in the minutes (just free-text "due"),
                so time period can't honestly filter them — see generate_report's "actions"
                branch. Hiding it there instead of offering a filter that silently does nothing. */}
            {type !== 'actions' && (
              <div>
                <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 10 }}>Time period</div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
                    gap: 10,
                  }}
                >
                  {filters.periods.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPeriod(p.id)}
                      style={{
                        minHeight: 52,
                        padding: '0 16px',
                        borderRadius: 10,
                        border: `2px solid ${period === p.id ? colors.primary : colors.border}`,
                        background: period === p.id ? colors.primaryTint : '#fff',
                        fontSize: 16,
                        fontWeight: 600,
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {/* Area/Status only exist on Plan tracker items — showing them for other report
                types would offer a filter that silently does nothing (app/routers/demo.py's
                generate_report only has these fields for report_type == "progress"). */}
            {type === 'progress' && (
              <>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 10 }}>
                    Areas{' '}
                    <span style={{ fontWeight: 400, color: colors.secondary }}>
                      · leave all unticked to include every area
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {filters.areas.map((a) => (
                      <Chip
                        key={a}
                        label={a}
                        on={areas.includes(a)}
                        onClick={() => toggle(areas, setAreas, a)}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 10 }}>
                    Status{' '}
                    <span style={{ fontWeight: 400, color: colors.secondary }}>
                      · leave all unticked to include every status
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {filters.statuses.map((s) => (
                      <Chip
                        key={s.id}
                        label={s.label}
                        on={statuses.includes(s.id)}
                        onClick={() => toggle(statuses, setStatuses, s.id)}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
            <div>
              <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 10 }}>
                Person responsible
              </div>
              <select
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                style={{
                  maxWidth: 360,
                  height: 50,
                  borderRadius: 9,
                  border: `1px solid ${colors.borderStrong}`,
                  fontSize: 16,
                  padding: '0 10px',
                }}
              >
                <option value="All">Everyone</option>
                {filters.owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div
              style={{
                background: colors.primaryTint,
                borderRadius: 10,
                padding: '14px 16px',
                fontSize: 17,
                fontWeight: 500,
                color: colors.primary,
              }}
            >
              This report will include {report?.count ?? 0} item{report?.count === 1 ? '' : 's'}.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button onClick={() => setStep(1)} style={{ ...buttonStyle(false), minHeight: 56 }}>
              ← Back
            </button>
            <button onClick={next} style={{ ...buttonStyle(), minHeight: 56 }}>
              Make the report →
            </button>
          </div>
        </div>
      )}

      {step === 3 && report && (
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          <ReportPaper report={report} />
          <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ fontSize: 20, fontWeight: 600 }}>Step 3 · Read the report</div>
              <div style={{ fontSize: 16, color: colors.secondary, lineHeight: 1.5 }}>
                Check it shows what you need. You can go back and change the filters.
              </div>
              {filterSummary.map(([k, v]) => (
                <div key={k} style={{ display: 'flex', gap: 10 }}>
                  <span style={{ minWidth: 80, fontSize: 15, color: colors.secondary }}>{k}</span>
                  <span style={{ fontSize: 15, fontWeight: 500 }}>{v}</span>
                </div>
              ))}
              <button onClick={next} style={{ ...buttonStyle(), minHeight: 56 }}>
                Next: Share or download →
              </button>
              <button onClick={() => setStep(2)} style={{ ...buttonStyle(false), minHeight: 52 }}>
                ← Change filters
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 4 && filters && report && (
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          <ReportPaper report={report} />
          <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {sentMessage ? (
              <div
                style={{
                  background: colors.primaryTint,
                  border: '1px solid #C9D8EE',
                  borderRadius: 14,
                  padding: 22,
                }}
              >
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: '50%',
                    background: '#E1EAF6',
                    color: colors.primary,
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 24,
                    fontWeight: 600,
                    marginBottom: 10,
                  }}
                >
                  ✓
                </div>
                <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 6 }}>Report sent</div>
                <div style={{ fontSize: 16, lineHeight: 1.5 }}>{sentMessage}</div>
                <button
                  onClick={startOver}
                  style={{ ...buttonStyle(false), minHeight: 52, marginTop: 14 }}
                >
                  Make another report
                </button>
              </div>
            ) : (
              <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontSize: 20, fontWeight: 600 }}>Step 4 · Share or download</div>
                <button
                  onClick={download}
                  style={{
                    minHeight: 52,
                    padding: '0 20px',
                    border: `1px solid ${colors.primary}`,
                    borderRadius: 10,
                    background: '#fff',
                    color: colors.primary,
                    fontSize: 16,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Download as PDF
                </button>
                {downloaded && (
                  <span style={{ fontSize: 14, color: '#2E6B3A' }}>
                    "{report.title}" downloaded as a PDF.
                  </span>
                )}
                <div style={{ fontSize: 15, fontWeight: 600 }}>Or send by email to</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {personas.map((p) => {
                    const on = recipients.includes(p.id)
                    return (
                      <button
                        key={p.id}
                        onClick={() => toggle(recipients, setRecipients, p.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: `2px solid ${on ? colors.primary : colors.border}`,
                          background: on ? colors.primaryTint : '#fff',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <Check on={on} />
                        <span>
                          <div style={{ fontSize: 16, fontWeight: 600 }}>
                            {p.name}
                            {me?.id === p.id ? ' (you)' : ''}
                          </div>
                          <div style={{ fontSize: 14, color: colors.secondary }}>{p.role}</div>
                        </span>
                      </button>
                    )
                  })}
                </div>
                <button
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
                  <Check on={confirmed} />
                  <span style={{ fontSize: 15 }}>
                    I have read this report and it is ready to share.
                  </span>
                </button>
                <button
                  onClick={send}
                  disabled={!recipients.length || !confirmed}
                  style={{ ...buttonStyle(), opacity: recipients.length && confirmed ? 1 : 0.45 }}
                >
                  {recipients.length
                    ? `Send to ${recipients.length} person(s)`
                    : 'Choose who to send it to'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
