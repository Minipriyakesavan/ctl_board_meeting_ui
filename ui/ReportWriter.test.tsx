// Generate a report in Ask the assistant: files, the assistant's draft, edit and save, review with a
// confirmation tick, send (and send again after a failure), and the recipient's read view.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { api, type AssistantReport, type AssistantReportList } from '../api'
import { AskAssistantPage } from '../pages/AskAssistantPage'
import { ReportWriter } from './ReportWriter'

afterEach(() => vi.restoreAllMocks())

const list: AssistantReportList = {
  mine: [],
  to_me: [],
  recipients: [
    { id: 'chair', name: 'Paul Pearce (Board Chair)' },
    { id: 'cfo', name: 'Ali Jamshidi (CFO)' },
  ],
  meetings: [{ id: 'm1', title: '1st Board Meeting', date: '2027-02-17' }],
}
const report = (over: Partial<AssistantReport> = {}): AssistantReport => ({
  id: 5,
  title: 'Q4 update',
  status: 'draft',
  status_label: 'Draft — not sent',
  author: 'ellis',
  author_name: 'Robert Ellis',
  recipient: null,
  recipient_name: '',
  meeting_id: null,
  meeting_title: null,
  submitted: null,
  read: null,
  body: '',
  files: [],
  can_edit: true,
  ...over,
})

