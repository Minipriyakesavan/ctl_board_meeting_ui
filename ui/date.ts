// Formats an ISO date (YYYY-MM-DD) into the mockup's "NOV / 19" date tile and a long label.
export function dateTile(iso: string): { mon: string; day: string } {
  const d = new Date(`${iso}T00:00:00`)
  return {
    mon: d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
    day: String(d.getDate()),
  }
}

export function dateLong(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}

// Agenda item type colors (Component.TY in the mockup) — one fixed pair per type.
export const agendaTypeColor: Record<string, { fg: string; bg: string; label: string }> = {
  decision: { fg: '#8A5A12', bg: '#F6EBD3', label: 'Decision' },
  discussion: { fg: '#2F5D8A', bg: '#E3ECF5', label: 'Discussion' },
  report: { fg: '#1F55A5', bg: '#EAF0F9', label: 'Report' },
  information: { fg: '#5F646B', bg: '#F0F2F5', label: 'Information' },
}

// "95" -> "1h 35min" (Component.fm in the mockup).
export function fmMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h && m) return `${h}h ${m}min`
  if (h) return `${h}h`
  return `${m}min`
}
