import { render, screen } from '@testing-library/react'
import { renderAnswer, renderMarkdown, renderReport, renderSheet } from './markdown'

test('renders **bold** as a real <strong>, not literal asterisks', () => {
  render(<div>{renderMarkdown('This is **important** text.')}</div>)
  const strong = screen.getByText('important')
  expect(strong.tagName).toBe('STRONG')
  expect(screen.queryByText(/\*\*/)).not.toBeInTheDocument()
})

test('renders a "## Heading" line as a heading, not literal hashes', () => {
  render(<div>{renderMarkdown('## Legal Dispute\n\nSome text below it.')}</div>)
  expect(screen.getByText('Legal Dispute')).toBeInTheDocument()
  expect(screen.queryByText(/#/)).not.toBeInTheDocument()
})

test('renders a bullet list as <li> items', () => {
  render(<div>{renderMarkdown('- First point\n- Second point')}</div>)
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getByText('First point')).toBeInTheDocument()
})

test('strips stray LaTeX artifacts the model should not emit', () => {
  render(<div>{renderMarkdown('RFQ $\\rightarrow$ SOQ conversion.')}</div>)
  expect(screen.getByText(/RFQ → SOQ conversion\./)).toBeInTheDocument()
})

test('keeps dollar amounts: two in one line are money, not LaTeX', () => {
  render(<div>{renderReport('Revenue $42.3M, up 15% on last year. Cash $8.1M.')}</div>)
  expect(screen.getByText('Revenue $42.3M, up 15% on last year. Cash $8.1M.')).toBeInTheDocument()
})

test('still strips real inline LaTeX', () => {
  render(<div>{renderMarkdown('Growth of $x^2$ a year.')}</div>)
  expect(screen.getByText('Growth of x^2 a year.')).toBeInTheDocument()
})

test('renders a GFM pipe table from PDF extraction as a real <table>', () => {
  const md = '| Name | Amount |\n|---|---|\n| Gross | 100 |\n| Net | 80 |'
  render(<div>{renderMarkdown(md)}</div>)
  expect(screen.getByRole('table')).toBeInTheDocument()
  expect(screen.getByText('Gross')).toBeInTheDocument()
  expect(screen.getByText('100')).toBeInTheDocument()
})

test('renders extract_xlsx\'s "Sheet: X" + " | "-joined rows as a real <table>', () => {
  const text = 'Sheet: Sheet1\nName | Amount Paid\nArnold, Royce | 83563.04'
  render(<div>{renderSheet(text)}</div>)
  expect(screen.getByText('Sheet: Sheet1')).toBeInTheDocument()
  expect(screen.getByRole('table')).toBeInTheDocument()
  expect(screen.getByText('Arnold, Royce')).toBeInTheDocument()
  expect(screen.getByText('83563.04')).toBeInTheDocument()
})

test('table rows with no header line (the rest of a table split across parts) are still a table', () => {
  const md =
    '|Geotech|3,211,946|237,200|\n|Drilling|1,416,708|68,158|\n|**Total**|**$29,455,080**|**$613,425**|'
  render(<div>{renderMarkdown(md)}</div>)
  expect(screen.getByRole('table')).toBeInTheDocument()
  expect(screen.getAllByRole('row')).toHaveLength(3)
  expect(screen.getByText('Drilling').tagName).toBe('SPAN')
  expect(screen.getByText('Drilling').closest('td')).not.toBeNull()
  expect(screen.getByText('$29,455,080').tagName).toBe('STRONG')
  expect(screen.queryByText(/\|/)).not.toBeInTheDocument()
})

test('a sentence that only mentions a | stays a sentence', () => {
  render(<div>{renderMarkdown('Choose yes | no before Friday.')}</div>)
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('in a report, a heading with its text straight below it is still a heading', () => {
  render(<div>{renderReport('## Overview\nBonuses were paid.')}</div>)
  expect(screen.getByText('Overview')).toBeInTheDocument()
  expect(screen.getByText('Bonuses were paid.')).toBeInTheDocument()
  expect(screen.queryByText(/##/)).toBeNull()
})

// --- assistant answers: the model often runs a heading, list or table straight on from text ----
test('an answer: a heading with text straight under it is still a heading, no # shown', () => {
  const { container } = render(
    <div>
      {renderAnswer(
        'The report is from August [9].\n## Financial statement summary\nThe table below lists income:\n| Line | Income |\n|---|---|\n| CTL/OH | 4,513,347 |',
      )}
    </div>,
  )
  expect(container.textContent).not.toContain('#')
  expect(screen.getByText('Financial statement summary').parentElement!.style.fontWeight).toBe(
    '700',
  )
  expect(container.querySelector('table')).not.toBeNull()
  expect(screen.getByText('The table below lists income:').parentElement!.tagName).toBe('P')
})

test('an answer: bullets right after text are a list; stray italics and rules go', () => {
  const { container } = render(
    <div>
      {renderAnswer(
        'Highlights:\n*   **Revenue:** $63.3M\n    *   up 12%\n---\n*Note: the meeting ran to 5:10 pm.*',
      )}
    </div>,
  )
  expect(container.querySelectorAll('li')).toHaveLength(2)
  expect(container.textContent).not.toMatch(/\*|---/)
  expect(screen.getByText('Note: the meeting ran to 5:10 pm.')).toBeInTheDocument()
})
