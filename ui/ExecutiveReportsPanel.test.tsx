import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import * as apiModule from '../api'
import { api, type AllReports, type MyReport } from '../api'
import { ExecutiveReportsPanel } from './ExecutiveReportsPanel'

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>()
  return { ...actual, uploadReportFile: vi.fn(), uploadConsolidatedFile: vi.fn() }
})

const mine: MyReport = {
  executive: 'cfo',
  name: 'Ali Jamshidi',
  role: 'CFO',
  status: 'requested',
  summary: null,
  documents: [],
  files: [],
  return_reason: null,
  submitted_at: null,
  due: 'January 8, 2026',
  sent_to_chair: false,
  can_submit: true,
}
const all: AllReports = {
  due: 'January 8, 2026',
  received: 2,
  total: 3,
  pack: null,
  requests: [
    { ...mine, status: 'requested' },
    {
      ...mine,
      executive: 'cio',
      name: 'Chiranjiv Zutshi',
      role: 'CIO',
      status: 'submitted',
      documents: [{ id: 45, name: 'CIO report.docx' }],
    },
  ],
}

afterEach(() => vi.restoreAllMocks())

// The panel links to Generate a report, so it needs a router.
const render = (ui: ReactElement) => rtlRender(ui, { wrapper: MemoryRouter })

const people = [
  { id: 'ceo', name: 'Hassan Zahran (CEO)' },
  { id: 'coo', name: 'Joe Warino (COO)' },
  { id: 'chair', name: 'C.K. Satyapriya (Board chair)' },
  { id: 'ellis', name: 'Bob Grote (Board member)' },
]

test('nothing shows for roles without reports', async () => {
  const a = vi.spyOn(api, 'myReport').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  const { container } = render(
    <ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />,
  )
  await waitFor(() => expect(a).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})

test('the CFO is not offered old files from the document library', async () => {
  vi.spyOn(api, 'myReport').mockResolvedValue(mine)
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  expect(await screen.findByText(/Due on January 8, 2026/)).toBeInTheDocument()
  expect(screen.queryByText(/document library/)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Submit my report' })).toBeDisabled()
})

test('a returned report shows the reason', async () => {
  vi.spyOn(api, 'myReport').mockResolvedValue({
    ...mine,
    status: 'returned',
    return_reason: 'Add the Q4 cash flow',
  })
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  expect(await screen.findByText(/Add the Q4 cash flow/)).toBeInTheDocument()
})

test('the CEO accepts, uploads the consolidated report and sends with confirmation', async () => {
  vi.spyOn(api, 'myReport').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'allReports').mockResolvedValue(all)
  vi.mocked(apiModule.uploadConsolidatedFile).mockResolvedValue({
    id: 42,
    name: 'Consolidated.pptx',
    size: 900,
  })
  const accept = vi.spyOn(api, 'acceptReport').mockResolvedValue({ status: 'accepted' })
  const send = vi.spyOn(api, 'sendReportsToChair').mockResolvedValue({ sent: true })
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  expect(await screen.findByText('2 of 3 received')).toBeInTheDocument()
  expect(screen.getByText(/so not included if you send now: CFO, CIO/)).toBeInTheDocument()
  expect(screen.queryByText(/UAT/)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Accept into the pack' }))
  await waitFor(() => expect(accept).toHaveBeenCalledWith('m', 'cio'))
  const button = screen.getByRole('button', { name: 'Send the consolidated report' })
  fireEvent.click(screen.getByText('I confirm the reports are ready to send.'))
  expect(button).toBeDisabled() // no consolidated report yet
  const file = new File(['PK'], 'Consolidated.pptx')
  fireEvent.change(screen.getByLabelText(/Upload the consolidated report/), {
    target: { files: [file] },
  })
  expect(await screen.findByText('📄 Consolidated.pptx (uploaded)')).toBeInTheDocument()
  expect(apiModule.uploadConsolidatedFile).toHaveBeenCalledWith('m', file)
  fireEvent.click(button)
  await waitFor(() => expect(send).toHaveBeenCalledWith('m', 42, '', ['chair'])) // the chair, ticked
})

test('returning a report needs a reason', async () => {
  vi.spyOn(api, 'myReport').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'allReports').mockResolvedValue(all)
  const ret = vi.spyOn(api, 'returnReport').mockResolvedValue({ status: 'returned' })
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Return with a reason' }))
  const go = screen.getByRole('button', { name: 'Return to Chiranjiv Zutshi' })
  expect(go).toBeDisabled()
  fireEvent.change(screen.getByLabelText('What needs changing?'), {
    target: { value: 'Add the Q4 figures' },
  })
  fireEvent.click(go)
  await waitFor(() => expect(ret).toHaveBeenCalledWith('m', 'cio', 'Add the Q4 figures'))
})

test('the CFO uploads a file from their computer and submits it', async () => {
  vi.spyOn(api, 'myReport').mockResolvedValue(mine)
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  vi.mocked(apiModule.uploadReportFile).mockResolvedValue({ id: 7, name: 'CFO Q4.pdf', size: 1200 })
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [],
    to_me: [],
    recipients: people,
  } as never)
  const submit = vi.spyOn(api, 'submitMyReport').mockResolvedValue({ status: 'submitted' })
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  const input = await screen.findByLabelText(/Upload from your computer/)
  const file = new File(['%PDF-1.7'], 'CFO Q4.pdf', { type: 'application/pdf' })
  fireEvent.change(input, { target: { files: [file] } })
  expect(await screen.findByText('📄 CFO Q4.pdf (uploaded)')).toBeInTheDocument()
  expect(apiModule.uploadReportFile).toHaveBeenCalledWith('m', file)
  // "Send to": the COO is ticked (the CEO writes a report too now); anyone can be added.
  expect(screen.getByRole('checkbox', { name: 'Hassan Zahran (CEO)' })).not.toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Joe Warino (COO)' })).toBeChecked()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Bob Grote (Board member)' }))
  fireEvent.click(screen.getByText('I confirm this report is ready to send.'))
  fireEvent.click(screen.getByRole('button', { name: 'Submit my report' }))
  await waitFor(() => expect(submit).toHaveBeenCalledWith('m', [], '', [7], ['coo', 'ellis']))
})

