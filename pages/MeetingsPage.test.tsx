import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { api } from '../api'
import { MeetingsPage } from './MeetingsPage'

const row = (id: string, title: string, date: string, when: string, upcoming: boolean) => ({
  id,
  title,
  date,
  when,
  upcoming,
  pills: [],
})

afterEach(() => vi.restoreAllMocks())

test('coming up always shows; past meetings are in a dropdown grouped by year', async () => {
  vi.spyOn(api, 'meetings').mockResolvedValue([
    row('feb', 'First Quater', '2027-02-24', 'Wednesday, February 24, 2027 · 1:00 PM', true),
  ])
  vi.spyOn(api, 'olderMeetings').mockResolvedValue([
    row('nov26', '4th Board Meeting', '2026-11-18', 'Wednesday, November 18, 2026', false),
    row('aug26', '3rd Board Meeting', '2026-08-12', 'Wednesday, August 12, 2026', false),
    row('may26', '2nd Board Meeting', '2026-05-13', 'Wednesday, May 13, 2026', false),
    row('feb26', '1st Board Meeting', '2026-02-24', 'Tuesday, February 24, 2026', false),
    row('nov25', 'November 2025 meeting', '2025-11-19', 'Wednesday, November 19, 2025', false),
  ])
  vi.spyOn(api, 'scheduledMeetings').mockRejectedValue(new Error('off'))
  vi.spyOn(api, 'me').mockRejectedValue(new Error('none'))
  render(
    <MemoryRouter>
      <MeetingsPage />
    </MemoryRouter>,
  )
  expect(await screen.findByText('Coming up')).toBeInTheDocument()
  expect(screen.getByText('First Quater')).toBeInTheDocument()

  const select = await screen.findByLabelText('Choose a past meeting')
  const years = [...select.querySelectorAll('optgroup')].map((g) => g.label)
  expect(years).toEqual(['2026', '2025'])
  expect(select.querySelectorAll('optgroup')[0].querySelectorAll('option')).toHaveLength(4)
  expect(screen.queryByText('4th Board Meeting')).not.toBeInTheDocument() // no card until chosen

  fireEvent.change(select, { target: { value: 'nov25' } })
  expect(screen.getByText('November 2025 meeting')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /November 2025 meeting/ })).toHaveAttribute(
    'href',
    '/real-meetings/nov25',
  )
})

test.each([
  ['chair', 'Board chair', true],
  ['sec', 'Board secretary', true],
  ['ellis', 'Director', false],
])('%s can add and edit meeting dates: %s', async (id, role, allowed) => {
  vi.spyOn(api, 'meetings').mockResolvedValue([
    row('feb', 'First Quater', '2027-02-24', 'Wednesday, February 24, 2027 · 1:00 PM', true),
  ])
  vi.spyOn(api, 'olderMeetings').mockResolvedValue([])
  vi.spyOn(api, 'scheduledMeetings').mockResolvedValue([
    {
      id: 'feb',
      title: 'First Quater',
      meeting_date: '2027-02-24',
      start_time: '13:00',
      location: null,
      agenda_lead_days: null,
      publish_by: '2027-02-03',
      created_by: 'chair',
    },
  ])
  vi.spyOn(api, 'me').mockResolvedValue({ id, name: 'Someone', role, votes: false })
  render(
    <MemoryRouter>
      <MeetingsPage />
    </MemoryRouter>,
  )
  expect(await screen.findByText('First Quater')).toBeInTheDocument()
  await screen.findByText('Coming up')
  await new Promise((r) => setTimeout(r, 0)) // let me() resolve
  expect(screen.queryByRole('button', { name: '+ New meeting' }) !== null).toBe(allowed)
  expect(screen.queryByRole('button', { name: 'Edit' }) !== null).toBe(allowed)
})
