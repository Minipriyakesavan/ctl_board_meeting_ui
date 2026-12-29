import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { type AgendaPaper, api, type ProposedGroup, type ScheduledAgenda as Agenda } from '../api'
import { ScheduledAgenda } from './ScheduledAgenda'

const items = [
  {
    id: 1,
    title: 'Approval of the Agenda',
    presenter: 'C.K. Satyapriya',
    minutes: 5,
    type: 'decision',
    start_time: '1:00 PM',
    end_time: '1:05 PM',
  },
  {
    id: 2,
    title: 'Status of the Company',
    presenter: 'Hassan Zahran',
    minutes: 15,
    type: 'report',
    start_time: '1:05 PM',
    end_time: '1:20 PM',
  },
]
const editor: Agenda = {
  can_edit: true,
  items,
  published_version: null,
  versions: [],
  has_unpublished_changes: true,
  publish: {
    publish_by: 'January 15, 2026',
    late: false,
    text: 'Publish by January 15, 2026 so the board has two weeks to prepare.',
  },
  lead_days: 14,
  meeting_length: 180,
}

beforeEach(() => {
  vi.spyOn(api, 'reportPack').mockRejectedValue(new Error('Not found'))
  vi.spyOn(api, 'proposedAgenda').mockResolvedValue([])
  vi.spyOn(api, 'documents').mockResolvedValue([])
})
afterEach(() => vi.restoreAllMocks())

test('before the first publish, board members see when it is due', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockRejectedValue(new Error('Not found'))
  render(
    <ScheduledAgenda
      onOpen={() => {}}
      meetingId="m"
      publishBy="January 15, 2026"
      onChange={() => {}}
    />,
  )
  expect(await screen.findByText(/has not been published yet/)).toBeInTheDocument()
  expect(screen.getByText('January 15, 2026')).toBeInTheDocument()
})

test('board members read the published version', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue({
    can_edit: false,
    items,
    published_version: 1,
    versions: [
      { version: 1, published_at: '2026-01-06T10:00:00+00:00', published_by: 'C.K. Satyapriya' },
    ],
  })
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText('1. Approval of the Agenda')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Publish/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Move up/ })).not.toBeInTheDocument()
})

test('chair sees the publish-by line, total time and move buttons', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  const move = vi.spyOn(api, 'moveScheduledItem').mockResolvedValue({ ok: true })
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText(/Publish by January 15, 2026/)).toBeInTheDocument()
  expect(screen.getByText(/Total time: 20min of 3h/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Move "Approval of the Agenda" up' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Move "Approval of the Agenda" down' }))
  await waitFor(() => expect(move).toHaveBeenCalledWith('m', 0, 1))
})

test('publishing needs the confirmation box', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  const publish = vi.spyOn(api, 'publishScheduledAgenda').mockResolvedValue({ version: 1 })
  const onChange = vi.fn()
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={onChange} />)
  const button = await screen.findByRole('button', { name: 'Publish agenda' })
  expect(button).toBeDisabled()
  fireEvent.click(screen.getByText('I confirm this agenda is ready to send to the board.'))
  fireEvent.click(button)
  await waitFor(() => expect(publish).toHaveBeenCalledWith('m'))
  await waitFor(() => expect(onChange).toHaveBeenCalled())
})

test('after publishing, changes are offered as the next version', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue({
    ...editor,
    published_version: 1,
    versions: [
      { version: 1, published_at: '2026-01-06T10:00:00+00:00', published_by: 'C.K. Satyapriya' },
    ],
  })
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  expect(await screen.findByRole('button', { name: 'Publish version 2' })).toBeDisabled()
  expect(screen.getByText(/The board still sees version 1/)).toBeInTheDocument()
})

test('once the minutes are approved, editors see the agenda locked', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue({
    ...editor,
    published_version: 1,
    locked: true,
  })
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText(/locked as part of the record/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Move up/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Publish/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add an agenda item/ })).not.toBeInTheDocument()
})

