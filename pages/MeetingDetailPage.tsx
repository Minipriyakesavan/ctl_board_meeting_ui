import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  api,
  type AgendaItem,
  type AgendaSuggestion,
  type Meeting,
  type Minutes,
  type Persona,
  type VoteRow,
} from '../api'
import { buttonStyle, cardStyle, colors, pill } from '../ui/theme'
import { StatusPill } from '../ui/StatusPill'
import { agendaTypeColor, dateLong, dateTile, fmMinutes } from '../ui/date'
import { Loading, PageLoading } from '../ui/Loading'

type Tab = 'agenda' | 'minutes' | 'votes'

export const CAN_EDIT_ROLES = ['Board chair', 'Board secretary']
const EXT_COLOR: Record<string, { fg: string; bg: string }> = {
  PDF: { fg: '#A23B2A', bg: '#F7E4DF' },
  DOCX: { fg: '#2F5D8A', bg: '#E3ECF5' },
  XLSX: { fg: '#2E6B3A', bg: '#E2F0E4' },
  PPTX: { fg: '#8A5A12', bg: '#F6EBD3' },
}

export function ConfirmCheckbox({
  checked,
  onToggle,
  label,
}: {
  checked: boolean
  onToggle: () => void
  label: string
}) {
  return (
    // A button that screen readers announce as a checkbox, ticked or not (23 Dec 2026).
    <button
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '14px 16px',
        borderRadius: 12,
        border: `2px solid ${checked ? colors.primary : colors.borderStrong}`,
        background: checked ? colors.primaryTint : '#fff',
        cursor: 'pointer',
        textAlign: 'left',
        width: 'fit-content',
      }}
    >
      <span
        style={{
          width: 26,
          height: 26,
          borderRadius: 6,
          border: `2px solid ${colors.primary}`,
          background: checked ? colors.primary : '#fff',
          color: '#fff',
          display: 'grid',
          placeItems: 'center',
          fontSize: 16,
          flexShrink: 0,
        }}
      >
        {checked ? '✓' : ''}
      </span>
      <span style={{ fontSize: 16, lineHeight: 1.45 }}>{label}</span>
    </button>
  )
}

