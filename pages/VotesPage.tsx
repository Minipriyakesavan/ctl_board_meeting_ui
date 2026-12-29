import { useEffect, useState } from 'react'
import { api, type Motion, type Persona } from '../api'
import { buttonStyle, cardStyle, colors, pill } from '../ui/theme'
import { CAN_EDIT_ROLES, ConfirmCheckbox, VoteCard } from './MeetingDetailPage'
import { PageLoading } from '../ui/Loading'

const inputStyle = {
  minHeight: 50,
  padding: '10px 14px',
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 9,
  fontSize: 16,
  fontFamily: 'inherit',
}

// Real voting (W5): secretary/chair opens a motion, directors cast real votes. Reuses
// MeetingDetailPage's VoteCard/ConfirmCheckbox unmodified — same backend paths, same shape.
export function VotesPage() {
  const [persona, setPersona] = useState<Persona | null>(null)
  const [personas, setPersonas] = useState<Persona[]>([])
  const [motions, setMotions] = useState<Motion[]>([])
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [proposer, setProposer] = useState('')
  const [seconder, setSeconder] = useState('')
  const [closesAt, setClosesAt] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')

  function load() {
    api.motions().then(setMotions)
  }
  useEffect(load, [])
  useEffect(() => {
    api.me().then(setPersona)
    api.personas().then(setPersonas)
  }, [])

  const canEdit = persona ? CAN_EDIT_ROLES.includes(persona.role) : false
  const directors = personas.filter((p) => p.votes)

  async function submit() {
    if (!title || !text || !proposer || !closesAt || !confirmed) return
    setError('')
    try {
      await api.createMotion({
        title,
        text,
        proposer,
        seconder: seconder || undefined,
        closes_at: new Date(closesAt).toISOString(),
      })
      setTitle('')
      setText('')
      setProposer('')
      setSeconder('')
      setClosesAt('')
      setConfirmed(false)
      setShowForm(false)
      load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the motion for a vote.')
    }
  }

  if (!persona) return <PageLoading />

  return (
    <main
      style={{
        maxWidth: 900,
        margin: '0 auto',
        padding: '32px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0 }}>Votes</h1>
        {canEdit && !showForm && (
          <button onClick={() => setShowForm(true)} style={buttonStyle()}>
            + New motion
          </button>
        )}
      </div>

      {showForm && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 20, fontWeight: 600 }}>New motion</div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Motion title"
            style={inputStyle}
          />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Motion text"
            rows={3}
            style={{ ...inputStyle, resize: 'vertical' }}
          />
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <select value={proposer} onChange={(e) => setProposer(e.target.value)} style={inputStyle}>
              <option value="">Proposed by…</option>
              {directors.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select value={seconder} onChange={(e) => setSeconder(e.target.value)} style={inputStyle}>
              <option value="">Seconded by… (optional)</option>
              {directors.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              style={inputStyle}
            />
          </div>
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed((c) => !c)}
            label="I confirm this motion is ready to open for a vote."
          />
          {error && <div style={{ color: pill.red.fg, fontSize: 15 }}>{error}</div>}
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={submit}
              disabled={!confirmed}
              style={{ ...buttonStyle(), opacity: confirmed ? 1 : 0.45 }}
            >
              Open for vote
            </button>
            <button onClick={() => setShowForm(false)} style={buttonStyle(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {motions.length === 0 && (
        <div style={{ fontSize: 17, color: colors.secondary }}>No motions yet.</div>
      )}

      {motions.map((m) => (
        <VoteCard
          key={m.id}
          row={{ agenda_id: m.id, agenda_title: m.title, motion: m }}
          persona={persona}
          onChanged={load}
        />
      ))}
    </main>
  )
}