test('a late agenda is shown as an alert', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue({
    ...editor,
    publish: {
      publish_by: 'January 15, 2026',
      late: true,
      text: 'The agenda is 2 days late. Publish it as soon as it is ready.',
    },
  })
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  expect(await screen.findByRole('alert')).toHaveTextContent('2 days late')
})

test('the chair attaches a report from the pack', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'reportPack').mockResolvedValue({
    sent_by: 'Hassan Zahran',
    sent_at: '2026-01-07T10:00:00+00:00',
    note: null,
    cover: { id: 42, name: 'Consolidated.pptx' },
    cover_file: null,
    reports: [],
    not_included: ['CFO'],
    documents: [{ id: 42, name: 'Consolidated.pptx' }],
    files: [],
  })
  const attach = vi.spyOn(api, 'attachPaper').mockResolvedValue(items[1])
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText(/Sent by Hassan Zahran/)).toHaveTextContent('Not included: CFO.')
  fireEvent.change(screen.getByLabelText('Agenda item to attach Consolidated.pptx to'), {
    target: { value: '2' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Attach' }))
  await waitFor(() => expect(attach).toHaveBeenCalledWith('m', 2, { document_id: 42 }))
})

test('before the pack is sent the chair sees "Not yet received"', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText(/Not yet received/)).toBeInTheDocument()
})

test('a consolidated report sent from Ask the assistant shows with the reports from the executives', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'documents').mockResolvedValue([
    {
      group: '1st Board Meeting January 8 2027',
      year: 2027,
      meeting_id: 'm',
      docs: [
        {
          id: 'f-7',
          file_id: 7,
          name: 'Agenda.docx',
          type: 'DOCX',
          source: 'Upload',
          status: 'ready',
          note: '',
        },
        {
          id: 'r-30',
          report_id: 30,
          kind: 'consolidated',
          name: 'Consolidated Report 8 Jan 2027',
          type: 'DOCX',
          source: 'Report',
          status: 'ready',
          note: 'Consolidated report sent by Chiranjiv Zutshi (CIO) on December 9, 2026 at 2:10 AM',
        },
        {
          id: 'r-33',
          report_id: 33,
          kind: 'general',
          name: 'General update',
          type: 'DOCX',
          source: 'Report',
          status: 'ready',
          note: 'Report sent by Ali Jamshidi (CFO)',
        },
      ],
    },
    {
      group: 'Other',
      year: 2027,
      meeting_id: 'x',
      docs: [
        {
          id: 'r-31',
          report_id: 31,
          name: 'Other meeting',
          type: 'DOCX',
          source: 'Report',
          status: 'ready',
          note: '',
        },
      ],
    },
  ])
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  expect(
    await screen.findByText(
      /Consolidated Report 8 Jan 2027 — Consolidated report sent by Chiranjiv Zutshi \(CIO\) on December 9, 2026/,
    ),
  ).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute(
    'href',
    expect.stringMatching(/chat\?report=30$/),
  )
  expect(screen.queryByText(/Not yet received/)).not.toBeInTheDocument()
  expect(screen.queryByText(/Other meeting|Agenda\.docx|General update/)).not.toBeInTheDocument()
})

