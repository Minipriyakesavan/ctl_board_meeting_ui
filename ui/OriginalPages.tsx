// A document's original pages (a PDF, or Word / PowerPoint / Excel converted on the server), drawn
// with PDF.js. Each page gets a transparent text layer on top of the picture, so words can be
// selected and marked exactly as in the Text view. Pages are drawn only when they come near the
// screen, so a long board pack opens quickly on a tablet. PDF.js and its worker are served from
// this app (no CDN) and loaded only when a document is opened.
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PDFDocumentProxy } from 'pdfjs-dist'

type Size = { width: number; height: number }

export type PagesLoad =
  | { state: 'loading' }
  | { state: 'ready'; pages: number }
  | { state: 'off' } // the server doesn't offer pages (switched off): show the text as before
  | { state: 'error'; message: string }

const TEXT_LAYER_CSS = `
.ctl-page .textLayer{position:absolute;inset:0;overflow:clip;line-height:1;text-align:initial;
  -webkit-text-size-adjust:none;text-size-adjust:none;forced-color-adjust:none;transform-origin:0 0;z-index:0}
.ctl-page .textLayer :is(span,br){color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0% 0%}
.ctl-page .textLayer > :not(.markedContent),.ctl-page .textLayer .markedContent span:not(.markedContent){z-index:1}
.ctl-page .textLayer span.markedContent{top:0;height:0}
.ctl-page .textLayer ::selection{background:rgba(0,0,255,.25)}
.ctl-page .textLayer br::selection{background:transparent}
.ctl-page .textLayer .endOfContent{display:block;position:absolute;inset:100% 0 0;z-index:0;cursor:default;user-select:none}
`

async function load(url: string): Promise<{ doc: PDFDocumentProxy } | PagesLoad> {
  const r = await fetch(url, { credentials: 'include' })
  if (!r.ok) {
    let detail = ''
    try {
      detail = (await r.json()).detail ?? ''
    } catch {
      /* not JSON */
    }
    if (r.status === 404 && (!detail || detail === 'Not found')) return { state: 'off' }
    return {
      state: 'error',
      message: detail || 'The original pages could not be shown. The text is shown instead.',
    }
  }
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await r.arrayBuffer()) }).promise
  return { doc }
}

export function OriginalPages({
  url,
  onLoad,
  layerRef,
  onDrawn,
  below,
  zoom = 1,
}: {
  url: string
  zoom?: number // 1 fits the window; larger draws the pages bigger (the window scrolls sideways)
  onLoad: (l: PagesLoad) => void
  layerRef: (page: number, el: HTMLDivElement | null) => void
  onDrawn: (page: number, hasText: boolean) => void // the page's text layer is ready
  below: (page: number) => ReactNode // notes and the note box under each page
}) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [sizes, setSizes] = useState<Size[]>([])
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    let gone = false
    let opened: PDFDocumentProxy | null = null
    onLoad({ state: 'loading' })
    load(url)
      .then(async (out) => {
        if (gone) return
        if (!('doc' in out)) return onLoad(out)
        opened = out.doc
        const s: Size[] = []
        for (let i = 1; i <= out.doc.numPages; i++) {
          const v = (await out.doc.getPage(i)).getViewport({ scale: 1 })
          s.push({ width: v.width, height: v.height })
        }
        if (gone) return
        setSizes(s)
        setDoc(out.doc)
        onLoad({ state: 'ready', pages: s.length })
      })
      .catch(() =>
        gone
          ? undefined
          : onLoad({
              state: 'error',
              message: 'The original pages could not be shown. The text is shown instead.',
            }),
      )
    return () => {
      gone = true
      opened?.destroy()
    }
    // onLoad is a fresh function on every render of the viewer; the document only depends on url
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  // ponytail: the width is measured once when the pages open; re-measure on resize if tablets
  // that rotate while reading need it.
  useEffect(() => {
    if (box.current) setWidth(box.current.clientWidth)
  }, [doc])

  return (
    <div ref={box} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <style>{TEXT_LAYER_CSS}</style>
      {doc &&
        width > 0 &&
        sizes.map((size, i) => (
          <div key={i}>
            <Page
              doc={doc}
              index={i}
              size={size}
              width={width * zoom}
              layerRef={(el) => layerRef(i, el)}
              onDrawn={(hasText) => onDrawn(i, hasText)}
            />
            {below(i)}
          </div>
        ))}
    </div>
  )
}

function Page({
  doc,
  index,
  size,
  width,
  layerRef,
  onDrawn,
}: {
  doc: PDFDocumentProxy
  index: number
  size: Size
  width: number
  layerRef: (el: HTMLDivElement | null) => void
  onDrawn: (hasText: boolean) => void
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const layer = useRef<HTMLDivElement | null>(null)
  const [near, setNear] = useState(index < 2)
  const scale = width / size.width

  useEffect(() => {
    if (near || !wrap.current || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true)
      },
      { rootMargin: '800px 0px' },
    )
    io.observe(wrap.current)
    return () => io.disconnect()
  }, [near])

  useEffect(() => {
    if (!near || !canvas.current || !layer.current) return
    let cancelled = false
    ;(async () => {
      const pdfjs = await import('pdfjs-dist')
      const page = await doc.getPage(index + 1)
      const viewport = page.getViewport({ scale })
      const ratio = window.devicePixelRatio || 1
      const c = canvas.current
      if (!c || cancelled) return
      c.width = Math.floor(viewport.width * ratio)
      c.height = Math.floor(viewport.height * ratio)
      const ctx = c.getContext('2d')
      if (!ctx) return
      await page.render({
        canvasContext: ctx,
        viewport,
        transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
      }).promise
      if (cancelled || !layer.current) return
      layer.current.replaceChildren()
      const text = await page.getTextContent()
      const tl = new pdfjs.TextLayer({
        textContentSource: text,
        container: layer.current,
        viewport,
      })
      await tl.render()
      if (!cancelled) onDrawn(text.items.some((t) => 'str' in t && t.str.trim() !== ''))
    })().catch(() => {})
    return () => {
      cancelled = true
    }
    // onDrawn changes every render; drawing depends only on the page and its size
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, doc, index, scale])

  return (
    <div
      ref={wrap}
      className="ctl-page"
      aria-label={`Page ${index + 1}`}
      style={
        {
          position: 'relative',
          width,
          height: size.height * scale,
          background: '#fff',
          boxShadow: '0 1px 4px rgba(0,0,0,.18)',
          '--scale-factor': scale,
          '--total-scale-factor': scale,
        } as CSSProperties
      }
    >
      <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block' }} />
      <div
        className="textLayer"
        ref={(el) => {
          layer.current = el
          layerRef(el)
        }}
      />
    </div>
  )
}
