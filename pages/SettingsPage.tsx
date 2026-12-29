import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, isAdmin, type Persona } from '../api'
import { ErrorText, Field } from '../ui/Field'
import { buttonStyle, cardStyle, colors } from '../ui/theme'
import { Collapsible } from '../ui/Collapsible'

const MIN = 8

function PasswordCard({
  title,
  intro,
  onDone,
}: {
  title: string
  intro: string
  onDone: () => void
}) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSaved(false)
    if (next.length < MIN) return setError(`The new password needs at least ${MIN} characters.`)
    if (next !== again) return setError('The two new passwords are not the same. Type them again.')
    try {
      await api.changeMyPassword(current, next)
      setCurrent('')
      setNext('')
      setAgain('')
      setSaved(true)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the password.')
    }
  }

  return (
    <Collapsible title={title}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ fontSize: 17, color: colors.secondary, margin: 0, lineHeight: 1.5 }}>{intro}</p>
        <Field
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={setCurrent}
        />
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={setNext}
          hint={`At least ${MIN} characters.`}
        />
        <Field
          label="New password again"
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={setAgain}
        />
        <ErrorText>{error}</ErrorText>
        {saved && (
          <p role="status" style={{ color: '#2E6B3A', fontSize: 16, margin: 0 }}>
            Your password has been changed. Use it next time you sign in.
          </p>
        )}
        <button type="submit" style={{ ...buttonStyle(), alignSelf: 'flex-start' }}>
          Change password
        </button>
      </form>
    </Collapsible>
  )
}

function EmailCard({ persona, onChanged }: { persona: Persona; onChanged: (p: Persona) => void }) {
  const [email, setEmail] = useState(persona.email ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSaved(false)
    try {
      const row = await api.changeMyEmail(email, password)
      setPassword('')
      setSaved(true)
      onChanged({ ...persona, email: row.email })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the email address.')
    }
  }

  return (
    <Collapsible title="Email address">
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ fontSize: 17, color: colors.secondary, margin: 0, lineHeight: 1.5 }}>
          You sign in with this email. Emails about your account are sent here.
        </p>
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} />
        <Field
          label="Your current password (to confirm it's you)"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <ErrorText>{error}</ErrorText>
        {saved && (
          <p role="status" style={{ color: '#2E6B3A', fontSize: 16, margin: 0 }}>
            Saved. Sign in with {email} from now on.
          </p>
        )}
        <button type="submit" style={{ ...buttonStyle(), alignSelf: 'flex-start' }}>
          Save email
        </button>
      </form>
    </Collapsible>
  )
}

const pageStyle = {
  maxWidth: 640,
  margin: '0 auto',
  padding: '40px 28px 64px',
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 24,
}

// Everyone: their own email and password.
export function SettingsPage({
  persona,
  onChanged,
}: {
  persona: Persona
  onChanged: (p: Persona) => void
}) {
  return (
    <main style={pageStyle}>
      <div>
        <h1 style={{ fontSize: 32, fontWeight: 600, margin: '0 0 8px' }}>Settings</h1>
        <div style={{ fontSize: 18, color: colors.secondary }}>
          {persona.name} · {persona.role}
        </div>
      </div>
      <p style={{ ...cardStyle, fontSize: 17, lineHeight: 1.5, margin: 0 }}>
        Your photo, phone, company and other details are on{' '}
        <Link
          to={`/people/${encodeURIComponent(persona.id)}`}
          style={{ color: colors.primary, fontWeight: 600 }}
        >
          your profile
        </Link>
        .
      </p>
      {isAdmin(persona) && (
        <p style={{ ...cardStyle, fontSize: 17, lineHeight: 1.5, margin: 0 }}>
          To change someone else's email, reset their password or turn their account off, open{' '}
          <Link to="/people" style={{ color: colors.primary, fontWeight: 600 }}>
            People
          </Link>{' '}
          and choose the person.
        </p>
      )}
      <EmailCard persona={persona} onChanged={onChanged} />
      <PasswordCard
        title="Password"
        intro={
          persona.must_change_password
            ? 'You are still using the password you were given. Choose your own so only you know it.'
            : 'Change the password you sign in with. Other devices you are signed in on will be signed out.'
        }
        onDone={() => onChanged({ ...persona, must_change_password: false })}
      />
    </main>
  )
}
