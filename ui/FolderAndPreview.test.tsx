// Each meeting's Documents folder (year picker, uploads, Try again) and opening an uploaded file.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import { api, type DocGroup } from '../api'
import { DocumentsPage } from '../pages/DocumentsPage'
import { CreateMeetingModal } from './CreateMeetingModal'
import { DocumentViewer } from './DocumentViewer'

afterEach(() => vi.restoreAllMocks())

function Where() {
  const { pathname, search } = useLocation()
  return <div data-testid="where">{pathname + search}</div>
}
const renderDocuments = () =>
  render(
    <MemoryRouter initialEntries={['/documents']}>
      <Routes>
        <Route path="/documents" element={<DocumentsPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )

const groups: DocGroup[] = [
  {
    group: '1st Board Meeting February 17 2027',
    year: 2027,
    meeting_id: 'board-meeting-feb-17-2027',
    docs: [
      {
        id: 'f-7',
        file_id: 7,
        name: 'Agenda Feb 2027.pdf',
        type: 'PDF',
        source: 'Upload',
        status: 'ready',
        note: 'Uploaded by Bob Grote',
      },
    ],
  },
  { group: '2nd Board Meeting May 12 2027', year: 2027, meeting_id: 'm2', docs: [] },
  {
    group: '4th Board Meeting November 18 2026',
    year: 2026,
    docs: [{ id: '31', name: 'Minutes Nov 2026.pdf', type: 'PDF', status: 'ready' }],
  },
] as DocGroup[]

test('documents show one year at a time, newest first; search looks in every year', async () => {
  vi.spyOn(api, 'documents').mockResolvedValue(groups)
  renderDocuments()
  const year = await screen.findByRole('combobox', { name: 'Choose a year' })
  expect(year).toHaveValue('2027')
  expect(screen.getByText('1st Board Meeting February 17 2027')).toBeInTheDocument()
  expect(screen.getByText('2nd Board Meeting May 12 2027')).toBeInTheDocument() // empty folder
  expect(screen.getByText('Uploaded')).toBeInTheDocument() // not 'Ready for questions'
  expect(screen.queryByText('4th Board Meeting November 18 2026')).not.toBeInTheDocument()

  fireEvent.change(year, { target: { value: '2026' } })
  expect(screen.getByText('4th Board Meeting November 18 2026')).toBeInTheDocument()
  expect(screen.queryByText('1st Board Meeting February 17 2027')).not.toBeInTheDocument()

  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'agenda' } })
  expect(screen.getByText('Agenda Feb 2027.pdf')).toBeInTheDocument()
})

test('an uploaded file in a folder opens in the preview window', async () => {
  vi.spyOn(api, 'documents').mockResolvedValue(groups)
  const opened = vi.fn()
  window.addEventListener('ctl-open-file', (e) => opened((e as CustomEvent<number>).detail))
  renderDocuments()
  fireEvent.click(await screen.findByRole('button', { name: 'Open Agenda Feb 2027.pdf' }))
  expect(opened).toHaveBeenCalledWith(7)
})

