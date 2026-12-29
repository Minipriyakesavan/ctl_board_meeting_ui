import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { api } from '../api'
import { MyNotesPage } from './MyNotesPage'

afterEach(() => vi.restoreAllMocks())

test('each meeting’s notes start closed and open from the meeting’s name', async () => {
  vi.spyOn(api, 'notes').mockResolvedValue([])
  vi.spyOn(api, 'myMeetingNotes').mockResolvedValue([
    {
      meeting_id: 'm',
      meeting_title: 'February 2027 Board Meeting',
      updated: 'today',
      general: 'Ask about cash.',
      items: [],
    },
  ])
  render(
    <MemoryRouter>
      <MyNotesPage />
    </MemoryRouter>,
  )
  const title = await screen.findByText('February 2027 Board Meeting')
  const card = title.closest('details')!
  expect(card).not.toHaveAttribute('open')
  fireEvent.click(title)
  expect(card).toHaveAttribute('open')
})
