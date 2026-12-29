import { useEffect, useRef, useState } from 'react'
import { api, type Note, reportFileUrl } from '../api'
import { colors, pill } from './theme'
import { renderMarkdown, renderSheet } from './markdown'
import { Loading } from './Loading'
import { OriginalPages, type PagesLoad } from './OriginalPages'

// Highlight, Add note and Comment work on the words the person selects with the mouse (or a
// long-press on a tablet). Each mark is saved as its block number plus where the words start and
// end in that block's text, and painted back with the browser's Highlight API, so the document's
// own text is never changed.
// The document opens on its original pages (OriginalPages): the same marks work there, saved as
// the page number plus where the words start and end in that page's text. The Text view stays as
// a second tab. When the server doesn't offer pages (switched off), the viewer is as it was.
// Uploaded files (agenda papers, reports) open here too, as "f-<id>": the same pages and marks.

type View = 'original' | 'text'

// Only PDF and Word open in the app; anything else (PowerPoint, Excel, email…) is downloaded.
const OPENS_HERE = /\.(pdf|docx?)$/i
const KIND: [RegExp, string][] = [
  [/\.pptx?$/i, 'PowerPoint'],
  [/\.xlsx?$/i, 'Excel'],
  [/\.msg$/i, 'Outlook email'],
]
const cannotOpen = (name: string) => {
  const kind = KIND.find(([re]) => re.test(name))?.[1]
  return kind
    ? `${kind} files can’t be opened in the app.`
    : 'This file can’t be opened in the app.'
}
const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3]
// `block` is the page (original) or the paragraph (text) the words are in.
type Selected = { view: View; block: number; start: number; end: number; quote: string }
type Composing = Selected & { kind: 'note' | 'comment' }

const smallButton = {
  minHeight: 44,
  padding: '0 16px',
  borderRadius: 9,
  fontSize: 15,
  fontWeight: 600,
  cursor: 'pointer',
} as const

const HIGHLIGHT = 'ctl-highlight'
const NOTED = 'ctl-noted'
const supportsHighlights = () => typeof CSS !== 'undefined' && 'highlights' in CSS

// Characters from the start of `root` to (node, offset).
function offsetIn(root: Node, node: Node, offset: number): number {
  const r = document.createRange()
  r.selectNodeContents(root)
  r.setEnd(node, offset)
  return r.toString().length
}

// The DOM range covering characters [start, end) of `root`'s text, or null if the text changed.
function rangeIn(root: Node, start: number, end: number): Range | null {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let seen = 0
  let started = false
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const len = n.textContent?.length ?? 0
    if (!started && start <= seen + len) {
      range.setStart(n, start - seen)
      started = true
    }
    if (started && end <= seen + len) {
      range.setEnd(n, end - seen)
      return range
    }
    seen += len
  }
  return null
}

