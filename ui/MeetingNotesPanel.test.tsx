// Who takes the notes: shown to everyone on the meeting page; the secretary or chair hands it to
// someone else (e.g. while away) and can take it back; the person is told.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import { api, type NotesStatus } from '../api'
import { MeetingNotesPanel } from './MeetingNotesPanel'

afterEach(() => vi.restoreAllMocks())

const sec = { id: 'sec', name: 'Jessica Donley', role: 'Board secretary' }
const bob = { id: 'ellis', name: 'Bob Grote', role: 'Board member' }
const status = (over: Partial<NotesStatus> = {}): NotesStatus => ({
  agenda_published: true,
  started: false,
  ended: false,
  ended_at: null,
  ended_by: '',
  minutes_status: 'draft',
  can_take_notes: true,
  can_undo_end: false,
  can_assign: true,
  assignable: [sec, bob],
  note_taker: sec,
  assigned: false,
  assigned_by: '',
  ...over,
})

const show = () =>
  render(
    <MemoryRouter>
      <MeetingNotesPanel meetingId="jan" onChange={() => {}} />
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.spyOn(api, 'scheduledMinutes').mockRejectedValue(new Error('Not found'))
})

test('the secretary gives the notes to a board member, then takes them back', async () => {
  vi.spyOn(api, 'liveNotesStatus')
    .mockResolvedValueOnce(status())
    .mockResolvedValueOnce(
      status({
        note_taker: bob,
        assigned: true,
        assigned_by: 'Jessica Donley',
        can_take_notes: false,
      }),
    )
    .mockResolvedValue(status())
  vi.spyOn(api, 'noteTaker').mockResolvedValue({
    note_taker: sec,
    assigned: false,
    assigned_by: '',
  })
  const assign = vi
    .spyOn(api, 'assignNoteTaker')
    .mockResolvedValueOnce({ note_taker: bob, assigned: true, assigned_by: 'Jessica Donley' })
    .mockResolvedValueOnce({ note_taker: sec, assigned: false, assigned_by: '' })
  show()
  expect(await screen.findByText(/Jessica Donley will take them/)).toBeInTheDocument()
  expect(screen.getByText(/add them on\s+the People page/)).toBeInTheDocument()
  const give = screen.getByRole('button', { name: 'Give the notes to this person' })
  expect(give).toBeDisabled() // already the note-taker
  fireEvent.change(screen.getByLabelText('Who takes the notes'), { target: { value: 'ellis' } })
  fireEvent.click(give)
  await waitFor(() => expect(assign).toHaveBeenCalledWith('jan', 'ellis'))
  expect(await screen.findByText(/Bob Grote now takes the notes/)).toBeInTheDocument()
  expect(
    await screen.findByText(/Jessica Donley asked Bob Grote to take the notes/),
  ).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Take notes/ })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'The secretary takes the notes again' }))
  await waitFor(() => expect(assign).toHaveBeenLastCalledWith('jan', null))
})

test('the assigned member takes the notes; after ending, the minutes went to the secretary', async () => {
  vi.spyOn(api, 'noteTaker').mockResolvedValue({
    note_taker: bob,
    assigned: true,
    assigned_by: 'Jessica Donley',
  })
  vi.spyOn(api, 'liveNotesStatus').mockResolvedValue(
    status({
      note_taker: bob,
      assigned: true,
      assigned_by: 'Jessica Donley',
      can_assign: false,
      assignable: [],
    }),
  )
  const { unmount } = show()
  expect(await screen.findByRole('link', { name: 'Take notes' })).toBeInTheDocument()
  expect(screen.queryByLabelText('Who takes the notes')).not.toBeInTheDocument()
  unmount()

  vi.spyOn(api, 'liveNotesStatus').mockResolvedValue(
    status({
      note_taker: bob,
      assigned: true,
      assigned_by: 'Jessica Donley',
      ended: true,
      ended_by: 'Bob Grote',
      ended_at: '2026-01-29T20:00:00Z',
      can_take_notes: false,
      can_assign: false,
    }),
  )
  show()
  expect(await screen.findByText(/draft minutes went to the board secretary/)).toBeInTheDocument()
})

