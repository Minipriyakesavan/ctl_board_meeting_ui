import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { api, type AgendaVoteView } from '../api'
import { AgendaVotePanel } from './AgendaVote'
import { PendingPopup, usePending } from './Invitation'

function Popup() {
  const w = usePending('ellis')
  return w.pending && w.open ? (
    <>
      <span data-testid="count">{w.count}</span>
      <PendingPopup pending={w.pending} onDone={w.load} onLater={w.later} />
    </>
  ) : null
}

const asked: AgendaVoteView = { version: 2, upcoming: true, can_vote: true, mine: null }

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
})

test('a published agenda alone opens the pop-up; No needs a reason and the tick', async () => {
  vi.spyOn(api, 'pending').mockResolvedValue({
    invitations: [],
    acknowledge: [],
    agendas: [
      {
        meeting_id: 'm',
        title: 'February 2027 board meeting',
        when: 'Tuesday, February 23, 2027',
        version: 2,
        items: [{ title: 'Budget', time: '1:00 PM', presenter: 'Ali Jamshidi' }],
      },
    ],
  })
  const answer = vi
    .spyOn(api, 'answerAgenda')
    .mockResolvedValue({ ...asked, mine: { vote: 'no', reason: 'Add ESOP' } })
  render(
    <MemoryRouter>
      <Popup />
    </MemoryRouter>,
  )
  expect(
    await screen.findByText(/Is the agenda for the February 2027 board meeting okay\?/),
  ).toBeInTheDocument()
  expect(screen.getByTestId('count')).toHaveTextContent('1')
  expect(screen.getByText('Budget')).toBeInTheDocument()
  const send = screen.getByRole('button', { name: 'Send my answer' })
  fireEvent.click(screen.getByRole('button', { name: /No, it needs a change/ }))
  fireEvent.click(screen.getByRole('checkbox'))
  expect(send).toBeDisabled() // no reason yet
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Add ESOP' } })
  expect(send).toBeEnabled()
  fireEvent.click(send)
  await waitFor(() => expect(answer).toHaveBeenCalledWith('m', 2, 'no', 'Add ESOP'))
})

test('the chair sees every answer with the reasons', async () => {
  vi.spyOn(api, 'agendaVote').mockResolvedValue({
    version: 2,
    upcoming: true,
    can_vote: false,
    mine: null,
    invitation_sent: true,
    results: {
      yes: 1,
      no: 1,
      waiting: 1,
      rows: [
        { user_id: 'a', name: 'Ali Jamshidi', vote: 'yes', reason: null },
        { user_id: 'b', name: 'Bob Grote', vote: 'no', reason: 'Add ESOP' },
        { user_id: 'c', name: 'Ellis Greene', vote: null, reason: null },
      ],
    },
  })
  render(<AgendaVotePanel meetingId="m" />)
  expect(
    await screen.findByText('1 okay · 1 need a change · 1 not answered yet'),
  ).toBeInTheDocument()
  expect(screen.getByText('“Add ESOP”')).toBeInTheDocument()
  expect(screen.getByText('Not answered')).toBeInTheDocument()
  // Numbered, so the chair can count and point to an answer.
  expect(screen.getByText('1. Ali Jamshidi')).toBeInTheDocument()
  expect(screen.getByText('2. Bob Grote')).toBeInTheDocument()
  expect(screen.getByText('3. Ellis Greene')).toBeInTheDocument()
})

test('a member who answered sees it and can change it', async () => {
  vi.spyOn(api, 'agendaVote').mockResolvedValue({ ...asked, mine: { vote: 'yes', reason: null } })
  render(<AgendaVotePanel meetingId="m" />)
  expect(await screen.findByText('You said version 2 is okay.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Change my answer' }))
  expect(screen.getByRole('button', { name: /Yes, it is okay/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('nothing shows with the board cycle off', async () => {
  const call = vi.spyOn(api, 'agendaVote').mockRejectedValue(new Error('404'))
  const { container } = render(<AgendaVotePanel meetingId="m" />)
  await waitFor(() => expect(call).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})
