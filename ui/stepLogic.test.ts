import { stepFor, stepsFor, type Progress } from './stepLogic'

const base: Progress = {
  past: false,
  agenda: null,
  myReport: null,
  reviewer: null,
  consolidator: false,
  invitation: { canSend: false, invited: false, sentToMe: false, answered: false },
  agendaVote: { canVote: false, answered: false, open: false, waiting: null },
  notes: { canTake: false, started: false, ended: false },
  minutes: null,
}
const ids = (p: Progress) => stepsFor(p).steps.map((s) => s.id)
const at = (p: Progress) => {
  const { steps, current } = stepsFor(p)
  return steps[current].id
}

const chair = (over: Partial<Progress> = {}): Progress => ({
  ...base,
  agenda: { canEdit: true, published: false, changed: false },
  reviewer: null, // the COO reviews the reports, not the chair (404)
  invitation: { canSend: true, invited: false, sentToMe: true, answered: false },
  agendaVote: { canVote: false, answered: false, open: false, waiting: 10 },
  ...over,
})

test('the chair: agenda, invitation, answers, meeting day, minutes', () => {
  expect(ids(chair())).toEqual(['agenda', 'invitation', 'agenda-check', 'meeting', 'minutes'])
  expect(at(chair())).toBe('agenda') // draft agenda
  // Agenda first, then the invitation (client request, 21 Dec 2026).
  expect(stepsFor(chair()).steps[1].todo).toMatch(/^Publish the agenda first/)
  const published = { canEdit: true, published: true, changed: false }
  expect(stepsFor(chair({ agenda: published })).steps[1].todo).toBe(
    'Send the invitation to the board.',
  )
  // Published, no invitation yet: send it.
  expect(at(chair({ agenda: published }))).toBe('invitation')
  // Changed after publishing: back to the agenda.
  expect(at(chair({ agenda: { ...published, changed: true } }))).toBe('agenda')
  // Minutes with the chair: approve.
  const late = chair({
    agenda: published,
    invitation: { canSend: true, invited: true, sentToMe: true, answered: true },
    notes: { canTake: false, started: true, ended: true },
    minutes: { status: 'with_chair', canSend: false, canApprove: true },
  })
  expect(at(late)).toBe('minutes')
  expect(stepsFor(late).steps.slice(-1)[0].todo).toBe(
    'Read the minutes, then approve them or return them with a reason.',
  )
})

test('the note-taker: invitation, agenda question, meeting day, minutes', () => {
  const sec = (over: Partial<Progress> = {}): Progress => ({
    ...base,
    invitation: { canSend: false, invited: true, sentToMe: true, answered: true },
    notes: { canTake: true, started: false, ended: false },
    ...over,
  })
  expect(ids(sec())).toEqual(['invitation', 'agenda-check', 'meeting', 'minutes'])
  expect(at(sec())).toBe('meeting')
  expect(stepsFor(sec()).steps[2].label).toBe('Meeting day')
  const ended = sec({
    notes: { canTake: true, started: true, ended: true },
    minutes: { status: 'draft', canSend: true, canApprove: false },
  })
  expect(at(ended)).toBe('minutes')
  expect(stepsFor(ended).steps.find((s) => s.id === 'meeting')?.done).toBe(true)
})

test('the COO: reports to review first, and no report of his own', () => {
  const coo: Progress = {
    ...base,
    reviewer: { packSent: false, received: 2, total: 4 },
    consolidator: true,
    agendaVote: { canVote: true, answered: false, open: false, waiting: null },
  }
  expect(ids(coo)).toEqual(['reports', 'invitation', 'agenda-check', 'meeting', 'minutes'])
  expect(at(coo)).toBe('reports')
  expect(stepsFor(coo).steps[0].todo).toContain('2 of 4 reports received')
})

test('an executive: my report, then the invitation and the agenda question', () => {
  const exec = (over: Partial<Progress> = {}): Progress => ({
    ...base,
    myReport: { status: 'requested', due: 'February 1, 2027' },
    agendaVote: { canVote: true, answered: false, open: false, waiting: null },
    ...over,
  })
  expect(ids(exec())).toEqual(['report', 'invitation', 'agenda-check', 'meeting', 'minutes'])
  expect(at(exec())).toBe('report')
  expect(stepsFor(exec()).steps[0].todo).toBe('Write your report and send it by February 1, 2027.')
  const sentAndInvited = exec({
    myReport: { status: 'submitted', due: 'x' },
    invitation: { canSend: false, invited: true, sentToMe: true, answered: false },
    agendaVote: { canVote: true, answered: false, open: true, waiting: null },
  })
  expect(at(sentAndInvited)).toBe('invitation')
  expect(at(exec({ myReport: { status: 'returned', due: 'x' } }))).toBe('report')
})

