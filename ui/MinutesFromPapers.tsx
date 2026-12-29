import { useEffect, useState } from 'react'
import { api } from '../api'
import { cardStyle, colors, pill } from './theme'

export type MinutesCard = { number: string | null; title: string; lines: string[] }
export type ParsedMinutes = { summary: string[]; cards: MinutesCard[] }

// What the server returns when it couldn't read a file (see documents_real.py).
const UNREADABLE = "This document's text could not be extracted."

async function paperText(id: string): Promise<string> {
  const d = await api.documentContent(id)
  if (d.paragraphs.length === 1 && d.paragraphs[0] === UNREADABLE) throw new Error(UNREADABLE)
  return d.paragraphs.join('\n')
}

const clean = (s: string) =>
  s
    .replace(/\*\*/g, '')
    .replace(/^#+\s*/, '')
    .replace(/^[-*•]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()

// Minutes files mark section headings in bold ("**III. Agenda Item #3 – Title**"); the
// extracted text keeps that as **…**. Bold lines before the first agenda item are the
// summary (place, date, who attended).
export function parseMinutes(text: string): ParsedMinutes {
  const summary: string[] = []
  const cards: MinutesCard[] = []
  for (const raw of text.split('\n')) {
    const bold = /^\s*(#+\s|\*\*)/.test(raw)
    const line = clean(raw)
    if (!line) continue
    // "#3 & 4" covers two items in one card
    const item = line.match(/Agenda Items?\s*#\s*(\d+(?:\s*(?:&|and|,)\s*#?\s*\d+)*)\s*[–—:-]?\s*(.*)$/i)
    if (bold && item) {
      const number = item[1].replace(/\s*(&|and|,)\s*#?\s*/g, ' & ')
      cards.push({ number, title: item[2] || `Agenda item ${number}`, lines: [] })
    } else if (bold && cards.length) {
      cards.push({ number: null, title: line, lines: [] })
    } else if (cards.length) {
      cards[cards.length - 1].lines.push(line)
    } else {
      summary.push(line)
    }
  }
  return { summary, cards }
}

export function findMinutesFile<T extends { name: string }>(docs: T[]): T | undefined {
  const minutes = docs.filter((d) => /^minutes\b/i.test(d.name))
  return minutes.find((d) => /\.docx$/i.test(d.name)) ?? minutes[0]
}

export type AgendaLine = { number: number | null; text: string }

// Agenda files are a title line ("Agenda for November 18, 2026 starting at 1 PM") and then one
// line per item; breaks and "Meeting to end by…" get no number.
export function parseAgenda(text: string): { title: string; items: AgendaLine[] } {
  const lines = text.split('\n').map(clean).filter(Boolean)
  const title = lines[0] && /^agenda\b/i.test(lines[0]) ? lines.shift()! : ''
  let n = 0
  const items = lines.map((l) => {
    const plain = /^[-–—\s]*(break\b|\(break|meeting (to )?end|end of meeting)/i.test(l)
    return { number: plain ? null : ++n, text: l.replace(/^[-–—]+\s*/, '') }
  })
  return { title, items }
}

export function findAgendaFile<T extends { name: string }>(docs: T[]): T | undefined {
  const agendas = docs.filter((d) => /^agenda\b/i.test(d.name) && !/\.msg$/i.test(d.name))
  return agendas.find((d) => /\.docx$/i.test(d.name)) ?? agendas[0]
}

export function AgendaFromPapers({ doc }: { doc: { id: string; name: string } }) {
  const [agenda, setAgenda] = useState<ReturnType<typeof parseAgenda> | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    paperText(doc.id)
      .then((t) => setAgenda(parseAgenda(t)))
      .catch(() => setError(true))
  }, [doc.id])

  if (error)
    return (
      <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
        Could not load the agenda. Open “{doc.name}” in Papers below to read it.
      </div>
    )
  if (!agenda) return <div style={{ fontSize: 17, color: colors.secondary }}>Loading agenda…</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {agenda.title && <div style={{ fontSize: 17, fontWeight: 600 }}>{agenda.title}</div>}
      {agenda.items.map((it, i) =>
        it.number === null ? (
          <div key={i} style={{ fontSize: 16, color: colors.secondary, padding: '4px 18px' }}>
            {it.text}
          </div>
        ) : (
          <div
            key={i}
            style={{ ...cardStyle, padding: '14px 18px', display: 'flex', gap: 14, alignItems: 'center' }}
          >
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
              {it.number}
            </span>
            <span style={{ fontSize: 17, lineHeight: 1.45 }}>{it.text}</span>
          </div>
        ),
      )}
    </div>
  )
}

function SummaryLine({ line }: { line: string }) {
  const m = line.match(/^([A-Za-z() ]{3,40}):\s*(.+)$/)
  if (!m) return <div style={{ fontWeight: 600 }}>{line}</div>
  return (
    <div>
      <span style={{ fontWeight: 600 }}>{m[1]}:</span> {m[2]}
    </div>
  )
}

export function MinutesFromPapers({ doc }: { doc: { id: string; name: string } }) {
  const [parsed, setParsed] = useState<ParsedMinutes | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    paperText(doc.id)
      .then((t) => setParsed(parseMinutes(t)))
      .catch(() => setError(true))
  }, [doc.id])

  if (error)
    return (
      <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
        Could not load the minutes. Open “{doc.name}” in Papers below to read them.
      </div>
    )
  if (!parsed) return <div style={{ fontSize: 17, color: colors.secondary }}>Loading minutes…</div>

  const draft = /draft/i.test(doc.name)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {draft && (
        <span
          style={{
            alignSelf: 'flex-start',
            fontSize: 14,
            fontWeight: 600,
            padding: '3px 11px',
            borderRadius: 14,
            color: pill.amber.fg,
            background: pill.amber.bg,
          }}
        >
          Draft — not yet final
        </span>
      )}
      {parsed.summary.length > 0 && (
        <div
          style={{
            ...cardStyle,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            fontSize: 16,
            lineHeight: 1.5,
            background: colors.primaryTint,
          }}
        >
          {parsed.summary.map((l, i) => (
            <SummaryLine key={i} line={l} />
          ))}
        </div>
      )}
      {parsed.cards.map((c, i) => (
        <div
          key={i}
          style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            {c.number !== null && (
              <span
                style={{
                  minWidth: 32,
                  height: 32,
                  padding: '0 8px',
                  boxSizing: 'border-box',
                  borderRadius: 16,
                  background: colors.primaryTint,
                  color: colors.primary,
                  display: 'grid',
                  placeItems: 'center',
                  fontWeight: 600,
                  fontSize: 15,
                  flexShrink: 0,
                }}
              >
                {c.number}
              </span>
            )}
            <span style={{ fontSize: 18, fontWeight: 600 }}>{c.title}</span>
          </div>
          {c.lines.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {c.lines.map((l, j) => (
                <li key={j} style={{ fontSize: 16, lineHeight: 1.5, color: '#3B4046' }}>
                  {l}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {parsed.cards.length === 0 && parsed.summary.length === 0 && (
        <div style={{ ...cardStyle, fontSize: 17, color: colors.secondary }}>
          The minutes file has no readable text. Open “{doc.name}” in Papers below.
        </div>
      )}
    </div>
  )
}
