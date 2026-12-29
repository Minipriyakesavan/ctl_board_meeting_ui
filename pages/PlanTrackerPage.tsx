import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type PlanItem } from '../api'
import { cardStyle, colors, pill } from '../ui/theme'
import { Dropdown } from '../ui/Dropdown'

const barColor: Record<string, string> = { risk: '#A23B2A', done: '#2E6B3A' }

export function PlanTrackerPage() {
  const [items, setItems] = useState<PlanItem[]>([])
  const [status, setStatus] = useState<string>('all')
  const [area, setArea] = useState('All areas')
  const [owner, setOwner] = useState('All')

  useEffect(() => {
    api.planItems().then(setItems)
  }, [])

  const areas = Array.from(new Set(items.map((i) => i.area)))
  const owners = Array.from(new Map(items.map((i) => [i.owner_id, i.owner])).entries())

  const shown = items.filter(
    (i) =>
      (status === 'all' || i.status === status) &&
      (area === 'All areas' || i.area === area) &&
      (owner === 'All' || i.owner_id === owner),
  )
  const counts: Record<string, number> = { all: items.length }
  for (const i of items) counts[i.status] = (counts[i.status] ?? 0) + 1

  const tiles = [
    { key: 'all', label: 'All items' },
    { key: 'planned', label: 'Planned' },
    { key: 'track', label: 'On track' },
    { key: 'risk', label: 'At risk' },
    { key: 'done', label: 'Achieved' },
  ]

  return (
    <main
      style={{
        maxWidth: 1100,
        margin: '0 auto',
        padding: '40px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 22,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0, letterSpacing: '-.01em' }}>
          Plan tracker
        </h1>
        <div style={{ fontSize: 18, color: colors.secondary }}>
          Everything the board has planned, and where each item stands today.
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))',
          gap: 8,
        }}
      >
        {tiles.map((t) => {
          const on = status === t.key
          return (
            <button
              key={t.key}
              onClick={() => setStatus(t.key)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 6,
                padding: '12px 16px',
                borderRadius: 10,
                border: `2px solid ${on ? colors.primary : colors.border}`,
                background: on ? colors.primaryTint : '#fff',
                cursor: 'pointer',
              }}
            >
              <span
                style={{ fontSize: 24, fontWeight: 600, color: on ? colors.primary : colors.ink }}
              >
                {counts[t.key] ?? 0}
              </span>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{t.label}</span>
            </button>
          )
        })}
      </div>

      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <Dropdown
          label="Area"
          value={area}
          onChange={setArea}
          minWidth={200}
          options={[
            { value: 'All areas', label: 'All areas' },
            ...areas.map((a) => ({ value: a, label: a })),
          ]}
        />
        <Dropdown
          label="Owner"
          value={owner}
          onChange={setOwner}
          minWidth={220}
          options={[
            { value: 'All', label: 'Everyone' },
            ...owners.map(([id, name]) => ({ value: id, label: name })),
          ]}
        />
        <div style={{ flex: 1 }} />
        <div style={{ fontSize: 16, color: colors.secondary, paddingBottom: 12 }}>
          Showing {shown.length} of {items.length} items
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {shown.map((i) => (
          <div
            key={i.id}
            style={{
              ...cardStyle,
              display: 'flex',
              gap: 24,
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <div style={{ flex: '1 1 380px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    padding: '3px 11px',
                    borderRadius: 14,
                    color: i.fg,
                    background: i.bg,
                  }}
                >
                  {i.status_label}
                </span>
                {i.changed && (
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      padding: '3px 11px',
                      borderRadius: 14,
                      color: pill.amber.fg,
                      background: pill.amber.bg,
                    }}
                  >
                    Plan changed
                  </span>
                )}
                {i.followed && (
                  <span
                    style={{
                      fontSize: 14,
                      padding: '3px 11px',
                      borderRadius: 14,
                      color: '#3B4046',
                      background: colors.neutral,
                    }}
                  >
                    You follow this
                  </span>
                )}
              </div>
              <div style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.3 }}>{i.name}</div>
              <div style={{ fontSize: 16, color: colors.secondary }}>
                Owner: {i.owner} · {i.area}
              </div>
              <div style={{ fontSize: 17, color: '#3B4046', lineHeight: 1.5 }}>{i.latest}</div>
            </div>
            <div
              style={{
                flex: '0 1 220px',
                minWidth: 180,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 15, color: colors.secondary }}>Progress</span>
                <span style={{ fontSize: 18, fontWeight: 600 }}>{i.pct}%</span>
              </div>
              <div
                style={{ height: 10, borderRadius: 5, background: '#EEF0F3', overflow: 'hidden' }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${i.pct}%`,
                    background: barColor[i.status] ?? colors.primary,
                  }}
                />
              </div>
              <div style={{ fontSize: 15, color: colors.secondary }}>Due {i.due}</div>
            </div>
            <Link
              to={`/plan/${i.id}`}
              style={{
                minHeight: 52,
                display: 'inline-flex',
                alignItems: 'center',
                padding: '0 22px',
                border: `1px solid ${colors.primary}`,
                borderRadius: 10,
                background: '#fff',
                color: colors.primary,
                fontSize: 16,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              See details
            </Link>
          </div>
        ))}
      </div>
    </main>
  )
}
