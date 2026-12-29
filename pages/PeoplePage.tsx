import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, isAdmin, type Persona, type ProfileInput, type UserRow } from '../api'
import { Avatar } from '../ui/Avatar'
import { ErrorText, Field } from '../ui/Field'
import { buttonStyle, cardStyle, colors, pill } from '../ui/theme'
import { ConfirmCheckbox } from './MeetingDetailPage'

const pageStyle = {
  maxWidth: 900,
  margin: '0 auto',
  padding: '40px 28px 64px',
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 24,
}

function OffPill() {
  return (
    <span
      style={{
        fontSize: 14,
        fontWeight: 600,
        padding: '3px 11px',
        borderRadius: 14,
        color: pill.red.fg,
        background: pill.red.bg,
      }}
    >
      Account turned off
    </span>
  )
}

function Notice({ ok, children }: { ok: boolean; children: string }) {
  return (
    <p role="status" style={{ margin: 0, fontSize: 16, color: ok ? '#2E6B3A' : '#8A5A12' }}>
      {children}
    </p>
  )
}

// Shown when the app could not email the person: the chair/secretary passes the password on.
function FirstPassword({ password }: { password?: string }) {
  if (!password) return null
  return (
    <div
      style={{
        border: `1px solid ${colors.borderStrong}`,
        borderRadius: 10,
        padding: '12px 16px',
        fontSize: 17,
        background: '#FAFBFC',
      }}
    >
      First password: <strong style={{ fontFamily: 'monospace', fontSize: 18 }}>{password}</strong>
    </div>
  )
}

function AddUserCard({ onAdded }: { onAdded: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ ok: boolean; text: string; password?: string } | null>(
    null,
  )

  async function add(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setResult(null)
    try {
      const r = await api.addUser({ name, email, password: password || undefined })
      setResult({
        ok: r.email_sent,
        text: `${r.user.name} was added as a board member. ${r.email_message}`,
        password: r.first_password,
      })
      setName('')
      setEmail('')
      setPassword('')
      onAdded()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add this person.')
    }
  }

  return (
    <form
      onSubmit={add}
      style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <h2 style={{ fontSize: 21, margin: 0 }}>Add a board member</h2>
      <p style={{ fontSize: 17, color: colors.secondary, margin: 0, lineHeight: 1.5 }}>
        They sign in with their email address and a first password. When the app can send emails,
        they are emailed their sign-in details; otherwise you are shown the password to give them.
        After signing in, they can change it in Settings.
      </p>
      <Field label="Full name" value={name} onChange={setName} />
      <Field label="Email" type="email" value={email} onChange={setEmail} />
      <Field
        label="First password"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        hint="Leave empty to use the standard first password."
      />
      <ErrorText>{error}</ErrorText>
      {result && <Notice ok={result.ok}>{result.text}</Notice>}
      <FirstPassword password={result?.password} />
      <button type="submit" style={{ ...buttonStyle(), alignSelf: 'flex-start' }}>
        Add board member
      </button>
    </form>
  )
}