function AgendaItemRow({
  item,
  index,
  total,
  canEdit,
  published,
  vote,
  onMove,
  onRenamed,
  onDragStart,
  onDragOver,
  onDrop,
}: {
  item: AgendaItem
  index: number
  total: number
  canEdit: boolean
  published: boolean
  vote: VoteRow | undefined
  onMove: (from: number, to: number) => void
  onRenamed: (itemId: string, title: string) => void
  onDragStart: () => void
  onDragOver: () => void
  onDrop: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(item.title)
  const navigate = useNavigate()
  const ty = agendaTypeColor[item.type]

  async function saveEdit() {
    if (!title.trim()) return
    onRenamed(item.id, title.trim())
    setEditing(false)
  }

  const voteLabel = !vote?.motion
    ? item.type === 'decision'
      ? 'Open a motion'
      : null
    : vote.motion.status === 'open'
      ? 'Go to the vote'
      : 'See the vote result'

  return (
    <div
      draggable={canEdit && !published}
      onDragStart={onDragStart}
      onDragOver={(e) => {
        e.preventDefault()
        onDragOver()
      }}
      onDrop={(e) => {
        e.preventDefault()
        onDrop()
      }}
      style={{
        ...cardStyle,
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {canEdit && !published && (
          <span
            title="Drag to move"
            style={{
              cursor: 'grab',
              color: '#8A8F95',
              fontSize: 20,
              lineHeight: '32px',
              userSelect: 'none',
            }}
          >
            ⠿
          </span>
        )}
        <span
          style={{
            width: 32,
            height: 32,
            borderRadius: '50%',
            background: colors.primaryTint,
            color: colors.primary,
            display: 'grid',
            placeItems: 'center',
            fontWeight: 600,
            fontSize: 15,
            flexShrink: 0,
          }}
        >
          {index + 1}
        </span>
        <div
          style={{
            flex: '1 1 260px',
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          {editing ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                style={{
                  flex: '1 1 200px',
                  padding: '8px 10px',
                  fontSize: 16,
                  border: `1px solid ${colors.borderStrong}`,
                  borderRadius: 8,
                }}
              />
              <button
                onClick={saveEdit}
                style={{ ...buttonStyle(), minHeight: 40, padding: '0 14px', fontSize: 14 }}
              >
                Save
              </button>
            </div>
          ) : (
            <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>{item.title}</span>
          )}
          <span style={{ fontSize: 15, color: colors.secondary }}>
            {item.presenter} · {fmMinutes(item.minutes)}
          </span>
          {item.docs && item.docs.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {item.docs.map((d) => {
                const ext = EXT_COLOR[d.type] ?? EXT_COLOR.PDF
                return (
                  <span
                    key={d.name}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '4px 10px 4px 4px',
                      border: `1px solid ${colors.border}`,
                      borderRadius: 9,
                      background: '#FAFBFC',
                      fontSize: 15,
                    }}
                  >
                    <span
                      style={{
                        width: 26,
                        height: 30,
                        borderRadius: 4,
                        background: ext.bg,
                        color: ext.fg,
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 9,
                        fontWeight: 600,
                      }}
                    >
                      {d.type}
                    </span>
                    <span style={{ color: colors.primary, textDecoration: 'underline' }}>
                      {d.name}
                    </span>
                    {d.updated && (
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          padding: '2px 9px',
                          borderRadius: 14,
                          color: pill.amber.fg,
                          background: pill.amber.bg,
                        }}
                      >
                        Updated {d.updated}
                      </span>
                    )}
                  </span>
                )
              })}
            </div>
          )}
        </div>
        {ty && (
          <span
            style={{
              fontSize: 14,
              fontWeight: 600,
              padding: '3px 11px',
              borderRadius: 14,
              color: ty.fg,
              background: ty.bg,
            }}
          >
            {ty.label}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {canEdit && !published && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              aria-label="Move up"
              disabled={index === 0}
              onClick={() => onMove(index, index - 1)}
              style={{
                width: 46,
                height: 46,
                border: `1px solid ${colors.borderStrong}`,
                borderRadius: 9,
                background: '#fff',
                fontSize: 18,
                cursor: index === 0 ? 'not-allowed' : 'pointer',
                opacity: index === 0 ? 0.35 : 1,
              }}
            >
              ↑
            </button>
            <button
              aria-label="Move down"
              disabled={index === total - 1}
              onClick={() => onMove(index, index + 1)}
              style={{
                width: 46,
                height: 46,
                border: `1px solid ${colors.borderStrong}`,
                borderRadius: 9,
                background: '#fff',
                fontSize: 18,
                cursor: index === total - 1 ? 'not-allowed' : 'pointer',
                opacity: index === total - 1 ? 0.35 : 1,
              }}
            >
              ↓
            </button>
          </div>
        )}
        {canEdit && !published && !editing && (
          <button
            onClick={() => setEditing(true)}
            style={{
              minHeight: 46,
              padding: '0 16px',
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: 9,
              background: '#fff',
              fontSize: 15,
              cursor: 'pointer',
            }}
          >
            Edit
          </button>
        )}
        <button
          onClick={() => navigate('/chat')}
          style={{
            minHeight: 46,
            padding: '0 16px',
            border: `1px solid ${colors.borderStrong}`,
            borderRadius: 9,
            background: '#fff',
            fontSize: 15,
            cursor: 'pointer',
          }}
        >
          Summarize my notes on this item
        </button>
        {voteLabel && (
          <Link
            to="#votes"
            onClick={(e) => e.preventDefault()}
            style={{
              minHeight: 46,
              display: 'inline-flex',
              alignItems: 'center',
              padding: '0 16px',
              border: `1px solid ${colors.primary}`,
              borderRadius: 9,
              background: '#fff',
              color: colors.primary,
              fontSize: 15,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            {voteLabel}
          </Link>
        )}
      </div>
    </div>
  )
}

function AgendaTab({
  meeting,
  canEdit,
  votes,
  onReload,
}: {
  meeting: Meeting
  canEdit: boolean
  votes: VoteRow[]
  onReload: () => void
}) {
  const [confirmed, setConfirmed] = useState(false)
  const [suggestions, setSuggestions] = useState<AgendaSuggestion[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const dragFrom = useRef<number | null>(null)

  const total = meeting.agenda.reduce((sum, item) => sum + item.minutes, 0)
  const length = 180
  const over = total > length
  const voteByAgenda = new Map(votes.map((v) => [v.agenda_id, v]))

  async function move(from: number, to: number) {
    if (to < 0 || to >= meeting.agenda.length) return
    await api.moveAgendaItem(meeting.id, from, to)
    onReload()
  }

  async function rename(itemId: string, title: string) {
    await api.updateAgendaItem(meeting.id, itemId, title)
    onReload()
  }

  async function loadSuggestions() {
    if (suggestions) {
      setSuggestions(null)
      return
    }
    setSuggestions(await api.agendaSuggestions(meeting.id))
  }

  async function accept(sugId: string) {
    await api.acceptSuggestion(meeting.id, sugId)
    setSuggestions((s) => s?.filter((x) => x.id !== sugId) ?? null)
    onReload()
  }

  async function addItem() {
    if (!newTitle.trim()) return
    await api.addAgendaItem(meeting.id, newTitle.trim())
    setNewTitle('')
    setAdding(false)
    onReload()
  }

  async function publish() {
    await api.publishAgenda(meeting.id)
    onReload()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
          <StatusPill label={meeting.published ? 'Agenda published' : 'Draft, not yet published'} />
          <span style={{ fontSize: 16 }}>
            {meeting.published
              ? 'Everyone on the board can read this agenda.'
              : canEdit
                ? 'You can change this agenda. Everyone else can read it once it is published.'
                : 'You can read this agenda once it is published.'}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 17, fontWeight: 600 }}>
            Total time: {fmMinutes(total)} of {fmMinutes(length)}
          </span>
          <span style={{ fontSize: 16, fontWeight: 600, color: over ? '#A23B2A' : '#2E6B3A' }}>
            {over
              ? `${fmMinutes(total - length)} over the meeting length`
              : `${fmMinutes(length - total)} to spare`}
          </span>
        </div>
        <div style={{ height: 12, borderRadius: 6, background: '#EEF0F3', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${Math.min(100, (total / length) * 100)}%`,
              background: over ? '#A23B2A' : colors.primary,
            }}
          />
        </div>
      </div>

      {canEdit && !meeting.published && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button onClick={loadSuggestions} style={{ ...buttonStyle(false), minHeight: 50 }}>
            Suggest agenda
          </button>
          <button
            onClick={() => setAdding((a) => !a)}
            style={{
              minHeight: 46,
              padding: '0 16px',
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: 9,
              background: '#fff',
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            + Add an agenda item
          </button>
          <span style={{ fontSize: 15, color: colors.secondary }}>
            Drag an item to change the order, or use the arrows.
          </span>
        </div>
      )}

      {adding && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            autoFocus
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Agenda item title"
            style={{
              flex: '1 1 260px',
              height: 50,
              padding: '0 14px',
              fontSize: 16,
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: 9,
            }}
          />
          <button onClick={addItem} style={{ ...buttonStyle(), minHeight: 50 }}>
            Add
          </button>
        </div>
      )}

      {suggestions && (
        <div
          style={{
            background: colors.primaryTint,
            border: '1px solid #C9D8EE',
            borderRadius: 14,
            padding: '22px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 20, fontWeight: 600 }}>Suggested by the assistant</div>
            <div style={{ fontSize: 16, color: '#3B4046', lineHeight: 1.5 }}>
              Made from open action items, plan items that are at risk or changed, and unfinished
              business from the Q3 meeting. Nothing is added until you accept it.
            </div>
          </div>
          {suggestions.length === 0 ? (
            <div style={{ fontSize: 16, color: colors.primary, fontWeight: 500 }}>
              You have dealt with every suggestion.
            </div>
          ) : (
            suggestions.map((s) => {
              const ty = agendaTypeColor[s.type]
              return (
                <div
                  key={s.id}
                  style={{
                    background: '#fff',
                    border: '1px solid #E1EAF6',
                    borderRadius: 12,
                    padding: '16px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ flex: '1 1 260px', fontSize: 18, fontWeight: 600 }}>
                      {s.title}
                    </span>
                    {ty && (
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          padding: '3px 11px',
                          borderRadius: 14,
                          color: ty.fg,
                          background: ty.bg,
                        }}
                      >
                        {ty.label}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 15, color: colors.secondary }}>
                    Presenter: {s.presenter_name} · {fmMinutes(s.minutes)}
                  </span>
                  <div style={{ fontSize: 16, lineHeight: 1.5 }}>
                    <span style={{ fontWeight: 600 }}>Why it was suggested: </span>
                    {s.why}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      onClick={() => accept(s.id)}
                      style={{ ...buttonStyle(), minHeight: 48, fontSize: 15 }}
                    >
                      Accept
                    </button>
                    <button
                      onClick={() =>
                        setSuggestions((cur) => cur?.filter((x) => x.id !== s.id) ?? null)
                      }
                      style={{
                        minHeight: 46,
                        padding: '0 16px',
                        border: `1px solid ${colors.borderStrong}`,
                        borderRadius: 9,
                        background: '#fff',
                        fontSize: 15,
                        cursor: 'pointer',
                      }}
                    >
                      Not needed
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {meeting.agenda.map((item, i) => (
          <AgendaItemRow
            key={item.id}
            item={item}
            index={i}
            total={meeting.agenda.length}
            canEdit={canEdit}
            published={!!meeting.published}
            vote={voteByAgenda.get(item.id)}
            onMove={move}
            onRenamed={rename}
            onDragStart={() => {
              dragFrom.current = i
            }}
            onDragOver={() => {}}
            onDrop={() => {
              if (dragFrom.current != null && dragFrom.current !== i) move(dragFrom.current, i)
              dragFrom.current = null
            }}
          />
        ))}
      </div>

      {canEdit && !meeting.published && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 20, fontWeight: 600 }}>Publish the agenda</div>
          <div style={{ fontSize: 16, color: colors.secondary, lineHeight: 1.5 }}>
            When you publish, everyone on the board gets an email with the agenda and its papers.
            The home page shows it straight away.
          </div>
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed((c) => !c)}
            label="I confirm this agenda is ready to send to the board."
          />
          <button
            onClick={publish}
            disabled={!confirmed}
            style={{ ...buttonStyle(), width: 'fit-content', opacity: confirmed ? 1 : 0.45 }}
          >
            Publish agenda
          </button>
        </div>
      )}
    </div>
  )
}

export function VoteCard({
  row,
  persona,
  onChanged,
}: {
  row: VoteRow
  persona: Persona
  onChanged: () => void
}) {
  const m = row.motion
  const [choice, setChoice] = useState<'for' | 'against' | 'abstain' | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [closeConfirmed, setCloseConfirmed] = useState(false)

  if (!m) {
    return (
      <div
        style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}
      >
        <StatusPill label="No vote yet" />
        <span style={{ flex: '1 1 260px', fontSize: 18, fontWeight: 600 }}>{row.agenda_title}</span>
        <span style={{ fontSize: 16, color: colors.secondary }}>
          No vote has been opened for this item yet.
        </span>
      </div>
    )
  }

  async function cast() {
    if (!choice || !confirmed) return
    await api.castVote(m!.id, choice)
    onChanged()
  }
  async function close() {
    if (!closeConfirmed) return
    await api.closeVote(m!.id)
    onChanged()
  }

  const statusPillInfo =
    m.status === 'open'
      ? { label: 'Vote open', ...pill.blue }
      : m.outcome === 'Carried' || m.outcome === 'Passed'
        ? { label: m.outcome, ...pill.green }
        : m.outcome === 'No quorum'
          ? { label: 'No quorum', ...pill.amber }
          : { label: m.outcome ?? 'Not carried', ...pill.red }

  const choiceDesc: Record<string, string> = {
    for: 'I agree with the motion',
    against: 'I do not agree with the motion',
    abstain: 'I do not vote either way',
  }

  return (
    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <span
          style={{
            fontSize: 14,
            fontWeight: 600,
            padding: '3px 11px',
            borderRadius: 14,
            color: statusPillInfo.fg,
            background: statusPillInfo.bg,
          }}
        >
          {statusPillInfo.label}
        </span>
        <span style={{ fontSize: 18, fontWeight: 600 }}>{m.title}</span>
      </div>

      <div
        style={{
          border: `1px solid ${colors.border}`,
          borderRadius: 10,
          padding: '16px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div style={{ fontSize: 14, fontWeight: 600, color: colors.secondary }}>The motion</div>
        <div style={{ fontSize: 17, lineHeight: 1.5 }}>{m.text}</div>
        <div style={{ fontSize: 15, color: colors.secondary }}>
          Proposed by {m.proposer} · Seconded by {m.seconder}
        </div>
        <div style={{ fontSize: 15, color: colors.secondary }}>
          Vote type: Simple majority. More directors approve than reject. Abstentions are not
          counted.
        </div>
        {m.status === 'open' && (
          <div style={{ fontSize: 16, fontWeight: 600, marginTop: 4 }}>
            Closes {m.closes} · in {m.closes_in_days} days.
          </div>
        )}
        <div style={{ fontSize: 15, fontWeight: 600, color: colors.primary }}>
          Quorum: {m.quorum} needed · {m.voted_count} of {m.director_count}{' '}
          {m.status === 'open' ? 'have voted so far' : 'voted'}
          {m.quorum_met ? ' — quorum met.' : ' — not met yet.'}
        </div>
      </div>

      {m.status === 'open' && persona.votes && m.can_vote && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 18, fontWeight: 600 }}>Your vote</div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {(['for', 'against', 'abstain'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setChoice(k)}
                style={{
                  flex: '1 1 160px',
                  minHeight: 70,
                  padding: '14px 18px',
                  borderRadius: 10,
                  border: `2px solid ${choice === k ? colors.primary : colors.border}`,
                  background: '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 4,
                }}
              >
                <span style={{ fontSize: 17, fontWeight: 600 }}>
                  {k === 'for' ? 'Approve' : k === 'against' ? 'Reject' : 'Abstain'}
                </span>
                <span style={{ fontSize: 14, color: colors.secondary }}>{choiceDesc[k]}</span>
              </button>
            ))}
          </div>
          {choice && (
            <>
              <ConfirmCheckbox
                checked={confirmed}
                onToggle={() => setConfirmed((c) => !c)}
                label={`I confirm my vote: ${choice === 'for' ? 'Approve' : choice === 'against' ? 'Reject' : 'Abstain'}. I can change it until the vote closes.`}
              />
              <button
                onClick={cast}
                disabled={!confirmed}
                style={{ ...buttonStyle(), width: 'fit-content', opacity: confirmed ? 1 : 0.45 }}
              >
                Cast my vote
              </button>
            </>
          )}
        </div>
      )}

      {m.status === 'open' && !persona.votes && (
        <div style={{ fontSize: 16, color: colors.secondary }}>
          A vote is open. You can follow the result but not vote. {m.voted_count} of{' '}
          {m.director_count} directors have voted so far.
        </div>
      )}

      {m.my_vote && <div style={{ fontSize: 16, fontWeight: 500 }}>You voted {m.my_vote}.</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>Live tally</div>
        {m.tally_rows.map((r) => (
          <div key={r.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 110, fontSize: 15 }}>{r.label}</span>
            <div
              style={{
                flex: 1,
                height: 10,
                borderRadius: 5,
                background: '#EEF0F3',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${(r.n / Math.max(1, m.director_count)) * 100}%`,
                  background: r.fg,
                }}
              />
            </div>
            <span style={{ width: 24, textAlign: 'right', fontSize: 15, fontWeight: 600 }}>
              {r.n}
            </span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 4 }}>Who has voted</div>
        {m.who_voted.map((w) => (
          <div
            key={w.name}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 16,
              padding: '4px 0',
            }}
          >
            <span>{w.name}</span>
            <span style={{ color: w.voted ? '#2E6B3A' : colors.secondary }}>
              {w.voted ? `Voted · ${w.at}` : 'Not voted yet'}
            </span>
          </div>
        ))}
      </div>

      {m.status === 'open' && m.can_close && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            borderTop: '1px solid #EEF0F3',
            paddingTop: 14,
          }}
        >
          <ConfirmCheckbox
            checked={closeConfirmed}
            onToggle={() => setCloseConfirmed((c) => !c)}
            label="I confirm voting is finished. The result will be recorded."
          />
          <button
            onClick={close}
            disabled={!closeConfirmed}
            style={{ ...buttonStyle(), width: 'fit-content', opacity: closeConfirmed ? 1 : 0.45 }}
          >
            Close vote
          </button>
        </div>
      )}
    </div>
  )
}

