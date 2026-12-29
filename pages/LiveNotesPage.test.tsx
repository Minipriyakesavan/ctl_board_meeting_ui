import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { onTestFinished, vi } from 'vitest'
import * as apiModule from '../api'
import { LiveNotesPage } from './LiveNotesPage'

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>()
  return { ...actual, saveLiveNotes: vi.fn() }
})

const KEY = 'live-notes:jan'
const notes: apiModule.LiveNotes = {
  version: 2,
  data: { attendance: [], items: {} },
  ended: false,
  ended_at: null,
  items: [
    {
      key: '1',
      id: 1,
      title: 'Approval of the Agenda',
      presenter: 'C.K. Satyapriya',
      minutes: 5,
      type: 'decision',
      start_time: '1:00 PM',
      end_time: '1:05 PM',
    },
    {
      key: '2',
      id: 2,
      title: 'Status of the Company',
      presenter: 'Hassan Zahran',
      minutes: 15,
      type: 'report',
      start_time: '1:05 PM',
      end_time: '1:20 PM',
    },
  ],
  removed: [],
  people: [{ id: 'chair', name: 'C.K. Satyapriya', role: 'Board chair', director: true }],
  quorum: { text: '0 of 5 directors present — quorum is 3 (not met yet)', met: false },
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/real-meetings/jan/notes']}>
      <Routes>
        <Route path="/real-meetings/:id/notes" element={<LiveNotesPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const save = vi.mocked(apiModule.saveLiveNotes)

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(apiModule.api, 'liveNotes').mockResolvedValue(notes)
})
afterEach(() => vi.restoreAllMocks())

// The notes box is a Word-style editor: typing = the browser changes its content, then "input".
async function typeNote(text: string) {
  const box = await screen.findByLabelText('Notes')
  box.textContent = text
  fireEvent.input(box)
  return box
}

test('typing is buffered in the browser, then saved when moving to the next item', async () => {
  save.mockResolvedValue({ ok: true, version: 3, quorum: notes.quorum })
  renderPage()
  await typeNote('The chair opened the meeting.')
  expect(JSON.parse(localStorage.getItem(KEY)!).data.items['1'].notes).toBe(
    'The chair opened the meeting.',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Next item →' }))
  await waitFor(() => expect(save).toHaveBeenCalled())
  expect(save.mock.calls[0][1]).toBe(2) // based on the loaded version
  expect(await screen.findByText(/Saved at/)).toBeInTheDocument()
  expect(localStorage.getItem(KEY)).toBeNull()
  expect(screen.getByRole('heading', { name: 'Status of the Company' })).toBeInTheDocument()
})

test('offline: the text stays and the plain message is shown', async () => {
  save.mockResolvedValue({ ok: false, reason: 'offline', message: '' })
  renderPage()
  await typeNote('Typed while offline')
  fireEvent.click(screen.getByRole('button', { name: 'Next item →' }))
  expect(
    await screen.findByText(
      'Not saved — you are offline. Keep typing; we will save when you are back online.',
    ),
  ).toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem(KEY)!).data.items['1'].notes).toBe('Typed while offline')
})

test('changed on another device: the text is kept and the message says what to do', async () => {
  save.mockResolvedValue({
    ok: false,
    reason: 'conflict',
    message:
      'These notes were changed on another device. Reload to see the latest version — your text is kept below.',
  })
  renderPage()
  const box = await typeNote('My version')
  fireEvent.click(screen.getByRole('button', { name: 'Next item →' }))
  expect(await screen.findByText(/changed on another device/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
  expect(localStorage.getItem(KEY)).not.toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '1. Approval of the Agenda' }))
  expect(box.textContent).toBe('My version')
})

test('after a reload, unsaved text from this browser comes back', async () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      version: 2,
      data: { attendance: [], items: { '1': { notes: 'Recovered', decisions: [], actions: [] } } },
    }),
  )
  renderPage()
  expect((await screen.findByLabelText('Notes')).textContent).toBe('Recovered')
})