test('nobody chosen in Send to: the report cannot be submitted', async () => {
  vi.spyOn(api, 'myReport').mockResolvedValue(mine)
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [],
    to_me: [],
    recipients: people,
  } as never)
  vi.mocked(apiModule.uploadReportFile).mockResolvedValue({ id: 7, name: 'CFO Q4.pdf', size: 1200 })
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  fireEvent.change(await screen.findByLabelText(/Upload from your computer/), {
    target: { files: [new File(['%PDF'], 'CFO Q4.pdf')] },
  })
  await screen.findByText('📄 CFO Q4.pdf (uploaded)')
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Joe Warino (COO)' }))
  fireEvent.click(screen.getByText('I confirm this report is ready to send.'))
  expect(screen.getByRole('button', { name: 'Submit my report' })).toBeDisabled()
})

test('a sent report and pack say who they went to', async () => {
  vi.spyOn(api, 'myReport').mockResolvedValue({
    ...mine,
    status: 'submitted',
    sent_to: 'Joe Warino, Bob Grote',
  })
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  expect(await screen.findByText('Sent to Joe Warino, Bob Grote.')).toBeInTheDocument()
})

test('a file the server refuses shows the reason', async () => {
  vi.spyOn(api, 'myReport').mockResolvedValue(mine)
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  vi.mocked(apiModule.uploadReportFile).mockRejectedValue(
    new Error('The file is too large for the server. Save a smaller copy and try again.'),
  )
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  const input = await screen.findByLabelText(/Upload from your computer/)
  fireEvent.change(input, { target: { files: [new File(['x'], 'big.pdf')] } })
  expect(await screen.findByRole('alert')).toHaveTextContent('too large for the server')
})