function VotesTab({ meetingId, persona }: { meetingId: string; persona: Persona }) {
  const [rows, setRows] = useState<VoteRow[]>([])

  function load() {
    api.meetingVotes(meetingId).then(setRows)
  }
  useEffect(load, [meetingId])

  const isDir = persona.votes
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          background: colors.primaryTint,
          border: '1px solid #C9D8EE',
          borderRadius: 14,
          padding: '20px 22px',
        }}
      >
        <div style={{ fontSize: 17, fontWeight: 600, color: colors.primary }}>
          Quorum: 3 of 5 needed
        </div>
        <div style={{ fontSize: 16, lineHeight: 1.5, marginTop: 4 }}>
          Five directors vote: Robert Hale (chair) and the four board members. At least 3 must vote
          for a result to count. Executives can follow votes but do not vote.
        </div>
      </div>
      <div style={{ fontSize: 16, color: colors.secondary }}>
        {isDir
          ? 'You vote as a director, and you can open and close votes.'
          : 'Executives can follow votes but do not vote.'}
      </div>
      {rows.length === 0 && (
        <div style={{ fontSize: 16, color: colors.secondary }}>
          No decision items on this agenda.
        </div>
      )}
      {rows.map((r) => (
        <VoteCard key={r.agenda_id} row={r} persona={persona} onChanged={load} />
      ))}
    </div>
  )
}