test('text saved elsewhere first: this device keeps notes, decisions and actions on screen', async () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      version: 1, // older than the server's version 2
      data: {
        attendance: [],
        items: {
          '1': {
            notes: 'My draft',
            decisions: [{ id: 'd', text: 'Approve the agenda' }],
            actions: [{ id: 'a', text: 'Send the pack', owner: 'chair', due: '2026-02-01' }],
          },
        },
      },
    }),
  )
  renderPage()
  expect(await screen.findByText(/Unsaved notes from this device/)).toBeInTheDocument()
  expect(screen.getByText('My draft')).toBeInTheDocument()
  expect(screen.getByText('Decision: Approve the agenda')).toBeInTheDocument()
  expect(
    screen.getByText(/Action: Send the pack — C.K. Satyapriya, due 2026-02-01/),
  ).toBeInTheDocument()
})

test('signing out clears every buffered meeting, nothing else', () => {
  localStorage.setItem('live-notes:a', '{}')
  localStorage.setItem('live-notes:b', '{}')
  localStorage.setItem('other', 'keep')
  apiModule.clearNotesBuffers()
  expect(localStorage.getItem('live-notes:a')).toBeNull()
  expect(localStorage.getItem('live-notes:b')).toBeNull()
  expect(localStorage.getItem('other')).toBe('keep')
})

test('ending the meeting needs the confirmation box', async () => {
  renderPage()
  expect(await screen.findByRole('button', { name: 'End meeting' })).toBeDisabled()
  fireEvent.click(screen.getByText('I confirm the meeting has ended.'))
  expect(screen.getByRole('button', { name: 'End meeting' })).toBeEnabled()
})

// Client request (23 Dec 2026): after ending, straight to the minutes (both cards open there).
test('ending the meeting goes on to the minutes on the meeting page', async () => {
  const end = vi.spyOn(apiModule.api, 'endMeeting').mockResolvedValue({ ended: true })
  function Where() {
    const at = useLocation()
    return <p>At {at.pathname + at.hash}</p>
  }
  render(
    <MemoryRouter initialEntries={['/real-meetings/jan/notes']}>
      <Routes>
        <Route path="/real-meetings/:id/notes" element={<LiveNotesPage />} />
        <Route path="/real-meetings/:id" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByText('I confirm the meeting has ended.'))
  fireEvent.click(screen.getByRole('button', { name: 'End meeting' }))
  expect(await screen.findByText('At /real-meetings/jan#minutes')).toBeInTheDocument()
  expect(end).toHaveBeenCalledWith('jan')
})

test('a member given the notes: ending sends the draft minutes to the secretary', async () => {
  vi.spyOn(apiModule.api, 'liveNotes').mockResolvedValue({ ...notes, handed_over: true })
  renderPage()
  expect(
    await screen.findByRole('button', { name: 'End meeting and send the draft minutes' }),
  ).toBeDisabled()
  expect(
    screen.getByText(/sends them to the board secretary as the draft minutes/),
  ).toBeInTheDocument()
})

test('given to someone else: a refused save shows who has the notes and keeps the text', async () => {
  save.mockResolvedValue({
    ok: false,
    reason: 'error',
    message: 'Jessica Donley gave the note-taking for the January meeting to Judy Huang.',
  })
  renderPage()
  await typeNote('My unsaved line.')
  fireEvent.click(screen.getByRole('button', { name: /Next item/ }))
  expect(await screen.findByText(/to Judy Huang/)).toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem(KEY) ?? '{}').data.items['1'].notes).toBe(
    'My unsaved line.',
  )
})

