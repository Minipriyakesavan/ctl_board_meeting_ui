// A turning circle for anything the person waits on (opening a file, the assistant reading or
// writing). Its animation is in index.css.
import { colors } from './theme'

export function Spinner({ size = 24, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <span
      aria-hidden
      className="ctl-spinner"
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: '50%',
        border: `3px solid ${onDark ? 'rgba(255,255,255,.4)' : colors.border}`,
        borderTopColor: onDark ? '#fff' : colors.primary,
        animation: 'ctl-spin 0.8s linear infinite',
        verticalAlign: 'middle',
      }}
    />
  )
}

export function Loading({ text = 'Loading…', quiet = false }: { text?: string; quiet?: boolean }) {
  return (
    <div
      role={quiet ? undefined : 'status'}
      aria-busy="true"
      style={{ display: 'flex', gap: 12, alignItems: 'center' }}
    >
      <Spinner />
      <span style={{ fontSize: 16, color: colors.secondary, lineHeight: 1.5 }}>{text}</span>
    </div>
  )
}

/** A whole page still loading. */
export function PageLoading() {
  return (
    <main style={{ padding: 28 }}>
      <Loading quiet />
    </main>
  )
}

/** A button's words with the turning circle in front while it works. */
export function BusyText({
  busy,
  onDark = false,
  children,
}: {
  busy: boolean
  onDark?: boolean
  children: React.ReactNode
}) {
  return (
    <>
      {busy && (
        <span style={{ marginRight: 8, display: 'inline-flex' }}>
          <Spinner size={18} onDark={onDark} />
        </span>
      )}
      {children}
    </>
  )
}
