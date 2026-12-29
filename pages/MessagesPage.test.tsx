import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { api, type BoardMessage, type Persona, type UserRow } from '../api'
import { MessagesPage } from './MessagesPage'
import { ProtocolPage } from './ProtocolPage'

const note: BoardMessage = {
  id: 3,
  meeting_id: null,
  meeting_title: null,
  kind: 'note',
  subject: 'Dinner place',
  body: 'Dinner is at The Barn.',
  needs_ack: true,
  sender: 'Jessica Donley',
  sent_by_me: false,
  created_at: '2026-12-02T10:00:00+00:00',
  mine: { acknowledged_at: null, email_status: 'not_set_up' },
}
const member = { id: 'ellis', name: 'Bob Grote', role: 'Board member' } as Persona
const chair = { id: 'chair', name: 'C.K. Satyapriya', role: 'Board chair' } as Persona

afterEach(() => vi.restoreAllMocks())

const show = (p: Persona) =>
  render(
    <MemoryRouter>
      <MessagesPage persona={p} />
    </MemoryRouter>,
  )

test('a member reads, acknowledges and asks for an email copy', async () => {
  vi.spyOn(api, 'messages').mockResolvedValue([note])
  const ack = vi.spyOn(api, 'acknowledge').mockResolvedValue({ acknowledged_at: 'now' })
  vi.spyOn(api, 'emailMeCopy').mockRejectedValue(
    new Error('Email is not set up on the server yet.'),
  )
  show(member)

  expect(await screen.findByText('Dinner is at The Barn.')).toBeInTheDocument()
  expect(screen.getByText('Not emailed — email is not set up yet')).toBeInTheDocument()
  expect(screen.queryByText('Send a message')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'I acknowledge this' }))
  await waitFor(() => expect(ack).toHaveBeenCalledWith(3))
  fireEvent.click(screen.getByRole('button', { name: 'Email me a copy' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Email is not set up')
})

test('the chair chooses recipients and files, reviews them, and sends after confirming', async () => {
  vi.spyOn(api, 'messages').mockResolvedValue([])
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  vi.spyOn(api, 'me').mockResolvedValue(chair)
  vi.spyOn(api, 'users').mockResolvedValue([
    { id: 'chair', name: 'C.K. Satyapriya', role: 'Board chair', active: true },
    { id: 'ellis', name: 'Bob Grote', role: 'Board member', active: true },
    { id: 'nair', name: 'Judy Huang', role: 'Board member', active: true },
  ] as UserRow[])
  const send = vi
    .spyOn(api, 'sendMessage')
    .mockResolvedValue({ id: 9, summary: 'Everyone can read it in the app.' })
  show(chair)

  fireEvent.change(await screen.findByLabelText('Subject'), { target: { value: 'Dinner place' } })
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'At The Barn.' } })
  fireEvent.click(await screen.findByRole('radio', { name: 'Only the members I choose' }))
  fireEvent.click(screen.getByRole('checkbox', { name: /Judy Huang/ }))
  const guest = screen.getByLabelText('Guests outside the board (optional)')
  fireEvent.change(guest, { target: { value: 'counsel@example.org, auditor@example.org' } })
  fireEvent.click(screen.getByRole('button', { name: '+ Add guest' }))
  fireEvent.click(screen.getByRole('button', { name: 'Remove auditor@example.org' }))
  const notes = new File(['%PDF'], 'Notes.pdf', { type: 'application/pdf' })
  fireEvent.change(screen.getByLabelText('Choose files to attach'), {
    target: { files: [notes] },
  })
  fireEvent.click(screen.getByRole('checkbox', { name: /acknowledge they have read it/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Review before sending' }))

  const check = screen.getByRole('region', { name: 'Check before sending' })
  expect(check).toHaveTextContent('Dinner place')
  expect(check).toHaveTextContent('Judy Huang')
  expect(check).not.toHaveTextContent('Bob Grote')
  expect(check).toHaveTextContent('counsel@example.org')
  expect(check).not.toHaveTextContent('auditor@example.org')
  expect(check).toHaveTextContent('Notes.pdf')
  const button = screen.getByRole('button', { name: 'Send message' })
  expect(button).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox', { name: /I have checked who it goes to/ }))
  fireEvent.click(button)
  await waitFor(() =>
    expect(send).toHaveBeenCalledWith(
      { meeting_id: null, subject: 'Dinner place', body: 'At The Barn.', needs_ack: true },
      { to: 'selected', user_ids: ['nair'], external: ['counsel@example.org'] },
      [notes],
    ),
  )
  expect(await screen.findByRole('status')).toHaveTextContent('Sent.')
})

test('too many megabytes of files cannot be reviewed or sent', async () => {
  vi.spyOn(api, 'messages').mockResolvedValue([])
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  vi.spyOn(api, 'me').mockResolvedValue(chair)
  vi.spyOn(api, 'users').mockResolvedValue([])
  show(chair)
  fireEvent.change(await screen.findByLabelText('Subject'), { target: { value: 'Pack' } })
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Attached.' } })
  const big = new File(['x'], 'Big.pdf')
  Object.defineProperty(big, 'size', { value: 16 * 1024 * 1024 })
  fireEvent.change(screen.getByLabelText('Choose files to attach'), { target: { files: [big] } })
  expect(screen.getByRole('alert')).toHaveTextContent('more than the 15 MB an email can carry')
  expect(screen.getByRole('button', { name: 'Review before sending' })).toBeDisabled()
})

test('a message shows its attached files and, for the chair, the guests it went to', async () => {
  vi.spyOn(api, 'messages').mockResolvedValue([
    {
      ...note,
      sent_by_me: true,
      attachments: [{ id: 5, name: 'Agenda.pdf', size: 2048 }],
      recipients: [
        { name: 'Bob Grote', email_status: 'sent', acknowledged_at: 'now' },
        { name: 'auditor@example.org', guest: true, email_status: 'sent', acknowledged_at: null },
      ],
    },
  ])
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  vi.spyOn(api, 'me').mockResolvedValue(chair)
  vi.spyOn(api, 'users').mockResolvedValue([])
  show(chair)
  const link = await screen.findByRole('link', { name: /Agenda.pdf/ })
  expect(link).toHaveAttribute('href', '/ctl-board-api/messages/3/attachments/5')
  expect(link).toHaveTextContent('Agenda.pdf (2 KB)')
  fireEvent.click(screen.getByRole('button', { name: /Acknowledged by 1 of 1 · 1 guest/ }))
  expect(screen.getByText(/guest, email only/)).toBeInTheDocument()
})

test('the protocol page opens and closes sections', async () => {
  vi.spyOn(api, 'protocol').mockResolvedValue({
    title: 'Board protocol and ERISA fiduciary oversight',
    sections: [
      { id: 'introduction', title: 'Introduction', text: 'For an ESOP-owned company…' },
      {
        id: 'erisa-2',
        title: 'ERISA 2. The duty to monitor',
        text: '- **Assess fees:** Confirm the fees.',
      },
    ],
  })
  render(
    <MemoryRouter>
      <ProtocolPage />
    </MemoryRouter>,
  )
  expect(await screen.findByText('For an ESOP-owned company…')).toBeInTheDocument()
  expect(screen.queryByText('Assess fees:')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /ERISA 2/ }))
  expect(screen.getByText('Assess fees:')).toBeInTheDocument()
})