// Everyone sees the people on the board; the chair and secretary also manage them.
export function PeoplePage({ persona }: { persona: Persona }) {
  const [people, setPeople] = useState<UserRow[]>([])
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const admin = isAdmin(persona)

  function load() {
    api
      .users()
      .then(setPeople)
      .catch(() => setError('Could not load the people list. Refresh the page to try again.'))
  }
  useEffect(load, [])

  return (
    <main style={pageStyle}>
      <div>
        <h1 style={{ fontSize: 32, fontWeight: 600, margin: '0 0 8px' }}>People</h1>
        <div style={{ fontSize: 18, color: colors.secondary }}>
          {admin
            ? 'Everyone who uses the board app. Open a person to change their details or account.'
            : 'Everyone who uses the board app.'}
        </div>
      </div>
      {admin && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button
            aria-pressed={!adding}
            onClick={() => setAdding(false)}
            style={{ ...buttonStyle(!adding), fontSize: 16 }}
          >
            People
          </button>
          <button
            aria-pressed={adding}
            onClick={() => setAdding(true)}
            style={{ ...buttonStyle(adding), fontSize: 16 }}
          >
            Add board member
          </button>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      {adding ? (
        <div style={{ maxWidth: 640 }}>
          <AddUserCard onAdded={load} />
        </div>
      ) : (
        <div style={{ ...cardStyle, padding: 0 }}>
          {people.map((p, i) => (
            <Link
              key={p.id}
              to={`/people/${p.id}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                flexWrap: 'wrap',
                padding: '16px 22px',
                borderTop: i ? `1px solid ${colors.border}` : 'none',
                textDecoration: 'none',
                color: colors.ink,
              }}
            >
              <Avatar user={p} size={44} />
              <span style={{ flex: '1 1 200px', fontSize: 18, fontWeight: 600 }}>
                {p.name}
                {p.id === persona.id && (
                  <span style={{ color: colors.secondary, fontWeight: 400 }}> (you)</span>
                )}
              </span>
              <span style={{ flex: '0 1 170px', fontSize: 16, color: colors.secondary }}>
                {p.role}
              </span>
              <span style={{ flex: '1 1 220px', fontSize: 16, color: colors.secondary }}>
                {p.email ?? 'No email yet'}
              </span>
              {!p.active && <OffPill />}
              {p.active && p.must_change_password && (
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
                  Still using the first password
                </span>
              )}
              <span style={{ fontSize: 16, color: colors.primary, fontWeight: 600 }}>Open →</span>
            </Link>
          ))}
        </div>
      )}
    </main>
  )
}

function AdminCards({
  person,
  me,
  onChanged,
}: {
  person: UserRow
  me: Persona
  onChanged: (u: UserRow) => void
}) {
  const [name, setName] = useState(person.name)
  const [email, setEmail] = useState(person.email ?? '')
  const [votes, setVotes] = useState(person.votes)
  const [newPassword, setNewPassword] = useState('')
  const [shownPassword, setShownPassword] = useState<string | undefined>()
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  async function run(fn: () => Promise<void>) {
    setError('')
    setNote(null)
    setShownPassword(undefined)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.')
    }
  }

  const saveDetails = (e: React.FormEvent) => {
    e.preventDefault()
    run(async () => {
      onChanged(await api.editUser(person.id, { name, email, votes }))
      setNote({ ok: true, text: `${name}'s details were saved.` })
    })
  }
  const reset = () =>
    run(async () => {
      const r = await api.resetUserPassword(person.id, newPassword)
      setNewPassword('')
      setShownPassword(r.first_password)
      setNote({
        ok: r.email_sent,
        text: `${person.name}'s password was reset. They can change it in Settings after signing in. ${r.email_message}`,
      })
    })
  const unlock = () =>
    run(async () => {
      onChanged(await api.unlockUser(person.id))
      setNote({ ok: true, text: `${person.name} can try signing in again now.` })
    })
  const toggle = () =>
    run(async () => {
      const u = await api.setUserActive(person.id, !person.active)
      setConfirmed(false)
      onChanged(u)
      setNote({
        ok: true,
        text: u.active
          ? `${u.name} can sign in again.`
          : `${u.name}'s account is turned off. They have been signed out and can't sign in.`,
      })
    })

  return (
    <>
      <ErrorText>{error}</ErrorText>
      {note && <Notice ok={note.ok}>{note.text}</Notice>}
      <FirstPassword password={shownPassword} />
      {person.locked_until && (
        <div
          role="alert"
          style={{
            ...cardStyle,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            borderColor: '#E3A99B',
            background: '#FDF4F1',
          }}
        >
          <h2 style={{ fontSize: 21, margin: 0 }}>Account locked</h2>
          <p style={{ fontSize: 17, margin: 0, lineHeight: 1.5 }}>
            {person.name} typed a wrong password too many times. They can try again at{' '}
            {new Date(person.locked_until).toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
            })}
            , or you can unlock the account now. If they forgot the password, use Reset password
            below.
          </p>
          <button onClick={unlock} style={{ ...buttonStyle(), alignSelf: 'flex-start' }}>
            Unlock now
          </button>
        </div>
      )}
      <form
        onSubmit={saveDetails}
        style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h2 style={{ fontSize: 21, margin: 0 }}>Details</h2>
        <Field label="Full name" value={name} onChange={setName} />
        <Field
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          hint="They sign in with this email. Leave empty if you don't have it yet."
        />
        <label
          style={{
            display: 'flex',
            gap: 12,
            alignItems: 'center',
            fontSize: 17,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={votes}
            onChange={() => setVotes(!votes)}
            style={{ width: 26, height: 26 }}
          />
          Votes at board meetings (counts towards the quorum)
        </label>
        <button type="submit" style={{ ...buttonStyle(), alignSelf: 'flex-start' }}>
          Save details
        </button>
      </form>
      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h2 style={{ fontSize: 21, margin: 0 }}>Reset password</h2>
        <p style={{ fontSize: 17, color: colors.secondary, margin: 0, lineHeight: 1.5 }}>
          Use this if {person.name} forgot their password. They will be signed out, can sign in with
          the new password, and can then change it in Settings.
        </p>
        <Field
          label="New first password"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={setNewPassword}
          hint="Leave empty to use the standard first password."
        />
        <button onClick={reset} style={{ ...buttonStyle(false), alignSelf: 'flex-start' }}>
          Reset password
        </button>
      </div>
      {person.id !== me.id && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 style={{ fontSize: 21, margin: 0 }}>
            {person.active ? 'Turn off account' : 'Turn on account'}
          </h2>
          <p style={{ fontSize: 17, color: colors.secondary, margin: 0, lineHeight: 1.5 }}>
            {person.active
              ? `${person.name} will be signed out and won't be able to sign in. Their name stays on past minutes and votes.`
              : `${person.name} will be able to sign in again.`}
          </p>
          <ConfirmCheckbox
            checked={confirmed}
            onToggle={() => setConfirmed(!confirmed)}
            label={
              person.active
                ? `Yes, turn off ${person.name}'s account`
                : `Yes, turn on ${person.name}'s account`
            }
          />
          <button
            onClick={toggle}
            disabled={!confirmed}
            style={{ ...buttonStyle(), alignSelf: 'flex-start', opacity: confirmed ? 1 : 0.5 }}
          >
            {person.active ? 'Turn off account' : 'Turn on account'}
          </button>
        </div>
      )}
    </>
  )
}

// Phone photos are often 3–5 MB, over the web server's upload limit, and far bigger than a
// profile picture needs. Shrink anything large to a JPEG at most 800 px on its long side.
async function shrinkPhoto(file: File): Promise<File> {
  if (file.size <= 900 * 1024) return file
  try {
    const img = await createImageBitmap(file)
    const scale = Math.min(1, 800 / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85))
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file
  } catch {
    return file // not a picture the browser can read: let the server say what's wrong
  }
}

function PhotoButtons({ person, onChanged }: { person: UserRow; onChanged: (u: UserRow) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(fn: () => Promise<UserRow>) {
    setError('')
    setBusy(true)
    try {
      onChanged(await fn())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png"
        aria-label="Choose a photo"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) run(async () => api.uploadPhoto(person.id, await shrinkPhoto(file)))
        }}
      />
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button
          onClick={() => input.current?.click()}
          disabled={busy}
          style={{ ...buttonStyle(false), fontSize: 16 }}
        >
          {busy ? 'Saving…' : person.photo_version ? 'Change photo' : 'Upload photo'}
        </button>
        {person.photo_version && (
          <button
            onClick={() => run(() => api.deletePhoto(person.id))}
            disabled={busy}
            style={{ ...buttonStyle(false), fontSize: 16 }}
          >
            Remove photo
          </button>
        )}
      </div>
      <span style={{ fontSize: 15, color: colors.secondary }}>JPG or PNG, up to 5 MB.</span>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}

const PROFILE_ROWS: { key: keyof ProfileInput; label: string }[] = [
  { key: 'phone', label: 'Phone' },
  { key: 'company', label: 'Company' },
  { key: 'committees', label: 'Board committees' },
  { key: 'joined_board', label: 'Joined the board' },
  { key: 'about', label: 'About' },
]

function showDate(iso: string) {
  return new Date(`${iso}T00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function ProfileCard({
  person,
  canEdit,
  onChanged,
}: {
  person: UserRow
  canEdit: boolean
  onChanged: (u: UserRow) => void
}) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Record<keyof ProfileInput, string>>(() => ({
    phone: person.phone ?? '',
    company: person.company ?? '',
    committees: person.committees ?? '',
    joined_board: person.joined_board ?? '',
    about: person.about ?? '',
  }))
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const set = (k: keyof ProfileInput) => (v: string) => setForm({ ...form, [k]: v })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    try {
      onChanged(
        await api.editProfile(person.id, { ...form, joined_board: form.joined_board || null }),
      )
      setEditing(false)
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the profile. Try again.')
    }
  }

  if (editing)
    return (
      <form
        onSubmit={save}
        style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h2 style={{ fontSize: 21, margin: 0 }}>Edit profile</h2>
        <Field label="Phone" type="tel" value={form.phone} onChange={set('phone')} />
        <Field label="Company" value={form.company} onChange={set('company')} />
        <Field
          label="Board committees"
          value={form.committees}
          onChange={set('committees')}
          hint="For example: Audit, Compensation"
        />
        <Field
          label="Joined the board"
          type="date"
          value={form.joined_board}
          onChange={set('joined_board')}
        />
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>About</span>
          <textarea
            value={form.about}
            maxLength={2000}
            rows={5}
            onChange={(e) => set('about')(e.target.value)}
            style={{
              padding: 14,
              fontSize: 17,
              borderRadius: 10,
              border: `1px solid ${colors.borderStrong}`,
              fontFamily: 'inherit',
              lineHeight: 1.5,
            }}
          />
          <span style={{ fontSize: 15, color: colors.secondary }}>
            Background, experience, and anything the board should know.
          </span>
        </label>
        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button type="submit" style={buttonStyle()}>
            Save profile
          </button>
          <button type="button" onClick={() => setEditing(false)} style={buttonStyle(false)}>
            Cancel
          </button>
        </div>
      </form>
    )

  const rows: [string, string | null][] = [
    ['Name', person.name],
    ['Role', person.role],
    ['Email', person.email],
    ...PROFILE_ROWS.map((r): [string, string | null] => [
      r.label,
      r.key === 'joined_board' && person.joined_board
        ? showDate(person.joined_board)
        : (person[r.key] ?? null),
    ]),
  ]
  return (
    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 style={{ fontSize: 21, margin: 0 }}>Profile</h2>
      {saved && <Notice ok>{`${person.name}'s profile was saved.`}</Notice>}
      <dl
        style={{
          margin: 0,
          display: 'grid',
          gridTemplateColumns: 'minmax(140px, max-content) 1fr',
          gap: '12px 24px',
        }}
      >
        {rows.map(([label, value]) => (
          <div key={label} style={{ display: 'contents' }}>
            <dt style={{ fontSize: 16, fontWeight: 600, color: colors.secondary }}>{label}</dt>
            <dd
              style={{
                margin: 0,
                fontSize: 17,
                lineHeight: 1.5,
                whiteSpace: 'pre-wrap',
                color: value ? colors.ink : colors.secondary,
              }}
            >
              {value || 'Not added yet'}
            </dd>
          </div>
        ))}
      </dl>
      {canEdit && (
        <button
          onClick={() => {
            setSaved(false)
            setEditing(true)
          }}
          style={{ ...buttonStyle(false), alignSelf: 'flex-start' }}
        >
          Edit profile
        </button>
      )}
    </div>
  )
}

// One person's profile. Everyone can view; the person themself, the chair and secretary can change it.
export function PersonPage({ persona }: { persona: Persona }) {
  const { id = '' } = useParams()
  const [person, setPerson] = useState<UserRow | null>(null)
  const [error, setError] = useState('')
  const canEdit = id === persona.id || isAdmin(persona)

  useEffect(() => {
    api
      .user(id)
      .then(setPerson)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load this person.'))
  }, [id])

  return (
    <main style={{ ...pageStyle, maxWidth: 640 }}>
      <Link to="/people" style={{ color: colors.primary, fontSize: 16, fontWeight: 600 }}>
        ← All people
      </Link>
      <ErrorText>{error}</ErrorText>
      {person && (
        <>
          <div
            style={{
              ...cardStyle,
              display: 'flex',
              gap: 24,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <Avatar user={person} size={120} />
            <div style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h1 style={{ fontSize: 28, fontWeight: 600, margin: 0 }}>{person.name}</h1>
              <div style={{ fontSize: 18, color: colors.secondary }}>{person.role}</div>
              <div style={{ fontSize: 18 }}>{person.email ?? 'No email yet'}</div>
              {!person.active && <OffPill />}
              {person.id === persona.id && (
                <Link
                  to="/settings"
                  style={{ color: colors.primary, fontSize: 16, fontWeight: 600 }}
                >
                  Change my email or password →
                </Link>
              )}
              {canEdit && <PhotoButtons person={person} onChanged={setPerson} />}
            </div>
          </div>
          <ProfileCard
            key={`p-${person.id}`}
            person={person}
            canEdit={canEdit}
            onChanged={setPerson}
          />
          {isAdmin(persona) && (
            <AdminCards key={person.id} person={person} me={persona} onChanged={setPerson} />
          )}
        </>
      )}
    </main>
  )
}