test('a report already sent from Ask the assistant for this meeting is shown', async () => {
  vi.spyOn(api, 'myReport').mockResolvedValue(mine)
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  const sent = {
    id: 30,
    title: 'Consolidated Report 8 Jan 2027',
    status: 'submitted' as const,
    status_label: 'Sent — not yet read',
    author: 'cio',
    author_name: 'Chiranjiv Zutshi',
    recipient: 'chair',
    recipient_name: 'C.K. Satyapriya (Board chair)',
    meeting_id: 'm',
    meeting_title: 'Demo test',
    submitted: 'December 9, 2026 at 2:10 AM',
    read: null,
    kind: 'consolidated' as const,
  }
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [
      sent,
      { ...sent, id: 31, title: 'Draft for this meeting', status: 'draft', submitted: null },
      { ...sent, id: 32, title: 'Other meeting report', meeting_id: 'other' },
    ],
    to_me: [],
    recipients: [],
    meetings: [],
  })
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  expect(
    await screen.findByText(
      /You already sent “Consolidated Report 8 Jan 2027” for this meeting to C\.K\. Satyapriya \(Board chair\) on December 9, 2026 at 2:10 AM/,
    ),
  ).toBeInTheDocument()
  expect(screen.queryByText(/Draft for this meeting/)).not.toBeInTheDocument()
  expect(screen.queryByText(/Other meeting report/)).not.toBeInTheDocument()
})

test('once my consolidated report is sent from Ask the assistant, the meeting page takes no upload', async () => {
  vi.spyOn(api, 'myReport').mockResolvedValue(mine)
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [
      {
        id: 30,
        title: 'Consolidated Report 8 Jan 2027',
        status: 'submitted',
        status_label: 'Sent — not yet read',
        author: 'cfo',
        author_name: 'Ali Jamshidi',
        recipient: 'chair',
        recipient_name: 'C.K. Satyapriya (Board chair)',
        meeting_id: 'm',
        meeting_title: 'Demo test',
        submitted: 'December 9, 2026 at 2:10 AM',
        read: null,
        kind: 'consolidated',
      },
    ],
    to_me: [],
    recipients: [],
    meetings: [],
  })
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  expect(await screen.findByText(/nothing more to upload here/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Submit my report' })).not.toBeInTheDocument()
  expect(screen.queryByText('Choose a file to upload')).not.toBeInTheDocument()
})

test("the COO adds an executive's file to their report's supporting files", async () => {
  vi.spyOn(api, 'myReport').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'allReports').mockResolvedValue(all)
  vi.spyOn(api, 'assistantReports').mockRejectedValue(new Error('Not found'))
  const collect = vi.spyOn(api, 'collectForReport').mockResolvedValue({
    created: false,
    report: { id: 12, title: 'Q4 consolidated' } as never,
  })
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  fireEvent.click(
    await screen.findByRole('button', { name: 'Add CIO report.docx to supporting files' }),
  )
  expect(collect).toHaveBeenCalledWith('m', { document_id: 45 })
  expect(
    await screen.findByText(/Added to your draft report “Q4 consolidated”/),
  ).toBeInTheDocument()
})

test('the COO sees a report an executive sent from Generate report, in that executive’s row', async () => {
  vi.spyOn(api, 'myReport').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'allReports').mockResolvedValue({
    ...all,
    requests: [{ ...mine, executive: 'cgo', name: 'Paul Mattox', role: 'CGO' }],
  })
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [],
    to_me: [
      {
        id: 61,
        title: 'Growth update',
        status: 'submitted',
        status_label: 'Sent',
        author: 'cgo',
        author_name: 'Paul Mattox',
        recipient: 'coo',
        recipient_name: 'Joe Warino',
        meeting_id: 'm',
        meeting_title: 'February meeting',
        submitted: 'January 6, 2026',
        read: null,
        kind: 'general',
      },
      { id: 62, title: 'Other meeting', meeting_id: 'x', author: 'cgo', status: 'submitted' },
    ],
    recipients: people,
  } as never)
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  const row = await screen.findByText(/Paul Mattox sent “Growth update” from Generate report/)
  expect(row).toHaveTextContent('on January 6, 2026')
  expect(screen.getByRole('link', { name: 'Open Growth update' }).getAttribute('href')).toMatch(
    /\/chat\?report=61$/,
  )
  expect(screen.queryByText(/Other meeting/)).toBeNull()
  // The row no longer reads "Not yet submitted" when the report came from Generate report.
  expect(screen.getByText('Sent from Generate report')).toBeInTheDocument()
})

