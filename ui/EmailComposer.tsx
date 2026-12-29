// The parts every email composer shares (Invite the board, Send a message): who it goes to —
// all board members, chosen members, guest email addresses — the attached files, and a review
// of both before sending.
import { useEffect, useRef, useState } from 'react'
import { api, type Recipients } from '../api'
import { buttonStyle, colors } from './theme'

export type Member = { id: string; name: string; role: string }
export const NO_ONE_YET: Recipients = { to: 'all', user_ids: [], external: [] }
// Same rules as the server: board-report file types, at most 10 files and 15 MB together.
export const ACCEPT = '.pdf,.docx,.xlsx,.xls,.pptx'
export const MAX_FILES = 10
export const MAX_TOTAL = 15 * 1024 * 1024
const EMAIL = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/

export const fileSize = (n: number) =>
  n >= 1024 * 1024
    ? `${(n / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`

/** Active board members other than the person sending. null while loading. */
export function useBoardMembers(): Member[] | null {
  const [members, setMembers] = useState<Member[] | null>(null)
  useEffect(() => {
    Promise.all([api.me(), api.users()])
      .then(([me, users]) =>
        setMembers(
          users
            .filter((u) => u.active && u.id !== me.id)
            .map((u) => ({ id: u.id, name: u.name, role: u.role })),
        ),
      )
      .catch(() => setMembers([]))
  }, [])
  return members
}

/** Something to send to? Everyone, or at least one chosen member or guest. */
export const hasRecipients = (r: Recipients) =>
  r.to === 'all' || r.user_ids.length > 0 || r.external.length > 0

/** Files that break the limits, said plainly; '' when they are fine. */
export function filesProblem(files: File[]): string {
  if (files.length > MAX_FILES) return `Attach at most ${MAX_FILES} files.`
  const total = files.reduce((n, f) => n + f.size, 0)
  if (total > MAX_TOTAL)
    return `The files add up to ${fileSize(total)}, more than the 15 MB an email can carry. Remove a file or attach a smaller copy.`
  return ''
}

const heading = { fontSize: 16, fontWeight: 600 } as const
const choice = (on: boolean) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  minHeight: 50,
  padding: '0 14px',
  borderRadius: 10,
  border: `2px solid ${on ? colors.primary : colors.borderStrong}`,
  background: on ? colors.primaryTint : '#fff',
  fontSize: 16,
  cursor: 'pointer',
})
const box = { width: 26, height: 26, margin: 0, flex: 'none' } as const
const removeStyle = {
  ...buttonStyle(false),
  minHeight: 50,
  padding: '0 14px',
  fontSize: 15,
} as const

