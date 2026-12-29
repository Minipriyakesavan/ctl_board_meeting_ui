import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, type PlanItemDetail } from '../api'
import { buttonStyle, cardStyle, colors, pill } from '../ui/theme'
import { PageLoading } from '../ui/Loading'

const barColor: Record<string, string> = { risk: '#A23B2A', done: '#2E6B3A' }

export function PlanItemPage() {
  const { id } = useParams<{ id: string }>()
  const [item, setItem] = useState<PlanItemDetail | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (id) api.planItem(id).then(setItem)
  }, [id])

  async function toggleFollow() {
    if (!item) return
    const res = await api.toggleFollow(item.id)
    setItem({ ...item, followed: res.followed })
  }

  if (!item) return <PageLoading />

  return (
    <main
      style={{
        maxWidth: 1000,
        margin: '0 auto',
        padding: '32px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      <Link
        to="/plan"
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
        ← Plan tracker
      </Link>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span
          style={{
            alignSelf: 'flex-start',
            fontSize: 14,
            fontWeight: 600,
            padding: '3px 11px',
            borderRadius: 14,
            color: item.fg,
            background: item.bg,
          }}
        >
          {item.status_label}
        </span>
        <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0, lineHeight: 1.25 }}>{item.name}</h1>
      </div>

      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '14px 20px',
          }}
        >
          {[
            ['Owner', item.owner_name],
            ['Area', item.area],
            ['Due', item.due],
          ].map(([k, v]) => (
            <div key={k}>
              <div style={{ fontSize: 14, color: colors.secondary }}>{k}</div>
              <div style={{ fontSize: 17, fontWeight: 500 }}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ borderTop: `1px solid #EEF0F3`, paddingTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 16, fontWeight: 500 }}>Progress</span>
            <span style={{ fontSize: 20, fontWeight: 600 }}>{item.pct}%</span>
          </div>
          <div
            style={{
              height: 12,
              borderRadius: 6,
              background: '#EEF0F3',
              overflow: 'hidden',
              marginTop: 8,
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${item.pct}%`,
                background: barColor[item.status] ?? colors.primary,
              }}
            />
          </div>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
            gap: 14,
          }}
        >
          <div
            style={{
              background: '#FAFBFC',
              border: `1px solid ${colors.border}`,
              borderRadius: 12,
              padding: '16px 18px',
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 600, color: colors.secondary }}>
              Latest update
            </div>
            <div style={{ fontSize: 17, lineHeight: 1.5, marginTop: 6 }}>{item.latest}</div>
          </div>
          <div
            style={{
              background: colors.primaryTint,
              border: '1px solid #C9D8EE',
              borderRadius: 12,
              padding: '16px 18px',
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 600, color: colors.primary }}>
              What happens next
            </div>
            <div style={{ fontSize: 17, lineHeight: 1.5, marginTop: 6 }}>{item.next}</div>
          </div>
        </div>
      </div>

      {item.rows.length > 0 && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 21, fontWeight: 600 }}>Original plan and plan today</div>
          <div
            style={{ border: `1px solid ${colors.border}`, borderRadius: 10, overflow: 'hidden' }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: 12,
                padding: '12px 16px',
                background: colors.neutral,
                fontSize: 14,
                fontWeight: 600,
                color: colors.secondary,
              }}
            >
              <span>What</span>
              <span>Original plan</span>
              <span>Now</span>
            </div>
            {item.rows.map(([k, was, now], i) => (
              <div
                key={i}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  gap: 12,
                  padding: '14px 16px',
                  borderTop: `1px solid #EEF0F3`,
                  fontSize: 17,
                }}
              >
                <span style={{ fontWeight: 500 }}>{k}</span>
                <span style={{ color: colors.secondary, textDecoration: 'line-through' }}>
                  {was}
                </span>
                <span style={{ fontWeight: 600, color: pill.amber.fg }}>{now}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ fontSize: 21, fontWeight: 600 }}>What was said at each board meeting</div>
          <div style={{ fontSize: 16, color: colors.secondary }}>
            Read from the board documents.
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {item.history.map((h, i) => (
            <div key={i} style={{ display: 'flex', gap: 14 }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: h.changed ? '#C98A2B' : colors.primary,
                  marginTop: 6,
                  flexShrink: 0,
                }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 15, fontWeight: 600, color: colors.primary }}>
                    {h.meeting} meeting · {h.date}
                  </span>
                  {h.changed && (
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        padding: '2px 10px',
                        borderRadius: 14,
                        color: pill.amber.fg,
                        background: pill.amber.bg,
                      }}
                    >
                      Plan changed
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 17, lineHeight: 1.5 }}>{h.text}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button
          onClick={() => navigate('/chat')}
          style={{ ...buttonStyle(), minHeight: 56, padding: '0 28px' }}
        >
          Ask the assistant about this
        </button>
        <button
          onClick={toggleFollow}
          style={{
            minHeight: 56,
            padding: '0 20px',
            borderRadius: 10,
            border: `2px solid ${item.followed ? colors.primary : colors.border}`,
            background: item.followed ? colors.primaryTint : '#fff',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            cursor: 'pointer',
            fontSize: 16,
            fontWeight: 500,
          }}
        >
          <span
            style={{
              width: 26,
              height: 26,
              borderRadius: 6,
              border: `2px solid ${colors.primary}`,
              background: item.followed ? colors.primary : '#fff',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              fontSize: 16,
              flexShrink: 0,
            }}
          >
            {item.followed ? '✓' : ''}
          </span>
          Follow this item on my home page
        </button>
      </div>
    </main>
  )
}
