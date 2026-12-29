// The chair or secretary uploads the agenda file; the items found in it are shown for checking,
// and only the ticked ones are added. Sits at the top of the agenda editor so it's easy to find.
import { useRef, useState } from 'react'
import { addImportedItems, importAgendaFile, type ImportedItem } from '../api'
import { agendaTypeColor, fmMinutes } from './date'
import { buttonStyle, colors } from './theme'
import { Collapsible } from './Collapsible'
import { BusyText } from './Loading'

export function AgendaUpload({
  meetingId,
  existingCount,
  onAdded,
}: {
  meetingId: string
  existingCount: number
  onAdded: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [preview, setPreview] = useState<{ name: string; items: ImportedItem[] } | null>(null)
  const [ticked, setTicked] = useState<boolean[]>([])

  async function upload(file: File) {
    setBusy(true)
    setError('')
    setDone('')
    try {
      const r = await importAgendaFile(meetingId, file)
      setPreview({ name: r.file.name, items: r.items })
      setTicked(r.items.map(() => true))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The agenda could not be uploaded.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function add() {
    if (!preview) return
    const chosen = preview.items.filter((_, i) => ticked[i])
    setBusy(true)
    setError('')
    try {
      const r = await addImportedItems(meetingId, chosen, preview.name)
      setDone(
        `${r.added} item${r.added === 1 ? '' : 's'} added from “${preview.name}”. ` +
          'Check each one below (change any presenter or time with Edit), then publish the agenda.',
      )
      setPreview(null)
      onAdded()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The items could not be added.')
    } finally {
      setBusy(false)
    }
  }

  const count = ticked.filter(Boolean).length

  return (
    <section aria-label="Upload the agenda">
      <Collapsible
        title="Upload the agenda"
        style={{ background: colors.primaryTint, borderColor: colors.primary }}
      >
        {!preview && (
          <>
            <div style={{ fontSize: 17, lineHeight: 1.5 }}>
              Choose your agenda file (Word or PDF). The app reads the items from it and shows them
              here so you can check them before they are added.
            </div>
            <input
              ref={input}
              type="file"
              accept=".docx,.doc,.pdf"
              aria-label="Agenda file"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) upload(f)
              }}
            />
            <button
              style={{ ...buttonStyle(true), alignSelf: 'flex-start' }}
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <BusyText busy={busy} onDark>
                {busy ? 'Reading the agenda…' : 'Upload agenda file'}
              </BusyText>
            </button>
          </>
        )}

        {preview && (
          <>
            <div style={{ fontSize: 17, lineHeight: 1.5 }}>
              We found <strong>{preview.items.length} items</strong> in “{preview.name}”. Untick any
              line that isn’t an agenda item, then add them.
              {existingCount > 0 &&
                ` They go after the ${existingCount} item${existingCount === 1 ? '' : 's'} already on the agenda.`}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {preview.items.map((it, i) => {
                const ty = agendaTypeColor[it.type] ?? agendaTypeColor.information
                return (
                  <label
                    key={i}
                    style={{
                      display: 'flex',
                      gap: 14,
                      alignItems: 'center',
                      background: '#fff',
                      border: `1px solid ${colors.border}`,
                      borderRadius: 10,
                      padding: '12px 16px',
                      cursor: 'pointer',
                      opacity: ticked[i] ? 1 : 0.6,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={ticked[i] ?? false}
                      onChange={() => setTicked((t) => t.map((v, j) => (j === i ? !v : v)))}
                      style={{ width: 26, height: 26, flexShrink: 0 }}
                    />
                    <span
                      style={{
                        flex: '1 1 260px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <span style={{ fontSize: 17, fontWeight: 600 }}>{it.title}</span>
                      <span style={{ fontSize: 15, color: colors.secondary }}>
                        {it.presenter} · {fmMinutes(it.minutes)}
                        {!it.minutes_given && ' (no time in the file — change it after adding)'}
                      </span>
                    </span>
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        padding: '3px 11px',
                        borderRadius: 14,
                        color: ty.fg,
                        background: ty.bg,
                        flexShrink: 0,
                      }}
                    >
                      {ty.label}
                    </span>
                  </label>
                )
              })}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button style={buttonStyle(true)} disabled={busy || count === 0} onClick={add}>
                {busy ? 'Adding…' : `Add ${count} item${count === 1 ? '' : 's'} to the agenda`}
              </button>
              <button style={buttonStyle(false)} disabled={busy} onClick={() => setPreview(null)}>
                Cancel
              </button>
            </div>
          </>
        )}

        {done && (
          <div
            role="status"
            style={{ fontSize: 17, lineHeight: 1.5, color: '#2E6B3A', fontWeight: 600 }}
          >
            {done}
          </div>
        )}
        {error && (
          <p role="alert" style={{ color: '#A23B2A', fontSize: 16, margin: 0 }}>
            {error}
          </p>
        )}
      </Collapsible>
    </section>
  )
}
