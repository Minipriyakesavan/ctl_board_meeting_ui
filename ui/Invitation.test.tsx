import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import { api, type BoardMessage, type InvitationView, type Persona, type UserRow } from '../api'
import { InvitationPanel, PENDING_CHANGED, PendingPopup, usePending } from './Invitation'

// As App shows it: one list for the pop-up and the bell.
function Popup() {
  const w = usePending('ellis')
  return w.pending && w.open ? (
    <PendingPopup pending={w.pending} onDone={w.load} onLater={w.later} />
  ) : null
}

const view: InvitationView = {
  when: 'Tuesday, February 23, 2027 at 1:00 PM, New Albany office',
  dinner: 'Dinner: 6:30 PM at The Barn',
  has_dinner: true,
  invited_at: '2026-12-01T10:00:00+00:00',
  upcoming: true,
  google_link: 'https://calendar.google.com/calendar/render?action=TEMPLATE',
  mine: null,
  can_send: false,
}

afterEach(() => {
  localStorage.clear() // what the pop-up has shown is remembered per browser
  vi.restoreAllMocks()
  sessionStorage.clear()
})

test('a member answers yes, in person or virtual, and the dinner, and can save the date', async () => {
  vi.spyOn(api, 'invitation').mockResolvedValue(view)
  const answer = vi
    .spyOn(api, 'answerInvitation')
    .mockResolvedValue({ attending: 'yes', dinner: 'no', mode: 'in_person' })
  render(<InvitationPanel meetingId="m" />)

  expect(await screen.findByText(/New Albany office/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Outlook or Apple/ })).toHaveAttribute(
    'href',
    '/ctl-board-api/scheduled-meetings/m/calendar.ics',
  )
  const save = screen.getByRole('button', { name: 'Save my answer' })
  expect(save).toBeDisabled()
  expect(screen.queryByRole('group', { name: 'How will you attend?' })).toBeNull()
  fireEvent.click(screen.getAllByRole('button', { name: 'Yes' })[0])
  fireEvent.click(screen.getAllByRole('button', { name: 'No' })[1])
  // Yes asks how: the answer cannot be saved until In person or Virtual is chosen.
  expect(screen.getByRole('group', { name: 'How will you attend?' })).toBeInTheDocument()
  expect(save).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'In person' }))
  expect(screen.getByRole('button', { name: '✓ In person' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  fireEvent.click(save)
  await waitFor(() => expect(answer).toHaveBeenCalledWith('m', 'yes', 'no', 'in_person'))
  // The panel reloads after saving; the confirmation stays on screen.
  expect(await screen.findByRole('status')).toHaveTextContent('Your answer is saved.')
  expect(screen.queryByText('Who is coming')).toBeNull() // members don't see others' answers
})

test('a member left out of a selected invitation is told so, not asked', async () => {
  vi.spyOn(api, 'invitation').mockResolvedValue({ ...view, invited: false })
  render(<InvitationPanel meetingId="m" />)
  expect(
    await screen.findByText('The invitation for this meeting was not sent to you.'),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Save my answer' })).toBeNull()
})

const people = [
  { id: 'chair', name: 'C.K. Satyapriya', role: 'Board chair', active: true },
  { id: 'ellis', name: 'Bob Grote', role: 'Board member', active: true },
  { id: 'nair', name: 'Judy Huang', role: 'Board member', active: true },
  { id: 'gone', name: 'Old Member', role: 'Board member', active: false },
] as UserRow[]

function boardOf(me: string) {
  vi.spyOn(api, 'me').mockResolvedValue({ id: me } as Persona)
  vi.spyOn(api, 'users').mockResolvedValue(people)
}

const pdf = new File(['%PDF-1.4'], 'Agenda.pdf', { type: 'application/pdf' })
const pack = new File(['PK..'], 'Pack.docx')

test('the chair picks members, a guest and files, reviews them, then confirms and sends', async () => {
  boardOf('chair')
  vi.spyOn(api, 'invitation').mockResolvedValue({
    ...view,
    invited_at: null,
    can_send: true,
    answers: [],
  })
  const send = vi
    .spyOn(api, 'sendInvitation')
    .mockResolvedValue({ sent_to: 2, summary: 'Everyone can read it in the app.' })
  render(<InvitationPanel meetingId="m" />)

  // All board members is the default; the sender and inactive accounts are not counted.
  expect(await screen.findByRole('radio', { name: 'All board members (2)' })).toBeChecked()
  // Not sent yet: only "Invite the board and guests", open (client request, 21 Dec 2026).
  expect(screen.queryByText('Who is coming')).toBeNull()
  expect(screen.queryByText('When, and your answer')).toBeNull()
  fireEvent.click(screen.getByRole('radio', { name: 'Only the members I choose' }))
  const review = screen.getByRole('button', { name: 'Review before sending' })
  expect(review).toBeDisabled() // no one chosen yet
  expect(screen.queryByRole('checkbox', { name: /Old Member/ })).toBeNull()
  // "Everyone" ticks every member at once, and unticks them again (17 Dec 2026).
  fireEvent.click(screen.getByRole('checkbox', { name: 'Everyone' }))
  expect(screen.getByRole('checkbox', { name: /Bob Grote/ })).toBeChecked()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Everyone' }))
  expect(screen.getByRole('checkbox', { name: /Bob Grote/ })).not.toBeChecked()
  fireEvent.click(screen.getByRole('checkbox', { name: /Bob Grote/ }))

  // A guest: a wrong address is refused, a good one is added and can be removed again.
  const guest = screen.getByLabelText('Guests outside the board (optional)')
  fireEvent.change(guest, { target: { value: 'not-an-email' } })
  fireEvent.click(screen.getByRole('button', { name: '+ Add guest' }))
  expect(screen.getByRole('alert')).toHaveTextContent('“not-an-email” is not an email address')
  fireEvent.change(guest, { target: { value: 'Auditor@Example.org' } })
  fireEvent.keyDown(guest, { key: 'Enter' })
  expect(screen.getByRole('list', { name: 'Guests' })).toHaveTextContent('auditor@example.org')

  // Files: add two, remove one.
  fireEvent.change(screen.getByLabelText('Choose files to attach'), {
    target: { files: [pdf, pack] },
  })
  expect(screen.getByRole('list', { name: 'Attached files' })).toHaveTextContent('Pack.docx')
  fireEvent.click(screen.getByRole('button', { name: 'Remove Pack.docx' }))
  expect(screen.getByRole('list', { name: 'Attached files' })).not.toHaveTextContent('Pack.docx')

  fireEvent.click(review)
  const check = screen.getByRole('region', { name: 'Check before sending' })
  expect(check).toHaveTextContent('Bob Grote')
  expect(check).not.toHaveTextContent('Judy Huang')
  expect(check).toHaveTextContent('auditor@example.org')
  expect(check).toHaveTextContent('Agenda.pdf')
  expect(check).not.toHaveTextContent('Pack.docx')
  expect(check).toHaveTextContent('meeting.ics')

  const button = screen.getByRole('button', { name: 'Send invitation' })
  expect(button).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox', { name: /I have checked who it goes to/ }))
  fireEvent.click(button)
  await waitFor(() =>
    expect(send).toHaveBeenCalledWith(
      'm',
      '',
      { to: 'selected', user_ids: ['ellis'], external: ['auditor@example.org'] },
      [pdf],
    ),
  )
  expect(await screen.findByRole('status')).toHaveTextContent('The invitation went to 2 people.')
})

test('the chair can go back from the review and change something', async () => {
  boardOf('chair')
  vi.spyOn(api, 'invitation').mockResolvedValue({
    ...view,
    invited_at: null,
    can_send: true,
    answers: [],
  })
  render(<InvitationPanel meetingId="m" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Review before sending' }))
  expect(screen.getByRole('region', { name: 'Check before sending' })).toHaveTextContent(
    'All board members (2): Bob Grote, Judy Huang',
  )
  fireEvent.click(screen.getByRole('button', { name: '← Change something' }))
  expect(screen.getByRole('radio', { name: 'All board members (2)' })).toBeChecked()
})

test('who is coming shows in person or virtual, guests, and who was not invited', async () => {
  boardOf('chair')
  vi.spyOn(api, 'invitation').mockResolvedValue({
    ...view,
    can_send: true,
    guests: ['auditor@example.org'],
    answers: [
      {
        user_id: 'ellis',
        name: 'Bob Grote',
        role: 'Board member',
        invited: true,
        attending: 'yes',
        dinner: 'yes',
        mode: 'virtual',
        updated_at: '',
      },
      {
        user_id: 'nair',
        name: 'Judy Huang',
        role: 'Board member',
        invited: true,
        attending: null,
        dinner: null,
        updated_at: null,
      },
      {
        user_id: 'greene',
        name: 'Tom Greene',
        role: 'Board member',
        invited: false,
        attending: null,
        dinner: null,
        updated_at: null,
      },
    ],
  })
  render(<InvitationPanel meetingId="m" />)
  expect(
    await screen.findByText(
      /1 yes \(0 in person, 1 virtual\) · 0 no · 0 maybe · 1 not answered yet · 1 at dinner/,
    ),
  ).toBeInTheDocument()
  expect(screen.getByText('Virtual')).toBeInTheDocument()
  expect(screen.getByText('Guests invited by email (1)')).toBeInTheDocument()
  expect(screen.getByText('auditor@example.org')).toBeInTheDocument()
  expect(screen.getByText('Not invited: Tom Greene')).toBeInTheDocument()
})

const change: BoardMessage = {
  id: 7,
  meeting_id: 'm',
  meeting_title: 'February 2027 Board Meeting',
  kind: 'change',
  subject: 'Change: February 2027 Board Meeting',
  body: 'The meeting moves to 2:00 PM.',
  needs_ack: true,
  sender: 'C.K. Satyapriya',
  sent_by_me: false,
  created_at: '2026-12-02T10:00:00+00:00',
  mine: { acknowledged_at: null, email_status: 'not_set_up' },
}

test('after signing in, the pop-up asks for an answer, then for the acknowledgement', async () => {
  const pending = vi
    .spyOn(api, 'pending')
    .mockResolvedValueOnce({
      invitations: [
        { meeting_id: 'm', title: 'February 2027 Board Meeting', when: view.when, dinner: null },
      ],
      acknowledge: [change],
    })
    .mockResolvedValueOnce({ invitations: [], acknowledge: [change] })
    .mockResolvedValue({ invitations: [], acknowledge: [] })
  vi.spyOn(api, 'answerInvitation').mockResolvedValue({
    attending: 'maybe',
    dinner: null,
    mode: null,
  })
  const ack = vi.spyOn(api, 'acknowledge').mockResolvedValue({ acknowledged_at: 'now' })
  render(
    <MemoryRouter>
      <Popup />
    </MemoryRouter>,
  )

  expect(
    await screen.findByText('You are invited to the February 2027 Board Meeting'),
  ).toBeInTheDocument()
  expect(screen.getByText('1 more after this')).toBeInTheDocument()
  // Yes in the pop-up asks in person or virtual too.
  fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
  expect(screen.getByRole('button', { name: 'Save my answer' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Virtual' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Maybe' }))
  expect(screen.queryByRole('button', { name: 'Virtual' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Save my answer' }))

  expect(await screen.findByText('The meeting moves to 2:00 PM.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'I acknowledge this' }))
  await waitFor(() => expect(ack).toHaveBeenCalledWith(7))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(pending).toHaveBeenCalledTimes(3)
})

test('Remind me later hides the pop-up until the next sign-in', async () => {
  vi.spyOn(api, 'pending').mockResolvedValue({ invitations: [], acknowledge: [change] })
  render(
    <MemoryRouter>
      <Popup />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Remind me later' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(sessionStorage.getItem('ctl-pending-later')).toBe('1')
})

test('something new mid-session (e.g. the invitation I just sent) opens the pop-up', async () => {
  const invite = {
    meeting_id: 'm',
    title: 'February 2027 Board Meeting',
    when: view.when,
    dinner: null,
  }
  vi.spyOn(api, 'pending')
    .mockResolvedValueOnce({ invitations: [], acknowledge: [] })
    .mockResolvedValue({ invitations: [invite], acknowledge: [] })
  render(
    <MemoryRouter>
      <Popup />
    </MemoryRouter>,
  )
  await waitFor(() => expect(api.pending).toHaveBeenCalledTimes(1))
  expect(screen.queryByRole('dialog')).toBeNull()
  window.dispatchEvent(new Event(PENDING_CHANGED))
  expect(
    await screen.findByText('You are invited to the February 2027 Board Meeting'),
  ).toBeInTheDocument()
})

function Where() {
  const { pathname, search, hash } = useLocation()
  return <div data-testid="where">{pathname + search + hash}</div>
}

const due = { status: 'requested' } as Awaited<ReturnType<typeof api.myReport>>

test('an executive with a report due is asked: the assistant or their own file', async () => {
  vi.spyOn(api, 'pending')
    .mockResolvedValueOnce({
      invitations: [
        { meeting_id: 'm', title: 'February 2027 Board Meeting', when: view.when, dinner: null },
      ],
      acknowledge: [],
    })
    .mockResolvedValue({ invitations: [], acknowledge: [] })
  vi.spyOn(api, 'answerInvitation').mockResolvedValue({ attending: 'no', dinner: null, mode: null })
  vi.spyOn(api, 'assistantReports').mockResolvedValue({ mine: [], to_me: [] } as never)
  vi.spyOn(api, 'myReport').mockResolvedValue(due)
  render(
    <MemoryRouter initialEntries={['/']}>
      <Popup />
      <Where />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'No' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save my answer' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Write it with the assistant' }))
  expect(screen.getAllByRole('dialog')).toHaveLength(1) // asked inside the same pop-up
  expect(screen.getByTestId('where')).toHaveTextContent('/chat?new=report&meeting=m')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('answering on the meeting page, Upload my own file goes to the report card', async () => {
  vi.spyOn(api, 'invitation').mockResolvedValue(view)
  vi.spyOn(api, 'answerInvitation').mockResolvedValue({ attending: 'no', dinner: null, mode: null })
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [{ id: 41, meeting_id: 'm', status: 'draft', kind: 'general' }],
    to_me: [],
  } as never)
  vi.spyOn(api, 'myReport').mockResolvedValue({ status: 'requested' } as never) // an executive
  render(
    <MemoryRouter initialEntries={['/real-meetings/m?tab=invitation']}>
      <Routes>
        <Route path="*" element={<InvitationPanel meetingId="m" />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByText('When, and your answer')) // the card starts closed
  fireEvent.click((await screen.findAllByRole('button', { name: 'No' }))[0])
  fireEvent.click(screen.getByRole('button', { name: 'Save my answer' }))
  expect(
    await screen.findByRole('dialog', { name: 'How will you write your report?' }),
  ).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Upload my own file' }))
  expect(screen.getByTestId('where')).toHaveTextContent('/real-meetings/m#report')
})

test('the COO, who writes no report of his own, is not asked how to write one', async () => {
  vi.spyOn(api, 'invitation').mockResolvedValue(view)
  const answer = vi
    .spyOn(api, 'answerInvitation')
    .mockResolvedValue({ attending: 'no', dinner: null, mode: null })
  vi.spyOn(api, 'assistantReports').mockResolvedValue({ mine: [], to_me: [] } as never)
  vi.spyOn(api, 'myReport').mockRejectedValue(new Error('Not found')) // the COO reviews instead
  vi.spyOn(api, 'allReports').mockResolvedValue({ pack: null } as never)
  render(
    <MemoryRouter initialEntries={['/real-meetings/m?tab=invitation']}>
      <Routes>
        <Route path="*" element={<InvitationPanel meetingId="m" />} />
      </Routes>
    </MemoryRouter>,
  )
  fireEvent.click((await screen.findAllByRole('button', { name: 'No' }))[0])
  fireEvent.click(screen.getByRole('button', { name: 'Save my answer' }))
  await waitFor(() => expect(answer).toHaveBeenCalled())
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByRole('dialog', { name: 'How will you write your report?' })).toBeNull()
})

test('a draft already started for the meeting opens again from the assistant button', async () => {
  vi.spyOn(api, 'invitation').mockResolvedValue(view)
  vi.spyOn(api, 'answerInvitation').mockResolvedValue({ attending: 'no', dinner: null, mode: null })
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [{ id: 41, meeting_id: 'm', status: 'draft', kind: 'general' }],
    to_me: [],
  } as never)
  vi.spyOn(api, 'myReport').mockResolvedValue(due)
  render(
    <MemoryRouter>
      <InvitationPanel meetingId="m" />
      <Where />
    </MemoryRouter>,
  )
  fireEvent.click((await screen.findAllByRole('button', { name: 'No' }))[0])
  fireEvent.click(screen.getByRole('button', { name: 'Save my answer' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Write it with the assistant' }))
  expect(screen.getByTestId('where')).toHaveTextContent('/chat?report=41')
})

test('no popup when the consolidated report already went from Generate a report', async () => {
  vi.spyOn(api, 'invitation').mockResolvedValue(view)
  vi.spyOn(api, 'answerInvitation').mockResolvedValue({ attending: 'no', dinner: null, mode: null })
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [{ meeting_id: 'm', status: 'submitted', kind: 'consolidated' }],
    to_me: [],
  } as never)
  const all = vi.spyOn(api, 'allReports').mockResolvedValue({ pack: null } as never)
  render(
    <MemoryRouter>
      <InvitationPanel meetingId="m" />
    </MemoryRouter>,
  )
  fireEvent.click((await screen.findAllByRole('button', { name: 'No' }))[0])
  fireEvent.click(screen.getByRole('button', { name: 'Save my answer' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Your answer is saved.')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(all).not.toHaveBeenCalled()
})

test('Save my answer turns while saving and cannot be pressed twice', async () => {
  vi.spyOn(api, 'pending').mockResolvedValue({
    invitations: [
      { meeting_id: 'm', title: 'February 2027 Board Meeting', when: view.when, dinner: null },
    ],
    acknowledge: [],
  })
  let finish: (v: never) => void = () => {}
  const answer = vi
    .spyOn(api, 'answerInvitation')
    .mockReturnValue(new Promise((ok) => (finish = ok)) as never)
  render(
    <MemoryRouter>
      <Popup />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'No' }))
  const save = screen.getByRole('button', { name: 'Save my answer' })
  fireEvent.click(save)
  expect(save).toBeDisabled()
  expect(save.querySelector('.ctl-spinner')).not.toBeNull()
  fireEvent.click(save)
  expect(answer).toHaveBeenCalledTimes(1)
  finish({ attending: 'no', dinner: null, mode: null } as never)
})

test('on the meeting page, Save my answer turns while saving', async () => {
  vi.spyOn(api, 'invitation').mockResolvedValue(view)
  let finish: (v: never) => void = () => {}
  vi.spyOn(api, 'answerInvitation').mockReturnValue(new Promise((ok) => (finish = ok)) as never)
  render(<InvitationPanel meetingId="m" />)
  await screen.findByText(/New Albany office/)
  fireEvent.click(screen.getAllByRole('button', { name: 'No' })[0])
  fireEvent.click(screen.getByRole('button', { name: 'No' })) // the dinner (attendance now reads ✓ No)
  const save = screen.getByRole('button', { name: 'Save my answer' })
  fireEvent.click(save)
  expect(save).toBeDisabled()
  expect(save.querySelector('.ctl-spinner')).not.toBeNull()
  finish({ attending: 'no', dinner: 'no', mode: null } as never)
})

test('the pop-up opens by itself once per item: the next sign-in leaves it on the bell', async () => {
  vi.spyOn(api, 'pending').mockResolvedValue({ invitations: [], acknowledge: [change] })
  const first = render(
    <MemoryRouter>
      <Popup />
    </MemoryRouter>,
  )
  expect(await screen.findByRole('dialog')).toBeInTheDocument()
  first.unmount()
  sessionStorage.clear() // a new sign-in
  render(
    <MemoryRouter>
      <Popup />
    </MemoryRouter>,
  )
  await waitFor(() => expect(api.pending).toHaveBeenCalledTimes(2))
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('the pop-up moves when dragged by its top bar', async () => {
  vi.spyOn(api, 'pending').mockResolvedValue({ invitations: [], acknowledge: [change] })
  render(
    <MemoryRouter>
      <Popup />
    </MemoryRouter>,
  )
  const bar = await screen.findByTitle('Drag to move')
  fireEvent.pointerDown(bar, { clientX: 100, clientY: 100, pointerId: 1 })
  fireEvent.pointerMove(bar, { clientX: 160, clientY: 140, pointerId: 1 })
  fireEvent.pointerUp(bar, { pointerId: 1 })
  expect(bar.parentElement!.style.transform).toBe('translate(60px, 40px)')
})
