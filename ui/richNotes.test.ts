import { htmlToMd, mdToHtml } from './richNotes'

const md = (html: string) => {
  const div = document.createElement('div')
  div.innerHTML = html
  return htmlToMd(div)
}

test('saved notes open formatted, and come back unchanged', () => {
  const notes =
    '## Summary\nThe board **agreed** to wait.\n\n- Ask Ali\n- Joe sends the plan\nLast line'
  const html = mdToHtml(notes)
  expect(html).toBe(
    '<h3>Summary</h3><div>The board <b>agreed</b> to wait.</div><div><br></div>' +
      '<ul><li>Ask Ali</li><li>Joe sends the plan</li></ul><div>Last line</div>',
  )
  expect(md(html)).toBe(notes)
})

test('what the browser makes while typing becomes the saved notes', () => {
  // Chrome: first line as bare text, then one <div> per line, <br> for an empty line.
  expect(md('First line<div>Second <b>bold</b></div><div><br></div><div>After a gap</div>')).toBe(
    'First line\nSecond **bold**\n\nAfter a gap',
  )
  expect(md('one<br>two<br>')).toBe('one\ntwo')
  expect(md('<div><h3>Heading</h3></div><ul><li>a</li><li><b>b </b>c</li></ul>')).toBe(
    '## Heading\n- a\n- **b** c',
  )
  expect(md('<span style="font-weight: bold">Loud</span> words')).toBe('**Loud** words')
  expect(md('a&nbsp;b')).toBe('a b')
  expect(md('')).toBe('')
  expect(md('<div><br></div>')).toBe('')
})

test('text that looks like HTML stays text', () => {
  expect(mdToHtml('1 < 2 & <b>x</b>')).toBe('<div>1 &lt; 2 &amp; &lt;b&gt;x&lt;/b&gt;</div>')
  expect(md(mdToHtml('1 < 2 & <b>x</b>'))).toBe('1 < 2 & <b>x</b>')
  expect(mdToHtml('')).toBe('')
})

test('italic, underline, numbered lists and sub-points open formatted and come back unchanged', () => {
  const notes =
    'The *draft* is ++final++, ***really***.\n1. First\n2. Second\n  - Sub-point with **bold**\n    1. Deeper\n- Back out'
  const html = mdToHtml(notes)
  expect(html).toBe(
    '<div>The <i>draft</i> is <u>final</u>, <b><i>really</i></b>.</div>' +
      '<ol><li>First</li><li>Second</li><ul><li>Sub-point with <b>bold</b></li>' +
      '<ol><li>Deeper</li></ol></ul></ol><ul><li>Back out</li></ul>',
  )
  expect(md(html)).toBe(notes)
})

test('what the browser makes for italic, underline, numbering and indent is saved', () => {
  expect(md('<i>a</i> <em>b</em> <u>c</u> <span style="font-style: italic">d</span>')).toBe(
    '*a* *b* ++c++ *d*',
  )
  expect(md('<span style="text-decoration: underline">e</span>')).toBe('++e++')
  // A sub-list can also sit inside the <li> it belongs to.
  expect(md('<ol><li>One<ul><li>Sub</li></ul></li><li>Two</li></ol>')).toBe(
    '1. One\n  - Sub\n2. Two',
  )
  // Indent outside a list (a <blockquote> in Chrome) keeps the text.
  expect(md('<blockquote>Quoted</blockquote>')).toBe('Quoted')
})

test('a lone star or plus stays text', () => {
  expect(mdToHtml('2 * 3 * 4 and a+b')).toBe('<div>2 * 3 * 4 and a+b</div>')
})

test('a numbered list that does not start at 1 keeps its numbers', () => {
  const notes = 'Intro\n3. Third\n4. Fourth'
  expect(mdToHtml(notes)).toBe('<div>Intro</div><ol start="3"><li>Third</li><li>Fourth</li></ol>')
  expect(md(mdToHtml(notes))).toBe(notes)
})

test('highlighted text opens highlighted and is saved between ==', () => {
  expect(mdToHtml('A ==key point== here')).toBe('<div>A <mark>key point</mark> here</div>')
  expect(md('A <mark>key point</mark> here')).toBe('A ==key point== here')
  // Chrome's highlight command makes a span with a background colour.
  expect(md('<span style="background-color: rgb(255, 242, 168);">key</span>')).toBe('==key==')
  expect(md('<span style="background-color: transparent;">plain</span>')).toBe('plain')
  expect(mdToHtml('a == b')).toBe('<div>a == b</div>')
})

test('an empty heading is an empty line, and a bare "##" opens as an empty line', () => {
  const box = document.createElement('div')
  box.innerHTML = '<h3>Outcome</h3><h3><br></h3><div>Agreed.</div>'
  expect(htmlToMd(box)).toBe('## Outcome\n\nAgreed.')
  expect(mdToHtml('## Outcome\n##\nAgreed.')).toBe(
    '<h3>Outcome</h3><div><br></div><div>Agreed.</div>',
  )
})