test('every other member sees who takes the notes', async () => {
  vi.spyOn(api, 'liveNotesStatus').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'noteTaker').mockResolvedValue({
    note_taker: bob,
    assigned: true,
    assigned_by: 'C.K. Satyapriya',
  })
  show()
  expect(await screen.findByText(/Bob Grote takes the notes for this meeting/)).toBeInTheDocument()
  expect(screen.getByText(/asked by C.K. Satyapriya/)).toBeInTheDocument()
})

test('the minutes show the notes formatting and an N.A. outcome', async () => {
  vi.spyOn(api, 'liveNotesStatus').mockResolvedValue(status({ ended: true }))
  vi.spyOn(api, 'scheduledMinutes').mockResolvedValue({
    status: 'draft',
    ended: true,
    present: ['Jessica Donley'],
    apologies: [],
    quorum: 'Quorum met.',
    items: [
      {
        title: 'Budget',
        notes:
          '## Summary\n**Agreed** to *wait* for ++March++.\n- Ask Ali\n  1. Sub-point\nSecond line',
        decisions: [],
        actions: [],
        outcome: 'na',
      },
    ],
    removed_items: [],
  })
  show()
  fireEvent.click(await screen.findByText('Minutes'))
  expect(await screen.findByText('Summary')).toBeInTheDocument()
  expect(['B', 'STRONG']).toContain(screen.getByText('Agreed').tagName)
  expect(screen.getByText('wait').tagName).toBe('I')
  expect(screen.getByText('March').tagName).toBe('U')
  expect(screen.getByText('Sub-point').closest('ol')).not.toBeNull()
  expect(screen.getByText('Ask Ali').closest('li')).not.toBeNull()
  expect(screen.getByText('Second line')).toBeInTheDocument()
  expect(screen.queryByText(/\*|##|\+\+/)).toBeNull()
  expect(screen.getByText('N.A.')).toBeInTheDocument()
})

// Client request (23 Dec 2026): on the minutes, the note-taker can go back and change the notes.
const draftMinutes = {
  status: 'draft' as const,
  ended: true,
  present: [],
  apologies: [],
  quorum: '',
  items: [],
  removed_items: [],
}

test('the note-taker goes back from the minutes to edit the notes', async () => {
  vi.spyOn(api, 'liveNotesStatus').mockResolvedValue(status({ ended: true, can_reopen: true }))
  vi.spyOn(api, 'scheduledMinutes').mockResolvedValue(draftMinutes)
  const reopen = vi.spyOn(api, 'reopenNotes').mockResolvedValue({ ended: false })
  function Where() {
    return <p>At {useLocation().pathname}</p>
  }
  render(
    <MemoryRouter initialEntries={['/real-meetings/jan']}>
      <Routes>
        <Route
          path="/real-meetings/:id"
          element={<MeetingNotesPanel meetingId="jan" onChange={() => {}} part="minutes" />}
        />
        <Route path="/real-meetings/:id/notes" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByText('Minutes'))
  fireEvent.click(screen.getByRole('button', { name: '← Go back and edit the notes' }))
  expect(await screen.findByText('At /real-meetings/jan/notes')).toBeInTheDocument()
  expect(reopen).toHaveBeenCalledWith('jan')
})

test('no going back once the minutes went to the chair (or for anyone else)', async () => {
  vi.spyOn(api, 'liveNotesStatus').mockResolvedValue(status({ ended: true, can_reopen: false }))
  vi.spyOn(api, 'scheduledMinutes').mockResolvedValue({ ...draftMinutes, status: 'with_chair' })
  render(
    <MemoryRouter>
      <MeetingNotesPanel meetingId="jan" onChange={() => {}} part="minutes" />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByText('Minutes'))
  expect(screen.queryByRole('button', { name: '← Go back and edit the notes' })).toBeNull()
})