test('start, upload, draft from the files, edit, save, then review and send to the CFO', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue({ ...list, can_send_consolidated: true }) // the COO
  vi.spyOn(api, 'newAssistantReport').mockResolvedValue(report())
  vi.spyOn(api, 'assistantReport').mockResolvedValue(report())
  const upload = vi
    .spyOn(api, 'addAssistantReportFile')
    .mockResolvedValue(report({ files: [{ id: 1, name: 'Cash.docx', size: 2048 }] }))
  const draft = vi.spyOn(api, 'draftAssistantReport').mockResolvedValue(
    report({
      files: [{ id: 1, name: 'Cash.docx', size: 2048 }],
      body: '# Q4 update\n\nCash rose.',
      notes: ['Scan.pdf: its text could not be read'],
    }),
  )
  const save = vi
    .spyOn(api, 'saveAssistantReport')
    .mockImplementation(async (_id, e) =>
      report({ ...e, files: [{ id: 1, name: 'Cash.docx', size: 2048 }] }),
    )
  const submit = vi
    .spyOn(api, 'submitAssistantReport')
    .mockRejectedValueOnce(new Error('The report could not be sent. Your draft is saved.'))
    .mockResolvedValueOnce(
      report({
        status: 'submitted',
        status_label: 'Sent — not yet read',
        recipient: 'cfo',
        recipient_name: 'Ali Jamshidi (CFO)',
        body: '# Q4 update\n\nCash rose 6%.',
        can_edit: false,
      }),
    )

  render(<ReportWriter />)
  fireEvent.change(await screen.findByLabelText('Report title'), { target: { value: 'Q4 update' } })
  fireEvent.click(screen.getByRole('button', { name: 'Start report' }))

  const input = await screen.findByLabelText('Add files')
  fireEvent.change(input, { target: { files: [new File(['x'], 'Cash.docx')] } })
  expect(await screen.findByText('Cash.docx')).toBeInTheDocument()
  expect(upload).toHaveBeenCalledWith(5, expect.any(File))

  fireEvent.change(screen.getByLabelText(/What should the report cover/), {
    target: { value: 'Focus on cash.' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Draft from the files' }))
  expect(await screen.findByText(/Scan.pdf: its text could not be read/)).toBeInTheDocument()
  expect(draft).toHaveBeenCalledWith(5, 'Focus on cash.')
  // The draft shows as a neat page first; "Edit text" opens the words to change.
  expect(screen.queryByLabelText(/Report text/)).toBeNull()
  expect(screen.getByText('Cash rose.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Edit text' }))
  const text = screen.getByLabelText(/Report text/) as HTMLTextAreaElement
  expect(text.value).toContain('Cash rose.')

  // Edit, choose the CFO, save.
  fireEvent.change(text, {
    target: { value: '# Q4 update\n\nCash rose 6%.\n\n[To confirm: the Q3 figure]' },
  })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ali Jamshidi (CFO)' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
  expect(await screen.findByText(/Draft saved/)).toBeInTheDocument()
  expect(save).toHaveBeenLastCalledWith(5, expect.objectContaining({ recipients: ['cfo'] }))

  // Review: the recipient is named; Send needs the tick.
  fireEvent.click(screen.getByRole('button', { name: 'Review and send' }))
  expect(await screen.findByText('Check the report before you send it')).toBeInTheDocument()
  expect(screen.getAllByText(/Ali Jamshidi \(CFO\)/).length).toBeGreaterThan(0)
  // A [To confirm] left in the text is pointed out (not blocked: sending is the writer's call).
  expect(screen.getByText(/still has 1 item marked \[To confirm\]/)).toBeInTheDocument()
  const sendBtn = screen.getByRole('button', { name: 'Send report' })
  expect(sendBtn).toBeDisabled()
  // General or consolidated is asked, nothing chosen for the writer.
  expect(screen.queryByRole('checkbox', { name: /I have read this report/ })).toBeNull()
  fireEvent.click(screen.getByRole('radio', { name: /Consolidated report/ }))
  // No meeting chosen: the date is asked for before anything can be ticked.
  expect(screen.queryByRole('checkbox', { name: /I have read this report/ })).toBeNull()
  fireEvent.change(screen.getByLabelText(/Date of the report/), { target: { value: '2027-02-16' } })
  expect(screen.getByRole('checkbox', { name: /I have read this report/ })).toHaveAccessibleName(
    expect.stringContaining('Consolidated Report 16 Feb 2027'),
  )
  fireEvent.click(screen.getByRole('radio', { name: 'General report' }))
  expect(sendBtn).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox', { name: /I have read this report/ }))
  fireEvent.click(sendBtn)
  expect(submit).toHaveBeenLastCalledWith(5, expect.anything(), 'general', undefined)
  // A failed send: says so, the draft stays, and Send can be tried again.
  expect(await screen.findByRole('alert')).toHaveTextContent('Your draft is saved')
  fireEvent.click(screen.getByRole('button', { name: 'Try sending again' }))
  expect(await screen.findByText(/Sent to Ali Jamshidi \(CFO\)/)).toBeInTheDocument()
  expect(screen.getByText('Sent — not yet read')).toBeInTheDocument()
  expect(submit).toHaveBeenCalledTimes(2)
})

test('the recipient opens a sent report and it is marked read', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue(list)
  const sent = report({
    status: 'submitted',
    status_label: 'Sent — not yet read',
    recipient: 'cfo',
    recipient_name: 'Ali Jamshidi (CFO)',
    body: '## Cash\n\nCash rose.',
    can_edit: false,
    files: [{ id: 1, name: 'Cash.docx', size: 2048 }],
  })
  vi.spyOn(api, 'assistantReport').mockResolvedValue(sent)
  const read = vi
    .spyOn(api, 'readAssistantReport')
    .mockResolvedValue({ ...sent, status: 'read', status_label: 'Read' })
  render(<ReportWriter openId={5} />)
  expect(await screen.findByText('Read')).toBeInTheDocument()
  expect(read).toHaveBeenCalledWith(5)
  // Shown as a file to open, not as the whole text on the page.
  expect(screen.queryByText('Cash rose.')).toBeNull()
  expect(screen.queryByRole('link', { name: /PDF/ })).toBeNull() // a Word file only
  expect(screen.getByRole('link', { name: 'Download Word' })).toHaveAttribute(
    'href',
    expect.stringContaining('/assistant/reports/5/export?format=docx'),
  )
  expect(screen.getByRole('link', { name: 'Cash.docx' })).toHaveAttribute(
    'href',
    '/ctl-board-api/assistant/reports/5/files/1',
  )
  expect(screen.queryByRole('button', { name: 'Save draft' })).not.toBeInTheDocument()
})