test('a consolidated report sent from Ask the assistant is in its meeting folder and opens there', async () => {
  const withReport = [
    {
      ...groups[0],
      docs: [
        ...groups[0].docs,
        {
          id: 'r-30',
          report_id: 30,
          name: 'Consolidated Report 17 Feb 2027',
          type: 'DOCX',
          source: 'Report',
          status: 'ready',
          note: 'Consolidated report sent by Chiranjiv Zutshi (CIO) on December 9, 2026 at 2:10 AM',
        },
      ],
    },
    ...groups.slice(1),
  ] as DocGroup[]
  vi.spyOn(api, 'documents').mockResolvedValue(withReport)
  renderDocuments()
  expect(await screen.findByText('Consolidated Report 17 Feb 2027')).toBeInTheDocument()
  expect(screen.getByText('Sent report')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Open Consolidated Report 17 Feb 2027' }))
  expect(await screen.findByTestId('where')).toHaveTextContent('/chat?report=30')
})

test('when the folder cannot be made, the meeting says so and Try again makes it once', async () => {
  vi.spyOn(api, 'createMeeting').mockResolvedValue({
    id: 'm9',
    folder: null,
    folder_error: 'The meeting is saved, but its folder could not be made. Choose “Try again”.',
  } as unknown as Awaited<ReturnType<typeof api.createMeeting>>)
  const retry = vi
    .spyOn(api, 'makeMeetingFolder')
    .mockResolvedValue({ folder: 'x' } as unknown as Awaited<
      ReturnType<typeof api.makeMeetingFolder>
    >)
  const onCreate = vi.fn()
  const { container } = render(<CreateMeetingModal onClose={() => {}} onCreate={onCreate} />)
  fireEvent.change(screen.getByPlaceholderText(/April 2027/), { target: { value: 'May meeting' } })
  fireEvent.change(container.querySelector('input[type=date]')!, {
    target: { value: '2099-05-12' },
  })
  fireEvent.change(container.querySelector('input[type=time]')!, { target: { value: '10:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create meeting' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('folder could not be made')
  expect(onCreate).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  // The new meeting's id goes back, so the page can open its Invitation tab.
  await waitFor(() => expect(onCreate).toHaveBeenCalledWith('m9'))
  expect(retry).toHaveBeenCalledTimes(1)
  expect(retry).toHaveBeenCalledWith('m9')
})

test('a dinner place needs its time before the meeting is saved', async () => {
  const create = vi.spyOn(api, 'createMeeting')
  const { container } = render(<CreateMeetingModal onClose={() => {}} onCreate={() => {}} />)
  fireEvent.change(screen.getByPlaceholderText(/April 2027/), { target: { value: 'May meeting' } })
  fireEvent.change(container.querySelector('input[type=date]')!, {
    target: { value: '2099-05-12' },
  })
  fireEvent.change(screen.getByLabelText(/Dinner place/), { target: { value: 'The Barn' } })
  expect(screen.getByLabelText(/Dinner time/)).toBeRequired()
  fireEvent.click(screen.getByRole('button', { name: 'Create meeting' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Choose the dinner time, or leave the dinner place empty.',
  )
  expect(create).not.toHaveBeenCalled()
})

test('Documents only opens files: adding to a report is on the Generate a report list', async () => {
  vi.spyOn(api, 'documents').mockResolvedValue(groups)
  renderDocuments()
  expect(
    await screen.findByRole('button', { name: 'Open Agenda Feb 2027.pdf' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /to supporting files/ })).toBeNull()
})

const view = (over: object) =>
  ({
    heading: 'Agenda.pdf',
    where: 'May meeting · uploaded by Bob',
    size: 10,
    paragraphs: [],
    message: null,
    ...over,
  }) as never

// In jsdom the pages can't be drawn, so the viewer falls back to the text, as on a server without
// the page converter.
test('an uploaded file opens in the document viewer, with its notes and its own download', async () => {
  vi.spyOn(api, 'filePreview').mockResolvedValue(
    view({ kind: 'text', heading: 'Agenda.docx', paragraphs: ['Approval of the minutes'] }),
  )
  const notes = vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  render(<DocumentViewer file="f-8" onClose={() => {}} />)
  expect(await screen.findByText('Approval of the minutes')).toBeInTheDocument()
  expect(screen.getByText('May meeting · uploaded by Bob')).toBeInTheDocument()
  expect(notes).toHaveBeenCalledWith('f-8')
  expect(screen.getByRole('link', { name: 'Download original' })).toHaveAttribute(
    'href',
    expect.stringMatching(/\/report-files\/8$/),
  )
})

test('a file you may not open says so plainly', async () => {
  vi.spyOn(api, 'filePreview').mockRejectedValue(new Error('404'))
  vi.spyOn(api, 'documentNotes').mockResolvedValue([])
  render(<DocumentViewer file="f-1" onClose={() => {}} />)
  expect(await screen.findByRole('alert')).toHaveTextContent('not shared with you')
  expect(screen.queryByRole('link', { name: 'Download original' })).not.toBeInTheDocument()
})

test('a "sent you a report" notice opens its file on the Documents page', async () => {
  vi.spyOn(api, 'documents').mockResolvedValue(groups)
  const opened = vi.fn()
  window.addEventListener('ctl-open-file', (e) => opened((e as CustomEvent<number>).detail))
  render(
    <MemoryRouter initialEntries={['/documents?file=7']}>
      <Routes>
        <Route path="/documents" element={<DocumentsPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await waitFor(() => expect(opened).toHaveBeenCalledWith(7))
  expect(opened).toHaveBeenCalledTimes(1)
})

test('"Open the papers" from a meeting page lands on that meeting’s folder, even in another year', async () => {
  vi.spyOn(api, 'documents').mockResolvedValue(groups)
  render(
    <MemoryRouter
      initialEntries={['/documents?folder=4th%20Board%20Meeting%20November%2018%202026']}
    >
      <Routes>
        <Route path="/documents" element={<DocumentsPage />} />
      </Routes>
    </MemoryRouter>,
  )
  expect(await screen.findByText('4th Board Meeting November 18 2026')).toBeInTheDocument()
  expect(screen.getByText('Minutes Nov 2026.pdf')).toBeInTheDocument() // found and open
  expect(screen.queryByText('2nd Board Meeting May 12 2027')).not.toBeInTheDocument()
})
