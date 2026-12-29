// The live notes box is a Word-style editor (17 Dec 2026), but the notes are still saved as a
// small Markdown subset the minutes, "Polish with the assistant" and older notes use:
// "## heading", "**bold**", "*italic*", "++underline++", "==highlight==", "- item" / "1. item" (two spaces in per
// sub-point level), one line per line. These two turn one into the other.

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const inline = (s: string) =>
  esc(s)
    .replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\+\+(?=\S)(.+?)(?<=\S)\+\+/g, '<u>$1</u>')
    .replace(/==(?=\S)(.+?)(?<=\S)==/g, '<mark>$1</mark>')
    .replace(/(?<![\w*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![\w*])/g, '<i>$1</i>')

const LIST_LINE = /^(\s*)([-*]|\d+\.)\s+(.*)$/

export function mdToHtml(md: string): string {
  if (!md) return ''
  const out: string[] = []
  const open: string[] = [] // the lists open now, outermost first
  const close = (to: number) => {
    while (open.length > to) out.push(`</${open.pop()}>`)
  }
  for (const line of md.split('\n')) {
    const li = line.match(LIST_LINE)
    if (li) {
      const type = /\d/.test(li[2]) ? 'ol' : 'ul'
      const level = Math.min(Math.floor(li[1].length / 2), open.length)
      close(level + 1)
      if (open.length === level + 1 && open[level] !== type) close(level)
      if (open.length === level) {
        const start = parseInt(li[2], 10) // a numbered list keeps its first number
        out.push(start > 1 ? `<ol start="${start}">` : `<${type}>`)
        open.push(type)
      }
      out.push(`<li>${inline(li[3])}</li>`)
      continue
    }
    close(0)
    const h = line.match(/^#{1,6}(?:\s+(.*))?$/)
    const text = h ? (h[1] ?? '').trim() : line // a bare "##" is an empty line
    out.push(h && text ? `<h3>${inline(text)}</h3>` : `<div>${text ? inline(text) : '<br>'}</div>`)
  }
  close(0)
  return out.join('')
}

const bold = (el: HTMLElement) => {
  if (el.tagName === 'B' || el.tagName === 'STRONG') return true
  const w = el.style?.fontWeight
  return w === 'bold' || Number(w) >= 600
}
const italic = (el: HTMLElement) =>
  el.tagName === 'I' || el.tagName === 'EM' || el.style?.fontStyle === 'italic'
const underline = (el: HTMLElement) =>
  el.tagName === 'U' || /underline/.test(el.style?.textDecoration ?? '')
export const highlight = (el: HTMLElement) => {
  const bg = el.style?.backgroundColor ?? ''
  return el.tagName === 'MARK' || (!!bg && bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg))
}

// "**" etc. must hug the words: keep any spaces outside the marks.
function wrap(text: string, mark: string): string {
  if (!text.trim()) return text
  const m = text.match(/^(\s*)([\s\S]*?)(\s*)$/)!
  return `${m[1]}${mark}${m[2]}${mark}${m[3]}`
}

// Text of an inline run: <br> becomes a line break, formatting becomes its marks.
function inlineMd(n: Node): string {
  if (n.nodeType === Node.TEXT_NODE) return (n.textContent ?? '').replace(/\u00a0/g, ' ')
  if (n.nodeType !== Node.ELEMENT_NODE) return ''
  const el = n as HTMLElement
  if (el.tagName === 'BR') return '\n'
  if (el.tagName === 'UL' || el.tagName === 'OL') return '' // a sub-list: its own lines
  let text = Array.from(el.childNodes).map(inlineMd).join('')
  if (italic(el)) text = wrap(text, '*')
  if (underline(el)) text = wrap(text, '++')
  if (bold(el)) text = wrap(text, '**')
  if (highlight(el)) text = wrap(text, '==')
  return text
}

const oneLine = (n: Node) => inlineMd(n).replace(/\n+/g, ' ').trim()
const isList = (n: Node) => n.nodeName === 'UL' || n.nodeName === 'OL'

function listLines(list: Element, level: number, lines: string[]) {
  let n = Number(list.getAttribute('start') || 1) - 1
  for (const child of Array.from(list.children)) {
    if (isList(child)) listLines(child, level + 1, lines)
    else {
      n += 1
      const mark = list.tagName === 'OL' ? `${n}.` : '-'
      lines.push(`${'  '.repeat(level)}${mark} ${oneLine(child)}`)
      for (const sub of Array.from(child.children))
        if (isList(sub)) listLines(sub, level + 1, lines)
    }
  }
}

function walk(parent: Node, lines: string[]) {
  let run = ''
  let hasRun = false
  const flush = () => {
    if (!hasRun) return
    // A last <br> only keeps an empty line open in the editor; it is not a line of its own.
    const r = run.endsWith('\n') ? run.slice(0, -1) : run
    lines.push(...r.split('\n'))
    run = ''
    hasRun = false
  }
  for (const n of Array.from(parent.childNodes)) {
    const tag = n.nodeName
    if (/^H[1-6]$/.test(tag)) {
      flush()
      const text = oneLine(n)
      lines.push(text ? `## ${text}` : '') // an empty heading is an empty line, not "##"
    } else if (isList(n)) {
      flush()
      listLines(n as Element, 0, lines)
    } else if (tag === 'DIV' || tag === 'P' || tag === 'BLOCKQUOTE') {
      flush()
      const before = lines.length
      walk(n, lines)
      if (lines.length === before) lines.push('')
    } else {
      run += inlineMd(n)
      hasRun = true
    }
  }
  flush()
}

export function htmlToMd(root: Node): string {
  const lines: string[] = []
  walk(root, lines)
  return lines
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '')
}