test('published papers open in the viewer', async () => {
  const onOpen = vi.fn()
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue({
    can_edit: false,
    items: [{ ...items[1], papers: [{ document_id: 42, name: 'Consolidated.pptx' }] }],
    published_version: 1,
    versions: [
      { version: 1, published_at: '2026-01-06T10:00:00+00:00', published_by: 'C.K. Satyapriya' },
    ],
  })
  render(<ScheduledAgenda onOpen={onOpen} meetingId="m" onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Open' }))
  expect(onOpen).toHaveBeenCalledWith('42')
})

const sug = { presenter: 'C.K. Satyapriya', minutes: 10, type: 'decision' }
const reportSug = (id: string, title: string, paper: AgendaPaper) => ({
  id,
  title,
  presenter: 'Joe Warino',
  minutes: 15,
  type: 'report',
  why: 'The executives’ report.',
  paper,
})
const thisReport = reportSug('c-pack', 'Consolidated executive report', {
  file_id: 4,
  name: 'CTL Consolidated Feb 2027.pdf',
})
const held = (key: string, label: string, month: string, title: string) => ({
  key,
  label,
  month,
  source: 'Board report.pptx',
  ai: false,
  items: [
    {
      title,
      presenter: 'C.K. Satyapriya',
      minutes: 5,
      type: 'decision',
      start_time: '1:00 PM',
      end_time: '1:05 PM',
    },
  ],
})
const minutesSource = {
  kind: 'minutes' as const,
  name: 'MINUTES February 2027 CTL BOARD MEETING DRAFT.docx',
  document_id: 31,
  meeting_id: 'm',
}
const previousReport = {
  kind: 'previous_report' as const,
  name: 'CTL Consolidated Nov 2026.pptx',
  document_id: 77,
}
const reportSource = {
  kind: 'report' as const,
  name: 'CTL Consolidated Feb 2027.pdf',
  file_id: 4,
}
const proposals: ProposedGroup = {
  label: 'This meeting',
  month: 'February 2027',
  source: 'CTL Consolidated Feb 2027.pdf',
  ai: true,
  sources: [reportSource, minutesSource, previousReport],
  missing: [],
  items: [
    {
      title: 'Water design acquisition',
      presenter: 'Ali Jamshidi (CFO)',
      minutes: 15,
      type: 'decision',
      why: 'The board decides whether to buy the firm.',
      from: 'report',
    },
    { ...items[1], why: 'Already planned.', from: 'minutes' },
  ],
}
const settled = (text: string) =>
  waitFor(() => expect(screen.getByText(text)).toBeInTheDocument(), { timeout: 3000 })

test('suggestions: this meeting and the one before it; older meetings added below when asked', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  const get = vi.spyOn(api, 'scheduledSuggestions').mockImplementation(async (_id, older) =>
    older
      ? [
          {
            ...sug,
            id: 'o-x-1',
            title: 'Office lease renewal',
            why: 'On the November 19, 2025 agenda.',
          },
        ]
      : [{ ...sug, id: 's-9', title: 'CEO Report', why: 'On the November 18, 2026 agenda.' }],
  )
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest agenda item' }))
  expect(await screen.findByText('CEO Report')).toBeInTheDocument()
  expect(screen.queryByText('Office lease renewal')).not.toBeInTheDocument()
  expect(get).toHaveBeenCalledWith('m', false)
  expect(get).not.toHaveBeenCalledWith('m', true)

  fireEvent.click(screen.getByRole('button', { name: 'Show older meetings' }))
  expect(await screen.findByText('Office lease renewal')).toBeInTheDocument()
  expect(screen.getByText('CEO Report')).toBeInTheDocument() // added below, not instead
  expect(get).toHaveBeenCalledWith('m', true)

  fireEvent.click(screen.getByRole('button', { name: 'Hide older meetings' }))
  expect(screen.queryByText('Office lease renewal')).not.toBeInTheDocument()
  expect(screen.getByText('CEO Report')).toBeInTheDocument()
})