test('one notes box per item: no Decisions or Action items boxes, and N.A. is an outcome', async () => {
  renderPage()
  await screen.findByLabelText('Notes')
  expect(screen.queryByRole('heading', { name: 'Decisions' })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Action items' })).toBeNull()
  expect(screen.queryByRole('button', { name: '+ Add decision' })).toBeNull()
  expect(screen.getByRole('option', { name: 'N.A.' })).toBeInTheDocument()
})

test('saved notes show formatted (no ** or ##), and Bold uses the browser and saves **', async () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      version: 2,
      data: {
        attendance: [],
        items: { '1': { notes: '## Budget\nThe board **agreed**.\n- Ask Ali' } },
      },
    }),
  )
  renderPage()
  const box = await screen.findByLabelText('Notes')
  expect(box.querySelector('h3')).toHaveTextContent('Budget')
  expect(box.querySelector('b')).toHaveTextContent('agreed')
  expect(box.querySelector('li')).toHaveTextContent('Ask Ali')
  expect(box.textContent).not.toMatch(/\*\*|##/)

  // The browser's bold command changes the content; the notes are saved with ** around it.
  const exec = vi.fn((cmd: string) => {
    if (cmd === 'bold') box.innerHTML = '<div>Budget <b>approved</b></div>'
    return true
  })
  const original = document.execCommand
  Object.defineProperty(document, 'execCommand', { value: exec, configurable: true })
  onTestFinished(() => {
    Object.defineProperty(document, 'execCommand', { value: original, configurable: true })
  })
  fireEvent.click(screen.getByRole('button', { name: 'Bold' }))
  expect(exec).toHaveBeenCalledWith('bold')
  expect(JSON.parse(localStorage.getItem(KEY)!).data.items['1'].notes).toBe('Budget **approved**')
  fireEvent.click(screen.getByRole('button', { name: 'Bullets' }))
  expect(exec).toHaveBeenCalledWith('insertUnorderedList')
})

// Browser editing commands (document.execCommand / queryCommandState) are not in jsdom.
function mockEditing(on: string[] = []) {
  const exec = vi.fn(() => true)
  const keep = { exec: document.execCommand, state: document.queryCommandState }
  Object.defineProperty(document, 'execCommand', { value: exec, configurable: true })
  Object.defineProperty(document, 'queryCommandState', {
    value: (c: string) => on.includes(c),
    configurable: true,
  })
  onTestFinished(() => {
    Object.defineProperty(document, 'execCommand', { value: keep.exec, configurable: true })
    Object.defineProperty(document, 'queryCommandState', { value: keep.state, configurable: true })
  })
  return exec
}

test('the full toolbar uses the browser commands and shows which formatting is on', async () => {
  const exec = mockEditing(['bold'])
  renderPage()
  const box = await typeNote('Some notes')
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  press('Undo')
  press('Redo')
  press('Italic')
  press('Underline')
  press('Numbers')
  press('Highlight')
  press('Indent')
  press('Outdent')
  press('Clear formatting')
  press('Heading')
  press('Normal text')
  for (const c of ['undo', 'redo', 'italic', 'underline', 'insertOrderedList', 'indent', 'outdent'])
    expect(exec).toHaveBeenCalledWith(c)
  expect(exec).toHaveBeenCalledWith('hiliteColor', false, '#FFF2A8')
  expect(exec).toHaveBeenCalledWith('removeFormat')
  expect(exec).toHaveBeenCalledWith('formatBlock', false, 'h3')
  expect(exec).toHaveBeenCalledWith('formatBlock', false, 'div')
  // Where the cursor is in bold text, Bold shows as pressed.
  const range = document.createRange()
  range.selectNodeContents(box)
  document.getSelection()!.removeAllRanges()
  document.getSelection()!.addRange(range)
  fireEvent(document, new Event('selectionchange'))
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true'),
  )
  expect(screen.getByRole('button', { name: 'Italic' })).toHaveAttribute('aria-pressed', 'false')
})

