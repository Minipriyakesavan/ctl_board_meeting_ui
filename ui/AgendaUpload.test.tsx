import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import * as apiModule from '../api'
import { AgendaUpload } from './AgendaUpload'

const items = [
  {
    title: 'Approval of the Agenda',
    presenter: 'To be confirmed',
    minutes: 5,
    type: 'decision',
    minutes_given: true,
  },
  {
    title: 'Status of the Company',
    presenter: 'Hassan Zahran',
    minutes: 15,
    type: 'report',
    minutes_given: true,
  },
  {
    title: 'Executive session',
    presenter: 'To be confirmed',
    minutes: 10,
    type: 'discussion',
    minutes_given: false,
  },
]

afterEach(() => vi.restoreAllMocks())

test('upload shows the items found; only ticked ones are added', async () => {
  vi.spyOn(apiModule, 'importAgendaFile').mockResolvedValue({
    file: { id: 9, name: 'Agenda.docx', size: 100 },
    items,
  })
  const add = vi.spyOn(apiModule, 'addImportedItems').mockResolvedValue({ added: 2 })
  const onAdded = vi.fn()
  render(<AgendaUpload meetingId="m" existingCount={0} onAdded={onAdded} />)

  const file = new File(['x'], 'Agenda.docx')
  fireEvent.change(screen.getByLabelText('Agenda file'), { target: { files: [file] } })

  expect(await screen.findByText('Status of the Company')).toBeInTheDocument()
  expect(screen.getByText(/no time in the file/)).toBeInTheDocument()
  fireEvent.click(screen.getAllByRole('checkbox')[2]) // untick the executive session
  fireEvent.click(screen.getByRole('button', { name: 'Add 2 items to the agenda' }))

  await waitFor(() => expect(onAdded).toHaveBeenCalled())
  expect(add).toHaveBeenCalledWith('m', items.slice(0, 2), 'Agenda.docx')
  expect(screen.getByRole('status')).toHaveTextContent('2 items added from “Agenda.docx”')
})

test('a file that is not an agenda says so', async () => {
  vi.spyOn(apiModule, 'importAgendaFile').mockRejectedValue(
    new Error('No agenda items could be read from this file.'),
  )
  render(<AgendaUpload meetingId="m" existingCount={0} onAdded={() => {}} />)
  fireEvent.change(screen.getByLabelText('Agenda file'), {
    target: { files: [new File(['x'], 'a.pdf')] },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('No agenda items could be read')
})