test('Generate a report shows only when the API offers it', async () => {
  Element.prototype.scrollTo = vi.fn() // not in jsdom
  const offered = vi.spyOn(api, 'assistantReports').mockRejectedValue(new Error('Not found'))
  const { unmount } = render(
    <MemoryRouter>
      <AskAssistantPage />
    </MemoryRouter>,
  )
  await waitFor(() => expect(offered).toHaveBeenCalled())
  expect(screen.queryByRole('tab', { name: 'Generate a report' })).not.toBeInTheDocument()
  unmount()

  offered.mockResolvedValue(list)
  render(
    <MemoryRouter>
      <AskAssistantPage />
    </MemoryRouter>,
  )
  const tab = await screen.findByRole('tab', { name: 'Generate a report' })
  expect(tab.querySelector('[data-icon="assistant"]')).toBeNull() // icon only in a few places
  fireEvent.click(tab)
  expect(await screen.findByText('Start a new report')).toBeInTheDocument()
})

test('a report with a table shows a real table, not pipes', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue(list)
  vi.spyOn(api, 'assistantReport').mockResolvedValue(
    report({ body: '# Q4 update\n\n| Item | Amount |\n|---|---|\n| Cash | $4.1M |' }),
  )
  render(<ReportWriter openId={5} />)
  expect(await screen.findByRole('table')).toBeInTheDocument()
  expect(screen.getByRole('columnheader', { name: 'Amount' })).toBeInTheDocument()
  expect(screen.getByRole('cell', { name: '$4.1M' })).toBeInTheDocument()
  expect(screen.queryByText(/\|/)).toBeNull()
})

test('writing from scratch keeps the text box open while typing', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue(list)
  vi.spyOn(api, 'assistantReport').mockResolvedValue(report())
  render(<ReportWriter openId={5} />)
  fireEvent.change(await screen.findByLabelText(/Report text/), { target: { value: 'Hello' } })
  expect(screen.getByLabelText(/Report text/)).toHaveValue('Hello')
  fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
  expect(screen.queryByLabelText(/Report text/)).toBeNull()
  expect(screen.getByText('Hello')).toBeInTheDocument()
})

test('several files: says which one is uploading until all are in', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue(list)
  vi.spyOn(api, 'assistantReport').mockResolvedValue(report())
  let finish: (r: AssistantReport) => void = () => {}
  vi.spyOn(api, 'addAssistantReportFile')
    .mockImplementationOnce(() => new Promise((ok) => (finish = ok)))
    .mockResolvedValue(report({ files: [{ id: 2, name: 'b.pdf', size: 10 }] }))
  render(<ReportWriter openId={5} />)
  fireEvent.change(await screen.findByLabelText('Add files'), {
    target: { files: [new File(['x'], 'a.pdf'), new File(['y'], 'b.pdf')] },
  })
  expect(await screen.findByText('Uploading 1 of 2: a.pdf…')).toBeInTheDocument()
  expect(screen.getByLabelText('Add files')).toBeDisabled()
  finish(report({ files: [{ id: 1, name: 'a.pdf', size: 10 }] }))
  await waitFor(() => expect(screen.queryByText(/Uploading/)).toBeNull())
  expect(screen.getByText('b.pdf')).toBeInTheDocument()
})

test('a consolidated report for a meeting is named after that meeting’s date', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue({ ...list, can_send_consolidated: true }) // the COO
  const draft = report({ meeting_id: 'm1', body: 'Cash rose.', recipients: ['cfo'] })
  vi.spyOn(api, 'assistantReport').mockResolvedValue(draft)
  vi.spyOn(api, 'saveAssistantReport').mockResolvedValue(draft)
  render(<ReportWriter openId={5} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Review and send' }))
  fireEvent.click(await screen.findByRole('radio', { name: 'Consolidated report' }))
  expect(screen.getByLabelText(/Date of the report/)).toHaveValue('2027-02-17')
  expect(screen.getByText(/sent as “Consolidated Report 17 Feb 2027”/)).toBeInTheDocument()
})

