import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { api, type HomeData } from '../api'
import { HomePage } from '../pages/HomePage'
import {
  markOpened,
  markReportNoticeOpened,
  noticeKey,
  readOpened,
  rememberNotices,
  useOpened,
} from './notices'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

const report = { text: 'Paul Mattox sent you a report', link: '/chat?report=9' }
const agenda = { text: 'Publish the agenda', link: '/real-meetings/m1?tab=agenda' }

function home(): HomeData {
  return {
    persona: { id: 'coo', name: 'Joe Warino', role: 'COO', votes: false },
    today_label: '',
    days_until_next: 0,
    has_upcoming_meeting: false,
    next_meeting: null,
    attention: [report, agenda],
    board_pack: { in: 0, total: 0, due: '' },
    my_actions: [],
    my_notes_summary: { total: 0, for_meeting: 0 },
  }
}

test('opened anywhere is remembered per person and announced', () => {
  function Show({ user }: { user: string }) {
    return <span>{useOpened(user).length} opened</span>
  }
  render(<Show user="coo" />)
  act(() => markOpened('coo', report))
  act(() => markOpened('coo', report)) // twice: kept once
  expect(screen.getByText('1 opened')).toBeInTheDocument()
  expect(readOpened('chair')).toEqual([])
})

test('Home drops a notice opened on the bell, and one opened from Home itself', async () => {
  vi.spyOn(api, 'home').mockResolvedValue(home())
  vi.spyOn(api, 'scheduledMeetings').mockRejectedValue(new Error('off'))
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )
  await screen.findByText('Paul Mattox sent you a report')
  // Opened on the bell (or the side pop-up): gone from Home at once.
  act(() => markOpened('coo', report))
  expect(screen.queryByText('Paul Mattox sent you a report')).toBeNull()
  // Opened from Home: the bell and the pop-up drop it (they read the same list).
  fireEvent.click(screen.getByText('Publish the agenda'))
  expect(readOpened('coo')).toHaveLength(2)
})

test('choosing how to write the report marks that meeting report notice opened, nothing else', () => {
  const due = { text: 'Your test report is due on January 26, 2027', link: '/real-meetings/m1' }
  const other = { text: 'Please say if the m1 agenda is okay', link: '/real-meetings/m1' }
  const elsewhere = { text: 'Your Q2 report is due on May 1, 2027', link: '/real-meetings/m2' }
  rememberNotices('cio', [due, other, elsewhere])
  markReportNoticeOpened('m1')
  expect(readOpened('cio')).toEqual([noticeKey(due)])
})
