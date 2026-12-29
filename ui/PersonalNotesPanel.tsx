// Private notes for any logged-in persona: one note per agenda item + a general note.
// Nothing saves until "Save". Unsaved notes are typed in "My notes"; saved ones move to
// "My saved notes", where they can be edited or deleted. Version-checked so two tabs don't overwrite each
// other (409 → reload prompt).
import { useEffect, useState } from 'react'
import { api, type PersonalNotesData } from '../api'
import { cardStyle, colors } from './theme'

type AgendaEntry = { id: string | number; title: string }

const EMPTY: PersonalNotesData = { general: '', items: {} }
const GENERAL = 'general'

const button = {
  minHeight: 50,
  padding: '0 18px',
  borderRadius: 10,
  fontSize: 15,
  fontWeight: 600,
  cursor: 'pointer',
}
const outline = { ...button, border: `1px solid ${colors.borderStrong}`, background: '#fff' }
const noteText = {
  fontSize: 16,
  lineHeight: 1.5,
  whiteSpace: 'pre-wrap' as const,
  fontFamily: '"Source Serif 4", Georgia, serif',
}

function without(drafts: Record<string, string>, key: string) {
  const rest = { ...drafts }
  delete rest[key]
  return rest
}

// One copy of the notes for the page, shared by the "My notes" panel and "My saved notes".
export function usePersonalNotes(meetingId: string) {
  const [saved, setSaved] = useState<PersonalNotesData>(EMPTY)
  const [version, setVersion] = useState(0)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [hidden, setHidden] = useState(false)
  const [error, setError] = useState<{ text: string; conflict: boolean } | null>(null)

  useEffect(() => {
    api
      .myNotes(meetingId)
      .then((r) => {
        setVersion(r.version)
        setSaved(r.data as PersonalNotesData)
      })
      .catch((e: Error) => {
        if (e.message.includes('404') || e.message.includes('Not found')) setHidden(true)
      })
  }, [meetingId])

  const savedText = (key: string) => (key === GENERAL ? saved.general : (saved.items[key] ?? ''))

  // Saving '' deletes the note. Returns true once it is saved.
  async function save(key: string, text: string) {
    const next =
      key === GENERAL
        ? { ...saved, general: text }
        : { ...saved, items: { ...saved.items, [key]: text } }
    setSavingKey(key)
    setError(null)
    try {
      const r = await api.saveMyNotes(meetingId, version, next)
      setVersion(r.version)
      setSaved(next)
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not save.'
      // api.ts throws Error(body.detail || `Request failed: ${res.status}`)
      const conflict = msg.includes('Request failed: 409') || msg.toLowerCase().includes('conflict')
      setError({
        text: conflict ? 'Notes changed on another device. Reload to see the latest.' : msg,
        conflict,
      })
      return false
    } finally {
      setSavingKey(null)
    }
  }

  return { saved, savedText, save, savingKey, hidden, error }
}

export type NotesState = ReturnType<typeof usePersonalNotes>

function ErrorLine({ error }: { error: NotesState['error'] }) {
  if (!error) return null
  return (
    <span role="alert" style={{ fontSize: 15, color: '#A23B2A' }}>
      {error.text}
      {error.conflict && (
        <button
          onClick={() => window.location.reload()}
          style={{
            marginLeft: 10,
            fontSize: 14,
            cursor: 'pointer',
            border: `1px solid ${colors.borderStrong}`,
            borderRadius: 8,
            padding: '4px 10px',
            background: '#fff',
          }}
        >
          Reload
        </button>
      )}
    </span>
  )
}

// "Delete", then "Yes, delete" / "Cancel" — deleting can't be undone.
function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button
        style={{ ...outline, color: '#A23B2A' }}
        aria-label={label}
        onClick={() => setAsking(true)}
      >
        Delete
      </button>
    )
  return (
    <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ fontSize: 15 }}>Delete this note?</span>
      <button
        style={{ ...button, border: 'none', background: '#A23B2A', color: '#fff' }}
        onClick={() => {
          setAsking(false)
          onDelete()
        }}
      >
        Yes, delete
      </button>
      <button style={outline} onClick={() => setAsking(false)}>
        Cancel
      </button>
    </span>
  )
}

const textareaStyle = {
  ...noteText,
  padding: 12,
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 10,
  resize: 'vertical' as const,
  width: '100%',
  boxSizing: 'border-box' as const,
}
const labelStyle = { fontSize: 15, fontWeight: 600, color: colors.secondary }

// Text typed but not saved yet (key → text), with a warning before leaving the page.
function useDrafts() {
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const unsaved = Object.keys(drafts).length > 0
  useEffect(() => {
    if (!unsaved) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])
  return {
    drafts,
    set: (key: string, text: string) => setDrafts((d) => ({ ...d, [key]: text })),
    drop: (key: string) => setDrafts((d) => without(d, key)),
  }
}

const allNotes = (items: AgendaEntry[]) => [
  ...items.map((i) => ({
    key: String(i.id),
    title: i.title,
    placeholder: 'Your notes on this item…',
    rows: 3,
  })),
  {
    key: GENERAL,
    title: 'General notes',
    placeholder: 'Any other notes from this meeting…',
    rows: 4,
  },
]

// Extra general notes beyond the first: stored as items['extra_1'], items['extra_2'], …
function extraNums(saved: PersonalNotesData): number[] {
  return Object.keys(saved.items ?? {})
    .filter((k) => /^extra_\d+$/.test(k) && saved.items[k] !== '')
    .map((k) => parseInt(k.slice(6)))
    .sort((a, b) => a - b)
}

