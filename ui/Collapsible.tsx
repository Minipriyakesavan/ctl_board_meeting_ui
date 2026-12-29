// A card that folds away from its heading (long pages and tabs). The browser's own
// <details>/<summary>: keyboard and screen readers work without extra code. Starts closed
// (client request, 17 Dec 2026), except when the page's #link points at it or into it.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cardStyle, colors } from './theme'

export function Collapsible({
  title,
  children,
  defaultOpen = false,
  openWhen = false,
  openOn,
  extra,
  style,
  id,
  tour,
}: {
  title: ReactNode
  children: ReactNode
  defaultOpen?: boolean
  openWhen?: boolean // opens each time this turns true (e.g. something now waits here); can be closed
  openOn?: unknown // opens whenever this value changes (e.g. an item was added to the list)
  extra?: ReactNode // beside the heading (a status pill), still visible when folded
  style?: CSSProperties
  id?: string
  tour?: string // data-tour target for the guided tour
}) {
  const [open, setOpen] = useState(defaultOpen)
  const me = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (openWhen) setOpen(true)
  }, [openWhen])
  const seen = useRef(openOn)
  useEffect(() => {
    if (seen.current === openOn) return
    seen.current = openOn
    setOpen(true)
  }, [openOn])
  useEffect(() => {
    // A link like …#report or #minutes: open when it points at this card, into it, or around it.
    const check = () => {
      const target = window.location.hash && document.getElementById(window.location.hash.slice(1))
      const el = me.current
      if (target && el && (el === target || el.contains(target) || target.contains(el)))
        setOpen(true)
    }
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [])
  return (
    <details
      ref={me}
      id={id}
      data-tour={tour}
      open={open}
      // Opened from outside (reveal(): a #link, "Show me where", the tour): keep the state in step.
      onToggle={(e) => setOpen(e.currentTarget.open)}
      style={{ ...cardStyle, ...style }}
    >
      <summary
        // Held in state (not left to the browser), so the heading always says Open or Close right.
        onClick={(e) => {
          e.preventDefault()
          setOpen((o) => !o)
        }}
        style={{
          minHeight: 50,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          cursor: 'pointer',
          listStyle: 'none',
        }}
      >
        <span style={{ fontSize: 20, fontWeight: 600, flex: '1 1 auto' }}>{title}</span>
        {extra}
        <span style={{ fontSize: 15, color: colors.primary, fontWeight: 600, flexShrink: 0 }}>
          {open ? 'Close ▲' : 'Open ▼'}
        </span>
      </summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        {children}
      </div>
    </details>
  )
}
