import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { api } from '../api'
import { RealMeetingPage } from './RealMeetingPage'

// The panels inside the steps have their own tests; here they are stand-ins.
vi.mock('../ui/ScheduledAgenda', () => ({
  ScheduledAgenda: ({ onChange }: { onChange: () => void }) => (
    <div>
      Agenda editor<button onClick={onChange}>Agenda changed (test)</button>
    </div>
  ),
}))
vi.mock('../ui/Invitation', () => ({ InvitationPanel: () => <div>Who is coming</div> }))
vi.mock('../ui/MeetingNotesPanel', () => ({
  MeetingNotesPanel: ({ part }: { part?: string }) => <div>Meeting {part}</div>,
}))
vi.mock('../ui/MinutesApprovalCard', () => ({ MinutesApprovalCard: () => null }))
// Counts how often the reports panel is built: a refresh must not rebuild it (its open card
// would close). Its button stands for "Accept into the pack".
const reportPanelMounts = vi.hoisted(() => ({ n: 0 }))
vi.mock('../ui/ExecutiveReportsPanel', async () => {
  const { useEffect } = await import('react')
  return {
    ExecutiveReportsPanel: ({ onChange }: { onChange: () => void }) => {
      useEffect(() => {
        reportPanelMounts.n += 1
      }, [])
      return <button onClick={onChange}>Accept into the pack (test)</button>
    },
  }
})
vi.mock('../ui/AgendaVote', () => ({
  AgendaVotePanel: ({ empty }: { empty?: React.ReactNode }) => (
    <div>
      Agenda answers
      {empty}
    </div>
  ),
}))
vi.mock('../ui/PersonalNotesPanel', () => ({
  usePersonalNotes: () => ({}),
  PersonalNotesPanel: () => null,
  SavedNotesList: () => null,
}))

const scheduled = {
  id: 'feb',
  title: '1st board meeting',
  folder: '',
  date: '2099-02-17', // always upcoming, whatever today is
  when: 'Wednesday, February 17, 2027 · 1:00 PM',
  status: 'Agenda in draft',
  agenda: [],
  time_range: null,
  scheduled: true,
}

