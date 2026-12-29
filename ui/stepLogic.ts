// The meeting page as steps (17 Dec 2026): each person sees only the steps they take part in,
// worked out from what the API already says they can do — so when the note-taking is handed to
// someone else, the steps follow. A step is ticked only when the data shows it is done.
import { useEffect, useState } from 'react'
import { api } from '../api'

export type StepId =
  'report' | 'reports' | 'agenda' | 'invitation' | 'agenda-check' | 'meeting' | 'minutes'

export type Progress = {
  past: boolean // the meeting day has come
  agenda: { canEdit: boolean; published: boolean; changed: boolean } | null
  myReport: { status: 'requested' | 'submitted' | 'returned' | 'accepted'; due: string } | null
  reviewer: { packSent: boolean; received: number; total: number } | null // GET reports answered
  consolidator: boolean // the COO
  invitation: { canSend: boolean; invited: boolean; sentToMe: boolean; answered: boolean } | null
  agendaVote: {
    canVote: boolean
    answered: boolean
    open: boolean
    waiting: number | null
    changeAsked?: number // members who said it needs a change
  } | null
  notes: { canTake: boolean; started: boolean; ended: boolean } | null
  minutes: {
    status: 'draft' | 'with_chair' | 'approved'
    canSend: boolean
    canApprove: boolean
  } | null
}

export type Step = {
  id: StepId
  label: string
  done: boolean
  wait: boolean // nothing for this person to do yet
  todo: string // one plain sentence: what to do now, or what happens next
  // Not open yet: an earlier step (index `gate`) must be finished first, and `why` says so.
  lock?: { gate: number; why: string }
}

export function stepsFor(p: Progress): { steps: Step[]; current: number } {
  const steps: Step[] = []
  // Board members can't see the note-taking status: minutes on their way also mean it ended.
  const ended = !!p.notes?.ended || (!!p.minutes && p.minutes.status !== 'draft')
  const approved = p.minutes?.status === 'approved'

  if (p.myReport) {
    const sent = p.myReport.status === 'submitted' || p.myReport.status === 'accepted'
    steps.push({
      id: 'report',
      label: 'My report',
      done: sent,
      wait: false,
      todo:
        p.myReport.status === 'returned'
          ? 'Your report was returned. Read the reason, change it and send it again.'
          : sent
            ? p.myReport.status === 'accepted'
              ? 'Your report was accepted. Nothing more to do here.'
              : 'Your report is sent. You will be told when it is accepted or returned.'
            : `Write your report and send it by ${p.myReport.due}.`,
    })
  }

  if (p.reviewer && p.consolidator) {
    const { packSent, received, total } = p.reviewer
    steps.push({
      id: 'reports',
      label: 'Reports to review',
      done: packSent,
      wait: !packSent && received === 0,
      todo: packSent
        ? 'The consolidated report is sent to the chair.'
        : received === 0
          ? `No reports received yet (0 of ${total}). You will be told when one arrives.`
          : `${received} of ${total} reports received. Accept or return each one, then send the consolidated report to the chair.`,
    })
  }

  if (p.agenda?.canEdit) {
    const done = p.agenda.published && !p.agenda.changed
    steps.push({
      id: 'agenda',
      label: 'Agenda',
      done,
      wait: false,
      todo: !p.agenda.published
        ? 'Add the agenda items and supporting files, then publish the agenda.'
        : p.agenda.changed
          ? 'You changed the agenda after publishing. Publish the changes so the board sees them.'
          : 'The agenda is published. Edit it if something changes.',
    })
  }

  if (p.invitation) {
    const inv = p.invitation
    if (inv.canSend) {
      steps.push({
        id: 'invitation',
        label: 'Invitation',
        done: inv.invited,
        wait: !inv.invited && !p.agenda?.published,
        todo: inv.invited
          ? 'The invitation is sent. You can see who has answered.'
          : p.agenda?.published
            ? 'Send the invitation to the board.'
            : 'Publish the agenda first (step before this), then send the invitation to the board.',
      })
    } else {
      steps.push({
        id: 'invitation',
        label: 'Invitation',
        done: inv.answered,
        wait: !inv.sentToMe,
        todo: !inv.sentToMe
          ? 'The invitation has not been sent to you yet. You will be told when it is.'
          : inv.answered
            ? 'Your answer is saved. You can change it until the meeting.'
            : 'Say whether you will attend the meeting.',
      })
    }
  }

  // Always the same steps for a person, whatever the stage: who edits the agenda reads the
  // answers, everyone else answers (once the agenda is published and they are invited).
  if (p.agendaVote) {
    const v = p.agendaVote
    const asked = v.changeAsked ?? 0
    if (!p.agenda?.canEdit && (v.canVote || v.waiting === null)) {
      steps.push({
        id: 'agenda-check',
        label: 'Is the agenda okay?',
        done: v.answered || (p.past && !v.open),
        wait: !v.open,
        todo: v.answered
          ? 'Your answer about the agenda is saved.'
          : v.open
            ? 'Read the agenda and say whether it is okay.'
            : 'Nothing to answer yet. You can answer once the agenda is published and the invitation is sent.',
      })
    } else {
      steps.push({
        id: 'agenda-check',
        label: 'Answers about the agenda',
        done: !asked && (v.waiting === 0 || p.past),
        wait: !asked, // a change asked for: the agenda editor has something to do here
        todo: asked
          ? `${asked} board ${asked === 1 ? 'member asks' : 'members ask'} for a change. Read the reasons, change the agenda and publish the changes.`
          : v.waiting === null
            ? 'Board members answer here once the agenda is published and the invitation is sent.'
            : v.waiting === 0
              ? 'Every board member has answered about the agenda.'
              : 'See which board members say the agenda is okay or needs a change.',
      })
    }
  }

  const taker = !!p.notes?.canTake
  steps.push({
    id: 'meeting',
    label: p.agenda?.canEdit || taker ? 'Meeting day' : 'Papers and notes',
    done: ended,
    wait: !taker,
    todo: ended
      ? 'The meeting has ended. The notes are now the draft minutes.'
      : taker
        ? p.notes?.started
          ? 'Continue taking the notes. When the meeting is over, end the meeting.'
          : 'On the meeting day, take the notes for each agenda item.'
        : 'Read the agenda and papers, and keep your own private notes on the right.',
  })

  const m = p.minutes
  steps.push({
    id: 'minutes',
    label: 'Minutes',
    done: approved,
    wait: !(m?.canSend || m?.canApprove),
    todo: approved
      ? 'The chair approved the minutes.'
      : m?.canApprove
        ? 'Read the minutes, then approve them or return them with a reason.'
        : m?.canSend
          ? 'Check the draft minutes and send them to the chair for approval.'
          : m?.status === 'with_chair'
            ? 'The minutes are with the chair for approval.'
            : ended
              ? 'The secretary is checking the draft minutes.'
              : 'The minutes appear here after the meeting.',
  })

  // The chair and secretary go in order (client request, 21 Dec 2026): publish the agenda, then
  // send the invitation, then the rest. A change to the agenda after that must be published
  // again before moving on. Not on or after the meeting day: notes and minutes are never blocked.
  if (!p.past && !ended) {
    const gate = steps.findIndex(
      (s) =>
        (s.id === 'agenda' && !s.done) ||
        (s.id === 'invitation' && !!p.invitation?.canSend && !p.invitation.invited),
    )
    if (gate >= 0) {
      const n = gate + 1
      const why =
        steps[gate].id === 'invitation'
          ? `Send the invitation first (step ${n}). Then you can go on.`
          : p.agenda?.published
            ? `The agenda has changes that are not published. Publish the new version first (step ${n}).`
            : `Publish the agenda first (step ${n}). Then you can send the invitation.`
      for (let i = gate + 1; i < steps.length; i++) steps[i].lock = { gate, why }
    }
  }

  // Open at the first step this person can do now; otherwise the first not done; else the last.
  let current = steps.findIndex((s) => !s.done && !s.wait)
  if (current < 0) current = steps.findIndex((s) => !s.done)
  if (current < 0) current = steps.length - 1
  return { steps, current: open(steps, current) }
}

