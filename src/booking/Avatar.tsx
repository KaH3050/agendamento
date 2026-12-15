import { useState } from 'react'

/** "Dra. Ana Lima" → "AL": titles are skipped, then first and last name. */
function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((word) => word && !word.endsWith('.'))
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words
  return picked.map((word) => word[0].toUpperCase()).join('')
}

interface AvatarProps {
  /** A professional or a customer: anyone with a name and maybe a photo. */
  person: { name: string; photoUrl?: string }
  size?: 'small' | 'large' | 'huge'
}

/**
 * A profile photo, or the initials on a gradient for someone without one.
 * The name is always written next to it, so the image itself is decorative.
 * If the photo fails to load, the initials take its place.
 */
export function Avatar({ person, size = 'large' }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const photoUrl = person.photoUrl !== failedUrl ? person.photoUrl : undefined

  return (
    <span className={`avatar avatar--${size}`} aria-hidden="true">
      {photoUrl ? (
        <img
          src={photoUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(photoUrl)}
        />
      ) : (
        <span className="avatar__initials">{initialsOf(person.name)}</span>
      )}
    </span>
  )
}
