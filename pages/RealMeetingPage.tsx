import { useEffect, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { api, type DocGroup, type RealAgendaItem, type RealDecision } from '../api'
import { buttonStyle, cardStyle, colors, pill } from '../ui/theme'
import { reveal } from '../ui/reveal'
import { DocumentViewer } from '../ui/DocumentViewer'
import { ExecutiveReportsPanel } from '../ui/ExecutiveReportsPanel'
import { InvitationPanel } from '../ui/Invitation'
import { MeetingNotesPanel } from '../ui/MeetingNotesPanel'
import { MinutesApprovalCard } from '../ui/MinutesApprovalCard'
import { PersonalNotesPanel, SavedNotesList, usePersonalNotes } from '../ui/PersonalNotesPanel'
import { StandInNotes } from '../ui/StandIn'
import { ScheduledAgenda } from '../ui/ScheduledAgenda'
import { AgendaVotePanel } from '../ui/AgendaVote'
import {
  AgendaFromPapers,
  findAgendaFile,
  findMinutesFile,
  MinutesFromPapers,
} from '../ui/MinutesFromPapers'
import { agendaTypeColor, fmMinutes } from '../ui/date'
import { PageLoading } from '../ui/Loading'
import { Collapsible } from '../ui/Collapsible'
import { MeetingSteps } from '../ui/MeetingSteps'
import {
  open as openStep,
  stepFor,
  stepsFor,
  useMeetingProgress,
  type StepId,
} from '../ui/stepLogic'

// A real meeting (CTL-Docs): real agenda and decisions (direct transcription from the real
// agenda documents and minutes — see app/services/real_meeting_detail.py on the backend, not
// LLM-generated), plus the real papers. Read-only: these are historical, already-decided
// meetings, not a live agenda/vote in progress — so this stays simpler than the full
// MeetingDetailPage (no drag-reorder, no "cast your vote").
const DONE = ['Minutes approved', 'Agenda published']
type Tab = 'agenda' | 'minutes' | 'invitation' | 'agenda-check'

export function RealMeetingPage() {
  const { id } = useParams<{ id: string }>()
  // Opening a meeting lands on Agenda; links can open another tab with ?tab=minutes|invitation.
  const [params, setParams] = useSearchParams()
  const [meeting, setMeeting] = useState<{
    id: string
    title: string
    folder: string
    date: string
    when: string
    status: string
    agenda: RealAgendaItem[]
    time_range: string | null
    dinner?: string | null
    scheduled?: boolean
    publish_by?: string
  } | null>(null)
  const [decisions, setDecisions] = useState<RealDecision[]>([])
  const [group, setGroup] = useState<DocGroup | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  // Bumped after any notes/minutes action so the panel and the approval card reload together.
  const [tick, setTick] = useState(0)
  // Bumped when the agenda changes (e.g. a new version), so the answers about it reload.
  const [voteTick, setVoteTick] = useState(0)
  // My notes: shared by the panel on the right and "My saved notes" below.
  const notes = usePersonalNotes(id ?? '')
  // Meetings scheduled in the app show as steps; what each person has done decides the steps.
  const today = new Date().toLocaleDateString('en-CA')
  // Bumped when an answer is saved or the invitation sent: only the steps reload (the panels
  // keep what is half-typed in other steps).
  const [progressTick, setProgressTick] = useState(0)
  const stepsChanged = () => setProgressTick((t) => t + 1)
  const progress = useMeetingProgress(
    meeting?.scheduled ? meeting.id : null,
    !!meeting && meeting.date <= today,
    tick + voteTick + progressTick,
  )
  // "#report" / "#minutes" links (also from this page, e.g. "Upload my own file") pick the step.
  const { hash } = useLocation()
  // Opening the page with no link: it lands on the step to do now, and that step goes into the
  // URL, so the page never jumps to another step when something is saved (or on reload).
  useEffect(() => {
    if (!progress || params.get('tab') || hash) return
    const { steps, current } = stepsFor(progress)
    setParams({ tab: steps[current].id }, { replace: true })
  }, [progress, params, hash, setParams])

  useEffect(() => {
    if (!id) return
    api
      .realMeeting(id)
      .then((m) => {
        setMeeting(m)
        api.documents().then((groups) => {
          const g = groups.find((x) => x.group === m.folder)
          // Sent reports open in Ask the assistant; this page lists papers and uploads only.
          setGroup(g ? { ...g, docs: g.docs.filter((d) => !d.report_id) } : null)
        })
        api.realMeetingDecisions(id).then(setDecisions)
      })
      .catch(() => setNotFound(true))
  }, [id])

  function refresh() {
    if (!meeting) return
    api.realMeeting(meeting.id).then(setMeeting)
    setTick((t) => t + 1)
  }

  if (notFound) return <main style={{ padding: 28, fontSize: 17 }}>Meeting not found.</main>
  if (!meeting) return <PageLoading />
  const noteItems = meeting.agenda.map((i) => ({ id: i.id, title: i.title }))
  // Past meetings lead with the minutes; upcoming ones with the agenda.
  const upcoming = meeting.date >= new Date().toLocaleDateString('en-CA')
  // CTL-Docs papers only: an upload opens in its own preview, not the document viewer.
  const papers = group?.docs.filter((d) => !d.file_id) ?? []
  const minutesDoc = group ? findMinutesFile(papers) : undefined
  // Real meetings without agenda data in the app: show the agenda paper instead.
  const agendaDoc =
    !meeting.scheduled && meeting.agenda.length === 0 && group ? findAgendaFile(papers) : undefined
  const hasAgenda = meeting.scheduled || meeting.agenda.length > 0 || !!agendaDoc

  const agendaSection = !hasAgenda ? (
    <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
      There is no agenda for this meeting in the app.
    </div>
  ) : (
    <>
      {meeting.scheduled && (
        <ScheduledAgenda
          key={`${meeting.id}-${tick}`} // a new meeting starts with nothing selected
          meetingId={meeting.id}
          publishBy={meeting.publish_by}
          onChange={() => {
            api.realMeeting(meeting.id).then(setMeeting)
            setVoteTick((t) => t + 1)
          }}
          onOpen={setViewing}
          hideTitle
        />
      )}
      {!meeting.scheduled && meeting.agenda.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {meeting.agenda.map((item, i) => {
            const ty = agendaTypeColor[item.type] ?? agendaTypeColor.information
            return (
              <div
                key={item.id}
                style={{
                  ...cardStyle,
                  padding: '14px 18px',
                  display: 'flex',
                  gap: 14,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{
                    width: 32,
                    height: 32,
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
                <div
                  style={{
                    flex: '1 1 280px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: 17, fontWeight: 600 }}>{item.title}</span>
                  <span style={{ fontSize: 16, color: colors.secondary }}>
                    {item.presenter} · {fmMinutes(item.minutes)}
                    {item.start_time && item.end_time && ` · ${item.start_time} – ${item.end_time}`}
                  </span>
                </div>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    padding: '3px 11px',
                    borderRadius: 14,
                    color: ty.fg,
                    background: ty.bg,
                  }}
                >
                  {ty.label}
                </span>
              </div>
            )
          })}
        </div>
      )}
      {agendaDoc && <AgendaFromPapers doc={agendaDoc} />}
    </>
  )

  const minutesSection = (
    <>
      {meeting.scheduled && meeting.date > new Date().toLocaleDateString('en-CA') && (
        <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
          The minutes will appear here after the meeting.
        </div>
      )}
      {meeting.scheduled && (
        <MeetingNotesPanel key={`n${tick}`} meetingId={meeting.id} onChange={refresh} />
      )}
      <MinutesApprovalCard key={`a${tick}`} meetingId={meeting.id} onChange={refresh} />
      {minutesDoc ? (
        <MinutesFromPapers doc={minutesDoc} />
      ) : (
        !meeting.scheduled && (
          <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
            {upcoming
              ? 'The minutes will appear here after the meeting.'
              : "There is no minutes file in this meeting's papers yet."}
          </div>
        )
      )}
      {decisions.length > 0 && (
        <Collapsible title="Decisions and votes">
          {decisions.map((d) => (
            <div
              key={d.id}
              style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    padding: '3px 11px',
                    borderRadius: 14,
                    color: pill.green.fg,
                    background: pill.green.bg,
                  }}
                >
                  {d.outcome}
                </span>
                <span style={{ fontSize: 18, fontWeight: 600 }}>{d.title}</span>
              </div>
              <div style={{ fontSize: 16, color: colors.secondary }}>
                Proposed by {d.proposer}, seconded by {d.seconder}
              </div>
              <div style={{ fontSize: 16, color: '#3B4046' }}>
                {d.for_count} for, {d.against_count} against, {d.abstain_count} abstained
              </div>
            </div>
          ))}
        </Collapsible>
      )}
    </>
  )

  const tabs: { id: Tab; label: string; body: React.ReactNode }[] = [
    { id: 'agenda', label: 'Agenda', body: agendaSection },
    ...(meeting.scheduled
      ? [
          {
            id: 'invitation' as const,
            label: 'Invitation and attendance',
            body: <InvitationPanel meetingId={meeting.id} />,
          },
        ]
      : []),
    { id: 'minutes', label: 'Minutes of meeting', body: minutesSection },
    ...(meeting.scheduled
      ? [
          {
            id: 'agenda-check' as const,
            label: 'Is the agenda okay?',
            body: (
              <AgendaVotePanel
                key={`vote-${meeting.id}-${tick}-${voteTick}`}
                meetingId={meeting.id}
                empty={
                  <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
                    Nothing to answer yet. Once the agenda is published and the invitation is sent,
                    board members say here whether the agenda is okay.
                  </div>
                }
              />
            ),
          },
        ]
      : []),
  ]
  const asked = params.get('tab')
  const tab = tabs.find((t) => t.id === asked)?.id ?? 'agenda'
  const choose = (id: Tab) => setParams({ tab: id }, { replace: true })

  // The steps: a link (?tab=… or #hash) wins, else the first step this person can do now.
  const stepView = progress && stepsFor(progress)
  const linked = stepView ? stepFor(stepView.steps, asked, hash) : -1
  // A locked step (e.g. ?tab=invitation before the agenda is published) opens its blocking step.
  const shown = stepView ? (linked >= 0 ? openStep(stepView.steps, linked) : stepView.current) : 0
  const firstReportStep = stepView?.steps.find((s) => s.id === 'report' || s.id === 'reports')?.id
  const agendaInMeetingStep = !stepView?.steps.some((s) => s.id === 'agenda')
  // "Change the agenda": to the Agenda step, with the agenda items card open.
  const changeAgenda = () => {
    setParams({ tab: 'agenda' }, { replace: true })
    setTimeout(() => {
      const card =
        Array.from(document.querySelectorAll('#panel-agenda details')).find((d) =>
          d.querySelector('summary')?.textContent?.startsWith('Agenda items'),
        ) ?? null
      reveal(card)
      ;(card ?? document.getElementById('panel-agenda'))?.scrollIntoView?.({
        behavior: 'smooth',
        block: 'start',
      })
    }, 50)
  }
  const stepBody = (sid: StepId) => {
    const reports = (
      // Not rebuilt on refresh: it reloads its own data, and the open "Executive reports" card
      // stays open while the COO accepts one report after another (client request, 22 Dec 2026).
      <ExecutiveReportsPanel meetingId={meeting.id} onOpen={setViewing} onChange={refresh} />
    )
    switch (sid) {
      case 'report':
      case 'reports':
        return sid === firstReportStep ? reports : null
      case 'agenda':
        return agendaSection
      case 'invitation':
        return <InvitationPanel meetingId={meeting.id} onChange={stepsChanged} />
      case 'agenda-check': {
        const asked = progress?.agenda?.canEdit ? (progress.agendaVote?.changeAsked ?? 0) : 0
        return (
          <>
            {asked > 0 && (
              <div
                style={{
                  ...cardStyle,
                  borderLeft: `6px solid ${pill.red.fg}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  fontSize: 17,
                  lineHeight: 1.5,
                }}
              >
                <div>
                  <strong>
                    {asked} board {asked === 1 ? 'member asks' : 'members ask'} for a change to the
                    agenda.
                  </strong>{' '}
                  Read their reasons below, then change the agenda and publish the changes. The
                  board gets the new version and answers again.
                </div>
                <button
                  style={{ ...buttonStyle(true), alignSelf: 'flex-start' }}
                  onClick={changeAgenda}
                >
                  Change the agenda →
                </button>
              </div>
            )}

            <AgendaVotePanel
              key={`vote-${meeting.id}-${tick}-${voteTick}`}
              meetingId={meeting.id}
              onChange={stepsChanged}
              empty={
                <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
                  Nothing to answer yet. Once the agenda is published and the invitation is sent,
                  board members say here whether the agenda is okay.
                </div>
              }
            />
          </>
        )
      }
      case 'meeting':
        return (
          <>
            {agendaInMeetingStep && agendaSection}
            {agendaInMeetingStep && group && (
              // Board members: the reports and papers are in Documents (23 Dec 2026).
              <div style={{ ...cardStyle, fontSize: 17 }}>
                The papers and reports for this meeting are in its Documents folder.{' '}
                <Link
                  to={`/documents?folder=${encodeURIComponent(group.group)}`}
                  style={{ color: colors.primary, fontWeight: 600 }}
                >
                  Open the papers →
                </Link>
              </div>
            )}
            <MeetingNotesPanel
              key={`n${tick}`}
              meetingId={meeting.id}
              onChange={refresh}
              part="notes"
            />
          </>
        )
      case 'minutes':
        return (
          <>
            {meeting.date > today && !progress?.notes?.ended && !progress?.minutes && (
              <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
                The minutes will appear here after the meeting.
              </div>
            )}
            {/* #minutes (e.g. right after "End the meeting") opens both cards. */}
            <div id="minutes" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <MeetingNotesPanel
                key={`m${tick}`}
                meetingId={meeting.id}
                onChange={refresh}
                part="minutes"
              />
              <MinutesApprovalCard key={`a${tick}`} meetingId={meeting.id} onChange={refresh} />
            </div>
          </>
        )
    }
  }

  return (
    <main
      style={{
        maxWidth: 1440,
        margin: '0 auto',
        padding: '32px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      {/* Two columns on wide screens: the meeting on the left, "My notes" kept in view on the
          right (board members mostly work in their notes). One column on tablets. */}
      <style>
        {'.meeting-split { display: grid; grid-template-columns: minmax(0, 1fr) 420px; gap: 24px; align-items: start }' +
          '.meeting-main { display: flex; flex-direction: column; gap: 20px; min-width: 0 }' +
          '.meeting-notes { position: static }' + // full height, never cut off inside a scroll box
          '@media (max-width: 1100px) { .meeting-split { grid-template-columns: 1fr }' +
          ' .meeting-notes { position: static; max-height: none; overflow: visible } }'}
      </style>
      <Link
        to="/meetings"
        style={{
          alignSelf: 'flex-start',
          border: `1px solid ${colors.borderStrong}`,
          background: '#fff',
          borderRadius: 9,
          minHeight: 44,
          display: 'inline-flex',
          alignItems: 'center',
          padding: '0 16px',
          fontSize: 15,
          color: colors.ink,
          textDecoration: 'none',
        }}
      >
        ← Meetings
      </Link>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span
          style={{
            alignSelf: 'flex-start',
            fontSize: 14,
            fontWeight: 600,
            padding: '3px 11px',
            borderRadius: 14,
            // Green when done (minutes approved / agenda published); amber while work is pending.
            color: DONE.includes(meeting.status) ? pill.green.fg : pill.amber.fg,
            background: DONE.includes(meeting.status) ? pill.green.bg : pill.amber.bg,
          }}
        >
          {meeting.status}
        </span>
        <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0 }}>{meeting.title}</h1>
        <div style={{ fontSize: 18, color: colors.secondary }}>
          {meeting.when}
          {meeting.time_range && ` · ${meeting.time_range}`}
        </div>
        {meeting.dinner && (
          <div style={{ fontSize: 18, color: colors.secondary }}>{meeting.dinner}</div>
        )}
      </div>

      <div className="meeting-split">
        <div className="meeting-main">
          {meeting.scheduled ? (
            stepView ? (
              <MeetingSteps
                progress={progress}
                shown={shown}
                onChoose={(i) => setParams({ tab: stepView.steps[i].id }, { replace: true })}
                body={stepBody}
              />
            ) : (
              <PageLoading />
            )
          ) : (
            <>
              {/* Agenda and Minutes of meeting as tabs (meetings from the papers). Every panel stays
              mounted (only hidden), so switching tabs never loses a form in progress. */}
              <div
                role="tablist"
                aria-label="Meeting sections"
                style={{
                  display: 'flex',
                  gap: 6,
                  flexWrap: 'wrap',
                  borderBottom: `2px solid ${colors.border}`,
                }}
              >
                {tabs.map((t, i) => {
                  const on = t.id === tab
                  return (
                    <button
                      key={t.id}
                      id={`tab-${t.id}`}
                      role="tab"
                      aria-selected={on}
                      aria-controls={`panel-${t.id}`}
                      tabIndex={on ? 0 : -1}
                      onClick={() => choose(t.id)}
                      onKeyDown={(e) => {
                        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
                        if (!step) return
                        const next = tabs[(i + step + tabs.length) % tabs.length].id
                        choose(next)
                        document.getElementById(`tab-${next}`)?.focus()
                      }}
                      style={{
                        minHeight: 54,
                        padding: '0 14px', // four tabs fit on one line beside "My notes"
                        marginBottom: -2,
                        border: 'none',
                        borderBottom: `4px solid ${on ? colors.primary : 'transparent'}`,
                        borderRadius: '10px 10px 0 0',
                        background: on ? colors.primaryTint : 'transparent',
                        color: on ? colors.primary : colors.secondary,
                        fontSize: 17,
                        fontWeight: 600,
                        fontFamily: 'inherit',
                        cursor: 'pointer',
                      }}
                    >
                      {t.label}
                    </button>
                  )
                })}
              </div>
              {tabs.map((t) => (
                <section
                  key={t.id}
                  id={`panel-${t.id}`}
                  role="tabpanel"
                  aria-labelledby={`tab-${t.id}`}
                  hidden={t.id !== tab}
                  style={{
                    display: t.id === tab ? 'flex' : 'none',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  {t.body}
                </section>
              ))}
            </>
          )}

          <SavedNotesList notes={notes} items={noteItems} />
        </div>
        <aside className="meeting-notes" aria-label="Private notes">
          {meeting.scheduled && <StandInNotes meetingId={meeting.id} />}
          <PersonalNotesPanel notes={notes} items={noteItems} />
        </aside>
      </div>

      {viewing && <DocumentViewer file={viewing} onClose={() => setViewing(null)} />}
    </main>
  )
}