function extraEntry(n: number) {
  return {
    key: `extra_${n}`,
    title: `General notes (${n + 1})`,
    placeholder: 'Any other notes from this meeting…',
    rows: 4,
  }
}

// The right-hand panel: a box for each note not saved yet. Once saved, a note moves to
// "My saved notes" (where it can be edited or deleted).
export function PersonalNotesPanel({ notes, items }: { notes: NotesState; items: AgendaEntry[] }) {
  const { saved, savedText, save, savingKey, hidden, error } = notes
  const { drafts, set, drop } = useDrafts()
  const [justSaved, setJustSaved] = useState(false)
  const [newExtras, setNewExtras] = useState<number[]>([])

  if (hidden) return null
  const savedExtras = extraNums(saved)
  const open = [...allNotes(items), ...newExtras.map(extraEntry)].filter(
    (n) => savedText(n.key) === '',
  )
  const addNote = () =>
    setNewExtras((e) => [...e, Math.max(0, ...savedExtras, ...e) + 1])

  return (
    <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>Private notes</h2>
        <span style={{ fontSize: 14, color: colors.secondary }}>
          Private — only you can see these. Choose “Save” to keep a note.
        </span>
        {justSaved && (
          <span role="status" style={{ fontSize: 15, color: '#2E6B3A', fontWeight: 600 }}>
            Saved — it is in “My saved notes”.
          </span>
        )}
        <ErrorLine error={error} />
      </div>

      {open.length === 0 && (
        <div style={{ fontSize: 16, color: colors.secondary, lineHeight: 1.5 }}>
          All your notes for this meeting are saved. Edit or delete them in “My saved notes”.
        </div>
      )}
      {open.map((n) => {
        const text = drafts[n.key] ?? ''
        return (
          <div key={n.key} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label htmlFor={`note-${n.key}`} style={labelStyle}>
              {n.title}
            </label>
            <textarea
              id={`note-${n.key}`}
              rows={n.rows}
              style={textareaStyle}
              value={text}
              onChange={(e) => {
                setJustSaved(false)
                if (e.target.value) set(n.key, e.target.value)
                else drop(n.key)
              }}
              placeholder={n.placeholder}
            />
            <button
              style={{
                ...button,
                alignSelf: 'flex-start',
                border: 'none',
                background: colors.primary,
                color: '#fff',
              }}
              disabled={savingKey !== null || text.trim() === ''}
              aria-label={`Save note: ${n.title}`}
              onClick={async () => {
                if (await save(n.key, text)) {
                  drop(n.key)
                  setJustSaved(true)
                }
              }}
            >
              {savingKey === n.key ? 'Saving…' : 'Save'}
            </button>
          </div>
        )
      })}
      {!open.some((n) => n.key === GENERAL || n.key.startsWith('extra_')) && (
        <button style={{ ...outline, alignSelf: 'flex-start' }} onClick={addNote}>
          + Add another note
        </button>
      )}
    </section>
  )
}

// Every note saved for this meeting, with Edit and Delete — below the meeting, in the main column.
export function SavedNotesList({ notes, items }: { notes: NotesState; items: AgendaEntry[] }) {
  const { savedText, save, savingKey, hidden, error } = notes
  const { drafts, set, drop } = useDrafts()
  if (hidden) return null
  const entries = [...allNotes(items), ...extraNums(notes.saved).map(extraEntry)].filter(
    (n) => savedText(n.key) !== '',
  )

  return (
    <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>My saved notes</h2>
        <span style={{ fontSize: 14, color: colors.secondary }}>
          Private — only you can see these.
        </span>
        <ErrorLine error={error} />
      </div>
      {entries.length === 0 ? (
        <div style={{ fontSize: 16, color: colors.secondary }}>
          No saved notes yet. Notes you save in “Private notes” show here.
        </div>
      ) : (
        entries.map((n) => {
          const editing = n.key in drafts
          const text = drafts[n.key] ?? ''
          return (
            <div
              key={n.key}
              style={{
                borderTop: `1px solid ${colors.border}`,
                paddingTop: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <label htmlFor={`saved-${n.key}`} style={labelStyle}>
                {n.title}
              </label>
              {editing ? (
                <>
                  <textarea
                    id={`saved-${n.key}`}
                    rows={n.rows}
                    style={textareaStyle}
                    value={text}
                    onChange={(e) => set(n.key, e.target.value)}
                  />
                  <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button
                      style={{
                        ...button,
                        border: 'none',
                        background: colors.primary,
                        color: '#fff',
                      }}
                      disabled={
                        savingKey !== null || text.trim() === '' || text === savedText(n.key)
                      }
                      aria-label={`Save changes: ${n.title}`}
                      onClick={async () => {
                        if (await save(n.key, text)) drop(n.key)
                      }}
                    >
                      {savingKey === n.key ? 'Saving…' : 'Save'}
                    </button>
                    <button style={outline} onClick={() => drop(n.key)}>
                      Cancel
                    </button>
                  </span>
                </>
              ) : (
                <span
                  style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}
                >
                  <span style={{ ...noteText, flex: '1 1 300px' }}>{savedText(n.key)}</span>
                  <span
                    style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}
                  >
                    <button
                      style={outline}
                      aria-label={`Edit saved note: ${n.title}`}
                      onClick={() => set(n.key, savedText(n.key))}
                    >
                      Edit
                    </button>
                    <DeleteButton
                      label={`Delete saved note: ${n.title}`}
                      onDelete={() => save(n.key, '')}
                    />
                  </span>
                </span>
              )}
            </div>
          )
        })
      )}
    </section>
  )
}
