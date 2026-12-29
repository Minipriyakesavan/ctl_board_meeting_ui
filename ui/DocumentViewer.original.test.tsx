// The viewer on the original pages. PDF.js can't draw in jsdom, so OriginalPages is replaced by
// two "pages" whose text layer is plain text — enough to select words and mark them.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { vi } from 'vitest'
import { api, type Note } from '../api'
import type { PagesLoad } from './OriginalPages'
import { DocumentViewer } from './DocumentViewer'

let outcome: PagesLoad = { state: 'ready', pages: 2 }

vi.mock('./OriginalPages', () => ({
  OriginalPages: ({
    onLoad,
    layerRef,
    onDrawn,
    below,
  }: {
    onLoad: (l: PagesLoad) => void
    layerRef: (i: number, el: HTMLDivElement | null) => void
    onDrawn: (i: number, has: boolean) => void
    below: (i: number) => React.ReactNode
  }) => {
    useEffect(() => {
      onLoad(outcome)
      if (outcome.state === 'ready') {
        onDrawn(0, true)
        onDrawn(1, false)
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
    if (outcome.state !== 'ready') return null
    return (
      <div>
        {['Net revenue rose 6 percent.', ''].map((t, i) => (
          <div key={i} aria-label={`Page ${i + 1}`}>
            <div ref={(el) => layerRef(i, el)}>{t}</div>
            {below(i)}
          </div>
        ))}
      </div>
    )
  },
}))

const doc = {
  heading: 'Minutes.docx',
  where: '4th Board Meeting',
  paragraphs: ['Net revenue rose 6 percent.'],
  original: true,
}
const note = (over: Partial<Note>): Note => ({
  id: 1,
  file: '87',
  document_name: 'Minutes.docx',
  meeting: '4th Board Meeting',
  kind: 'note',
  text: 'Ask why',
  quote: 'revenue',
  paragraph: null,
  page: 0,
  start: 4,
  end: 11,
  mine: true,
  author_name: 'Bob Grote (you)',
  at: 'Just now',
  visibility_label: 'Private · only you can see this',
  ...over,
})

function selectOnPage(text: string, start: number, end: number) {
  const node = screen.getAllByText(text)[0].firstChild as Text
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
  outcome = { state: 'ready', pages: 2 }
})

test('opens on the original pages; marks are saved on the page', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  const create = vi.spyOn(api, 'createNote').mockResolvedValue(note({}))
  render(<DocumentViewer file="87" onClose={() => {}} />)
  // A full test run is slow: give the pages a few seconds.
  expect(await screen.findByRole('tab', { name: 'Original' }, { timeout: 5000 })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  expect(
    await screen.findByText(
      "This page is a picture, so its words can't be selected.",
      {},
      { timeout: 5000 },
    ),
  ).toBeVisible() // the page draws a moment after the tab
  selectOnPage('Net revenue rose 6 percent.', 4, 11)
  fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
  await waitFor(
    () =>
      expect(create).toHaveBeenCalledWith({
        file: '87',
        kind: 'highlight',
        page: 0,
        start: 4,
        end: 11,
        quote: 'revenue',
      }),
    { timeout: 5000 },
  )
  selectOnPage('Net revenue rose 6 percent.', 12, 16)
  fireEvent.click(screen.getByRole('button', { name: 'Comment' }))
  fireEvent.change(screen.getByLabelText('Add a comment for the board'), {
    target: { value: 'Good news' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(
    () =>
      expect(create).toHaveBeenLastCalledWith(
        expect.objectContaining({ kind: 'comment', page: 0, start: 12, end: 16, quote: 'rose' }),
      ),
    { timeout: 5000 },
  )
})

test('your own note can be changed; marks made on the text are listed with the pages', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([
    note({}),
    note({ id: 2, page: null, paragraph: 0, kind: 'comment', text: 'Old one', mine: false }),
  ])
  const edit = vi.spyOn(api, 'editNote').mockResolvedValue(note({ text: 'Ask why it rose' }))
  render(<DocumentViewer file="87" onClose={() => {}} />)
  expect(await screen.findByText('Ask why')).toBeInTheDocument()
  expect(screen.getByText(/1 mark was made in the Text view/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Edit this note' }))
  fireEvent.change(screen.getByLabelText('Change your note'), {
    target: { value: 'Ask why it rose' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(edit).toHaveBeenCalledWith(1, 'Ask why it rose'))

  // There is no Text button any more: the earlier marks are shown above the pages.
  expect(screen.queryByRole('tab', { name: 'Text' })).toBeNull()
  expect(screen.getByText('Old one')).toBeInTheDocument()
})

test('the pages can be made bigger and smaller', async () => {
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  render(<DocumentViewer file="87" onClose={() => {}} />)
  expect(await screen.findByText('100%')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  expect(screen.getByText('150%')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
  expect(screen.getByText('125%')).toBeInTheDocument()
})

test('when the pages cannot be made, the text shows with the reason', async () => {
  outcome = { state: 'error', message: 'The page converter is not installed on the server.' }
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  render(<DocumentViewer file="87" onClose={() => {}} />)
  expect(
    await screen.findByText('The page converter is not installed on the server.'),
  ).toBeInTheDocument()
  expect(screen.getByText('Net revenue rose 6 percent.')).toBeInTheDocument()
  expect(screen.queryByRole('tab', { name: 'Original' })).toBeNull()
})

test('switched off on the server: the viewer is as before (no tabs, no message)', async () => {
  outcome = { state: 'off' }
  vi.spyOn(api, 'documentContent').mockResolvedValue(doc)
  vi.spyOn(api, 'documentNotes').mockResolvedValue([note({ page: null, paragraph: 0 })])
  render(<DocumentViewer file="87" onClose={() => {}} />)
  expect(await screen.findByText('Ask why')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Edit this note' })).toBeNull()
  expect(screen.queryByRole('tab')).toBeNull()
  expect(screen.queryByRole('status')).toBeNull()
})