// A locked step can't be shown: the step that holds it is shown instead.
export function open(steps: Step[], i: number): number {
  return steps[i]?.lock ? steps[i].lock!.gate : i
}

// Old links (?tab=…) and #hashes in stored messages and the guided tour: the step to show.
export function stepFor(steps: Step[], tab: string | null, hash: string): number {
  const has = (id: StepId) => steps.findIndex((s) => s.id === id)
  if (hash === '#report' || tab === 'report' || tab === 'reports')
    return Math.max(has('report'), has('reports'))
  if (hash === '#minutes') return has('minutes')
  if (!tab) return -1
  const direct = has(tab as StepId)
  if (direct >= 0) return direct
  if (tab === 'agenda') return has('meeting') // no agenda step: the agenda is in "Papers and notes"
  if (tab === 'agenda-check') return has('invitation')
  return -1
}

// What this person has done so far, from the same API calls the panels make. null = loading
// (or not a meeting scheduled in the app: meetingId null).
export function useMeetingProgress(meetingId: string | null, past: boolean, reload: number) {
  const [progress, setProgress] = useState<Progress | null>(null)
  useEffect(() => {
    if (!meetingId) return
    let live = true
    const get = <T>(p: Promise<T>) => p.catch(() => null)
    Promise.all([
      get(api.scheduledAgenda(meetingId)),
      get(api.myReport(meetingId)),
      get(api.allReports(meetingId)),
      get(api.assistantReports()),
      get(api.invitation(meetingId)),
      get(api.agendaVote(meetingId)),
      get(api.liveNotesStatus(meetingId)),
      get(api.minutesApproval(meetingId)),
    ]).then(([agenda, mine, all, assistant, inv, vote, notes, minutes]) => {
      if (!live) return
      setProgress({
        past,
        agenda: agenda && {
          canEdit: agenda.can_edit,
          published: agenda.published_version != null,
          changed: !!agenda.has_unpublished_changes,
        },
        myReport: mine && { status: mine.status, due: mine.due },
        reviewer: all && { packSent: !!all.pack, received: all.received, total: all.total },
        consolidator: !!assistant?.can_send_consolidated,
        invitation: inv && {
          canSend: inv.can_send,
          invited: !!inv.invited_at,
          sentToMe: !!inv.invited_at && inv.invited !== false,
          answered: !!inv.mine,
        },
        agendaVote: vote && {
          canVote: vote.can_vote,
          answered: !!vote.mine,
          open: vote.version != null && vote.invitation_sent !== false,
          waiting: vote.results ? vote.results.waiting : null,
          changeAsked: vote.results?.no ?? 0,
        },
        notes: notes && {
          canTake: notes.can_take_notes,
          started: notes.started,
          ended: notes.ended,
        },
        minutes: minutes && {
          status: minutes.status,
          canSend: minutes.can_send,
          canApprove: minutes.can_approve,
        },
      })
    })
    return () => {
      live = false
    }
  }, [meetingId, past, reload])
  return progress
}
