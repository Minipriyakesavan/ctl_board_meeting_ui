import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { api, type StandIns } from '../api'
import { StandInNotes, StandInPanel } from './StandIn'

afterEach(() => vi.restoreAllMocks())

const people = [
  { id: 'cfo', name: 'Ali Jamshidi' },
  { id: 'ellis', name: 'Bob Ellis' },
  { id: 'chair', name: 'Chiranjiv Zutshi' },
  { id: 'sec', name: 'Jessica Donley' },
]
const base: StandIns = {
  stand_ins: [],
  standing_in_for: [],
  people,
  me: 'sec',
  can_assign_for_anyone: false,
  can_use: true,
  upcoming: true,
}
const saved: StandIns = {
  ...base,
  stand_ins: [
    {
      member_id: 'sec',
      member: 'Jessica Donley',
      stand_in_id: 'cfo',
      stand_in: 'Ali Jamshidi',
      can_change: true,
    },
  ],
}

test('the secretary is the one who can’t attend; she chooses who will attend', async () => {
  vi.spyOn(api, 'standIns').mockResolvedValue(base)
  const assign = vi.spyOn(api, 'assignStandIn').mockResolvedValue(saved)
  const changed = vi.fn()
  render(<StandInPanel meetingId="m1" onChange={changed} />)
  const pick = await screen.findByLabelText('Who will attend?')
  expect(screen.getByLabelText('Who can’t attend?')).toBeDisabled()
  expect(screen.getByLabelText('Who can’t attend?')).toHaveDisplayValue('Jessica Donley')
  expect(screen.getAllByRole('option', { name: 'Jessica Donley' })).toHaveLength(1) // not in "will attend"
  const save = screen.getByRole('button', { name: 'Save stand-in' })
  fireEvent.change(pick, { target: { value: 'cfo' } })
  expect(save).toBeDisabled() // not until confirmed
  fireEvent.click(
    screen.getByLabelText('I can’t attend. Ali Jamshidi will attend and take the notes for me.'),
  )
  fireEvent.click(save)
  expect(await screen.findByText(/stands in\./)).toBeInTheDocument()
  expect(assign).toHaveBeenCalledWith('m1', 'sec', 'cfo')
  expect(changed).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Remove my stand-in' })).toBeInTheDocument()
})

test('other members do not get the option', async () => {
  const call = vi.spyOn(api, 'standIns').mockResolvedValue({ ...base, me: 'ellis', can_use: false })
  const { container } = render(<StandInPanel meetingId="m1" />)
  await vi.waitFor(() => expect(call).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})

test('an error from the server is shown', async () => {
  vi.spyOn(api, 'standIns').mockResolvedValue(base)
  vi.spyOn(api, 'assignStandIn').mockRejectedValue(new Error('Ali Jamshidi can’t attend either.'))
  render(<StandInPanel meetingId="m1" />)
  fireEvent.change(await screen.findByLabelText('Who will attend?'), {
    target: { value: 'cfo' },
  })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: 'Save stand-in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('can’t attend either')
})

test('hidden when the feature is off', async () => {
  const off = vi.spyOn(api, 'standIns').mockRejectedValue(new Error('Not found'))
  const { container } = render(<StandInPanel meetingId="m1" />)
  await vi.waitFor(() => expect(off).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})

test('the stand-in sends their notes to the secretary after confirming', async () => {
  vi.spyOn(api, 'standIns').mockResolvedValue({
    ...base,
    me: 'cfo',
    standing_in_for: ['Bob Ellis'],
  })
  const send = vi.spyOn(api, 'sendStandInNotes').mockResolvedValue({ sent_to: 'Jessica Holt' })
  render(<StandInNotes meetingId="m1" />)
  expect(await screen.findByText('You are standing in for Bob Ellis')).toBeInTheDocument()
  const button = screen.getByRole('button', { name: 'Send my notes to the secretary' })
  expect(button).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(button)
  expect(await screen.findByText(/sent to Jessica Holt/)).toBeInTheDocument()
  expect(send).toHaveBeenCalledWith('m1')
})

test('nothing shows for someone who is not standing in', async () => {
  const load = vi.spyOn(api, 'standIns').mockResolvedValue(base)
  const { container } = render(<StandInNotes meetingId="m1" />)
  await vi.waitFor(() => expect(load).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})
