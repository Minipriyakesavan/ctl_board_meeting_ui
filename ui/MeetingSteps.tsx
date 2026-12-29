// The meeting page as steps (17 Dec 2026): a numbered step bar (✓ done, current in CTL blue,
// later steps grey), one plain sentence saying what to do now, the step's usual screens, and
// Back / Next. Every step stays mounted (only hidden), so moving never loses a form in progress.
import { useRef, useState, type ReactNode } from 'react'
import { stepsFor, type Progress, type Step, type StepId } from './stepLogic'
import { buttonStyle, cardStyle, colors, pill } from './theme'
import { reveal } from './reveal'

function StepBar({
  steps,
  shown,
  onChoose,
}: {
  steps: Step[]
  shown: number
  onChoose: (i: number) => void
}) {
  return (
    <nav aria-label="Meeting steps">
      <ol
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        {steps.map((s, i) => {
          const on = i === shown
          const circle = s.done
            ? {
                background: pill.green.bg,
                color: pill.green.fg,
                border: `2px solid ${pill.green.fg}`,
              }
            : on
              ? { background: colors.primary, color: '#fff', border: `2px solid ${colors.primary}` }
              : {
                  background: colors.neutral,
                  color: colors.secondary,
                  border: `2px solid ${colors.borderStrong}`,
                }
          return (
            <li key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                id={`tab-${s.id}`} // the guided tour and old links point at these ids
                aria-current={on ? 'step' : undefined}
                aria-disabled={s.lock ? true : undefined}
                aria-label={`Step ${i + 1}: ${s.label}${s.done ? ' (done)' : ''}${s.lock ? ' (locked)' : ''}`}
                onClick={() => onChoose(i)}
                style={{
                  minHeight: 54,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '0 14px 0 8px',
                  borderRadius: 12,
                  border: `2px solid ${on ? colors.primary : 'transparent'}`,
                  background: on ? colors.primaryTint : '#fff',
                  color: on ? colors.primary : s.done ? colors.ink : colors.secondary,
                  fontSize: 16,
                  fontWeight: 600,
                  fontFamily: 'inherit',
                  cursor: s.lock ? 'not-allowed' : 'pointer',
                  opacity: s.lock ? 0.6 : 1,
                  boxShadow: on ? 'none' : `0 0 0 1px ${colors.border}`,
                }}
              >
                <span
                  aria-hidden
                  style={{
                    ...circle,
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 16,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {s.lock ? '🔒' : s.done ? '✓' : i + 1}
                </span>
                {s.label}
              </button>
              {i < steps.length - 1 && (
                <span aria-hidden style={{ color: colors.borderStrong, fontSize: 20 }}>
                  ›
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

// Why the next step is not open yet, in the amber "waiting" colours.
function Blocked({ why, role = 'alert' }: { why: string; role?: 'alert' | 'status' }) {
  return (
    <div
      role={role}
      style={{
        fontSize: 17,
        fontWeight: 600,
        lineHeight: 1.5,
        padding: '12px 16px',
        borderRadius: 10,
        color: pill.amber.fg,
        background: pill.amber.bg,
      }}
    >
      {why}
    </div>
  )
}

export function MeetingSteps({
  progress,
  shown,
  onChoose,
  body,
}: {
  progress: Progress
  shown: number // index into the steps
  onChoose: (i: number, move?: boolean) => void
  body: (id: StepId) => ReactNode
}) {
  const { steps } = stepsFor(progress)
  const heading = useRef<HTMLHeadingElement>(null)
  const sections = useRef<Record<string, HTMLElement | null>>({})
  const step = steps[shown]
  // A locked step stays closed: say what to finish first instead (client request, 21 Dec 2026).
  // The step clicked while locked: its reason shows only while it is still locked.
  const [tried, setTried] = useState<number | null>(null)
  const blocked = tried === null ? undefined : steps[tried]?.lock?.why
  const next = steps[shown + 1]
  const go = (i: number) => {
    if (steps[i].lock) {
      setTried(i)
      return
    }
    setTried(null)
    onChoose(i, true)
    // The new step's heading gets the focus, so keyboard and screen-reader users land on it.
    setTimeout(() => {
      heading.current?.focus()
      heading.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <StepBar steps={steps} shown={shown} onChoose={go} />
      {blocked && <Blocked why={blocked} />}

      <section
        aria-labelledby="step-heading"
        style={{
          ...cardStyle,
          borderLeft: `6px solid ${step.done ? pill.green.fg : colors.primary}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600, color: colors.secondary }}>
          Step {shown + 1} of {steps.length}
          {step.done && <span style={{ color: pill.green.fg }}> · Done ✓</span>}
        </div>
        <h2
          id="step-heading"
          ref={heading}
          tabIndex={-1}
          style={{ fontSize: 22, fontWeight: 600, margin: 0, outline: 'none' }}
        >
          {step.label}
        </h2>
        <div style={{ fontSize: 17, lineHeight: 1.5 }}>
          <strong>
            {step.done ? 'Status: ' : step.wait ? 'What happens next: ' : 'What to do now: '}
          </strong>
          {step.todo}
        </div>
        {!step.done && !step.wait && (
          <button
            style={{ ...buttonStyle(true), alignSelf: 'flex-start' }}
            onClick={() => {
              const box = sections.current[step.id]
              const card = box?.querySelector('details:not([open])') ?? null
              reveal(card)
              ;(card ?? box)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
            }}
          >
            Show me where
          </button>
        )}
      </section>

      {steps.map((s, i) => (
        <section
          key={s.id}
          id={`panel-${s.id}`}
          ref={(el) => {
            sections.current[s.id] = el
          }}
          aria-label={s.label}
          hidden={i !== shown}
          style={{ display: i === shown ? 'flex' : 'none', flexDirection: 'column', gap: 12 }}
        >
          {body(s.id)}
        </section>
      ))}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          borderTop: `1px solid ${colors.border}`,
          paddingTop: 16,
        }}
      >
        {shown > 0 ? (
          <button style={buttonStyle(false)} onClick={() => go(shown - 1)}>
            ← Back: {steps[shown - 1].label}
          </button>
        ) : (
          <span />
        )}
        {next && (
          <button
            style={{ ...buttonStyle(true), opacity: next.lock ? 0.45 : 1 }}
            aria-disabled={next.lock ? true : undefined}
            onClick={() => !next.lock && go(shown + 1)}
          >
            {next.lock ? '🔒 ' : ''}Next: {next.label} →
          </button>
        )}
      </div>
      {next?.lock && <Blocked why={next.lock.why} role="status" />}
    </div>
  )
}