function MinutesTab({ meetingId, canEdit }: { meetingId: string; canEdit: boolean }) {
  const [minutes, setMinutes] = useState<Minutes | null>(null)
  const [reviewMode, setReviewMode] = useState(true)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')

  function load() {
    api.meetingMinutes(meetingId).then(setMinutes)
  }
  useEffect(load, [meetingId])

  async function accept(lineId: string) {
    await api.acceptMinutesLine(meetingId, lineId)
    load()
  }
  async function remove(lineId: string) {
    await api.removeMinutesLine(meetingId, lineId)
    load()
  }
  async function approve() {
    setError('')
    try {
      await api.approveMinutes(meetingId)
      load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not approve the minutes.')
    }
  }

  if (!minutes) return <Loading />
  if (minutes.status === 'none') {
    return (
      <div style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: 14 }}>
        <StatusPill label="Not started" />
        <div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>The minutes have not been started</div>
          <div style={{ fontSize: 16, color: colors.secondary, marginTop: 4 }}>
            Minutes are written after the meeting.{' '}
            {canEdit
              ? 'You can then choose the notes or transcript, and the assistant will draft them.'
              : 'The board secretary will share draft minutes after the meeting.'}
          </div>
        </div>
      </div>
    )
  }

  const GROUPS: { kind: 'discussion' | 'decision' | 'action'; label: string }[] = [
    { kind: 'discussion', label: 'Discussion' },
    { kind: 'decision', label: 'Decisions' },
    { kind: 'action', label: 'Action items' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        style={{
          background: minutes.status === 'approved' ? '#F3F8F4' : '#FDF8EC',
          border: `1px solid ${minutes.status === 'approved' ? '#CBE3CF' : '#F0DFB8'}`,
          borderRadius: 14,
          padding: '18px 22px',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <StatusPill label={minutes.status === 'approved' ? 'Approved' : 'Draft'} />
        <span style={{ flex: '1 1 320px', fontSize: 16, lineHeight: 1.5 }}>
          {minutes.status === 'approved'
            ? 'Approved by the board at the November 19 meeting (agenda item 1).'
            : `Draft minutes, written by the assistant from: Transcript of the Q3 2026 meeting.txt and Kavita Desai - meeting notes.pdf. Only you and the chair can change this draft. The board approves them at the November 19 meeting (agenda item 1).`}
        </span>
      </div>

      {minutes.status === 'draft' && canEdit && (
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => setReviewMode((r) => !r)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              minHeight: 50,
              padding: '0 16px',
              borderRadius: 10,
              border: `2px solid ${reviewMode ? colors.primary : colors.borderStrong}`,
              background: reviewMode ? colors.primaryTint : '#fff',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 5,
                border: `2px solid ${colors.primary}`,
                background: reviewMode ? colors.primary : '#fff',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontSize: 13,
              }}
            >
              {reviewMode ? '✓' : ''}
            </span>
            Review mode: check each line
          </button>
          <span
            style={{
              fontSize: 15,
              fontWeight: 600,
              color: minutes.pending_count ? '#8A5A12' : '#2E6B3A',
            }}
          >
            {minutes.checked_count} of {minutes.total_checkable} lines checked
            {minutes.pending_count ? ` · ${minutes.pending_count} still to check` : ''}
          </span>
        </div>
      )}

      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 6 }}>Who was there</div>
        <div style={{ display: 'flex', gap: 12 }}>
          <span style={{ width: 90, fontSize: 15, color: colors.secondary }}>Present</span>
          <span style={{ fontSize: 16 }}>{minutes.present.join(', ')}</span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <span style={{ width: 90, fontSize: 15, color: colors.secondary }}>Apologies</span>
          <span style={{ fontSize: 16 }}>{minutes.apologies.join(', ')}</span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <span style={{ width: 90, fontSize: 15, color: colors.secondary }}>Also there</span>
          <span style={{ fontSize: 16 }}>{minutes.also_there}</span>
        </div>
      </div>

      {minutes.items.map((item, ix) => (
        <div
          key={item.agenda_id}
          style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: colors.primaryTint,
                color: colors.primary,
                display: 'grid',
                placeItems: 'center',
                fontWeight: 600,
                fontSize: 14,
                flexShrink: 0,
              }}
            >
              {ix + 1}
            </span>
            <span style={{ fontSize: 19, fontWeight: 600 }}>{item.title}</span>
          </div>
          {GROUPS.map((g) => {
            const lines = item.lines.filter((l) => l.kind === g.kind && l.status !== 'removed')
            if (lines.length === 0) return null
            return (
              <div key={g.kind} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    letterSpacing: '.06em',
                    color: colors.secondary,
                    textTransform: 'uppercase',
                  }}
                >
                  {g.label}
                </div>
                {lines.map((line) => {
                  const pillInfo =
                    line.status === 'ok'
                      ? { label: 'Checked', ...pill.green }
                      : line.status === 'auto'
                        ? { label: 'Added from the vote record', ...pill.blue }
                        : { label: 'Drafted by the assistant — please check', ...pill.amber }
                  return (
                    <div
                      key={line.id}
                      style={{
                        background: line.status === 'pending' ? '#FDF8EC' : '#fff',
                        border: `1px solid ${line.status === 'pending' ? '#F0DFB8' : colors.border}`,
                        borderRadius: 10,
                        padding: '14px 16px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          alignSelf: 'flex-start',
                          fontSize: 13,
                          fontWeight: 600,
                          padding: '2px 10px',
                          borderRadius: 14,
                          color: pillInfo.fg,
                          background: pillInfo.bg,
                        }}
                      >
                        {pillInfo.label}
                      </span>
                      <span style={{ fontSize: 17, lineHeight: 1.5 }}>{line.text}</span>
                      {line.owner && (
                        <span style={{ fontSize: 15, color: colors.secondary }}>
                          Owner: {line.owner} · Due {line.due}
                        </span>
                      )}
                      {line.warn && (
                        <div
                          style={{
                            background: pill.red.bg,
                            color: '#6E2A1E',
                            borderRadius: 8,
                            padding: '10px 12px',
                            fontSize: 15,
                          }}
                        >
                          {line.warn}
                        </div>
                      )}
                      <div
                        style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}
                      >
                        {line.status !== 'auto' && (
                          <span
                            style={{
                              fontSize: 15,
                              color: colors.primary,
                              textDecoration: 'underline',
                            }}
                          >
                            Source: {line.source} — open
                          </span>
                        )}
                        {canEdit && reviewMode && minutes.status === 'draft' && (
                          <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
                            {line.status === 'pending' && (
                              <button
                                onClick={() => accept(line.id)}
                                style={{
                                  minHeight: 40,
                                  padding: '0 16px',
                                  border: 'none',
                                  borderRadius: 9,
                                  background: '#2E6B3A',
                                  color: '#fff',
                                  fontSize: 14,
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                ✓ Accept
                              </button>
                            )}
                            {line.status !== 'auto' && (
                              <button
                                onClick={() => remove(line.id)}
                                style={{
                                  minHeight: 40,
                                  padding: '0 14px',
                                  border: `1px solid #E3A99B`,
                                  borderRadius: 9,
                                  background: '#fff',
                                  color: '#A23B2A',
                                  fontSize: 14,
                                  cursor: 'pointer',
                                }}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      ))}

      {canEdit && minutes.status === 'draft' && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 20, fontWeight: 600 }}>Record the board&apos;s approval</div>
          {minutes.pending_count > 0 ? (
            <div style={{ fontSize: 16, color: colors.secondary }}>
              {minutes.pending_count} line{minutes.pending_count === 1 ? '' : 's'} still need
              {minutes.pending_count === 1 ? 's' : ''} checking. Turn on review mode and accept,
              edit or remove each one first.
            </div>
          ) : (
            <>
              <ConfirmCheckbox
                checked={confirmed}
                onToggle={() => setConfirmed((c) => !c)}
                label="I confirm the board approved these minutes at the November 19 meeting."
              />
              <button
                onClick={approve}
                disabled={!confirmed}
                style={{ ...buttonStyle(), width: 'fit-content', opacity: confirmed ? 1 : 0.45 }}
              >
                Mark minutes as approved
              </button>
              {error && <div style={{ color: '#A23B2A', fontSize: 15 }}>{error}</div>}
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function MeetingDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [persona, setPersona] = useState<Persona | null>(null)
  const [votes, setVotes] = useState<VoteRow[]>([])
  const requestedTab = searchParams.get('tab')
  const [tab, setTab] = useState<Tab>(
    requestedTab === 'votes' || requestedTab === 'minutes' ? requestedTab : 'agenda',
  )

  const [notFound, setNotFound] = useState(false)

  function load() {
    if (id) {
      api
        .meeting(id)
        .then(setMeeting)
        .catch(() => setNotFound(true))
      api.meetingVotes(id).then(setVotes)
    }
  }
  useEffect(load, [id])
  useEffect(() => {
    api.me().then(setPersona)
  }, [])

  if (notFound) {
    return (
      <main style={{ padding: 28 }}>
        <div style={{ fontSize: 18 }}>This meeting could not be found.</div>
        <Link to="/meetings" style={{ color: colors.primary }}>
          ← Back to meetings
        </Link>
      </main>
    )
  }
  if (!meeting || !persona) return <PageLoading />

  const { mon, day } = dateTile(meeting.date)
  const canEdit = CAN_EDIT_ROLES.includes(persona.role)

  return (
    <main
      style={{
        maxWidth: 1040,
        margin: '0 auto',
        padding: '32px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      <Link
        to="/meetings"
        style={{
          alignSelf: 'flex-start',
          border: `1px solid ${colors.borderStrong}`,
          background: '#fff',
          borderRadius: 9,
          minHeight: 44,
          display: 'inline-flex',
          alignItems: 'center',
          padding: '0 16px',
          fontSize: 15,
          color: colors.ink,
          textDecoration: 'none',
        }}
      >
        ← Meetings
      </Link>
      <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
        <div
          style={{
            width: 72,
            height: 76,
            borderRadius: 12,
            background: colors.primary,
            color: '#fff',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: '.08em' }}>{mon}</span>
          <span style={{ fontSize: 30, fontWeight: 600, lineHeight: 1 }}>{day}</span>
        </div>
        <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1 style={{ fontSize: 30, fontWeight: 600, margin: 0, letterSpacing: '-.01em' }}>
            {meeting.title}
          </h1>
          <div style={{ fontSize: 17, color: colors.secondary }}>{dateLong(meeting.date)}</div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          background: '#fff',
          border: `1px solid ${colors.borderStrong}`,
          borderRadius: 12,
          padding: 4,
          gap: 4,
          flexWrap: 'wrap',
          alignSelf: 'flex-start',
        }}
      >
        {(
          [
            ['agenda', 'Agenda'],
            ['minutes', 'Minutes'],
            ['votes', 'Votes'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            style={{
              border: 'none',
              cursor: 'pointer',
              minHeight: 48,
              padding: '0 26px',
              borderRadius: 9,
              background: tab === k ? colors.primary : 'transparent',
              color: tab === k ? '#fff' : '#3B4046',
              fontSize: 17,
              fontWeight: 600,
            }}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === 'agenda' && (
        <AgendaTab meeting={meeting} canEdit={canEdit} votes={votes} onReload={load} />
      )}
      {tab === 'votes' && <VotesTab meetingId={meeting.id} persona={persona} />}
      {tab === 'minutes' && <MinutesTab meetingId={meeting.id} canEdit={canEdit} />}
    </main>
  )
}
