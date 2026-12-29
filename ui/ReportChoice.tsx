// After someone answers an invitation: if they owe a report for that meeting, ask how they want to
// write it — with the assistant (Generate a report) or by uploading their own file on the meeting
// page. Hidden when nothing is due (and with FEATURE_BOARD_CYCLE off the report calls 404).
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { scrollToReport } from './ExecutiveReportsPanel'
import { DragBar } from './DragBar'
import { markReportNoticeOpened } from './notices'
import { useDrag } from './useDrag'
import { buttonStyle, cardStyle, colors, shadow } from './theme'

// Where "Write it with the assistant" goes, or null when no report is due: an executive with a
// report requested or sent back (never the COO, who consolidates) — and not once their
// consolidated report went from Generate a report. A draft already started for the meeting
// (e.g. by "Add to supporting files") opens again rather than a second one starting.
export async function reportDue(meetingId: string): Promise<string | null> {
  const mine = await api
    .assistantReports()
    .then((l) => l.mine.filter((r) => r.meeting_id === meetingId))
    .catch(() => [])
  if (mine.some((r) => r.status !== 'draft' && r.kind === 'consolidated')) return null
  let due: boolean
  try {
    const r = await api.myReport(meetingId)
    due = r.status === 'requested' || r.status === 'returned'
  } catch {
    // No report of their own (the COO, who reviews the others' and writes the consolidated one
    // on the meeting page): no "how would you like to write it" pop-up (17 Dec 2026).
    due = false
  }
  if (!due) return null
  const draft = mine.filter((r) => r.status === 'draft').pop()
  return draft
    ? `/chat?report=${draft.id}`
    : `/chat?new=report&meeting=${encodeURIComponent(meetingId)}`
}

// inline: already inside a pop-up (the sign-in "Please answer" one), so no second backdrop.
export function ReportChoice({
  meetingId,
  aiLink,
  onClose,
  inline = false,
}: {
  meetingId: string
  aiLink: string
  onClose: () => void
  inline?: boolean
}) {
  const navigate = useNavigate()
  const drag = useDrag<HTMLDivElement>()
  // Either way the report is in hand: its "report is due" notice goes (23 Dec 2026).
  const go = (to: string) => {
    markReportNoticeOpened(meetingId)
    onClose()
    navigate(to)
  }
  const body = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ fontSize: 22, fontWeight: 600 }}>Your answer is saved</div>
      <div style={{ fontSize: 17, lineHeight: 1.6 }}>
        You have a report to send for this meeting. How would you like to write it?
      </div>
      <button style={buttonStyle(true)} onClick={() => go(aiLink)}>
        Write it with the assistant
      </button>
      <button
        style={buttonStyle(false)}
        onClick={() => {
          go(`/real-meetings/${encodeURIComponent(meetingId)}#report`)
          setTimeout(scrollToReport) // already on this meeting's page
        }}
      >
        Upload my own file
      </button>
      <button
        onClick={onClose}
        style={{
          ...buttonStyle(false),
          border: 'none',
          background: 'transparent',
          color: colors.secondary,
        }}
      >
        Decide later
      </button>
    </div>
  )
  if (inline) return body
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How will you write your report?"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1050,
        padding: 20,
      }}
    >
      <div
        ref={drag.box}
        style={{ ...cardStyle, width: '100%', maxWidth: 560, boxShadow: shadow.lg, ...drag.style }}
      >
        <DragBar handle={drag.handle} />
        {body}
      </div>
    </div>
  )
}
