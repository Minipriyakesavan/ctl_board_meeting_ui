import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { vi } from 'vitest'
import { api } from '../api'
import { PersonalNotesPanel, SavedNotesList, usePersonalNotes } from './PersonalNotesPanel'

afterEach(() => vi.restoreAllMocks())

const items = [
  { id: 'a1', title: 'Approval of the Agenda' },
  { id: 'a2', title: 'Budget' },
]

function Page() {
  const notes = usePersonalNotes('m')
  return (
    <>
      <PersonalNotesPanel notes={notes} items={items} />
      <SavedNotesList notes={notes} items={items} />
    </>
  )
}

const section = (heading: string) =>
  screen.getByRole('heading', { name: heading }).closest('section')!

test('notes save only on Save, then move to My saved notes, where they are edited or deleted', async () => {
  vi.spyOn(api, 'myNotes').mockResolvedValue({
    version: 3,
    data: { general: '', items: { a2: 'Ask about the Ohio numbers.' } },
  })
  const save = vi
    .spyOn(api, 'saveMyNotes')
    .mockResolvedValue({ version: 4, data: { general: '', items: {} } })
  render(<Page />)

  // A saved note is only in My saved notes — not in the My notes panel.
  expect(
    await within(section('My saved notes')).findByText('Ask about the Ohio numbers.'),
  ).toBeInTheDocument()
  expect(within(section('Private notes')).queryByLabelText('Budget')).not.toBeInTheDocument()

  // Typing doesn't save by itself.
  fireEvent.change(screen.getByLabelText('Approval of the Agenda'), {
    target: { value: 'Agreed, no changes.' },
  })
  await new Promise((r) => setTimeout(r, 1500))
  expect(save).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'Save note: Approval of the Agenda' }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('m', 3, {
      general: '',
      items: { a1: 'Agreed, no changes.', a2: 'Ask about the Ohio numbers.' },
    }),
  )
  expect(
    await within(section('My saved notes')).findByText('Agreed, no changes.'),
  ).toBeInTheDocument()
  expect(screen.getByText('Saved — it is in “My saved notes”.')).toBeInTheDocument()
  expect(
    within(section('Private notes')).queryByLabelText('Approval of the Agenda'),
  ).not.toBeInTheDocument()

  // Edit in My saved notes: Cancel keeps it; Save changes it.
  fireEvent.click(screen.getByRole('button', { name: 'Edit saved note: Budget' }))
  fireEvent.change(screen.getByLabelText('Budget'), { target: { value: 'Changed' } })
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByText('Ask about the Ohio numbers.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Edit saved note: Budget' }))
  fireEvent.change(screen.getByLabelText('Budget'), { target: { value: 'Ohio is on track.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes: Budget' }))
  await waitFor(() =>
    expect(save).toHaveBeenLastCalledWith('m', 4, {
      general: '',
      items: { a1: 'Agreed, no changes.', a2: 'Ohio is on track.' },
    }),
  )
  expect(await screen.findByText('Ohio is on track.')).toBeInTheDocument()

  // Delete asks first; the note then goes back to an empty box in My notes.
  fireEvent.click(screen.getByRole('button', { name: 'Delete saved note: Budget' }))
  fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
  await waitFor(() => expect(screen.queryByText('Ohio is on track.')).not.toBeInTheDocument())
  expect(within(section('Private notes')).getByLabelText('Budget')).toHaveValue('')
})

test('after the general note is saved, "Add another note" gives a new box, again and again', async () => {
  vi.spyOn(api, 'myNotes').mockResolvedValue({
    version: 1,
    data: { general: 'sample', items: { extra_1: 'second' } },
  })
  const save = vi
    .spyOn(api, 'saveMyNotes')
    .mockResolvedValue({ version: 2, data: { general: '', items: {} } })
  render(<Page />)

  expect(await within(section('My saved notes')).findByText('second')).toBeInTheDocument()
  expect(within(section('My saved notes')).getByText('General notes (2)')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: '+ Add another note' }))
  fireEvent.change(screen.getByLabelText('General notes (3)'), { target: { value: 'third' } })
  expect(screen.queryByRole('button', { name: '+ Add another note' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save note: General notes (3)' }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('m', 1, {
      general: 'sample',
      items: { extra_1: 'second', extra_2: 'third' },
    }),
  )
  expect(await within(section('My saved notes')).findByText('third')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '+ Add another note' })).toBeInTheDocument()
})