test('the assistant shows the sources it used, each with Open, and items to add', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'scheduledSuggestions').mockResolvedValue([thisReport])
  vi.spyOn(api, 'proposedAgenda').mockResolvedValue([proposals])
  const addItem = vi.spyOn(api, 'addScheduledItem').mockResolvedValue({ ...items[0], id: 3 })
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const onOpen = vi.fn()
  render(<ScheduledAgenda onOpen={onOpen} meetingId="m" onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest agenda item' }))

  expect(await screen.findByText('Water design acquisition')).toBeInTheDocument()
  expect(screen.getByText('Sources used')).toBeInTheDocument()
  expect(screen.getByText('Previous meeting’s minutes:')).toBeInTheDocument()
  expect(screen.getByText('This meeting’s consolidated report:')).toBeInTheDocument()
  // The previous meeting's consolidated report: listed to open, apart from what was read.
  expect(screen.getByText('Previous meeting’s consolidated report:')).toBeInTheDocument()
  expect(screen.getByText(/did not use it for the suggestions/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: `Open ${previousReport.name}` }))
  expect(onOpen).toHaveBeenCalledWith('77')
  expect(screen.getByText('(Consolidated report)')).toBeInTheDocument() // beside the title
  expect(screen.getByText('(MOM)')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: `Open ${minutesSource.name}` }))
  expect(onOpen).toHaveBeenCalledWith('31') // the minutes file opens in the viewer
  const opened = vi.fn()
  window.addEventListener('ctl-open-file', (e) => opened((e as CustomEvent<number>).detail))
  fireEvent.click(screen.getAllByRole('button', { name: 'Open CTL Consolidated Feb 2027.pdf' })[0])
  expect(opened).toHaveBeenCalledWith(4) // opens in the preview window, not a bare tab
  expect(open).not.toHaveBeenCalled()

  fireEvent.click(
    screen.getByRole('button', { name: 'Add “Water design acquisition” to the agenda' }),
  )
  await waitFor(() =>
    expect(addItem).toHaveBeenCalledWith('m', {
      title: 'Water design acquisition',
      presenter: 'Ali Jamshidi (CFO)',
      minutes: 15,
      item_type: 'decision',
    }),
  )
  // Already on the agenda: marked, no Add.
  expect(screen.getAllByText('On the agenda').length).toBeGreaterThan(0)
  expect(
    screen.queryByRole('button', { name: 'Add “Status of the Company” to the agenda' }),
  ).not.toBeInTheDocument()
})

test('a scheduled meeting’s minutes open on that meeting’s Minutes tab', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'scheduledSuggestions').mockResolvedValue([])
  const notesMinutes = {
    kind: 'minutes' as const,
    name: 'Minutes of the March 3, 2027 meeting (draft, not yet approved)',
    meeting_id: 'board-meeting-mar-03-2027',
  }
  vi.spyOn(api, 'proposedAgenda').mockResolvedValue([{ ...proposals, sources: [notesMinutes] }])
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest agenda item' }))
  fireEvent.click(await screen.findByRole('button', { name: `Open ${notesMinutes.name}` }))
  expect(open).toHaveBeenCalledWith(
    expect.stringContaining('real-meetings/board-meeting-mar-03-2027?tab=minutes'),
    '_blank',
    'noopener',
  )
})

test('a missing source is named; with no sources, manual entry is offered', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'scheduledSuggestions').mockResolvedValue([])
  const alone =
    'The consolidated report has not been sent for this meeting yet, so these suggestions are based on the minutes alone.'
  const proposed = vi
    .spyOn(api, 'proposedAgenda')
    .mockResolvedValueOnce([{ ...proposals, sources: [minutesSource], missing: [alone] }])
    .mockResolvedValue([
      {
        ...proposals,
        sources: [],
        items: [],
        missing: [
          'Missing: the minutes of the November 18, 2026 meeting (there is no minutes file in its papers).',
          'The consolidated report has not been sent for this meeting yet.',
        ],
      },
    ])
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest agenda item' }))
  expect(await screen.findByText(alone)).toBeInTheDocument()
  expect(screen.getByText('Water design acquisition')).toBeInTheDocument()

  // Closed and opened again: this time nothing to read.
  fireEvent.click(screen.getByRole('button', { name: 'Hide suggestions' }))
  fireEvent.click(screen.getByRole('button', { name: 'Suggest agenda item' }))
  expect(
    await screen.findByText(/Missing: the minutes of the November 18, 2026 meeting/),
  ).toBeInTheDocument()
  expect(screen.getByText('None — nothing to read yet.')).toBeInTheDocument()
  expect(screen.getByText(/nothing for the assistant to suggest from yet/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '+ Add an agenda item' })).toBeInTheDocument()
  expect(proposed).toHaveBeenCalledTimes(2)
})