test('the upload button turns and says Uploading… while the file goes up', async () => {
  vi.spyOn(api, 'myReport').mockResolvedValue(mine)
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [],
    to_me: [],
    recipients: people,
  } as never)
  let finish: (v: never) => void = () => {}
  vi.mocked(apiModule.uploadReportFile).mockReturnValue(new Promise((ok) => (finish = ok)) as never)
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  const input = await screen.findByLabelText(/Upload from your computer/)
  fireEvent.change(input, { target: { files: [new File(['%PDF'], 'a.pdf')] } })
  const busy = await screen.findByRole('button', { name: 'Uploading…' })
  expect(busy).toBeDisabled()
  expect(busy.querySelector('.ctl-spinner')).not.toBeNull()
  finish({ id: 7, name: 'a.pdf', size: 4 } as never)
  expect(await screen.findByRole('button', { name: 'Upload another file' })).toBeEnabled()
})

test('a report sent from Generate report can be accepted or returned like an upload', async () => {
  vi.spyOn(api, 'myReport').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'allReports').mockResolvedValue({
    ...all,
    requests: [
      {
        ...mine,
        executive: 'cgo',
        name: 'Paul Mattox',
        role: 'CGO',
        status: 'submitted',
        files: [{ id: 81, name: 'Growth update.docx', size: 9000 }],
      },
    ],
  } as never)
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: [],
    to_me: [
      {
        id: 61,
        title: 'Growth update',
        status: 'submitted',
        author: 'cgo',
        author_name: 'Paul Mattox',
        meeting_id: 'm',
        submitted: 'January 6, 2026',
        kind: 'general',
      },
    ],
    recipients: people,
  } as never)
  render(<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />)
  expect(await screen.findByRole('button', { name: 'Accept into the pack' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Return with a reason' })).toBeInTheDocument()
  expect(screen.getByText(/Growth update\.docx/)).toBeInTheDocument()
  expect(screen.queryByText('Sent from Generate report')).toBeNull()
})

// Notifications land on the meeting page: the assistant is offered there too (22 Dec 2026).
function Where() {
  const at = useLocation()
  return <div>at {at.pathname + at.search}</div>
}
async function writeWithAssistant(drafts: { id: number; meeting_id: string; status: string }[]) {
  vi.spyOn(api, 'myReport').mockResolvedValue(mine)
  vi.spyOn(api, 'allReports').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    mine: drafts,
    to_me: [],
    recipients: people,
  } as never)
  rtlRender(
    <MemoryRouter initialEntries={['/real-meetings/m']}>
      <Routes>
        <Route
          path="/real-meetings/m"
          element={<ExecutiveReportsPanel meetingId="m" onOpen={() => {}} onChange={() => {}} />}
        />
        <Route path="/chat" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
  // Both ways show together: the assistant, or a file of their own.
  expect(await screen.findByLabelText(/Upload from your computer/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Write my report with the assistant →' }))
}

test('"Write my report with the assistant" opens Generate a report for this meeting', async () => {
  await writeWithAssistant([])
  expect(await screen.findByText('at /chat?new=report&meeting=m')).toBeInTheDocument()
})

test('a draft already started for this meeting opens again, not a second one', async () => {
  await writeWithAssistant([
    { id: 41, meeting_id: 'other', status: 'draft' },
    { id: 42, meeting_id: 'm', status: 'draft' },
  ])
  expect(await screen.findByText('at /chat?report=42')).toBeInTheDocument()
})
