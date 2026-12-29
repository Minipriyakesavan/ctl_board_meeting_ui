import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { api, type MinutesApproval } from '../api'
import { MemoryRouter } from 'react-router-dom'
import { MinutesApprovalCard } from './MinutesApprovalCard'

const base: MinutesApproval = {
  status: 'draft',
  return_reason: null,
  can_send: false,
  can_approve: false,
  chair_name: 'C.K. Satyapriya',
  secretary_name: 'Jessica Donley',
}

afterEach(() => vi.restoreAllMocks())

test('renders nothing when the feature is off (API 404)', async () => {
  const get = vi.spyOn(api, 'minutesApproval').mockRejectedValue(new Error('Not found'))
  const { container } = render(<MinutesApprovalCard meetingId="m" onChange={() => {}} />)
  await waitFor(() => expect(get).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})

test('secretary must tick the box before sending to the chair', async () => {
  vi.spyOn(api, 'minutesApproval').mockResolvedValue({ ...base, can_send: true })
  const send = vi.spyOn(api, 'sendMinutesToChair').mockResolvedValue({ status: 'with_chair' })
  const onChange = vi.fn()
  render(<MinutesApprovalCard meetingId="m" onChange={onChange} />)
  const button = await screen.findByRole('button', { name: 'Send to the chair' })
  expect(button).toBeDisabled()
  fireEvent.click(screen.getByText(/I have checked these minutes/))
  expect(button).toBeEnabled()
  fireEvent.click(button)
  await waitFor(() => expect(send).toHaveBeenCalledWith('m'))
  await waitFor(() => expect(onChange).toHaveBeenCalled())
})

test('chair sees approve and return; return needs a reason', async () => {
  vi.spyOn(api, 'minutesApproval').mockResolvedValue({
    ...base,
    status: 'with_chair',
    can_approve: true,
  })
  const ret = vi.spyOn(api, 'returnMinutes').mockResolvedValue({ status: 'draft' })
  render(<MinutesApprovalCard meetingId="m" onChange={() => {}} />)
  expect(await screen.findByRole('button', { name: 'Approve the minutes' })).toBeDisabled()
  const back = screen.getByRole('button', { name: 'Return to the secretary' })
  expect(back).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Or return them to the secretary'), {
    target: { value: 'Please add the apologies' },
  })
  fireEvent.click(back)
  await waitFor(() => expect(ret).toHaveBeenCalledWith('m', 'Please add the apologies'))
})

test('secretary sees the chair’s reason when returned', async () => {
  vi.spyOn(api, 'minutesApproval').mockResolvedValue({
    ...base,
    return_reason: 'Please add the apologies',
    can_send: true,
  })
  render(<MinutesApprovalCard meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText(/Please add the apologies/)).toBeInTheDocument()
  expect(screen.getByText('Returned to you')).toBeInTheDocument()
})

test('returned minutes: the secretary is told to correct the notes and end the meeting again', async () => {
  vi.spyOn(api, 'minutesApproval').mockResolvedValue({
    ...base,
    return_reason: 'Add the apologies',
    notes_open: true,
    can_correct: true,
  })
  render(
    <MemoryRouter>
      <MinutesApprovalCard meetingId="m" onChange={() => {}} />
    </MemoryRouter>,
  )
  expect(await screen.findByText(/The meeting notes are open again/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Correct the notes' })).toHaveAttribute(
    'href',
    '/real-meetings/m/notes',
  )
  expect(screen.queryByRole('button', { name: 'Send to the chair' })).toBeNull()
})

test('someone else took the notes: the chair can approve the draft directly, without a return', async () => {
  vi.spyOn(api, 'minutesApproval').mockResolvedValue({
    ...base,
    can_approve: true,
    can_return: false,
    note_taker_name: 'Bob Grote',
  })
  const approve = vi.spyOn(api, 'approveMinutesAsChair').mockResolvedValue({ status: 'approved' })
  render(<MinutesApprovalCard meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText(/Bob Grote took the notes/)).toBeInTheDocument()
  expect(screen.getByText(/The secretary has not sent these yet/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Return to the secretary' })).toBeNull()
  fireEvent.click(screen.getByText(/I have read these minutes/))
  fireEvent.click(screen.getByRole('button', { name: 'Approve the minutes' }))
  await waitFor(() => expect(approve).toHaveBeenCalledWith('m'))
})

test('the chair, after returning them, reads who has them now, not the secretary’s steps', async () => {
  vi.spyOn(api, 'minutesApproval').mockResolvedValue({
    ...base,
    return_reason: 'Add the apologies',
    notes_open: true,
  })
  render(<MinutesApprovalCard meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText('Returned to Jessica Donley')).toBeInTheDocument()
  expect(screen.queryByText('Returned to you')).toBeNull()
  expect(screen.queryByText(/The meeting notes are open again/)).toBeNull()
  expect(screen.getByText(/Jessica Donley corrects the notes/)).toBeInTheDocument()
})

test('the chair is spoken to directly; nothing awaits approval before it is sent', async () => {
  const get = vi.spyOn(api, 'minutesApproval')
  get.mockResolvedValue({ ...base, status: 'with_chair', can_approve: true })
  const { unmount } = render(<MinutesApprovalCard meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText(/sent these minutes to you\. Approve them/)).toBeInTheDocument()
  expect(screen.queryByText(/The chair will approve them/)).toBeNull()
  unmount()
  get.mockResolvedValue({ ...base, can_send: true })
  render(<MinutesApprovalCard meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText('Not sent yet')).toBeInTheDocument()
  expect(screen.queryByText('Awaiting approval')).toBeNull()
})
