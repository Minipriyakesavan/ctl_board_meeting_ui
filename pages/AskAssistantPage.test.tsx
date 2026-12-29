import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { api, ASSISTANT_CHAT_KEY, clearNotesBuffers, unsavedChat } from '../api'
import { MemoryRouter } from 'react-router-dom'
import { AskAssistantPage } from './AskAssistantPage'

beforeEach(() => {
  localStorage.clear()
  Element.prototype.scrollTo = vi.fn() // not in jsdom
})
afterEach(() => vi.restoreAllMocks())

async function askOnce() {
  vi.spyOn(api, 'assistantAsk').mockResolvedValue({
    answer: 'The board approved the budget.',
    citations: [],
  })
  const page = render(
    <MemoryRouter>
      <AskAssistantPage />
    </MemoryRouter>,
  )
  fireEvent.change(screen.getByPlaceholderText(/Type your question/), {
    target: { value: 'What was approved?' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
  expect(await screen.findByText('The board approved the budget.')).toBeInTheDocument()
  return page
}

test('the conversation is still there after leaving the page and coming back', async () => {
  const page = await askOnce()
  page.unmount()
  render(
    <MemoryRouter>
      <AskAssistantPage />
    </MemoryRouter>,
  )
  expect(screen.getByText('What was approved?')).toBeInTheDocument()
  expect(screen.getByText('The board approved the budget.')).toBeInTheDocument()
})

test('Clear chat deletes the messages only after confirming', async () => {
  await askOnce()
  fireEvent.click(screen.getByRole('button', { name: 'Clear chat' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByText('What was approved?')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Clear chat' }))
  fireEvent.click(screen.getByRole('button', { name: 'Yes, clear' }))
  expect(screen.queryByText('What was approved?')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Clear chat' })).not.toBeInTheDocument()
  expect(localStorage.getItem('assistant-chat')).toBeNull()
})

test('signing out removes the saved conversation', async () => {
  await askOnce()
  clearNotesBuffers()
  expect(localStorage.getItem('assistant-chat')).toBeNull()
})

// --- a report asked for in the chat -----------------------------------------------------------
const draftReport = {
  id: 41,
  title: 'Write the Q4 report from last year',
  status: 'draft' as const,
  status_label: 'Draft — not sent',
  author: 'ellis',
  author_name: 'Bob Ellis',
  recipient: null,
  recipient_name: '',
  meeting_id: null,
  meeting_title: null,
  submitted: null,
  read: null,
  body: '# Q4 report\n\nRevenue was $12.4M.',
  files: [],
  can_edit: true,
}

function reportsOn() {
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [],
    to_me: [],
    recipients: [{ id: 'cfo', name: 'Rhonda Smith (CFO)' }],
    meetings: [],
    can_send_consolidated: true, // the COO
  })
  vi.spyOn(api, 'assistantFiles').mockResolvedValue([])
  vi.spyOn(api, 'assistantMemories').mockResolvedValue([])
  render(
    <MemoryRouter>
      <AskAssistantPage />
    </MemoryRouter>,
  )
}

async function type(text: string) {
  await screen.findByRole('tab', { name: 'Generate a report' }) // reports are switched on
  fireEvent.change(screen.getByPlaceholderText(/Type your question/), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
}

test('asking for a report: the assistant drafts it, the writer chooses who and sends it', async () => {
  reportsOn()
  const made = vi.spyOn(api, 'newAssistantReport').mockResolvedValue(draftReport)
  const drafted = vi.spyOn(api, 'draftAssistantReport').mockResolvedValue({
    ...draftReport,
    notes: ['Used from the board documents: CFO report.pdf (July 2025).'],
  })
  vi.spyOn(api, 'assistantReport').mockResolvedValue(draftReport)
  const sent = vi.spyOn(api, 'submitAssistantReport').mockResolvedValue({
    ...draftReport,
    status: 'submitted',
    can_edit: false,
    recipient: 'cfo',
    recipient_name: 'Rhonda Smith (CFO)',
    email: 'It was emailed to Rhonda Smith (CFO) with the Word file.',
  })
  await type('Write the Q4 report from last year')
  fireEvent.click(await screen.findByRole('button', { name: 'Write this as a report' }))

  // Shown as a file, not as text in the chat: a Word file only.
  expect(await screen.findByRole('link', { name: 'Download Word' })).toHaveAttribute(
    'href',
    expect.stringContaining('/assistant/reports/41/export?format=docx'),
  )
  expect(screen.queryByRole('link', { name: /PDF/ })).toBeNull()
  expect(screen.queryByText('Revenue was $12.4M.')).toBeNull()
  expect(made).toHaveBeenCalledWith('Write the Q4 report from last year', null)
  expect(drafted).toHaveBeenCalledWith(41, 'Write the Q4 report from last year', true)
  expect(screen.getByText(/Used from the board documents: CFO report.pdf/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Write this as a report' })).toBeNull()
  // Never stored in the browser: only the report's number.
  expect(localStorage.getItem(ASSISTANT_CHAT_KEY)).not.toContain('Revenue was')

  const send = screen.getByRole('button', { name: 'Send report' })
  expect(send).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Rhonda Smith (CFO)' }))
  expect(send).toBeDisabled() // not until general/consolidated is chosen and the tick
  fireEvent.click(screen.getByRole('radio', { name: 'Consolidated report' }))
  expect(send).toBeDisabled()
  expect(screen.queryByRole('checkbox', { name: /I have read this report/ })).toBeNull()
  fireEvent.change(screen.getByLabelText(/Date of the report/), { target: { value: '2027-02-16' } })
  expect(screen.getByText(/sent as “Consolidated Report 16 Feb 2027”/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: /I have read this report/ }))
  fireEvent.click(send)
  expect(
    await screen.findByText(/emailed to Rhonda Smith \(CFO\) with the Word file/),
  ).toBeInTheDocument()
  expect(sent).toHaveBeenCalledWith(
    41,
    expect.objectContaining({ recipients: ['cfo'] }),
    'consolidated',
    '2027-02-16',
  )
})

test('a report-like question can still just be answered; plain questions are answered at once', async () => {
  reportsOn()
  const ask = vi
    .spyOn(api, 'assistantChat')
    .mockResolvedValue({ ...plain, answer: 'It was approved.' })
  const made = vi.spyOn(api, 'newAssistantReport')
  await type('Make sense of the CGO report for me')
  expect(await screen.findByRole('button', { name: 'Just answer' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Just answer' }))
  expect(await screen.findByText('It was approved.')).toBeInTheDocument()
  expect(made).not.toHaveBeenCalled()
  await type('Was the budget approved?')
  expect(ask).toHaveBeenLastCalledWith(
    'Was the budget approved?',
    [
      { role: 'user', text: 'Make sense of the CGO report for me' },
      { role: 'assistant', text: expect.stringMatching(/^Shall I write this as a report/) },
      { role: 'assistant', text: 'It was approved.' },
    ],
    [],
  )
})

// --- files, memory and answers as files ------------------------------------------------------
const plain = { answer: '', citations: [], remembered: null, as_file: null, notes: [] }

test('files go with the question they were sent with; the box empties; later questions use them', async () => {
  reportsOn()
  const added = vi.spyOn(api, 'addAssistantFiles').mockResolvedValue([
    { id: 7, name: 'cash.docx', size: 20480 },
    { id: 8, name: 'notes.txt', size: 100 },
  ])
  const ask = vi.spyOn(api, 'assistantChat').mockResolvedValue({ ...plain, answer: 'Cash rose.' })
  await screen.findByRole('button', { name: 'Attach files' })
  const a = new File(['x'], 'cash.docx')
  const b = new File(['y'], 'notes.txt')
  fireEvent.change(screen.getByTestId('chat-files'), { target: { files: [a, b] } })
  expect(await screen.findByText(/cash\.docx/)).toBeInTheDocument()
  expect(added).toHaveBeenCalledWith([a, b])

  // Removed before sending: it is deleted and not sent.
  const removed = vi.spyOn(api, 'removeAssistantFile').mockResolvedValue({ deleted: 8 })
  fireEvent.click(screen.getByRole('button', { name: 'Remove notes.txt' }))
  await waitFor(() => expect(screen.queryByText(/notes\.txt/)).toBeNull())
  expect(removed).toHaveBeenCalledWith(8)

  await type('What happened to cash?')
  expect(await screen.findByText('Cash rose.')).toBeInTheDocument()
  expect(ask).toHaveBeenCalledWith('What happened to cash?', [], [7])
  // The box is empty; the file shows in the question it went with.
  expect(screen.queryByRole('button', { name: 'Remove cash.docx' })).toBeNull()
  expect(screen.getByLabelText('Files sent with this question')).toHaveTextContent('cash.docx')

  await type('And in July?')
  await waitFor(() => expect(ask).toHaveBeenLastCalledWith('And in July?', expect.any(Array), [7]))
})

test('a screenshot pasted with Ctrl+V is attached', async () => {
  reportsOn()
  const added = vi
    .spyOn(api, 'addAssistantFiles')
    .mockResolvedValue([{ id: 9, name: 'Screenshot 10-30.png', size: 3000 }])
  await screen.findByRole('button', { name: 'Attach files' })
  const shot = new File(['png'], 'image.png', { type: 'image/png' })
  fireEvent.paste(screen.getByPlaceholderText(/Type your question/), {
    clipboardData: { files: [shot], getData: () => '' },
  })
  await waitFor(() => expect(added).toHaveBeenCalled())
  const sent = added.mock.calls[0][0][0]
  expect(sent.name).toMatch(/^Screenshot .+\.png$/)
  expect(await screen.findByText(/Screenshot 10-30\.png/)).toBeInTheDocument()
})

test('any answer can be saved as PDF or Word, and as Excel when it has a table', async () => {
  reportsOn()
  const table = '| Month | Cash |\n|---|---|\n| June | 4.1 |'
  vi.spyOn(api, 'assistantChat').mockResolvedValue({ ...plain, answer: table })
  const download = vi.spyOn(api, 'downloadAnswer').mockResolvedValue()
  await type('Cash by month as a table')
  fireEvent.click(await screen.findByRole('button', { name: 'Save as a file' }))
  fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }))
  expect(download).toHaveBeenCalledWith('Cash by month as a table', table, 'xlsx')

  vi.mocked(api.assistantChat).mockResolvedValue({ ...plain, answer: 'Cash rose.' })
  await type('And cash?')
  await screen.findByText('Cash rose.')
  const saves = screen.getAllByRole('button', { name: 'Save as a file' })
  fireEvent.click(saves[saves.length - 1])
  // One answer's files at a time; a plain answer has no Excel.
  expect(screen.getByRole('button', { name: 'Download Word' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Download Excel' })).toBeNull()
})

test('asked for Excel: the answer is offered as an Excel file straight away', async () => {
  reportsOn()
  vi.spyOn(api, 'assistantChat').mockResolvedValue({
    ...plain,
    answer: 'Cash rose.',
    as_file: 'xlsx',
  })
  await type('Give me cash as an Excel sheet')
  expect(await screen.findByRole('button', { name: 'Download Excel' })).toBeInTheDocument()
})

test('a file that cannot be read says why', async () => {
  reportsOn()
  vi.spyOn(api, 'addAssistantFiles').mockRejectedValue(new Error('“app.exe” can’t be read.'))
  await screen.findByRole('button', { name: 'Attach files' })
  fireEvent.change(screen.getByTestId('chat-files'), {
    target: { files: [new File(['x'], 'app.exe')] },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('“app.exe” can’t be read.')
})

test('asked for a PDF: the answer is offered as a PDF and Word file', async () => {
  reportsOn()
  vi.spyOn(api, 'assistantChat').mockResolvedValue({
    ...plain,
    answer: 'Cash rose to $4.1M.',
    as_file: 'pdf',
  })
  const download = vi.spyOn(api, 'downloadAnswer').mockResolvedValue()
  await type('Give me the cash position as a PDF')
  fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }))
  expect(download).toHaveBeenCalledWith(
    'Give me the cash position as a PDF',
    'Cash rose to $4.1M.',
    'pdf',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Download Word' }))
  expect(download).toHaveBeenLastCalledWith(expect.any(String), 'Cash rose to $4.1M.', 'docx')
})

test('the Memory button is hidden', async () => {
  reportsOn()
  vi.spyOn(api, 'assistantChat').mockResolvedValue({ ...plain, answer: 'Done.' })
  await type('hello')
  expect(await screen.findByText('Done.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Memory/ })).toBeNull()
})

test('Clear chat also removes the attached files', async () => {
  reportsOn()
  vi.mocked(api.assistantFiles).mockResolvedValue([{ id: 7, name: 'cash.docx', size: 2048 }])
  vi.spyOn(api, 'assistantChat').mockResolvedValue({ ...plain, answer: 'Done.' })
  const cleared = vi.spyOn(api, 'clearAssistantFiles').mockResolvedValue({ deleted: 1 })
  await type('Hello')
  await screen.findByText('Done.')
  fireEvent.click(screen.getByRole('button', { name: 'Clear chat' }))
  fireEvent.click(screen.getByRole('button', { name: 'Yes, clear' }))
  expect(cleared).toHaveBeenCalled()
  expect(screen.queryByText(/cash\.docx/)).toBeNull()
})

test('one question and its answer can be deleted, the rest stays', async () => {
  const page = await askOnce()
  vi.mocked(api.assistantAsk).mockResolvedValue({ answer: 'Revenue rose.', citations: [] })
  fireEvent.change(screen.getByPlaceholderText(/Type your question/), {
    target: { value: 'How did revenue do?' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
  expect(await screen.findByText('Revenue rose.')).toBeInTheDocument()

  fireEvent.click(
    screen.getByRole('button', {
      name: /Delete this question and its answer: What was approved\?/,
    }),
  )
  expect(screen.queryByText('What was approved?')).toBeNull()
  expect(screen.queryByText('The board approved the budget.')).toBeNull()
  expect(screen.getByText('Revenue rose.')).toBeInTheDocument()
  expect(localStorage.getItem(ASSISTANT_CHAT_KEY)).not.toContain('approved the budget')
  page.unmount()
})

test('an answer that failed has nothing to save as a file', async () => {
  reportsOn()
  vi.spyOn(api, 'assistantChat').mockRejectedValue(
    new Error('The assistant can’t answer right now.'),
  )
  await type('What is the cash?')
  expect(await screen.findByText('The assistant can’t answer right now.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Save as a file' })).toBeNull()
})

test('with the board cycle off, answers have no Save as a file and the sample questions stay', async () => {
  await askOnce()
  expect(screen.queryByRole('button', { name: 'Save as a file' })).toBeNull()
  expect(screen.getByRole('button', { name: /When is the next board meeting/ })).toBeInTheDocument()
})

test('deleting a question also drops the files sent with it', async () => {
  reportsOn()
  vi.spyOn(api, 'addAssistantFiles').mockResolvedValue([{ id: 7, name: 'cash.docx', size: 2048 }])
  const ask = vi.spyOn(api, 'assistantChat').mockResolvedValue({ ...plain, answer: 'Cash rose.' })
  const removed = vi.spyOn(api, 'removeAssistantFile').mockResolvedValue({ deleted: 7 })
  await screen.findByRole('button', { name: 'Attach files' })
  fireEvent.change(screen.getByTestId('chat-files'), {
    target: { files: [new File(['x'], 'cash.docx')] },
  })
  await screen.findByText(/cash\.docx/)
  await type('What happened to cash?')
  await screen.findByText('Cash rose.')
  fireEvent.click(
    screen.getByRole('button', { name: /Delete this question and its answer: What happened/ }),
  )
  expect(removed).toHaveBeenCalledWith(7)
  await type('Anything else?')
  await waitFor(() => expect(ask).toHaveBeenLastCalledWith('Anything else?', [], []))
})

test('with the browser storage full, the question is still asked and the chat kept', async () => {
  reportsOn()
  const ask = vi.spyOn(api, 'assistantChat').mockResolvedValue({ ...plain, answer: 'Cash rose.' })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError')
  })
  await type('What happened to cash?')
  expect(await screen.findByText('Cash rose.')).toBeInTheDocument()
  expect(ask).toHaveBeenCalled()
  expect(screen.getByText('What happened to cash?')).toBeInTheDocument() // not lost
  clearNotesBuffers() // signing out
  expect(unsavedChat.msgs).toBeNull()
})

test('questions to ask next show under the newest answer only, and clicking one asks it', async () => {
  reportsOn()
  const ask = vi
    .spyOn(api, 'assistantChat')
    .mockResolvedValueOnce({ ...plain, answer: 'Cash rose.', suggestions: ['What drove it?'] })
    .mockResolvedValueOnce({ ...plain, answer: 'Higher billing.', suggestions: ['And backlog?'] })
  await screen.findByRole('button', { name: 'Attach files' })
  await type('What happened to cash?')
  fireEvent.click(await screen.findByRole('button', { name: 'What drove it?' }))
  expect(await screen.findByText('Higher billing.')).toBeInTheDocument()
  expect(ask).toHaveBeenLastCalledWith('What drove it?', expect.any(Array), [])
  // Only the newest answer keeps its suggestions.
  expect(screen.queryByRole('button', { name: 'What drove it?' })).toBeNull()
  expect(screen.getByRole('group', { name: 'You could ask next' })).toHaveTextContent(
    'And backlog?',
  )
})
