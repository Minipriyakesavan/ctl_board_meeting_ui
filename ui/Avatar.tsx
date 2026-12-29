import { photoUrl, type UserRow } from '../api'
import { colors } from './theme'

export function initials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

// The member's photo, or their initials until one is uploaded.
export function Avatar({
  user,
  size,
}: {
  user: Pick<UserRow, 'id' | 'name' | 'photo_version'>
  size: number
}) {
  const src = photoUrl(user)
  const box = { width: size, height: size, borderRadius: '50%', flexShrink: 0 } as const
  return src ? (
    <img src={src} alt={`Photo of ${user.name}`} style={{ ...box, objectFit: 'cover' }} />
  ) : (
    <span
      aria-hidden="true"
      style={{
        ...box,
        background: colors.primaryTint,
        color: colors.primary,
        display: 'grid',
        placeItems: 'center',
        fontWeight: 600,
        fontSize: Math.round(size * 0.38),
      }}
    >
      {initials(user.name)}
    </span>
  )
}