test('an open suggestions list refreshes after the agenda changes', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'deleteScheduledItem').mockResolvedValue({ ok: true })
  const get = vi
    .spyOn(api, 'scheduledSuggestions')
    .mockResolvedValueOnce([])
    .mockResolvedValue([thisReport])
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest agenda item' }))
  await waitFor(() => expect(get).toHaveBeenCalledTimes(1))
  expect(screen.queryByText('Consolidated executive report')).not.toBeInTheDocument()
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0])
  fireEvent.click(screen.getByRole('button', { name: 'Yes, remove it' }))
  expect(await screen.findByText('Consolidated executive report')).toBeInTheDocument()
  expect(get).toHaveBeenCalledTimes(2)
})

test('the consolidated report stays listed once it is on the agenda, without Add', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'scheduledSuggestions').mockResolvedValue([{ ...thisReport, on_agenda: true }])
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest agenda item' }))
  expect(await screen.findByText('Consolidated executive report')).toBeInTheDocument()
  expect(screen.getByText('On the agenda')).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Add “Consolidated executive report” to the agenda' }),
  ).not.toBeInTheDocument()
})

test('the assistant can be tried again after a slow read', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'scheduledSuggestions').mockResolvedValue([thisReport])
  vi.spyOn(api, 'proposedAgenda')
    .mockRejectedValueOnce(new Error('Gateway timeout'))
    .mockResolvedValue([{ ...proposals, items: [] }])
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest agenda item' }))
  expect(await screen.findByText(/still reading the minutes and report/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText(/could not pick out agenda items/)).toBeInTheDocument()
})

test('older reports show their recorded agendas as cards, one each, each removable', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'scheduledSuggestions').mockImplementation(async (_id, older) =>
    older
      ? [
          reportSug('o-nov', 'Consolidated report from the November 19, 2025 meeting', {
            document_id: 11,
            name: 'Nov.pptx',
          }),
          reportSug('o-jul', 'Consolidated report from the July 30, 2025 meeting', {
            document_id: 7,
            name: 'Jul.pdf',
          }),
        ]
      : [thisReport],
  )
  const proposed = vi
    .spyOn(api, 'proposedAgenda')
    .mockImplementation(async (_id, older) =>
      older
        ? [
            held('nov', 'November 19, 2025 meeting', 'November 2025', 'Approval of Agenda'),
            held('jul', 'July 30, 2025 meeting', 'July 2025', 'Office lease renewal'),
          ]
        : [proposals],
    )
  const onOpen = vi.fn()
  render(<ScheduledAgenda onOpen={onOpen} meetingId="m" onChange={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest agenda item' }))
  await screen.findByText('Water design acquisition')
  expect(proposed).not.toHaveBeenCalledWith('m', true) // older agendas only when a report is chosen
  expect(document.getElementById('from-the-reports')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Show older meetings' }))
  fireEvent.click(
    await screen.findByRole('button', {
      name: 'Show suggested items from Consolidated report from the November 19, 2025 meeting',
    }),
  )
  await settled('November 19, 2025 meeting')
  expect(
    screen.getByText('Suggested items for the agenda from the consolidated report — November 2025'),
  ).toBeInTheDocument()
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Show suggested items from Consolidated report from the July 30, 2025 meeting',
    }),
  )
  await settled('Office lease renewal')
  expect(screen.getByText('Approval of Agenda')).toBeInTheDocument()
  expect(screen.getAllByText('Selected — shown below')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'Open Jul.pdf' }))
  expect(onOpen).toHaveBeenCalledWith('7')

  fireEvent.click(
    screen.getByRole('button', {
      name: 'Remove the suggested items from November 19, 2025 meeting',
    }),
  )
  expect(screen.queryByText('Approval of Agenda')).not.toBeInTheDocument()
  expect(screen.getByText('Office lease renewal')).toBeInTheDocument()
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Remove Consolidated report from the July 30, 2025 meeting from below',
    }),
  )
  expect(document.getElementById('from-the-reports')).toBeNull()
  expect(screen.getByText('Water design acquisition')).toBeInTheDocument() // this meeting's stay
})

