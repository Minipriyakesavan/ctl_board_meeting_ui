import { useId, useState } from 'react'
import { colors } from './theme'

// Eye / eye-with-slash, drawn inline (no icon library, nothing loaded from a CDN).
// Crossed eye = password hidden; open eye = password shown (client preference).
function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <line x1="3" y1="21" x2="21" y2="3" />}
    </svg>
  )
}

// A labelled text input: large type and touch target for older users (CLAUDE.md design rules).
// Password fields get a show/hide button so people can check what they typed.
export function Field({
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  hint,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: 'text' | 'email' | 'password' | 'tel' | 'date'
  autoComplete?: string
  hint?: string
}) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const isPassword = type === 'password'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor={id} style={{ fontSize: 16, fontWeight: 600 }}>
        {label}
      </label>
      <div style={{ position: 'relative', display: 'flex' }}>
        <input
          id={id}
          type={isPassword && shown ? 'text' : type}
          value={value}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          style={{
            flex: 1,
            minHeight: 50,
            padding: isPassword ? '0 56px 0 14px' : '0 14px',
            fontSize: 17,
            borderRadius: 10,
            border: `1px solid ${colors.borderStrong}`,
            fontFamily: 'inherit',
          }}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-controls={id}
            title={shown ? 'Hide password' : 'Show password'}
            style={{
              position: 'absolute',
              right: 3,
              top: 3,
              bottom: 3,
              width: 48,
              display: 'grid',
              placeItems: 'center',
              border: 'none',
              borderRadius: 8,
              background: 'transparent',
              color: colors.secondary,
              cursor: 'pointer',
            }}
          >
            <EyeIcon crossed={!shown} />
          </button>
        )}
      </div>
      {hint && <span style={{ fontSize: 15, color: colors.secondary }}>{hint}</span>}
    </div>
  )
}

export function ErrorText({ children }: { children: string }) {
  return children ? (
    <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
      {children}
    </p>
  ) : null
}
