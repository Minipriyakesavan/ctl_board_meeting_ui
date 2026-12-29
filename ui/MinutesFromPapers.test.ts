import { expect, test } from 'vitest'
import { findAgendaFile, findMinutesFile, parseAgenda, parseMinutes } from './MinutesFromPapers'

const TEXT = [
  '**MINUTES OF THE August 12, 2026 MEETING**',
  '',
  '**Place: In-person at New Albany, OH office**',
  '',
  '**I.     Agenda Item #1 – \tApproval of Agenda**',
  '',
  'The Board reviewed the agenda.',
  '',
  'Bob Grote motioned to accept the agenda, and Divya Gautam seconded.',
  '**II.\tAgenda Item #2 – Approval of Minutes of the Last Board Meeting**',
  'Divya Gautam motioned to accept the minutes.',
  '**Due to time constraints, the following items were not discussed**',
  'Agenda Item #5 – Approval of New Code of Regulations',
].join('\n')

test('splits minutes into a summary and one card per agenda item', () => {
  const m = parseMinutes(TEXT)
  expect(m.summary).toEqual([
    'MINUTES OF THE August 12, 2026 MEETING',
    'Place: In-person at New Albany, OH office',
  ])
  expect(m.cards.map((c) => [c.number, c.title])).toEqual([
    ['1', 'Approval of Agenda'],
    ['2', 'Approval of Minutes of the Last Board Meeting'],
    [null, 'Due to time constraints, the following items were not discussed'],
  ])
  expect(m.cards[0].lines).toHaveLength(2)
  // a plain (not bold) "Agenda Item #5" line is content, not a new card
  expect(m.cards[2].lines).toEqual(['Agenda Item #5 – Approval of New Code of Regulations'])
})

test('one card for a combined "#3 & 4" item', () => {
  const m = parseMinutes('**Agenda Item #3 & 4 – Resolution for signing authority**')
  expect(m.cards[0]).toMatchObject({ number: '3 & 4', title: 'Resolution for signing authority' })
})

test('prefers the Word minutes file over the PDF and ignores other papers', () => {
  const docs = [
    { name: 'Agenda for Meeting.docx' },
    { name: 'MINUTES Aug 2026 FINAL.pdf' },
    { name: 'MINUTES Aug 2026 FINAL.docx' },
  ]
  expect(findMinutesFile(docs)?.name).toBe('MINUTES Aug 2026 FINAL.docx')
  expect(findMinutesFile([{ name: 'Board report.pdf' }])).toBeUndefined()
})

test('agenda paper: title, numbered items, breaks and end unnumbered', () => {
  const a = parseAgenda(
    [
      'Agenda for November 18, 2026 starting at 1 PM',
      '',
      'Approval of the Agenda – 5 minutes',
      'Status of the Company – Hassan Zahran – 15 Minutes',
      '------Break (2:45 – 2:55)',
      'New Logo discussion – 15 Mins.',
      'Meeting to end by 5 PM.',
    ].join('\n'),
  )
  expect(a.title).toBe('Agenda for November 18, 2026 starting at 1 PM')
  expect(a.items.map((i) => i.number)).toEqual([1, 2, null, 3, null])
  expect(a.items[2].text).toBe('Break (2:45 – 2:55)')
})

test('agenda file: skips emails, prefers Word', () => {
  const docs = [{ name: 'RE Draft Agenda.msg' }, { name: 'Agenda for Feb.pdf' }, { name: 'Agenda for Feb.docx' }]
  expect(findAgendaFile(docs)?.name).toBe('Agenda for Feb.docx')
})
