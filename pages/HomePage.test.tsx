import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import { api, type HomeData } from '../api'
import { HomePage, greeting } from './HomePage'

afterEach(() => vi.restoreAllMocks())

const home = (id: string): HomeData =>
  ({
    persona: { id, name: 'C.K. Satyapriya', role: 'Board chair', votes: true },
    today_label: 'Thursday',
    days_until_next: 0,
    has_upcoming_meeting: false,
    next_meeting: null,
    attention: [
      {
        text: 'No board meeting is scheduled — set the date of the next meeting',
        link: '/?new=meeting',
      },
    ],
    board_pack: { in: 0, total: 0, due: '' },
    my_actions: [],
    my_notes_summary: { total: 0, for_meeting: 0 },
  }) as unknown as HomeData

function Where() {
  const { pathname, search } = useLocation()
  return (
    <>
      <div data-testid="search">{search}</div>
      <div data-testid="path">{pathname + search}</div>
    </>
  )
}

function renderAt(url: string) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <HomePage />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

test('the "No board meeting is scheduled" link opens the New meeting form for the chair', async () => {
  vi.spyOn(api, 'home').mockResolvedValue(home('chair'))
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  renderAt('/?new=meeting')
  expect(await screen.findByRole('button', { name: 'Create meeting' })).toBeInTheDocument()
  await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent(/^$/)) // not again on Back
})

test('a board member does not get the form from the link', async () => {
  vi.spyOn(api, 'home').mockResolvedValue({
    ...home('ellis'),
    persona: { id: 'ellis', name: 'Bob Grote', role: 'Board member', votes: true },
  } as HomeData)
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  renderAt('/?new=meeting')
  expect(await screen.findByText(/No board meeting is scheduled yet/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Create meeting' })).not.toBeInTheDocument()
})

test('after creating a meeting, the chair lands on its Invitation tab', async () => {
  vi.spyOn(api, 'home').mockResolvedValue(home('chair'))
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  vi.spyOn(api, 'createMeeting').mockResolvedValue({ id: 'm9' } as never)
  renderAt('/?new=meeting')
  await screen.findByRole('button', { name: 'Create meeting' })
  fireEvent.change(screen.getByPlaceholderText(/April 2027/), { target: { value: 'May meeting' } })
  fireEvent.change(document.getElementById('meeting-date')!, { target: { value: '2099-05-12' } })
  fireEvent.change(document.getElementById('meeting-time')!, { target: { value: '10:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create meeting' }))
  await waitFor(() =>
    expect(screen.getByTestId('path')).toHaveTextContent('/real-meetings/m9?tab=agenda'),
  )
})

test('the greeting follows the time of day', () => {
  expect(greeting(8)).toBe('Good morning')
  expect(greeting(14)).toBe('Good afternoon')
  expect(greeting(19)).toBe('Good evening')
})

const withMeeting = (published: boolean): HomeData =>
  ({
    ...home('ellis'),
    persona: { id: 'ellis', name: 'Bob Grote', role: 'Board member', votes: true },
    attention: [],
    has_upcoming_meeting: true,
    next_meeting: {
      id: 'm1',
      title: 'E2E meeting',
      date: '2099-03-16',
      when: 'Monday',
      published,
      agenda: [],
    },
    board_pack: { in: 0, total: 0, due: 'February 23, 2099' },
  }) as unknown as HomeData

test('"The chair publishes the agenda by …" goes once it is published', async () => {
  vi.spyOn(api, 'home').mockResolvedValue(withMeeting(false))
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  renderAt('/')
  expect(
    await screen.findByText(/The chair publishes the agenda by February 23, 2099/),
  ).toBeInTheDocument()
})

test('a published agenda: no "publishes the agenda by" line', async () => {
  vi.spyOn(api, 'home').mockResolvedValue(withMeeting(true))
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  renderAt('/')
  expect(await screen.findByText('E2E meeting')).toBeInTheDocument()
  expect(screen.queryByText(/publishes the agenda by/)).toBeNull()
})

test('after Mark as done, only "Done" shows: the confirmation closes', async () => {
  const action = {
    id: 'm1:a1',
    meeting_id: 'm1',
    action_id: 'a1',
    title: 'Send the budget',
    meta: 'Due',
    done: false,
  }
  vi.spyOn(api, 'home').mockResolvedValue({
    ...home('cfo'),
    attention: [],
    my_actions: [action],
  } as HomeData)
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  const done = vi.spyOn(api, 'markScheduledActionDone').mockResolvedValue({ done: true })
  renderAt('/')
  fireEvent.click(await screen.findByText('Your action items'))
  fireEvent.click(screen.getByRole('button', { name: 'Mark as done' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'I confirm this action is complete.' }))
  fireEvent.click(screen.getByRole('button', { name: 'Mark as done' }))
  await waitFor(() => expect(done).toHaveBeenCalledWith('m1', 'a1'))
  expect(await screen.findByText('✓ Done')).toBeInTheDocument()
  expect(screen.queryByRole('checkbox', { name: 'I confirm this action is complete.' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Mark as done' })).toBeNull()
})

test('the New meeting form is announced as a dialog', async () => {
  vi.spyOn(api, 'home').mockResolvedValue(home('chair'))
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([])
  renderAt('/?new=meeting')
  const dialog = await screen.findByRole('dialog', { name: 'New board meeting' })
  expect(dialog).toHaveAttribute('aria-modal', 'true')
})