test('Upload agenda sits at the bottom, under the supporting documents', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  const supporting = await screen.findByText('Supporting documents')
  const lastItem = screen.getByText('2. Status of the Company')
  const upload = screen.getByText('Upload the agenda')
  const publish = screen.getByText('Publish the agenda')
  const follows = (a: Element, b: Element) =>
    !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  expect(follows(lastItem, supporting)).toBe(true)
  expect(follows(supporting, upload)).toBe(true)
  expect(follows(upload, publish)).toBe(true)
})

const follows = (a: Element, b: Element) =>
  !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

test('the items sit under an "Agenda items" heading; the buttons and the status come after them', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  const heading = await screen.findByText('Agenda items (2)')
  const lastItem = screen.getByText('2. Status of the Company')
  const add = screen.getByRole('button', { name: '+ Add an agenda item' })
  const suggest = screen.getByRole('button', { name: 'Suggest agenda item' })
  const lead = screen.getByText('Days before the meeting the board gets the agenda')
  const spare = screen.getByText(/to spare/)
  expect(follows(heading, lastItem)).toBe(true)
  expect(follows(lastItem, suggest)).toBe(true)
  expect(follows(lastItem, add)).toBe(true)
  expect(follows(add, lead)).toBe(true)
  expect(follows(add, spare)).toBe(true)
})

test('a new item’s form and the suggestions open above the list; the buttons stay below', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'scheduledSuggestions').mockResolvedValue([])
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  const heading = await screen.findByText('Agenda items (2)')
  fireEvent.click(screen.getByRole('button', { name: '+ Add an agenda item' }))
  expect(follows(screen.getByLabelText('Title'), heading)).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Suggest agenda item' }))
  const panel = await screen.findByText('Suggested items')
  expect(follows(panel, heading)).toBe(true)
  expect(follows(heading, screen.getByRole('button', { name: 'Hide suggestions' }))).toBe(true)
})

test('once published, supporting documents and agenda upload hide until the chair makes changes', async () => {
  const published = {
    ...editor,
    published_version: 1,
    has_unpublished_changes: false,
    versions: [
      { version: 1, published_at: '2026-01-06T10:00:00+00:00', published_by: 'C.K. Satyapriya' },
    ],
  }
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(published)
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  await screen.findByText('Agenda items (2)')
  expect(screen.queryByText('Supporting documents')).toBeNull()
  expect(screen.queryByText('Upload the agenda')).toBeNull()
  fireEvent.click(
    screen.getByRole('button', { name: 'Add supporting documents or an agenda file' }),
  )
  expect(screen.getByText('Supporting documents')).toBeInTheDocument()
  expect(screen.getByText('Upload the agenda')).toBeInTheDocument()
  // Publish is grey and can't be pressed until something changes (17 Dec 2026).
  expect(screen.getByRole('button', { name: 'Published' })).toBeDisabled()
})

