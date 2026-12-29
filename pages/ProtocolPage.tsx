// The board protocol and ERISA fiduciary oversight guide the client gave (Nov 2026), readable at
// any time. The assistant uses the same text when a question is about governance.
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api, type EsopMaterial } from '../api'
import { renderMarkdown } from '../ui/markdown'
import { cardStyle, colors } from '../ui/theme'
import { PageLoading } from '../ui/Loading'

type Section = { id: string; title: string; text: string }

// *word* (emphasis) shows as plain text; **bold** stays bold.
const plainEmphasis = (t: string) => t.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1$2')

// Kept here too, so the link to the original stays even when the app cannot load the copy.
const ESOP_URL = 'https://www.esopassociation.org/articles/esop-fiduciary-rules'

export function ProtocolPage() {
  const [doc, setDoc] = useState<{ title: string; sections: Section[] } | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [esop, setEsop] = useState<EsopMaterial | null>(null)
  const [esopError, setEsopError] = useState(false)
  const { hash } = useLocation()

  useEffect(() => {
    api
      .esopMaterial()
      .then(setEsop)
      .catch(() => setEsopError(true))
  }, [])

  useEffect(() => {
    api
      .protocol()
      .then((d) => {
        setDoc(d)
        const target = hash.slice(1)
        setOpen(Object.fromEntries(d.sections.map((s, i) => [s.id, i === 0 || s.id === target])))
      })
      .catch(() =>
        setError('The board protocol could not be loaded. Reload the page to try again.'),
      )
  }, [hash])

  if (error) return <main style={{ padding: 28, fontSize: 17 }}>{error}</main>
  if (!doc) return <PageLoading />
  const allOpen = doc.sections.every((s) => open[s.id])

  return (
    <main
      style={{
        maxWidth: 920,
        margin: '0 auto',
        padding: '32px 28px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0 }}>{doc.title}</h1>
      <div style={{ fontSize: 18, color: colors.secondary, lineHeight: 1.5 }}>
        How the board prepares for, runs and records its meetings, and the board’s duties under
        ERISA as the board of an ESOP-owned company. The assistant follows this guide when you ask
        about board procedure, ERISA or the ESOP Trustee.
      </div>
      <button
        onClick={() =>
          setOpen({ ...open, ...Object.fromEntries(doc.sections.map((s) => [s.id, !allOpen])) })
        }
        style={{
          alignSelf: 'flex-start',
          minHeight: 50,
          padding: '0 18px',
          border: `1px solid ${colors.borderStrong}`,
          borderRadius: 10,
          background: '#fff',
          fontSize: 16,
          cursor: 'pointer',
        }}
      >
        {allOpen ? 'Close all sections' : 'Open all sections'}
      </button>
      {doc.sections.map((s) => (
        <ProtocolSection
          key={s.id}
          s={s}
          open={!!open[s.id]}
          toggle={() => setOpen({ ...open, [s.id]: !open[s.id] })}
        />
      ))}

      <h2 style={{ fontSize: 22, fontWeight: 600, margin: '28px 0 0' }}>
        From The ESOP Association: {esop?.title ?? 'ESOP Fiduciary Rules'}
      </h2>
      <div style={{ fontSize: 17, color: colors.secondary, lineHeight: 1.5 }}>
        The ESOP Association’s guide to the ERISA rules for ESOP fiduciaries. It is their text, not
        CTL’s protocol.{' '}
        <a href={esop?.url ?? ESOP_URL} target="_blank" rel="noopener noreferrer">
          Source: {esop?.publisher ?? 'The ESOP Association'} (opens their website)
        </a>
        {esop?.retrieved && <> · Copied on {esop.retrieved}.</>}
      </div>
      {(esopError || esop?.message) && (
        <div
          role="status"
          style={{
            fontSize: 17,
            lineHeight: 1.5,
            background: '#F6EBD3',
            color: '#8A5A12',
            borderRadius: 10,
            padding: '14px 16px',
          }}
        >
          {esop?.message ??
            'The ESOP Association’s guide could not be loaded. Reload the page, or open it on their website with the link above.'}
        </div>
      )}
      {esop?.sections.map((s) => (
        <ProtocolSection
          key={s.id}
          s={s}
          open={!!open[s.id]}
          toggle={() => setOpen({ ...open, [s.id]: !open[s.id] })}
        />
      ))}
    </main>
  )
}

function ProtocolSection({ s, open, toggle }: { s: Section; open: boolean; toggle: () => void }) {
  return (
    <section id={s.id} style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
      <button
        onClick={toggle}
        aria-expanded={open}
        style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          minHeight: 60,
          padding: '0 22px',
          border: 'none',
          background: open ? colors.primaryTint : '#fff',
          cursor: 'pointer',
          fontFamily: 'inherit',
          textAlign: 'left',
        }}
      >
        <span style={{ fontSize: 19, fontWeight: 600, color: colors.ink }}>{s.title}</span>
        <span style={{ fontSize: 15, fontWeight: 600, color: colors.primary, flexShrink: 0 }}>
          {open ? 'Close ▲' : 'Open ▼'}
        </span>
      </button>
      {open && (
        <div style={{ padding: '6px 22px 20px', fontSize: 17, lineHeight: 1.6 }}>
          {renderMarkdown(plainEmphasis(s.text))}
        </div>
      )}
    </section>
  )
}
