import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import App from './App'
import { api } from './api'

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
  localStorage.clear()
})

test('when the session runs out, any 401 takes the person to the sign-in page', async () => {
  vi.spyOn(api, 'me').mockResolvedValue({
    id: 'ellis',
    name: 'Bob Grote',
    role: 'Board member',
    votes: true,
  })
  vi.spyOn(api, 'pending').mockRejectedValue(new Error('off'))
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  vi.spyOn(api, 'signInNames').mockResolvedValue([])
  // the next request answers 401, as the API does once the session has ended
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response('{"detail":"Not signed in"}', { status: 401 }),
  )
  render(
    <MemoryRouter initialEntries={['/documents']}>
      <App />
    </MemoryRouter>,
  )
  // A full test run is slow: give the sign-in page a few seconds to appear.
  await waitFor(
    () => expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument(),
    { timeout: 5000 },
  )
  expect(
    screen.getByText(/signed out because the app was not used for a while/),
  ).toBeInTheDocument()
})

const bob = { id: 'ellis', name: 'Bob Grote', role: 'Board member', votes: true }
const invited = {
  invitations: [
    { meeting_id: 'm', title: 'February 2027 Board Meeting', when: 'Tuesday', dinner: null },
  ],
  acknowledge: [],
}

test('the bell shows what is waiting and opens the pop-up again after "Remind me later"', async () => {
  vi.spyOn(api, 'me').mockResolvedValue(bob)
  vi.spyOn(api, 'pending').mockResolvedValue(invited)
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Remind me later' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Notifications: 1 for you' }))
  expect(await screen.findByRole('dialog')).toHaveTextContent('February 2027 Board Meeting')
})

test('signing in again after the session ran out asks again, even after "Remind me later"', async () => {
  sessionStorage.setItem('ctl-pending-later', '1') // left from before the session ran out
  vi.spyOn(api, 'me').mockRejectedValue(new Error('not signed in'))
  vi.spyOn(api, 'signInNames').mockResolvedValue([])
  vi.spyOn(api, 'signIn').mockResolvedValue(bob)
  vi.spyOn(api, 'pending').mockResolvedValue(invited)
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  render(
    <MemoryRouter initialEntries={['/login']}>
      <App />
    </MemoryRouter>,
  )
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'bob@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('dialog')).toHaveTextContent('February 2027 Board Meeting')
})

test('an invitation sent during the visit shows on the bell and opens the pop-up', async () => {
  vi.spyOn(api, 'me').mockResolvedValue(bob)
  vi.spyOn(api, 'pending')
    .mockResolvedValueOnce({ invitations: [], acknowledge: [] })
    .mockResolvedValue(invited)
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  vi.spyOn(api, 'documents').mockReturnValue(new Promise(() => {}))
  render(
    <MemoryRouter>
      <Link to="/documents">go</Link>
      <App />
    </MemoryRouter>,
  )
  await screen.findByRole('button', { name: 'Notifications: nothing waiting. Open Messages.' })
  fireEvent.click(screen.getByText('go'))
  expect(
    await screen.findByRole('button', { name: 'Notifications: 1 for you' }),
  ).toBeInTheDocument()
  expect(await screen.findByRole('dialog')).toHaveTextContent('February 2027 Board Meeting')
})