export function RecipientPicker({
  members,
  value,
  onChange,
}: {
  members: Member[] | null
  value: Recipients
  onChange: (r: Recipients) => void
}) {
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')

  function toggle(id: string) {
    const ids = value.user_ids.includes(id)
      ? value.user_ids.filter((x) => x !== id)
      : [...value.user_ids, id]
    onChange({ ...value, user_ids: ids })
  }

  function addGuests() {
    const parts = typed
      .split(/[\s,;]+/)
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean)
    if (!parts.length) return
    const bad = parts.find((p) => !EMAIL.test(p))
    if (bad) {
      setError(`“${bad}” is not an email address. Check it and try again.`)
      return
    }
    setError('')
    setTyped('')
    onChange({ ...value, external: [...new Set([...value.external, ...parts])] })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        role="radiogroup"
        aria-label="Who it goes to"
        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
      >
        <span style={heading}>Who it goes to</span>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label style={choice(value.to === 'all')}>
            <input
              type="radio"
              name="recipients"
              checked={value.to === 'all'}
              onChange={() => onChange({ ...value, to: 'all' })}
              style={box}
            />
            All board members{members ? ` (${members.length})` : ''}
          </label>
          <label style={choice(value.to === 'selected')}>
            <input
              type="radio"
              name="recipients"
              checked={value.to === 'selected'}
              onChange={() => onChange({ ...value, to: 'selected' })}
              style={box}
            />
            Only the members I choose
          </label>
        </div>
      </div>
      {value.to === 'selected' && (
        <fieldset
          style={{
            border: `1px solid ${colors.border}`,
            borderRadius: 12,
            padding: '10px 14px',
            margin: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: 6,
          }}
        >
          <legend style={{ ...heading, padding: '0 6px' }}>
            Choose the members ({value.user_ids.length} chosen)
          </legend>
          {members === null && <span style={{ fontSize: 16 }}>Loading the board…</span>}
          {!!members?.length && (
            // Ticks every member at once (then untick the few to leave out); guests stay as they are.
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                minHeight: 50,
                fontSize: 16,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={members.every((m) => value.user_ids.includes(m.id))}
                onChange={(e) =>
                  onChange({ ...value, user_ids: e.target.checked ? members.map((m) => m.id) : [] })
                }
                style={box}
              />
              Everyone
            </label>
          )}
          {members?.map((m) => (
            <label
              key={m.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                minHeight: 50,
                fontSize: 16,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={value.user_ids.includes(m.id)}
                onChange={() => toggle(m.id)}
                style={box}
              />
              <span>
                <strong>{m.name}</strong>{' '}
                <span style={{ color: colors.secondary }}>· {m.role}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label htmlFor="guest-email" style={heading}>
          Guests outside the board (optional)
        </label>
        <span style={{ fontSize: 15, color: colors.secondary }}>
          People without an account in the app get it by email only.
        </span>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            id="guest-email"
            type="email"
            value={typed}
            onChange={(e) => (setTyped(e.target.value), setError(''))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addGuests()
              }
            }}
            placeholder="name@example.com"
            style={{
              flex: '1 1 260px',
              minHeight: 50,
              fontSize: 16,
              padding: '0 14px',
              borderRadius: 10,
              border: `1px solid ${colors.borderStrong}`,
              fontFamily: 'inherit',
            }}
          />
          <button type="button" style={buttonStyle(false)} onClick={addGuests}>
            + Add guest
          </button>
        </div>
        {error && (
          <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
            {error}
          </p>
        )}
        {value.external.length > 0 && (
          <ul
            aria-label="Guests"
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {value.external.map((e) => (
              <li
                key={e}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  fontSize: 16,
                }}
              >
                <span style={{ flex: '1 1 220px', overflowWrap: 'anywhere' }}>{e}</span>
                <button
                  type="button"
                  aria-label={`Remove ${e}`}
                  style={removeStyle}
                  onClick={() =>
                    onChange({ ...value, external: value.external.filter((x) => x !== e) })
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function AttachmentPicker({
  files,
  onChange,
}: {
  files: File[]
  onChange: (f: File[]) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const problem = filesProblem(files)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={heading}>Attached files (optional)</span>
      <span style={{ fontSize: 15, color: colors.secondary }}>
        PDF, Word, Excel or PowerPoint; up to {MAX_FILES} files and 15 MB together. They go with
        every email and can be opened on the Messages page.
      </span>
      {files.length > 0 && (
        <ul
          aria-label="Attached files"
          style={{
            listStyle: 'none',
            padding: 0,
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                fontSize: 16,
              }}
            >
              <span style={{ flex: '1 1 220px', overflowWrap: 'anywhere' }}>
                📎 {f.name} <span style={{ color: colors.secondary }}>({fileSize(f.size)})</span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                style={removeStyle}
                onClick={() => onChange(files.filter((_, j) => j !== i))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        aria-label="Choose files to attach"
        style={{ display: 'none' }}
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? [])
          const have = new Set(files.map((f) => `${f.name}:${f.size}`))
          onChange([...files, ...picked.filter((f) => !have.has(`${f.name}:${f.size}`))])
          e.target.value = '' // the same file can be chosen again after removing it
        }}
      />
      <button
        type="button"
        style={{ ...buttonStyle(), alignSelf: 'flex-start' }}
        onClick={() => input.current?.click()}
      >
        + Attach files
      </button>
      {problem && (
        <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
          {problem}
        </p>
      )}
    </div>
  )
}

/** What will be sent, to whom and with which files — shown before the final Send. */
export function SendReview({
  members,
  value,
  files,
  lines = [],
}: {
  members: Member[] | null
  value: Recipients
  files: File[]
  lines?: [string, string][]
}) {
  const chosen =
    value.to === 'all'
      ? (members ?? [])
      : (members ?? []).filter((m) => value.user_ids.includes(m.id))
  const row = {
    display: 'grid',
    gridTemplateColumns: 'minmax(120px, 170px) 1fr',
    gap: 12,
    fontSize: 16,
    lineHeight: 1.5,
  } as const
  return (
    <section
      aria-label="Check before sending"
      style={{
        border: `2px solid ${colors.primary}`,
        background: colors.primaryTint,
        borderRadius: 12,
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 600 }}>Check before sending</div>
      {lines.map(([k, v]) => (
        <div key={k} style={row}>
          <strong>{k}</strong>
          <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{v}</span>
        </div>
      ))}
      <div style={row}>
        <strong>Board members</strong>
        <span>
          {value.to === 'all' && 'All board members'}
          {value.to === 'all' && chosen.length > 0 && ` (${chosen.length}): `}
          {chosen.length
            ? chosen.map((m) => m.name).join(', ')
            : value.to === 'selected'
              ? 'None'
              : ''}
        </span>
      </div>
      <div style={row}>
        <strong>Guests (email only)</strong>
        <span style={{ overflowWrap: 'anywhere' }}>
          {value.external.length ? value.external.join(', ') : 'None'}
        </span>
      </div>
      <div style={row}>
        <strong>Files</strong>
        <span>
          {files.length
            ? files.map((f) => `${f.name} (${fileSize(f.size)})`).join(', ')
            : 'No files attached'}
        </span>
      </div>
    </section>
  )
}