test('from the invitation popup, a new report opens for that meeting', async () => {
  Element.prototype.scrollTo = vi.fn() // not in jsdom
  vi.spyOn(api, 'assistantReports').mockResolvedValue(list)
  const start = vi.spyOn(api, 'newAssistantReport').mockResolvedValue(report({ meeting_id: 'm1' }))
  vi.spyOn(api, 'assistantReport').mockResolvedValue(report({ meeting_id: 'm1' }))
  render(
    <MemoryRouter initialEntries={['/chat?new=report&meeting=m1']}>
      <AskAssistantPage />
    </MemoryRouter>,
  )
  expect(await screen.findByText(/This report is for the 1st Board Meeting/)).toBeInTheDocument()
  expect(screen.getByLabelText('Report title')).toHaveValue('Report for the 1st Board Meeting')
  fireEvent.click(screen.getByRole('button', { name: 'Start report' }))
  await waitFor(() => expect(start).toHaveBeenCalledWith('Report for the 1st Board Meeting', 'm1'))
})

test('sent reports on the list (mine and to me) can be added to supporting files', async () => {
  const sent = report({
    id: 9,
    title: 'Report for the test1',
    status: 'read',
    author: 'cio',
    author_name: 'Chiranjiv Zutshi (CIO)',
    meeting_id: 'm1',
    meeting_title: 'test1',
  })
  const mineSent = report({ id: 7, title: 'My Q4 report', status: 'submitted' })
  const draft = report({ id: 8, title: 'My draft' })
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    ...list,
    mine: [mineSent, draft],
    to_me: [sent],
  })
  const collect = vi.spyOn(api, 'collectForReport').mockResolvedValue({
    created: false,
    report: { id: 41, title: 'My test1 report' } as never,
  })
  render(<ReportWriter />)
  fireEvent.click(
    await screen.findByRole('button', { name: 'Add Report for the test1 to supporting files' }),
  )
  // Mine too once sent; a draft has nothing to add. (The list starts closed: open it.)
  fireEvent.click(screen.getByText('Your reports'))
  expect(screen.getByRole('button', { name: 'Add My Q4 report to supporting files' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Add My draft to supporting files' })).toBeNull()
  expect(collect).toHaveBeenCalledWith('m1', { report_id: 9 })
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Added to your draft report “My test1 report”',
  )
})

test('one Sent to you list, newest first: meeting-page reports beside Generate report ones', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    ...list,
    to_me: [
      {
        ...report({ id: 9, title: 'Older from Generate report', status: 'submitted' }),
        author_name: 'Paul Mattox',
        submitted: 'January 2, 2027 at 9:00 AM',
        sent_at: '2027-01-02T09:00:00+00:00',
      },
    ],
    from_meeting_page: [
      {
        meeting_id: 'm1',
        meeting_title: '1st Board Meeting',
        kind: 'report',
        sender: 'cfo',
        sender_name: 'Ali Jamshidi',
        file_id: 7,
        sent: 'January 6, 2027',
        read: false,
        sent_at: '2027-01-06T10:00:00+00:00',
      },
    ],
  })
  render(
    <MemoryRouter>
      <ReportWriter />
    </MemoryRouter>,
  )
  const card = await screen.findByRole('region', { name: 'Sent to you' })
  expect(screen.queryByRole('region', { name: 'Sent to you from a meeting page' })).toBeNull()
  expect(card).toHaveTextContent(
    'From Ali Jamshidi · for the 1st Board Meeting · sent January 6, 2027',
  )
  const text = card.textContent ?? ''
  expect(text.indexOf('Ali Jamshidi')).toBeLessThan(text.indexOf('Older from Generate report'))
  expect(card).toHaveTextContent('Open ▼') // it folds, and starts closed
  expect(
    screen.getByRole('button', { name: 'Open the report from Ali Jamshidi' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Open the 1st Board Meeting' })).toBeNull()
  expect(card).toHaveTextContent('Sent — not yet read') // like the reports written here
  expect(
    screen.getByRole('button', { name: 'Add the report from Ali Jamshidi to supporting files' }),
  ).toBeInTheDocument()
})

test('anyone but the COO sends a general report, with no choice to make', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue(list) // can_send_consolidated missing: no
  const draft = report({ meeting_id: 'm1', body: 'Cash rose.', recipients: ['cfo'] })
  vi.spyOn(api, 'assistantReport').mockResolvedValue(draft)
  vi.spyOn(api, 'saveAssistantReport').mockResolvedValue(draft)
  const submit = vi
    .spyOn(api, 'submitAssistantReport')
    .mockResolvedValue({ ...draft, status: 'submitted' })
  render(<ReportWriter openId={5} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Review and send' }))
  fireEvent.click(await screen.findByRole('checkbox', { name: /I have read this report/ }))
  expect(screen.queryByRole('radio', { name: 'Consolidated report' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Send report' }))
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith(5, expect.anything(), 'general', undefined),
  )
})

// The COO reads the executives' reports here, then accepts them on the meeting page (22 Dec 2026).
const fromPaul = report({
  id: 9,
  title: 'Q1 Finance Report',
  status: 'submitted',
  status_label: 'Sent — not yet read',
  author: 'cgo',
  author_name: 'Paul Mattox',
  meeting_id: 'm1',
  meeting_title: '1st Board Meeting',
  can_edit: false,
  kind: 'general',
})
const toMeeting = () =>
  screen.queryByRole('link', {
    name: 'Accept the reports on the meeting page: 1st Board Meeting →',
  })

test('the COO is shown the next step: the meeting page, with the reports open', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    ...list,
    to_me: [fromPaul],
    can_send_consolidated: true,
  })
  render(<ReportWriter />)
  await screen.findByText('Next step: accept the reports')
  expect(toMeeting()).toHaveAttribute('href', expect.stringMatching(/real-meetings\/m1#report$/))
})

test('the next step also shows in a report the COO opened from the notification', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    ...list,
    to_me: [fromPaul],
    can_send_consolidated: true,
  })
  vi.spyOn(api, 'assistantReport').mockResolvedValue(fromPaul)
  vi.spyOn(api, 'readAssistantReport').mockResolvedValue({ ...fromPaul, status: 'read' })
  render(<ReportWriter openId={9} />)
  await waitFor(() => expect(toMeeting()).toBeInTheDocument())
})