function open(path: string, meeting: object = scheduled) {
  vi.spyOn(api, 'realMeeting').mockResolvedValue(meeting as never)
  vi.spyOn(api, 'documents').mockResolvedValue([])
  vi.spyOn(api, 'realMeetingDecisions').mockResolvedValue([])
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/real-meetings/:id" element={<RealMeetingPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => vi.restoreAllMocks())

// What the signed-in person can do on this meeting: the steps are worked out from these.
const nope = () => Promise.reject(new Error('Not found'))
function as(
  who: 'chair' | 'member',
  over: { published?: boolean; no?: number; invited?: boolean } = {},
) {
  const chair = who === 'chair'
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue({
    can_edit: chair,
    published_version: over.published ? 1 : null,
  } as never)
  vi.spyOn(api, 'myReport').mockImplementation(nope)
  vi.spyOn(api, 'allReports').mockImplementation(nope) // only the COO reviews the reports
  vi.spyOn(api, 'assistantReports').mockResolvedValue({ can_send_consolidated: false } as never)
  vi.spyOn(api, 'invitation').mockResolvedValue({
    can_send: chair,
    invited_at: over.invited ? '2099-01-10T10:00:00Z' : null,
    mine: null,
  } as never)
  vi.spyOn(api, 'agendaVote').mockResolvedValue({
    version: null,
    can_vote: !chair,
    mine: null,
    ...(chair ? { results: { yes: 0, no: over.no ?? 0, waiting: 10, rows: [] } } : {}),
  } as never)
  vi.spyOn(api, 'liveNotesStatus').mockImplementation(nope)
  vi.spyOn(api, 'minutesApproval').mockImplementation(nope)
}
const stepNames = () =>
  within(screen.getByRole('navigation', { name: 'Meeting steps' }))
    .getAllByRole('button')
    .map((b) => b.textContent)

test('the chair opens at the agenda step; the next steps stay locked until it is published', async () => {
  as('chair')
  open('/real-meetings/feb')
  await screen.findByRole('navigation', { name: 'Meeting steps' }, { timeout: 5000 })
  expect(stepNames()).toEqual([
    '1Agenda',
    '🔒Invitation',
    '🔒Answers about the agenda',
    '🔒Meeting day',
    '🔒Minutes',
  ])
  expect(screen.getByRole('button', { name: 'Step 1: Agenda' })).toHaveAttribute(
    'aria-current',
    'step',
  )
  expect(screen.getByText(/Add the agenda items and supporting files/)).toBeVisible()
  expect(screen.getByText('Agenda editor')).toBeVisible()
  // Next and the step bar say what to do first, and stay on the agenda.
  expect(screen.getByRole('status')).toHaveTextContent(
    'Publish the agenda first (step 1). Then you can send the invitation.',
  )
  fireEvent.click(screen.getByRole('button', { name: '🔒 Next: Invitation →' }))
  fireEvent.click(screen.getByRole('button', { name: 'Step 4: Meeting day (locked)' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Publish the agenda first')
  expect(screen.getByRole('button', { name: 'Step 1: Agenda' })).toHaveAttribute(
    'aria-current',
    'step',
  )
  expect(screen.getByText('Agenda editor')).toBeVisible()
})

test('publishing clears the "publish first" message and opens the invitation', async () => {
  as('chair')
  open('/real-meetings/feb')
  await screen.findByRole('navigation', { name: 'Meeting steps' }, { timeout: 5000 })
  fireEvent.click(screen.getByRole('button', { name: 'Step 2: Invitation (locked)' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Publish the agenda first')
  as('chair', { published: true }) // the chair publishes
  fireEvent.click(screen.getByRole('button', { name: 'Agenda changed (test)' }))
  const next = await screen.findByRole('button', { name: 'Next: Invitation →' })
  expect(screen.queryByText(/Publish the agenda first/)).toBeNull()
  fireEvent.click(next)
  expect(screen.getByRole('button', { name: 'Step 2: Invitation' })).toHaveAttribute(
    'aria-current',
    'step',
  )
})

test('a link to a locked step opens the step that holds it', async () => {
  as('chair', { published: true }) // published, invitation not sent yet
  open('/real-meetings/feb?tab=minutes')
  await screen.findByRole('navigation', { name: 'Meeting steps' }, { timeout: 5000 })
  expect(screen.getByRole('button', { name: 'Step 2: Invitation' })).toHaveAttribute(
    'aria-current',
    'step',
  )
  expect(screen.getByRole('status')).toHaveTextContent('Send the invitation first (step 2).')
})

test('agenda published and invitation sent: the chair moves with Next and Back', async () => {
  as('chair', { published: true, invited: true })
  open('/real-meetings/feb?tab=agenda')
  await screen.findByRole('navigation', { name: 'Meeting steps' }, { timeout: 5000 })
  expect(stepNames().some((n) => n?.includes('🔒'))).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Next: Invitation →' }))
  expect(screen.getByRole('button', { name: /^Step 2: Invitation/ })).toHaveAttribute(
    'aria-current',
    'step',
  )
  expect(screen.getByText('Who is coming')).toBeVisible()
  // Every step stays mounted (only hidden), so nothing typed there is lost.
  expect(screen.getByText('Agenda editor')).not.toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Step 4: Meeting day' }))
  fireEvent.click(screen.getByRole('button', { name: '← Back: Answers about the agenda' }))
  fireEvent.click(screen.getByRole('button', { name: /^← Back: Invitation/ }))
  fireEvent.click(screen.getByRole('button', { name: '← Back: Agenda' }))
  expect(screen.getByText('Agenda editor')).toBeVisible()
})

test('a board member has their own steps, with the agenda under "Papers and notes"', async () => {
  as('member')
  open('/real-meetings/feb')
  await screen.findByRole('navigation', { name: 'Meeting steps' }, { timeout: 5000 })
  expect(stepNames()).toEqual([
    '1Invitation',
    '2Is the agenda okay?',
    '3Papers and notes',
    '4Minutes',
  ])
  // Not invited yet: nothing to do, so it opens at the first step and says what happens next.
  expect(screen.getByText(/has not been sent to you yet/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Step 3: Papers and notes' }))
  expect(screen.getByText('Agenda editor')).toBeVisible()
  expect(screen.getByText('Meeting notes')).toBeVisible()
  expect(screen.getByText('Meeting minutes')).not.toBeVisible() // in the Minutes step
})

test('a link can open the Minutes step', async () => {
  as('member')
  open('/real-meetings/feb?tab=minutes')
  expect(
    await screen.findByRole('button', { name: 'Step 4: Minutes' }, { timeout: 5000 }),
  ).toHaveAttribute('aria-current', 'step')
  expect(screen.getByText('The minutes will appear here after the meeting.')).toBeVisible()
  expect(screen.getByText('Meeting minutes')).toBeVisible()
})

test('a past meeting from the papers has Agenda and Minutes tabs, no Invitation', async () => {
  open('/real-meetings/nov?tab=invitation', {
    ...scheduled,
    id: 'nov',
    title: '4th Board Meeting',
    folder: '4th Board Meeting November 18 2026',
    date: '2026-11-18',
    status: 'Minutes approved',
    scheduled: false,
  })
  const tabs = await screen.findAllByRole('tab')
  expect(tabs.map((t) => t.textContent)).toEqual(['Agenda', 'Minutes of meeting'])
  // No such tab here: it lands on Agenda.
  expect(screen.getByRole('tab', { name: 'Agenda' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByText('There is no agenda for this meeting in the app.')).toBeVisible()
})

test('the meeting page has no Papers list (files are in Documents)', async () => {
  vi.spyOn(api, 'realMeeting').mockResolvedValue({ ...scheduled, folder: 'F' } as never)
  vi.spyOn(api, 'documents').mockResolvedValue([
    { group: 'F', docs: [{ id: '1', name: 'CFO report.pdf' }] },
  ] as never)
  vi.spyOn(api, 'realMeetingDecisions').mockResolvedValue([])
  as('member')
  render(
    <MemoryRouter initialEntries={['/real-meetings/feb']}>
      <Routes>
        <Route path="/real-meetings/:id" element={<RealMeetingPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByRole('navigation', { name: 'Meeting steps' }, { timeout: 5000 })
  expect(screen.queryByText('Papers')).toBeNull()
  expect(screen.queryByText('CFO report.pdf')).toBeNull()
})

test('members ask for a change: "Change the agenda" takes the chair to the Agenda step', async () => {
  as('chair', { published: true, invited: true, no: 2 })
  open('/real-meetings/feb?tab=agenda-check')
  await screen.findByRole('navigation', { name: 'Meeting steps' }, { timeout: 5000 })
  expect(screen.getByText('2 board members ask for a change to the agenda.')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Change the agenda →' }))
  expect(await screen.findByRole('button', { name: /^Step 1: Agenda/ })).toHaveAttribute(
    'aria-current',
    'step',
  )
  expect(screen.getByText('Agenda editor')).toBeVisible()
})

test('accepting a report does not rebuild the reports panel, so its card stays open', async () => {
  // The COO: reviews the reports and sends the consolidated one.
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue({ can_edit: false } as never)
  vi.spyOn(api, 'myReport').mockImplementation(nope)
  vi.spyOn(api, 'allReports').mockResolvedValue({ pack: null, received: 2, total: 4 } as never)
  vi.spyOn(api, 'assistantReports').mockResolvedValue({ can_send_consolidated: true } as never)
  vi.spyOn(api, 'invitation').mockImplementation(nope)
  vi.spyOn(api, 'agendaVote').mockImplementation(nope)
  vi.spyOn(api, 'liveNotesStatus').mockImplementation(nope)
  vi.spyOn(api, 'minutesApproval').mockImplementation(nope)
  open('/real-meetings/feb?tab=reports')
  const accept = await screen.findByRole('button', { name: 'Accept into the pack (test)' })
  const before = reportPanelMounts.n
  fireEvent.click(accept)
  fireEvent.click(accept)
  await screen.findByRole('button', { name: 'Accept into the pack (test)' })
  expect(reportPanelMounts.n).toBe(before)
})