test('the presenter list offers everyone in the app and "Everyone"', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'users').mockResolvedValue([
    { id: 'ceo', name: 'Hassan Zahran', active: true },
    { id: 'old', name: 'Old Member', active: false },
  ] as never)
  const { container } = render(
    <ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />,
  )
  fireEvent.click(await screen.findByRole('button', { name: '+ Add an agenda item' }))
  const presenter = screen.getByLabelText('Presenter')
  expect(presenter).toHaveAttribute('list', 'agenda-presenters')
  await waitFor(() =>
    expect(
      [...container.querySelectorAll('#agenda-presenters option')].map((o) =>
        o.getAttribute('value'),
      ),
    ).toEqual(['Everyone', 'Hassan Zahran']),
  )
  // Typing narrows it to names whose first or last name starts with the letters: "z" is
  // Hassan Zahran, but "a" (inside both names) is nobody.
  const names = () =>
    [...container.querySelectorAll('#agenda-presenters option')].map((o) => o.getAttribute('value'))
  fireEvent.change(presenter, { target: { value: 'z' } })
  expect(names()).toEqual(['Hassan Zahran'])
  fireEvent.change(presenter, { target: { value: 'a' } })
  expect(names()).toEqual([])
  fireEvent.change(presenter, { target: { value: 'ev' } })
  expect(names()).toEqual(['Everyone'])
})

test('unpublished changes show supporting documents and agenda upload again', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue({ ...editor, published_version: 1 })
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  expect(await screen.findByText('Supporting documents')).toBeInTheDocument()
  expect(screen.getByText('Upload the agenda')).toBeInTheDocument()
})

test('the assistant’s suggestions carry the assistant icon', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor)
  vi.spyOn(api, 'scheduledSuggestions').mockResolvedValue([])
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  const button = await screen.findByRole('button', { name: 'Suggest agenda item' })
  expect(button.querySelector('[data-icon="assistant"]')).not.toBeNull()
  fireEvent.click(button)
  const box = (await screen.findByText('Suggested items')).closest(
    'section, div[id]',
  ) as HTMLElement
  expect(
    screen.getByText('Suggested items').parentElement!.querySelector('[data-icon="robot"]'),
  ).not.toBeNull()
  expect(box.querySelectorAll('[data-icon]')).toHaveLength(1) // heading only
})

test('the publish card is open only while there is something to publish', async () => {
  const card = () => screen.getByText(/^Publish the (agenda|changes)$/).closest('details')!
  const published = {
    ...editor,
    published_version: 1,
    has_unpublished_changes: false,
    versions: [
      { version: 1, published_at: '2026-01-06T10:00:00+00:00', published_by: 'C.K. Satyapriya' },
    ],
  }
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(published)
  const { unmount } = render(
    <ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />,
  )
  await screen.findByText('Publish the changes')
  expect(card()).not.toHaveAttribute('open') // nothing to publish
  unmount()
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue({
    ...published,
    has_unpublished_changes: true,
  })
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  await screen.findByText('Publish the changes')
  await waitFor(() => expect(card()).toHaveAttribute('open')) // an item added: publish here
})

test('a new agenda with items opens the publish card', async () => {
  vi.spyOn(api, 'scheduledAgenda').mockResolvedValue(editor) // items, never published
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  await screen.findByText('Publish the agenda')
  expect(screen.getByRole('button', { name: 'Publish agenda' })).toBeVisible()
})

test('"Add" on a suggestion opens the agenda items, so the new item shows', async () => {
  const added = { ...items[0], id: 3, title: 'Consolidated executive report' }
  vi.spyOn(api, 'scheduledAgenda')
    .mockResolvedValueOnce(editor)
    .mockResolvedValue({ ...editor, items: [...items, added] })
  vi.spyOn(api, 'scheduledSuggestions').mockResolvedValue([thisReport])
  vi.spyOn(api, 'acceptScheduledSuggestion').mockResolvedValue({ ok: true } as never)
  render(<ScheduledAgenda onOpen={() => {}} meetingId="m" onChange={() => {}} />)
  const card = () => screen.getByText(/^Agenda items \(\d\)$/).closest('details')!
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest agenda item' }))
  expect(card()).not.toHaveAttribute('open')
  fireEvent.click(
    await screen.findByRole('button', {
      name: 'Add “Consolidated executive report” to the agenda',
    }),
  )
  await screen.findByText('Agenda items (3)')
  expect(card()).toHaveAttribute('open')
})