test('no next step for anyone but the COO', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue({ ...list, to_me: [fromPaul] })
  render(<ReportWriter />)
  await screen.findByText('Start a new report')
  expect(screen.queryByText('Next step: accept the reports')).toBeNull()
  expect(toMeeting()).toBeNull()
})

test('a report sent without a meeting leads the COO to the next upcoming meeting', async () => {
  const noMeeting = { ...fromPaul, meeting_id: null, meeting_title: null }
  vi.spyOn(api, 'assistantReports').mockResolvedValue({
    ...list,
    meetings: [
      { id: 'm2', title: 'Later Meeting', date: '2099-09-01' },
      { id: 'm1', title: '1st Board Meeting', date: '2099-03-01' },
    ],
    to_me: [noMeeting],
    can_send_consolidated: true,
  })
  vi.spyOn(api, 'assistantReport').mockResolvedValue(noMeeting)
  vi.spyOn(api, 'readAssistantReport').mockResolvedValue({ ...noMeeting, status: 'read' })
  render(<ReportWriter openId={9} />)
  await waitFor(() =>
    expect(toMeeting()).toHaveAttribute('href', expect.stringMatching(/real-meetings\/m1#report$/)),
  )
})

test('opened again from "Write it with the assistant", the draft for that meeting reopens', async () => {
  const draft = report({ id: 9, title: 'Report for the 1st Board Meeting', meeting_id: 'm1' })
  vi.spyOn(api, 'assistantReports').mockResolvedValue({ ...list, mine: [draft] })
  const open = vi.spyOn(api, 'assistantReport').mockResolvedValue(draft)
  const start = vi.spyOn(api, 'newAssistantReport')
  render(<ReportWriter meetingId="m1" />)
  await waitFor(() => expect(open).toHaveBeenCalledWith(9))
  expect(screen.queryByRole('button', { name: 'Start report' })).toBeNull()
  expect(start).not.toHaveBeenCalled()
  expect(window.location.search).toBe('?report=9')
})

test('a new report for a meeting replaces the ?new= link with the draft', async () => {
  vi.spyOn(api, 'assistantReports').mockResolvedValue(list)
  vi.spyOn(api, 'newAssistantReport').mockResolvedValue(report({ id: 11, meeting_id: 'm1' }))
  vi.spyOn(api, 'assistantReport').mockResolvedValue(report({ id: 11, meeting_id: 'm1' }))
  render(<ReportWriter meetingId="m1" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Start report' }))
  await waitFor(() => expect(window.location.search).toBe('?report=11'))
})