test('a board member: invitation, agenda question, papers and notes, minutes', () => {
  const member = (over: Partial<Progress> = {}): Progress => ({
    ...base,
    agendaVote: { canVote: true, answered: false, open: false, waiting: null },
    ...over,
  })
  expect(ids(member())).toEqual(['invitation', 'agenda-check', 'meeting', 'minutes'])
  expect(stepsFor(member()).steps[2].label).toBe('Papers and notes')
  // Nothing to do yet (not invited): opens at the first step not done, and nothing is ticked.
  expect(at(member())).toBe('invitation')
  expect(stepsFor(member()).steps.every((s) => !s.done)).toBe(true)
  const answered = member({
    invitation: { canSend: false, invited: true, sentToMe: true, answered: true },
    agendaVote: { canVote: true, answered: false, open: true, waiting: null },
  })
  expect(at(answered)).toBe('agenda-check')
  const allDone = member({
    invitation: { canSend: false, invited: true, sentToMe: true, answered: true },
    agendaVote: { canVote: true, answered: true, open: true, waiting: null },
    notes: { canTake: false, started: true, ended: true },
    minutes: { status: 'approved', canSend: false, canApprove: false },
  })
  expect(at(allDone)).toBe('minutes')
  expect(stepsFor(allDone).steps.every((s) => s.done)).toBe(true)
})

test('old links and #hashes open the right step', () => {
  const { steps } = stepsFor({
    ...base,
    myReport: { status: 'requested', due: 'x' },
    agendaVote: { canVote: true, answered: false, open: false, waiting: null },
  })
  expect(steps[stepFor(steps, 'invitation', '')].id).toBe('invitation')
  expect(steps[stepFor(steps, 'minutes', '')].id).toBe('minutes')
  expect(steps[stepFor(steps, 'agenda-check', '')].id).toBe('agenda-check')
  expect(steps[stepFor(steps, 'agenda', '')].id).toBe('meeting') // no agenda step for them
  expect(steps[stepFor(steps, null, '#report')].id).toBe('report')
  expect(steps[stepFor(steps, null, '#minutes')].id).toBe('minutes')
  expect(stepFor(steps, null, '')).toBe(-1)
  expect(stepFor(steps, 'nonsense', '')).toBe(-1)
})

test('a person keeps the same steps from the draft agenda to the minutes', () => {
  // Before publishing nobody can answer yet (no version, no results): the step is there anyway.
  const draft: Progress = {
    ...base,
    agendaVote: { canVote: false, answered: false, open: false, waiting: null },
  }
  expect(ids(draft)).toEqual(['invitation', 'agenda-check', 'meeting', 'minutes'])
  expect(stepsFor(draft).steps[1].wait).toBe(true)
  const editor = chair({
    agendaVote: { canVote: false, answered: false, open: false, waiting: null },
  })
  expect(stepsFor(editor).steps.find((s) => s.id === 'agenda-check')?.label).toBe(
    'Answers about the agenda',
  )
})

test('the tour\'s "report" link opens My report or Reports to review', () => {
  const exec = stepsFor({ ...base, myReport: { status: 'requested', due: 'x' } }).steps
  expect(exec[stepFor(exec, 'report', '')].id).toBe('report')
  const coo = stepsFor({
    ...base,
    consolidator: true,
    reviewer: { packSent: false, received: 1, total: 4 },
  }).steps
  expect(coo[stepFor(coo, 'report', '')].id).toBe('reports')
})

test('a board member sees the meeting day ticked once the minutes are with the chair', () => {
  const { steps } = stepsFor({
    ...base,
    notes: null, // the note-taking status is not theirs to see
    minutes: { status: 'with_chair', canSend: false, canApprove: false },
  })
  expect(steps.find((s) => s.id === 'meeting')?.done).toBe(true)
  expect(steps.find((s) => s.id === 'minutes')?.done).toBe(false)
})

test('a member asks for a change: the chair has something to do in "Answers about the agenda"', () => {
  const asked = chair({
    agenda: { canEdit: true, published: true, changed: false },
    invitation: { canSend: true, invited: true, sentToMe: true, answered: true },
    agendaVote: { canVote: false, answered: false, open: true, waiting: 6, changeAsked: 2 },
  })
  const { steps, current } = stepsFor(asked)
  expect(steps[current].id).toBe('agenda-check')
  expect(steps[current].wait).toBe(false)
  expect(steps[current].todo).toBe(
    '2 board members ask for a change. Read the reasons, change the agenda and publish the changes.',
  )
})

test('in order: publish the agenda, send the invitation, then the rest (client request)', () => {
  const locked = (p: Progress) =>
    stepsFor(p)
      .steps.filter((s) => s.lock)
      .map((s) => s.id)
  const published = { canEdit: true, published: true, changed: false }
  const invited = { canSend: true, invited: true, sentToMe: true, answered: false }
  // Draft agenda: everything after it is locked.
  expect(locked(chair())).toEqual(['invitation', 'agenda-check', 'meeting', 'minutes'])
  // Published, not invited: the invitation is open, the rest is locked.
  expect(locked(chair({ agenda: published }))).toEqual(['agenda-check', 'meeting', 'minutes'])
  // Both done: nothing locked.
  expect(locked(chair({ agenda: published, invitation: invited }))).toEqual([])
  // An item added after the invitation went out: publish the new version first.
  const changed = chair({ agenda: { ...published, changed: true }, invitation: invited })
  expect(locked(changed)).toEqual(['invitation', 'agenda-check', 'meeting', 'minutes'])
  expect(stepsFor(changed).steps[1].lock!.why).toMatch(/Publish the new version first \(step 1\)/)
  expect(at(changed)).toBe('agenda')
  // Never on or after the meeting day: the notes and minutes must stay open.
  expect(locked(chair({ past: true }))).toEqual([])
  expect(locked(chair({ notes: { canTake: false, started: true, ended: true } }))).toEqual([])
  // Board members are never locked.
  expect(stepsFor(base).steps.some((s) => s.lock)).toBe(false)
})
