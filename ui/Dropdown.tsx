import { useEffect, useRef, useState } from 'react'
import { colors, shadow } from './theme'

// A native <select>'s open popup is drawn by the OS, so its hover/selected row always uses the
// system's blue — CSS can't recolor it. This is a real DOM listbox instead, so it can use the
// app's amber highlight (see .dropdown-option:hover in index.css).
export function Dropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  minWidth,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  minWidth?: number
}) {
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const labelId = `dd-${label.replace(/\s+/g, '-').toLowerCase()}`

  useEffect(() => {
    if (!open) return
    function onClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const current = options.find((o) => o.value === value)

  return (
    <div
      ref={boxRef}
      style={{ position: 'relative', minWidth }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
    >
      <span
        id={labelId}
        style={{ display: 'block', fontSize: 15, fontWeight: 600, marginBottom: 4 }}
      >
        {label}
      </span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId}
        onClick={() => setOpen((o) => !o)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          width: '100%',
          height: 50,
          padding: '0 12px',
          fontSize: 16,
          fontWeight: 500,
          borderRadius: 9,
          border: `1px solid ${colors.borderStrong}`,
          background: '#fff',
          color: colors.ink,
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        {current?.label ?? ''}
        <span style={{ color: colors.secondary }}>▾</span>
      </button>
      {open && (
        <div
          role="listbox"
          aria-labelledby={labelId}
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 10,
            maxHeight: 280,
            overflowY: 'auto',
            background: '#fff',
            border: `1px solid ${colors.borderStrong}`,
            borderRadius: 10,
            boxShadow: shadow.lg,
            padding: 4,
          }}
        >
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className="dropdown-option"
              onClick={() => {
                onChange(o.value)
                setOpen(false)
              }}
              style={{
                display: 'block',
                width: '100%',
                padding: '11px 12px',
                fontSize: 16,
                fontWeight: 500,
                textAlign: 'left',
                border: 'none',
                borderRadius: 7,
                cursor: 'pointer',
                background: o.value === value ? colors.primaryTint : 'transparent',
                color: colors.ink,
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
