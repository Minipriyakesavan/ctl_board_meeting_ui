import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { api, type Note } from '../api'
import { DocumentViewer } from './DocumentViewer'

const doc = {
  heading: 'Board report.pdf',
  where: '4th Board Meeting',
  paragraphs: ['Revenue is up.', 'Costs are down.'],
  original: true,
}
const note = (over: Partial<Note>): Note => ({
  id: 1,
  file: '87',
  document_name: 'Board report.pdf',
  meeting: '4th Board Meeting',
  kind: 'note',
  text: 'Ask about costs',
  quote: 'Costs are down.',
  paragraph: 1,
  start: 0,
  end: 15,
  mine: true,
  author_name: 'Bob Grote (you)',
  at: 'Just now',
  visibility_label: 'Private · only you can see this',
  ...over,
})

// Select characters [start, end) of the text the person can see, as a mouse drag would.
function select(text: string, start: number, end: number) {
  const node = screen.getByText(text).firstChild as Text
  const range = document.createRange()
  range.setStart(node, start)
  range.setEnd(node, end)
  act(() => {
    const sel = window.getSelection()!
    sel.removeAllRanges()
    sel.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))
  })
}

afterEach(() => {
  window.getSelection()?.removeAllRanges()
  vi.restoreAllMocks()
})

test('saved notes and highlights show when the document opens', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([
    note({}),
    note({ id: 2, kind: 'comment', text: 'See last year', mine: false, author_name: 'John Rose' }),
    note({ id: 3, kind: 'highlight', paragraph: 0, quote: 'Revenue', start: 0, end: 7 }),
  ])
  render(<DocumentViewer file="87" onClose={() => {}} />)
  expect(await screen.findByText('Ask about costs')).toBeInTheDocument()
  expect(screen.getByText('See last year')).toBeInTheDocument()
  expect(screen.getByText(/Comment · John Rose/)).toBeInTheDocument()
  expect(screen.getByText('“Revenue”')).toBeInTheDocument()
  // only your own can be deleted: your note and your highlight
  expect(screen.getAllByRole('button', { name: /Delete this/ })).toHaveLength(2)
  expect(screen.getByRole('link', { name: 'Open in a new tab' })).toHaveAttribute(
    'href',
    '/ctl-board-api/documents/87/download?inline=true',
  )
})

test('highlight only the selected words, and write a note on other words', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  const create = vi.spyOn(api, 'createNote').mockResolvedValue(note({}))
  render(<DocumentViewer file="87" onClose={() => {}} />)
  await screen.findByText('Revenue is up.')

  select('Revenue is up.', 0, 7)
  expect(screen.getByText(/Selected: “Revenue”/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
  await waitFor(() =>
    expect(create).toHaveBeenCalledWith({
      file: '87',
      kind: 'highlight',
      paragraph: 0,
      start: 0,
      end: 7,
      quote: 'Revenue',
    }),
  )

  select('Costs are down.', 6, 14)
  fireEvent.click(screen.getByRole('button', { name: 'Add note' }))
  fireEvent.change(screen.getByLabelText('Add a private note'), { target: { value: 'Ask why' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() =>
    expect(create).toHaveBeenLastCalledWith({
      file: '87',
      kind: 'note',
      text: 'Ask why',
      paragraph: 1,
      start: 6,
      end: 14,
      quote: 'are down',
    }),
  )
  expect(await screen.findByText('Note saved. Only you can see it.')).toBeInTheDocument()
})

test('clicking Highlight with nothing selected explains what to do', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  const create = vi.spyOn(api, 'createNote')
  render(<DocumentViewer file="87" onClose={() => {}} />)
  await screen.findByText('Revenue is up.')
  fireEvent.click(screen.getByText('Revenue is up.'))
  fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('First select the words')
  expect(create).not.toHaveBeenCalled()
})

test('a selection over two parts of the document says to select inside one', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  const create = vi.spyOn(api, 'createNote')
  render(<DocumentViewer file="87" onClose={() => {}} />)
  await screen.findByText('Revenue is up.')
  const range = document.createRange()
  range.setStart(screen.getByText('Revenue is up.').firstChild!, 8)
  range.setEnd(screen.getByText('Costs are down.').firstChild!, 5)
  act(() => {
    window.getSelection()!.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))
  })
  fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('inside one part')
  expect(create).not.toHaveBeenCalled()
})

