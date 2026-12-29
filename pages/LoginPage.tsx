import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type Persona } from '../api'
import { buttonStyle, colors, shadow } from '../ui/theme'
import { Dropdown } from '../ui/Dropdown'
import { ErrorText, Field } from '../ui/Field'

// Email + password. People whose email isn't in the app yet choose their name instead; that
// option disappears once everyone has an email.
export function LoginPage({ onSignedIn }: { onSignedIn: (p: Persona) => void }) {
  const [names, setNames] = useState<{ id: string; name: string }[]>([])
  const [byName, setByName] = useState(false)
  const [userId, setUserId] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  // Sent here because the session ran out (see App.tsx): say so, once.
  const [expired] = useState(() => sessionStorage.getItem('ctl-session-expired') === '1')
  useEffect(() => {
    sessionStorage.removeItem('ctl-session-expired')
  }, [])

  useEffect(() => {
    api
      .signInNames()
      .then((list) => {
        setNames(list)
        setUserId(list[0]?.id ?? '')
      })
      .catch(() => setError('Could not reach the server. Check your connection and try again.'))
  }, [])

  async function signIn(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!password || (byName ? !userId : !email.trim())) {
      setError(
        byName ? 'Choose your name and enter your password.' : 'Enter your email and password.',
      )
      return
    }
    setBusy(true)
    try {
      const persona = await api.signIn(
        byName ? { user_id: userId, password } : { email: email.trim(), password },
      )
      onSignedIn(persona)
      navigate('/')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Sign-in failed. Try again or ask the secretary.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main
      style={{
        minHeight: 'calc(100vh - 69px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 28,
        padding: '48px 20px',
        background: `radial-gradient(1200px 500px at 50% -10%, ${colors.primaryTint}, ${colors.page} 60%)`,
      }}
    >
      <div
        style={{
          height: 46,
          padding: '0 16px',
          background: '#E31B23',
          color: '#fff',
          display: 'grid',
          placeItems: 'center',
          fontWeight: 700,
          fontStyle: 'italic',
          fontSize: 24,
          letterSpacing: '.02em',
          transform: 'skewX(-12deg)',
          boxShadow: shadow.md,
          borderRadius: 3,
        }}
      >
        CTL
      </div>

      <form
        onSubmit={signIn}
        style={{
          background: '#fff',
          border: `1px solid ${colors.border}`,
          borderRadius: 16,
          boxShadow: shadow.lg,
          padding: 36,
          maxWidth: 420,
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, letterSpacing: '-.01em' }}>
          Sign in
        </h1>
        {expired && (
          <div
            role="status"
            style={{
              fontSize: 16,
              lineHeight: 1.5,
              background: '#F6EBD3',
              color: '#6B4510',
              borderRadius: 10,
              padding: '12px 16px',
            }}
          >
            You were signed out because the app was not used for a while. Please sign in again.
          </div>
        )}
        {byName ? (
          <Dropdown
            label="Your name"
            value={userId}
            onChange={setUserId}
            options={names.map((n) => ({ value: n.id, label: n.name }))}
          />
        ) : (
          <Field
            label="Email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={setEmail}
          />
        )}
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <ErrorText>{error}</ErrorText>
        <button
          type="submit"
          disabled={busy}
          style={{ ...buttonStyle(), width: '100%', fontSize: 17 }}
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        {names.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setByName(!byName)
              setError('')
            }}
            style={{
              background: 'none',
              border: 'none',
              color: colors.primary,
              fontSize: 16,
              fontWeight: 600,
              cursor: 'pointer',
              padding: 8,
            }}
          >
            {byName
              ? 'Sign in with your email instead'
              : 'No email in the app yet? Sign in with your name'}
          </button>
        )}
      </form>
    </main>
  )
}
