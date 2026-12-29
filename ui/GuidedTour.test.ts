import type { Persona } from '../api'
import { stepsFor } from './GuidedTour'

const who = (id: string, name = 'Test Person'): Persona =>
  ({ id, name, role: '', votes: true }) as Persona
const titles = (id: string, meeting: string | null = 'm1', cycleOn = true) =>
  stepsFor(who(id), meeting, cycleOn).map((s) => s.title)
const NAVS = ['Messages', 'Board protocol', 'Ask the assistant', 'Documents', 'People', 'Settings']

test('the chair goes through the whole meeting, then the reports and the other pages', () => {
  expect(titles('chair')).toEqual([
    'Your work as chair',
    'Create a new meeting',
    'Receive the consolidated report',
    'Suggested agenda items',
    'Add your own items',
    'Publish the agenda',
    'Invite the board', // after the agenda (client request, 21 Dec 2026)
    'The board’s answers on the agenda',
    'Minutes of the meeting',
    'Generate a report with the assistant',
    'Reports written by hand',
    ...NAVS,
  ])
})

test('the secretary has the chair’s steps plus live notes and writing the minutes', () => {
  const t = titles('sec')
  expect(t).toContain('Create a new meeting')
  expect(t).toContain('Publish the agenda')
  expect(t).toContain('Live notes during the meeting')
  expect(t).toContain('Minutes of the meeting')
  expect(t).toContain('Generate a report with the assistant')
  expect(t.indexOf('Invite the board')).toBe(t.indexOf('Publish the agenda') + 1)
})

test('the CEO/COO review, consolidate and send; executives send their own report', () => {
  expect(titles('coo')).toEqual(
    expect.arrayContaining([
      'Review the executives’ reports',
      'Or upload your own report',
      'Generate a report with the assistant',
    ]),
  )
  for (const id of ['cfo', 'cio', 'cgo']) {
    expect(titles(id).slice(0, 5)).toEqual([
      'Your work: your report',
      'Answer the invitation',
      'Or upload your own report',
      'Generate a report with the assistant',
      'Is the agenda okay?',
    ])
  }
  expect(titles('ellis')).not.toContain('Or upload your own report') // members have no report card
})

test('the tour never opens anything that changes data', () => {
  for (const id of ['chair', 'sec', 'ceo', 'coo', 'cfo', 'ellis']) {
    for (const s of stepsFor(who(id), 'm1', true)) {
      expect(s.path).not.toMatch(/report=|file=|\/notes|new=/)
    }
  }
})

test('with no meeting at all, the meeting steps still show, on Meetings, and say so', () => {
  const steps = stepsFor(who('chair'), null, true)
  const invite = steps.find((s) => s.title === 'Invite the board')!
  expect(invite.path).toBe('/meetings')
  expect(invite.narration).toMatch(/Once a meeting is set up/)
  expect(steps.length).toBe(stepsFor(who('chair'), 'm1', true).length) // nothing skipped
  expect(steps.every((s) => !s.path.includes('{m}') && !s.path.includes('undefined'))).toBe(true)
  expect(stepsFor(who('chair'), 'm1', true).find((s) => s.title === 'Invite the board')!.path).toBe(
    '/real-meetings/m1?tab=invitation',
  )
})

test('with the board cycle off, only the release 1 pages are shown', () => {
  expect(titles('chair', 'm1', false)).toEqual([
    'Your work as chair',
    'Ask the assistant',
    'Documents',
    'People',
    'Settings',
  ])
})