export function DocumentViewer({ file, onClose }: { file: string; onClose: () => void }) {
  const [doc, setDoc] = useState<{
    heading: string
    where: string
    paragraphs: string[]
    original?: boolean
    message?: string | null
  } | null>(null)
  // A PDF can show its real pages (pictures, charts, scans) instead of its text.
  const [pages, setPages] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [notes, setNotes] = useState<Note[]>([])
  const [selected, setSelected] = useState<Selected | null>(null)
  const [composing, setComposing] = useState<Composing | null>(null)
  const [draft, setDraft] = useState('')
  const [saved, setSaved] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [across, setAcross] = useState(false) // the selection ran over two parts of the document
  const blocks = useRef<(HTMLDivElement | null)[]>([])
  const downOnBackdrop = useRef(false)
  // The original pages: their text layers, which have been drawn, and which are pictures only.
  const [view, setView] = useState<View>('original')
  const viewRef = useRef<View>('original')
  viewRef.current = view
  const [pagesLoad, setPagesLoad] = useState<PagesLoad>({ state: 'loading' })
  const layers = useRef<(HTMLDivElement | null)[]>([])
  const [drawn, setDrawn] = useState<Record<number, boolean>>({})
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null)
  // How large the original pages are drawn: 100% fits the window; bigger scrolls sideways.
  const [zoom, setZoom] = useState(1)

  const upload = file.startsWith('f-') ? Number(file.slice(2)) : null
  const fileUrl = (inline = false) =>
    upload !== null ? reportFileUrl(upload) : api.documentDownloadUrl(file, inline)

  useEffect(() => {
    const content =
      upload !== null
        ? api.filePreview(upload).then((v) => ({
            heading: v.heading,
            where: v.where,
            paragraphs: v.paragraphs,
            original: true, // an upload is always on the server: its pages, or a download
            message: v.message,
          }))
        : api.documentContent(file)
    content
      .then((d) => {
        setDoc(d)
        // Nothing to read as text (a scan): open on the pages when there are pages to show.
        setPages(/\.pdf$/i.test(d.heading) && !!d.original && d.paragraphs.length === 0)
        // No original on this server: there are no pages to show, only the text.
        if (!d.original) {
          setView('text')
          setPagesLoad({ state: 'off' })
        }
      })
      .catch((e) =>
        setLoadError(
          upload !== null
            ? 'This file cannot be opened. It may have been removed, or it is not shared with you yet.'
            : e instanceof Error
              ? e.message
              : 'The document could not be opened.',
        ),
      )
    api
      .documentNotes(file)
      .then(setNotes)
      .catch(() => setNotes([]))
  }, [file, upload])

  const reloadNotes = () =>
    api
      .documentNotes(file)
      .then(setNotes)
      .catch(() => {})

  // Remember the words selected inside one block of the document. A selection that goes away
  // (a tablet drops it when a button is tapped) is kept until it is used or replaced.
  useEffect(() => {
    function onSelect() {
      const sel = window.getSelection()
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return
      const r = sel.getRangeAt(0)
      if (!r.toString().trim()) return
      const inView = viewRef.current
      const els = inView === 'original' ? layers.current : blocks.current
      const block = els.findIndex((el) => el?.contains(r.startContainer))
      const el = els[block]
      if (!el || !el.contains(r.endContainer)) {
        // only complain about selections that touch the document text
        if (els.some((b) => b && r.intersectsNode(b))) {
          setSelected(null)
          setAcross(true)
        }
        return
      }
      const quote = r.toString()
      const start = offsetIn(el, r.startContainer, r.startOffset)
      setSelected({ view: inView, block, start, end: start + quote.length, quote })
      setAcross(false)
      setError('')
    }
    document.addEventListener('selectionchange', onSelect)
    return () => document.removeEventListener('selectionchange', onSelect)
  }, [])

  // Paint highlights (yellow) and the words that have a note or comment (blue).
  useEffect(() => {
    if (!supportsHighlights() || !doc) return
    const paint = (kinds: Note['kind'][], onlyMine: boolean) =>
      notes
        .filter((n) => kinds.includes(n.kind) && (!onlyMine || n.mine))
        .flatMap((n) => {
          const el =
            view === 'original'
              ? n.page == null
                ? null
                : layers.current[n.page]
              : n.paragraph === null
                ? null
                : blocks.current[n.paragraph]
          const r = el && n.start !== null && n.end !== null ? rangeIn(el, n.start, n.end) : null
          return r ? [r] : []
        })
    CSS.highlights.set(HIGHLIGHT, new Highlight(...paint(['highlight'], true)))
    CSS.highlights.set(NOTED, new Highlight(...paint(['note', 'comment'], false)))
    return () => {
      CSS.highlights.delete(HIGHLIGHT)
      CSS.highlights.delete(NOTED)
    }
  }, [notes, doc, view, drawn, zoom])

  function flash(text: string) {
    setSaved(text)
    setTimeout(() => setSaved(''), 3000)
  }

  // Where a mark is saved: on a page of the original, or on a paragraph of the Text view.
  const anchor = (s: Selected) =>
    s.view === 'original' ? { page: s.block } : { paragraph: s.block }

  function needSelection(): boolean {
    if (selected && selected.view === view) return false
    setError(
      across
        ? 'Select words inside one part of the document only, then click the button.'
        : 'First select the words in the document: press and drag over them. Then click Highlight, Add note or Comment.',
    )
    return true
  }

  async function highlight() {
    setError('')
    if (needSelection() || !selected) return
    setBusy(true)
    try {
      const r = await api.createNote({
        file,
        kind: 'highlight',
        ...anchor(selected),
        start: selected.start,
        end: selected.end,
        quote: selected.quote,
      })
      window.getSelection()?.removeAllRanges()
      setSelected(null)
      await reloadNotes()
      flash('removed' in r ? 'Highlight removed.' : 'Highlighted. Only you can see it.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The highlight could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function compose(kind: 'note' | 'comment') {
    setError('')
    if (needSelection() || !selected) return
    setComposing({ ...selected, kind })
    setSelected(null)
    setDraft('')
    window.getSelection()?.removeAllRanges()
  }

  async function save() {
    if (!composing || !draft.trim()) return
    setBusy(true)
    setError('')
    try {
      await api.createNote({
        file,
        kind: composing.kind,
        text: draft.trim(),
        ...anchor(composing),
        start: composing.start,
        end: composing.end,
        quote: composing.quote,
      })
      await reloadNotes()
      flash(
        composing.kind === 'note'
          ? 'Note saved. Only you can see it.'
          : 'Comment shared with the board.',
      )
      setComposing(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function saveEdit() {
    if (!editing || !editing.text.trim()) return
    setBusy(true)
    setError('')
    try {
      await api.editNote(editing.id, editing.text.trim())
      await reloadNotes()
      setEditing(null)
      flash('Saved.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(n: Note) {
    setError('')
    try {
      await api.deleteNote(n.id)
      await reloadNotes()
      flash(n.kind === 'highlight' ? 'Highlight removed.' : 'Deleted.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be deleted.')
    }
  }

  const blocked = !!doc && !OPENS_HERE.test(doc.heading)
  const isSheet = /\.xlsx?$/i.test(doc?.heading ?? '')
  const isPdf = /\.pdf$/i.test(doc?.heading ?? '')
  const original = !!doc?.original
  const hasText = !!doc && doc.paragraphs.length > 0
  // The original pages are on offer (the server answered with pages, or is still loading them).
  const pagesOn = !blocked && (pagesLoad.state === 'ready' || pagesLoad.state === 'loading')
  const onOriginal = view === 'original' && pagesOn
  const showText = !blocked && !onOriginal && !pages
  // Words are selected in the view on screen: only then can they be highlighted or noted.
  const ready = !!selected && selected.view === view
  const short = (q: string) => (q.length > 160 ? `${q.slice(0, 160)}…` : q)
  // Marks made in the Text view, before the original pages existed: shown there.
  const textOnly = notes.filter(
    (n) => n.page == null && n.paragraph !== null && (n.kind !== 'highlight' || n.mine),
  )
  const visible = (n: Note) => n.kind !== 'highlight' || n.mine

  function onPagesLoad(l: PagesLoad) {
    setPagesLoad(l)
    if (l.state === 'error' || l.state === 'off') setView('text')
  }

  function switchTo(v: View) {
    setView(v)
    setSelected(null)
    setComposing(null)
    setError('')
    window.getSelection()?.removeAllRanges()
  }

  const linkButton = {
    border: 'none',
    background: 'none',
    fontSize: 15,
    cursor: 'pointer',
    minHeight: 36,
  } as const

  function cards(here: Note[]) {
    return here.map((n) => (
      <div
        key={n.id}
        style={{
          marginTop: 6,
          marginLeft: 12,
          borderLeft: `3px solid ${
            n.kind === 'comment'
              ? pill.blue.fg
              : n.kind === 'highlight'
                ? '#E0B400'
                : colors.borderStrong
          }`,
          background:
            n.kind === 'comment' ? pill.blue.bg : n.kind === 'highlight' ? '#FFF8D6' : '#F5F7FA',
          borderRadius: '0 8px 8px 0',
          padding: '8px 12px',
          fontSize: 16,
          display: 'flex',
          gap: 10,
          alignItems: 'flex-start',
        }}
      >
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, color: colors.secondary, fontWeight: 600 }}>
            {n.kind === 'comment'
              ? `Comment · ${n.author_name}`
              : n.kind === 'highlight'
                ? 'Your highlight'
                : 'Your private note'}{' '}
            · {n.at}
          </div>
          {n.quote && (
            <div style={{ fontSize: 15, color: colors.secondary, fontStyle: 'italic' }}>
              “{short(n.quote)}”
            </div>
          )}
          {n.kind !== 'highlight' && editing?.id === n.id && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
              <textarea
                aria-label={n.kind === 'comment' ? 'Change your comment' : 'Change your note'}
                autoFocus
                value={editing.text}
                onChange={(e) => setEditing({ id: n.id, text: e.target.value })}
                rows={3}
                maxLength={5000}
                style={{
                  padding: '10px 12px',
                  border: `1px solid ${colors.borderStrong}`,
                  borderRadius: 9,
                  fontSize: 16,
                  fontFamily: 'inherit',
                  resize: 'vertical',
                }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={saveEdit}
                  disabled={!editing.text.trim() || busy}
                  style={{
                    ...smallButton,
                    border: 'none',
                    background: colors.primary,
                    color: '#fff',
                    opacity: editing.text.trim() && !busy ? 1 : 0.5,
                  }}
                >
                  {busy ? 'Saving…' : 'Save changes'}
                </button>
                <button
                  onClick={() => setEditing(null)}
                  style={{
                    ...smallButton,
                    border: `1px solid ${colors.borderStrong}`,
                    background: '#fff',
                    fontWeight: 400,
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {n.kind !== 'highlight' && editing?.id !== n.id && (
            <div style={{ whiteSpace: 'pre-wrap' }}>{n.text}</div>
          )}
        </div>
        {n.mine && editing?.id !== n.id && (
          <div style={{ display: 'flex', gap: 4 }}>
            {n.kind !== 'highlight' && pagesLoad.state !== 'off' && (
              <button
                onClick={() => setEditing({ id: n.id, text: n.text })}
                aria-label={`Edit this ${n.kind === 'comment' ? 'comment' : 'note'}`}
                style={{ ...linkButton, color: colors.primary }}
              >
                Edit
              </button>
            )}
            <button
              onClick={() => remove(n)}
              aria-label={`Delete this ${n.kind === 'highlight' ? 'highlight' : n.kind === 'comment' ? 'comment' : 'note'}`}
              style={{ ...linkButton, color: '#A23B2A' }}
            >
              {n.kind === 'highlight' ? 'Remove' : 'Delete'}
            </button>
          </div>
        )}
      </div>
    ))
  }

  function composer(i: number, v: View) {
    if (!composing || composing.block !== i || composing.view !== v) return null
    return (
      <div
        style={{
          marginTop: 8,
          border: `2px solid ${colors.primary}`,
          borderRadius: 12,
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          background: '#fff',
        }}
      >
        <label htmlFor={`compose-${v}-${i}`} style={{ fontSize: 16, fontWeight: 600 }}>
          {composing.kind === 'note' ? 'Add a private note' : 'Add a comment for the board'}
        </label>
        <div style={{ fontSize: 15, color: colors.secondary, fontStyle: 'italic' }}>
          On: “{short(composing.quote)}”
        </div>
        <textarea
          id={`compose-${v}-${i}`}
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder={
            composing.kind === 'note'
              ? 'e.g. Ask about the rent-free period'
              : "e.g. Can we also see last year's figures?"
          }
          style={{
            padding: '10px 12px',
            border: `1px solid ${colors.borderStrong}`,
            borderRadius: 9,
            fontSize: 16,
            fontFamily: 'inherit',
            resize: 'vertical',
          }}
        />
        <span style={{ fontSize: 15, color: colors.secondary }}>
          {composing.kind === 'note'
            ? 'Private note — only you can see it.'
            : 'Every board member can read this comment.'}
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={save}
            disabled={!draft.trim() || busy}
            style={{
              ...smallButton,
              border: 'none',
              background: colors.primary,
              color: '#fff',
              opacity: draft.trim() && !busy ? 1 : 0.5,
              cursor: draft.trim() && !busy ? 'pointer' : 'not-allowed',
            }}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button
            onClick={() => setComposing(null)}
            style={{
              ...smallButton,
              border: `1px solid ${colors.borderStrong}`,
              background: '#fff',
              fontWeight: 400,
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  const toggle = (on: boolean) => ({
    ...smallButton,
    minHeight: 50,
    border: `2px solid ${on ? colors.primary : colors.borderStrong}`,
    background: on ? colors.primaryTint : '#fff',
    color: on ? colors.primary : colors.ink,
  })
  const footerLink = {
    ...smallButton,
    minHeight: 48,
    border: `1px solid ${colors.primary}`,
    background: '#fff',
    color: colors.primary,
    display: 'inline-flex',
    alignItems: 'center',
    textDecoration: 'none',
  } as const
  const notYet = { opacity: 0.45, cursor: 'not-allowed' } as const
  const notice = {
    fontSize: 17,
    lineHeight: 1.5,
    background: '#F6EBD3',
    color: '#8A5A12',
    borderRadius: 10,
    padding: '14px 16px',
  } as const

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={doc?.heading ?? 'Document'}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.4)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 50,
        padding: 16,
      }}
      // Close only on a click that started on the grey backdrop: a drag that selects words and
      // ends outside the white card must not close the document.
      onMouseDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (downOnBackdrop.current && e.target === e.currentTarget) onClose()
      }}
    >
      <style>
        {`::highlight(${HIGHLIGHT}) { background-color: #FFE066; color: inherit }` +
          `::highlight(${NOTED}) { background-color: #CFE3FA; color: inherit }` +
          `.textLayer ::highlight(${HIGHLIGHT}) { background-color: rgba(255,214,0,.45) }` +
          `.textLayer ::highlight(${NOTED}) { background-color: rgba(80,150,230,.35) }`}
      </style>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#fff',
          borderRadius: 14,
          maxWidth: isSheet || onOriginal ? 1100 : 960,
          width: '100%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '18px 24px',
            borderBottom: `1px solid ${colors.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 20, fontWeight: 600, wordBreak: 'break-word' }}>
              {doc?.heading ?? (loadError ? 'Could not open the document' : 'Loading…')}
            </div>
            {doc && (
              <div style={{ fontSize: 16, color: colors.secondary, marginTop: 2 }}>{doc.where}</div>
            )}
          </div>
          <button
            onClick={onClose}
            style={{
              border: 'none',
              background: 'none',
              fontSize: 26,
              cursor: 'pointer',
              color: colors.secondary,
              minWidth: 44,
              minHeight: 44,
            }}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {doc && pagesOn && (
          <div style={{ padding: '12px 24px 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div role="tablist" aria-label="Show" style={{ display: 'flex', gap: 8 }}>
              <button
                role="tab"
                aria-selected={view === 'original'}
                onClick={() => switchTo('original')}
                style={toggle(view === 'original')}
              >
                Original
              </button>
            </div>
            {view === 'original' && (
              <div
                role="group"
                aria-label="Page size"
                style={{ display: 'flex', gap: 8, alignItems: 'center', marginLeft: 'auto' }}
              >
                <button
                  onClick={() => setZoom((z) => ZOOMS[Math.max(0, ZOOMS.indexOf(z) - 1)])}
                  disabled={zoom === ZOOMS[0]}
                  aria-label="Zoom out"
                  style={{ ...toggle(false), opacity: zoom === ZOOMS[0] ? 0.5 : 1 }}
                >
                  −
                </button>
                <span
                  style={{ fontSize: 16, minWidth: 52, textAlign: 'center' }}
                  aria-live="polite"
                >
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() =>
                    setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + 1)])
                  }
                  disabled={zoom === ZOOMS[ZOOMS.length - 1]}
                  aria-label="Zoom in"
                  style={{ ...toggle(false), opacity: zoom === ZOOMS[ZOOMS.length - 1] ? 0.5 : 1 }}
                >
                  +
                </button>
              </div>
            )}
          </div>
        )}
        {isPdf && original && !pagesOn && !blocked && (
          <div
            role="group"
            aria-label="Show"
            style={{
              padding: '12px 24px 0',
              display: 'flex',
              gap: 8,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 15, color: colors.secondary }}>Show:</span>
            {[
              { on: !pages, label: 'Text', go: () => setPages(false), off: !hasText },
              { on: pages, label: 'Pages', go: () => setPages(true), off: false },
            ].map((b) => (
              <button
                key={b.label}
                aria-pressed={b.on}
                disabled={b.off}
                onClick={b.go}
                style={{ ...toggle(b.on), opacity: b.off ? 0.5 : 1 }}
              >
                {b.label === 'Pages' ? 'Pages (as printed)' : 'Text (highlight and notes)'}
              </button>
            ))}
          </div>
        )}
        <div
          style={{
            padding: '12px 24px',
            borderBottom: `1px solid ${colors.border}`,
            display: (showText && hasText) || onOriginal ? 'flex' : 'none',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {/* onMouseDown keeps the selected words selected when a button is pressed */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={highlight}
              disabled={busy}
              aria-disabled={!ready}
              style={{
                ...smallButton,
                border: 'none',
                background: '#FFE066',
                color: colors.ink,
                ...(ready ? {} : notYet),
              }}
            >
              Highlight
            </button>
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => compose('note')}
              aria-disabled={!ready}
              style={{
                ...smallButton,
                border: `1px solid ${colors.borderStrong}`,
                background: '#fff',
                ...(ready ? {} : notYet),
              }}
            >
              Add note
            </button>
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => compose('comment')}
              aria-disabled={!ready}
              style={{
                ...smallButton,
                border: `1px solid ${colors.borderStrong}`,
                background: '#fff',
                ...(ready ? {} : notYet),
              }}
            >
              Comment
            </button>
          </div>
          <span style={{ fontSize: 15, color: colors.secondary }}>
            {ready
              ? `Selected: “${short(selected.quote)}” — now click Highlight, Add note or Comment.`
              : 'First select words in the document (press and drag over them). Highlight, Add note and Comment work only after you select.'}
          </span>
          {(saved || error) && (
            <span
              role={error ? 'alert' : 'status'}
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: error ? '#A23B2A' : '#2E6B3A',
                ...(error ? { background: '#F7E4DF', borderRadius: 8, padding: '8px 12px' } : {}),
              }}
            >
              {error ? `⚠ ${error}` : saved}
            </span>
          )}
        </div>

        <div
          style={{
            padding: '20px 24px',
            overflow: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            background: onOriginal ? '#F0F2F5' : undefined,
          }}
        >
          {loadError && (
            <div role="alert" style={{ fontSize: 17, color: '#A23B2A' }}>
              {loadError}
            </div>
          )}
          {!doc && !loadError && <Loading text="Opening the document…" />}
          {blocked && doc && (
            <div
              role="status"
              style={{ ...notice, display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <span>
                {cannotOpen(doc.heading)} Only PDF and Word documents open here.{' '}
                {original
                  ? 'Download it and open it on your computer.'
                  : 'The original file is not on the server, so it cannot be downloaded here either.'}
              </span>
              {original && (
                <a
                  href={fileUrl()}
                  style={{
                    ...footerLink,
                    alignSelf: 'flex-start',
                    background: colors.primary,
                    color: '#fff',
                    minHeight: 50,
                  }}
                >
                  Download {doc.heading}
                </a>
              )}
              {notes.some(visible) && (
                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 6, color: colors.ink }}
                >
                  <span style={{ fontWeight: 600 }}>Notes and comments on this file</span>
                  {cards(notes.filter(visible))}
                </div>
              )}
            </div>
          )}
          {pagesLoad.state === 'error' && (
            <div role="status" style={notice}>
              {pagesLoad.message}
            </div>
          )}
          {doc?.message && !onOriginal && !blocked && (
            <div role="status" style={notice}>
              {doc.message}
              {isPdf &&
                original &&
                showText &&
                !pagesOn &&
                ' Choose “Pages (as printed)” above to see it.'}
            </div>
          )}
          {onOriginal && pagesLoad.state === 'ready' && textOnly.length > 0 && (
            <div
              style={{
                fontSize: 15,
                color: colors.secondary,
                background: '#fff',
                borderRadius: 8,
                padding: '8px 12px',
              }}
            >
              {textOnly.length === 1 ? '1 mark was' : `${textOnly.length} marks were`} made in the
              Text view earlier:
              {cards(textOnly)}
            </div>
          )}
          {doc && original && pagesOn && (
            <div style={{ display: view === 'original' ? 'block' : 'none' }}>
              {pagesLoad.state === 'loading' && (
                <Loading text="Opening the original pages… The first time a Word file is opened this can take up to a minute." />
              )}
              <OriginalPages
                url={api.documentPagesUrl(file)}
                zoom={zoom}
                onLoad={onPagesLoad}
                layerRef={(i, el) => {
                  layers.current[i] = el
                }}
                onDrawn={(i, hasWords) =>
                  setDrawn((d) => (d[i] === hasWords ? d : { ...d, [i]: hasWords }))
                }
                below={(i) => (
                  <>
                    {drawn[i] === false && (
                      <div style={{ fontSize: 15, color: colors.secondary, marginTop: 6 }}>
                        This page is a picture, so its words can&apos;t be selected.
                      </div>
                    )}
                    {cards(notes.filter((n) => n.page === i && visible(n)))}
                    {composer(i, 'original')}
                  </>
                )}
              />
            </div>
          )}
          {pages && !pagesOn && doc && (
            <iframe
              title={`Pages of ${doc.heading}`}
              src={fileUrl(true)}
              style={{ border: 'none', width: '100%', height: '68vh' }}
            />
          )}
          {showText && hasText && doc && (
            <div
              style={{
                fontSize: 15,
                color: colors.secondary,
                background: '#F5F7FA',
                borderRadius: 8,
                padding: '8px 12px',
              }}
            >
              This shows the document's text.{' '}
              {!original
                ? 'The original file is not on the server, so it cannot be downloaded here.'
                : pagesOn
                  ? 'Choose “Original” above to see it as it really looks.'
                  : `For pictures, charts and slide layouts, ${isPdf ? 'choose “Pages (as printed)” above or ' : ''}use “Download original” below.`}
            </div>
          )}
          {showText &&
            doc?.paragraphs.map((p, i) => (
              <div key={i}>
                <div
                  ref={(el) => {
                    blocks.current[i] = el
                  }}
                  style={{
                    fontSize: 17,
                    lineHeight: 1.6,
                    padding: '6px 8px',
                    marginLeft: -8,
                    borderRadius: 6,
                    overflowX: 'auto',
                    userSelect: 'text',
                  }}
                >
                  {isSheet ? renderSheet(p) : renderMarkdown(p)}
                </div>
                {cards(notes.filter((n) => n.page == null && n.paragraph === i && visible(n)))}
                {composer(i, 'text')}
              </div>
            ))}
        </div>

        <div
          style={{
            padding: '14px 24px',
            borderTop: `1px solid ${colors.border}`,
            display: 'flex',
            gap: 12,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{ flex: '1 1 260px', fontSize: 15, color: colors.secondary, lineHeight: 1.45 }}
          >
            Notes and comments are seen only by board members. They are not part of the official
            record unless the board secretary adds them to the minutes.
          </span>
          {isPdf && original && (
            <a href={fileUrl(true)} target="_blank" rel="noopener noreferrer" style={footerLink}>
              Open in a new tab
            </a>
          )}
          {original && !blocked && (
            <a href={fileUrl()} style={footerLink}>
              Download original
            </a>
          )}
          <button
            onClick={onClose}
            style={{
              ...smallButton,
              minHeight: 48,
              border: 'none',
              background: colors.primary,
              color: '#fff',
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