test('Full screen opens the notes as a page over the screen; Esc closes it', async () => {
  mockEditing()
  renderPage()
  await typeNote('Kept while full screen')
  fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
  const page = screen.getByRole('dialog', { name: 'Notes: Approval of the Agenda' })
  expect(page).toContainElement(screen.getByLabelText('Notes'))
  expect(screen.getByLabelText('Notes')).toHaveTextContent('Kept while full screen')
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Close full screen' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByLabelText('Notes')).toHaveTextContent('Kept while full screen')
})

test('Polish puts the tidied notes straight into the editor', async () => {
  const polish = vi.spyOn(apiModule.api, 'polishLiveNotes').mockResolvedValue({
    text: 'The board agreed the budget.',
  })
  renderPage()
  const box = await typeNote('budget agred')
  fireEvent.click(screen.getByRole('button', { name: 'Polish with the assistant' }))
  const back = await screen.findByRole('button', { name: 'Put my notes back' })
  expect(polish).toHaveBeenCalledWith('jan', 'budget agred')
  expect(box.textContent).toBe('The board agreed the budget.')
  expect(screen.queryByRole('button', { name: 'Use this' })).not.toBeInTheDocument()
  fireEvent.click(back)
  expect(box.textContent).toBe('budget agred')
  expect(JSON.parse(localStorage.getItem(KEY)!).data.items['1'].notes).toBe('budget agred')
})

test('"Everyone" ticks every person in the attendance, and clears them again', async () => {
  vi.spyOn(apiModule.api, 'liveNotes').mockResolvedValue({
    ...notes,
    people: [
      ...notes.people,
      { id: 'sec', name: 'Jessica Donley', role: 'Board secretary', director: false },
    ],
  })
  renderPage()
  const everyone = await screen.findByRole('checkbox', { name: 'Everyone' })
  fireEvent.click(everyone)
  expect(screen.getByRole('checkbox', { name: /C\.K\. Satyapriya/ })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: /Jessica Donley/ })).toBeChecked()
  expect(JSON.parse(localStorage.getItem(KEY)!).data.attendance).toEqual(['chair', 'sec'])
  fireEvent.click(everyone)
  expect(screen.getByRole('checkbox', { name: /Jessica Donley/ })).not.toBeChecked()
  // Ticking one by one until all are there ticks "Everyone" too.
  fireEvent.click(screen.getByRole('checkbox', { name: /C\.K\. Satyapriya/ }))
  fireEvent.click(screen.getByRole('checkbox', { name: /Jessica Donley/ }))
  expect(everyone).toBeChecked()
})

test('Save saves the notes now, without waiting the 10 seconds', async () => {
  save.mockResolvedValue({ ok: true, version: 3, quorum: notes.quorum })
  renderPage()
  const box = await screen.findByLabelText('Notes')
  box.innerHTML = '<div>The board agreed.</div>'
  fireEvent.input(box)
  fireEvent.click(screen.getByRole('button', { name: 'Save the notes now' }))
  await waitFor(() => expect(save).toHaveBeenCalled())
  expect(save.mock.lastCall![2].items['1'].notes).toBe('The board agreed.')
  expect(await screen.findByText(/Saved at/)).toBeInTheDocument()
})

test('"Describe your change" asks the assistant for this item and writes into the notes', async () => {
  const polish = vi.spyOn(apiModule.api, 'polishLiveNotes').mockResolvedValue({
    text: '- The board approved the agenda.',
  })
  renderPage()
  await typeNote('agenda ok')
  const ask = screen.getByRole('textbox', { name: 'Describe your change' })
  fireEvent.change(ask, { target: { value: 'write up this item' } })
  fireEvent.submit(ask.closest('form')!)
  await screen.findByRole('button', { name: 'Put my notes back' })
  expect(polish).toHaveBeenCalledWith('jan', 'agenda ok', 'write up this item', '1')
  expect(screen.getByLabelText('Notes').querySelector('li')).toHaveTextContent(
    'The board approved the agenda.',
  )
  expect(ask).toHaveValue('')
})