test('reports and other things for me are listed under the bell, each a link', async () => {
  vi.spyOn(api, 'me').mockResolvedValue(bob)
  vi.spyOn(api, 'pending').mockResolvedValue({
    invitations: [],
    acknowledge: [],
    notices: [
      { text: 'Ali Jamshidi sent you a report: Q4 cash', link: '/chat?report=4', late: false },
    ],
  })
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Notifications: 1 for you' }))
  const list = screen.getByRole('region', { name: 'Notifications' })
  expect(list).toHaveTextContent('Ali Jamshidi sent you a report: Q4 cash')
  expect(screen.getByRole('link', { name: /Q4 cash/ })).toHaveAttribute('href', '/chat?report=4')
  expect(screen.queryByRole('dialog')).toBeNull() // nothing to answer: no pop-up
  // Seen: the badge no longer counts it, but it stays listed until dealt with.
  expect(
    screen.getByRole('button', { name: 'Notifications: nothing waiting. Open Messages.' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Notifications' })).toHaveTextContent('Q4 cash')
})

test('a message under the bell is marked as opened when chosen there', async () => {
  vi.spyOn(api, 'me').mockResolvedValue(bob)
  const pending = vi.spyOn(api, 'pending').mockResolvedValue({
    invitations: [],
    acknowledge: [],
    notices: [{ text: 'Jessica Donley: Notes', link: '/messages', late: false, message_id: 9 }],
  })
  const ack = vi.spyOn(api, 'acknowledge').mockResolvedValue({ acknowledged_at: 'now' })
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  vi.spyOn(api, 'messages').mockReturnValue(new Promise(() => {}))
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Notifications: 1 for you' }))
  fireEvent.click(screen.getByRole('link', { name: /Jessica Donley: Notes/ }))
  await waitFor(() => expect(ack).toHaveBeenCalledWith(9))
  await waitFor(() => expect(pending.mock.calls.length).toBeGreaterThan(1))
})

const report = {
  invitations: [],
  acknowledge: [],
  notices: [
    { text: 'Ali Jamshidi sent you a report: Q4 cash', link: '/chat?report=4', late: false },
  ],
}

test('something sent while I am using the app pops up at the side and stays on the bell', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    vi.spyOn(api, 'me').mockResolvedValue(bob)
    vi.spyOn(api, 'pending')
      .mockResolvedValueOnce({ invitations: [], acknowledge: [], notices: [] })
      .mockResolvedValue(report)
    vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )
    await screen.findByRole('button', { name: 'Notifications: nothing waiting. Open Messages.' })
    fireEvent.pointerDown(document.body) // the person is using the app
    await vi.advanceTimersByTimeAsync(30_000)
    const toast = await screen.findByRole('status')
    expect(toast).toHaveTextContent('New notification')
    expect(toast).toHaveTextContent('Ali Jamshidi sent you a report: Q4 cash')
    expect(screen.getByRole('button', { name: 'Notifications: 1 for you' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText('New notification')).toBeNull()
    // Closing the message is not reading it: the bell still counts it until opened.
    expect(screen.getByRole('button', { name: 'Notifications: 1 for you' })).toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

test('nobody using the app: no checking, so the idle sign-out still happens', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    vi.spyOn(api, 'me').mockResolvedValue(bob)
    const pending = vi.spyOn(api, 'pending').mockResolvedValue(report)
    vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )
    await screen.findByRole('button', { name: 'Notifications: 1 for you' })
    await vi.advanceTimersByTimeAsync(3 * 60_000) // no click or key for three minutes
    const calls = pending.mock.calls.length
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(pending.mock.calls.length).toBe(calls) // stopped checking: the session can run out
  } finally {
    vi.useRealTimers()
  }
})

test('opening the side message counts it as read on the bell, and opens a note', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    vi.spyOn(api, 'me').mockResolvedValue(bob)
    const note = {
      invitations: [],
      acknowledge: [],
      notices: [
        { text: 'Jessica Donley: Stand-in', link: '/messages', late: false, message_id: 9 },
        ...report.notices,
      ],
    }
    vi.spyOn(api, 'pending')
      .mockResolvedValueOnce({ invitations: [], acknowledge: [], notices: [] })
      .mockResolvedValue(note)
    const ack = vi.spyOn(api, 'acknowledge').mockResolvedValue({ acknowledged_at: 'now' })
    vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
    vi.spyOn(api, 'messages').mockReturnValue(new Promise(() => {}))
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )
    await screen.findByRole('button', { name: 'Notifications: nothing waiting. Open Messages.' })
    fireEvent.pointerDown(document.body)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(
      await screen.findByRole('button', { name: 'Notifications: 2 for you' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('link', { name: 'Open' })[0])
    expect(ack).toHaveBeenCalledWith(9)
    expect(
      await screen.findByRole('button', { name: 'Notifications: 1 for you' }),
    ).toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

test('what just arrived is shown first in the pop-up, before older questions', async () => {
  vi.spyOn(api, 'me').mockResolvedValue(bob)
  const standIn = {
    id: 31,
    meeting_id: 'm',
    meeting_title: 'February 2027 Board Meeting',
    kind: 'note' as const,
    subject: 'You are standing in for Jessica Donley',
    body: 'Jessica Donley can’t attend.',
    needs_ack: true,
    sender: 'Jessica Donley',
    sent_by_me: false,
    created_at: 'now',
    mine: { acknowledged_at: null, email_status: 'sent' },
  }
  vi.spyOn(api, 'pending')
    .mockResolvedValueOnce(invited)
    .mockResolvedValue({ ...invited, acknowledge: [standIn] })
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  vi.spyOn(api, 'documents').mockReturnValue(new Promise(() => {}))
  render(
    <MemoryRouter>
      <Link to="/documents">go</Link>
      <App />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Remind me later' }))
  fireEvent.click(screen.getByText('go'))
  const popup = await screen.findByRole('dialog')
  await waitFor(() => expect(popup).toHaveTextContent('You are standing in for Jessica Donley'))
  expect(popup).toHaveTextContent('1 more after this')
})

test('a notice that came before sign-in pops up too, until opened on the bell', async () => {
  vi.spyOn(api, 'me').mockResolvedValue(bob)
  vi.spyOn(api, 'pending').mockResolvedValue(report)
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )
  const toast = await screen.findByRole('status')
  expect(toast).toHaveTextContent('Ali Jamshidi sent you a report: Q4 cash')
  // Opening the bell shows it there; the side message goes, and it doesn't come back.
  fireEvent.click(screen.getByRole('button', { name: 'Notifications: 1 for you' }))
  await waitFor(() => expect(screen.queryByText('New notification')).toBeNull())
})

test('a notification for the page I am already on closes by itself', async () => {
  vi.spyOn(api, 'me').mockResolvedValue(bob)
  vi.spyOn(api, 'pending').mockResolvedValue({
    invitations: [],
    acknowledge: [],
    notices: [
      { text: 'Publish the test1 agenda by January 20, 2027', link: '/messages', late: false },
      { text: 'Ali Jamshidi sent you a report: Q4 cash', link: '/chat?report=4', late: false },
    ],
  })
  vi.spyOn(api, 'messages').mockReturnValue(new Promise(() => {}))
  render(
    <MemoryRouter initialEntries={['/messages']}>
      <App />
    </MemoryRouter>,
  )
  expect(await screen.findByText('Ali Jamshidi sent you a report: Q4 cash')).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.queryByText('Publish the test1 agenda by January 20, 2027')).toBeNull(),
  )
})

test('a notice opened before does not pop up again at the next sign-in (17 Dec 2026)', async () => {
  const notice = {
    text: 'No board meeting is scheduled — set the date of the next meeting',
    link: '/?new=meeting',
    late: false,
  }
  localStorage.setItem('ctl-bell-seen-ellis', JSON.stringify([`${notice.link}|${notice.text}`]))
  vi.spyOn(api, 'me').mockRejectedValue(new Error('not signed in'))
  vi.spyOn(api, 'signInNames').mockResolvedValue([])
  vi.spyOn(api, 'signIn').mockResolvedValue(bob)
  vi.spyOn(api, 'pending').mockResolvedValue({
    invitations: [],
    acknowledge: [],
    notices: [notice],
  })
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  render(
    <MemoryRouter initialEntries={['/login']}>
      <App />
    </MemoryRouter>,
  )
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'bob@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  await screen.findByRole('button', { name: /Notifications/ })
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByText(/New notification/)).toBeNull()
  expect(localStorage.getItem('ctl-bell-seen-ellis')).toContain(notice.text) // still seen
})

test('a side message closed with ✕ does not come back after a reload', async () => {
  vi.spyOn(api, 'me').mockResolvedValue(bob)
  vi.spyOn(api, 'pending').mockResolvedValue(report)
  vi.spyOn(api, 'home').mockReturnValue(new Promise(() => {}))
  const first = render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )
  expect(await screen.findByText(/New notification/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  first.unmount() // a reload
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )
  await screen.findByRole('button', { name: 'Notifications: 1 for you' }) // still on the bell
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByText(/New notification/)).toBeNull()
})