test('a drag that ends on the grey backdrop does not close the document', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  const close = vi.fn()
  render(<DocumentViewer file="87" onClose={close} />)
  await screen.findByText('Revenue is up.')
  const backdrop = screen.getByRole('dialog')
  fireEvent.mouseDown(screen.getByText('Revenue is up.'))
  fireEvent.click(backdrop) // the browser sends the click to the backdrop after such a drag
  expect(close).not.toHaveBeenCalled()
  fireEvent.mouseDown(backdrop)
  fireEvent.click(backdrop)
  expect(close).toHaveBeenCalled()
})

test('a failed save says so instead of doing nothing', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  vi.spyOn(api, 'createNote').mockRejectedValue(new Error('Not signed in'))
  render(<DocumentViewer file="87" onClose={() => {}} />)
  await screen.findByText('Revenue is up.')
  select('Revenue is up.', 0, 7)
  fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Not signed in')
})

test('a file whose text cannot be read says so, and a PDF shows its pages', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue({
    heading: 'Scanned minutes.pdf',
    where: '4th Board Meeting',
    paragraphs: [],
    original: true,
    message: 'The text of this file could not be read (it may be a scanned image).',
  })
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  render(<DocumentViewer file="9" onClose={() => {}} />)
  expect(await screen.findByText(/could not be read/)).toBeInTheDocument()
  expect(screen.getByTitle(/Scanned minutes.pdf/)).toHaveAttribute(
    'src',
    '/ctl-board-api/documents/9/download?inline=true',
  )
  expect(screen.getByRole('link', { name: /Download/ })).toBeInTheDocument()
})

test('with the original missing, no download is offered and the message says why', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue({
    heading: 'Old.doc',
    where: '1st Board Meeting',
    paragraphs: [],
    original: false,
    message: 'The original file is not on the server. Ask the board secretary for a copy.',
  })
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  render(<DocumentViewer file="5" onClose={() => {}} />)
  expect(await screen.findByText(/not on the server/)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Download/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Open in a new tab' })).not.toBeInTheDocument()
})

test('PowerPoint and Excel files are not opened: the person is told to download them', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue({
    ...doc,
    heading: 'Board report 11.18.26.pptx',
    original: true,
  })
  vi.spyOn(api, 'documentNotes').mockResolvedValue([note({})])
  render(<DocumentViewer file="5" onClose={() => {}} />)
  expect(await screen.findByText(/PowerPoint files can.t be opened in the app/)).toBeInTheDocument()
  expect(
    screen.getByRole('link', { name: 'Download Board report 11.18.26.pptx' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Highlight' })).toBeNull()
  expect(screen.queryByRole('tab')).toBeNull()
  // A note made on it earlier is still there to read, change or delete.
  expect(screen.getByText('Notes and comments on this file')).toBeInTheDocument()
  expect(screen.getByText('Ask about costs')).toBeInTheDocument()
})

test('Highlight, Add note and Comment wait for a selection, and say so when clicked too soon', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  const create = vi.spyOn(api, 'createNote')
  render(<DocumentViewer file="5" onClose={() => {}} />)
  const add = await screen.findByRole('button', { name: 'Add note' })
  expect(add).toHaveAttribute('aria-disabled', 'true')
  fireEvent.click(add)
  expect(await screen.findByRole('alert')).toHaveTextContent('First select the words')
  expect(create).not.toHaveBeenCalled()
})
