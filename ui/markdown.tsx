import type { ReactNode } from 'react'

// Tiny renderer for the small Markdown subset the assistant's system prompt asks the model to
// use, and that PDF/DOCX extraction now also produces (see app/services/document_extraction.py
// — pymupdf4llm for PDFs, heading/bold detection for DOCX): headings, **bold**, bullet lists,
// and GFM-style pipe tables. Not a general Markdown parser, no new dependency. Also strips stray
// LaTeX the model sometimes slips in despite being told not to.

function renderInline(text: string): ReactNode[] {
  // Only $…$ that is LaTeX (a \, ^, _ or {): "Revenue $42.3M … Cash $8.1M" keeps its dollar signs.
  const cleaned = text
    .replace(/\$\\rightarrow\$|\\rightarrow/g, '→')
    .replace(/\$([^$]*[\\^_{}][^$]*)\$/g, '$1')
  const parts = cleaned.split(/(\*\*.+?\*\*)/g)
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  )
}

const TABLE_SEPARATOR = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
}

// A report body (written by the assistant or the writer): a heading is its own block even when the
// text runs straight on below it. Not used for documents: the Text view's marks are counted in the
// rendered text, so documents keep rendering exactly as before.
export function renderReport(text: string): ReactNode[] {
  return renderMarkdown(text.replace(/^(#{1,4}\s+.*)$/gm, '\n$1\n'))
}

// "*Note*" -> "Note" (the model's italics; '**bold**' and list markers are left alone).
const plainItalics = (s: string) =>
  s.replace(/(?<![*\w])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![*\w])/g, '$1')

// An assistant answer. The model often runs a heading, a list or a table straight on from the
// text above it, where renderMarkdown would show '## ' and '- ' as words: give each its own block.
// Not used for documents, which keep rendering exactly as before.
export function renderAnswer(text: string): ReactNode[] {
  const kind = (l: string) =>
    /^\s*#{1,4}\s/.test(l)
      ? 'heading'
      : /^\s*\|/.test(l)
        ? 'table'
        : /^\s*([-*]|\d+\.)\s+/.test(l)
          ? 'list'
          : l.trim()
            ? 'text'
            : ''
  const out: string[] = []
  let prev = ''
  for (const raw of text.split('\n')) {
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(raw)) {
      out.push('') // a horizontal rule: just a break
      prev = ''
      continue
    }
    const k = kind(raw)
    const line =
      k === 'list'
        ? raw.replace(
            /^(\s*(?:[-*]|\d+\.)\s+)(.*)$/,
            (_, mark: string, rest: string) => mark + plainItalics(rest),
          )
        : plainItalics(raw)
    if (k && prev && (k !== prev || k === 'heading')) out.push('')
    out.push(line)
    prev = k
  }
  return renderMarkdown(out.join('\n'))
}

export function renderMarkdown(text: string): ReactNode[] {
  const blocks = text.split(/\n\s*\n/).filter((b) => b.trim())
  return blocks.map((block, i) => {
    const lines = block.split('\n').filter((l) => l.trim())

    const headingMatch = lines.length === 1 && lines[0].match(/^#{1,4}\s+(.*)/)
    if (headingMatch) {
      return (
        <div key={i} style={{ fontWeight: 700, fontSize: 18, marginTop: i ? 14 : 0 }}>
          {renderInline(headingMatch[1])}
        </div>
      )
    }

    const hasHeader = lines.length >= 2 && TABLE_SEPARATOR.test(lines[1])
    // Rows with no header line: the rest of a table whose start fell in the previous part of
    // the document (documents are cut into parts of about 1500 characters).
    const onlyRows = lines.every((l) => /^\s*\|.*\|\s*$/.test(l))
    if (hasHeader || onlyRows) {
      const header = hasHeader ? splitRow(lines[0]) : []
      const rows = (hasHeader ? lines.slice(2) : lines).map(splitRow)
      return (
        <table
          key={i}
          style={{ borderCollapse: 'collapse', width: '100%', margin: '8px 0', fontSize: 15 }}
        >
          {header.length > 0 && (
            <thead>
              <tr>
                {header.map((h, j) => (
                  <th
                    key={j}
                    style={{ border: '1px solid #DDE1E7', padding: '6px 10px', textAlign: 'left' }}
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((r, j) => (
              <tr key={j}>
                {r.map((c, k) => (
                  <td key={k} style={{ border: '1px solid #DDE1E7', padding: '6px 10px' }}>
                    {renderInline(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )
    }

    const isList = lines.length > 0 && lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l))
    if (isList) {
      // Indented lines are sub-points of the line above.
      return (
        <ul key={i} style={{ margin: '4px 0', paddingLeft: 22 }}>
          {lines.map((l, j) => {
            const numbered = /^\s*\d+\.\s+/.test(l) // keep "1." — the order matters
            return (
              <li
                key={j}
                style={{
                  marginLeft: /^\s{2,}/.test(l) ? 24 : 0,
                  marginTop: 4,
                  listStyle: numbered ? 'none' : undefined,
                }}
              >
                {renderInline(numbered ? l.trim() : l.replace(/^\s*[-*]\s+/, ''))}
              </li>
            )
          })}
        </ul>
      )
    }

    return (
      <p key={i} style={{ margin: i ? '8px 0 0' : 0 }}>
        {renderInline(lines.join(' '))}
      </p>
    )
  })
}

// XLSX extraction (app/repositories document_extraction.py's extract_xlsx) emits plain
// " | "-joined rows, not Markdown table syntax — render those as a real table too.
export function renderSheet(text: string): ReactNode[] {
  const lines = text.split('\n').filter((l) => l.trim())
  const caption = lines[0]?.startsWith('Sheet:') ? lines.shift() : null
  const rows = lines.map((l) => l.split(' | '))
  const [header, ...body] = rows
  return [
    ...(caption
      ? [
          <div key="caption" style={{ fontWeight: 700, marginBottom: 6 }}>
            {caption}
          </div>,
        ]
      : []),
    <table
      key="table"
      style={{ borderCollapse: 'collapse', width: '100%', margin: '4px 0', fontSize: 15 }}
    >
      {header && (
        <thead>
          <tr>
            {header.map((h, j) => (
              <th
                key={j}
                style={{ border: '1px solid #DDE1E7', padding: '6px 10px', textAlign: 'left' }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {body.map((r, j) => (
          <tr key={j}>
            {r.map((c, k) => (
              <td key={k} style={{ border: '1px solid #DDE1E7', padding: '6px 10px' }}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>,
  ]
}
