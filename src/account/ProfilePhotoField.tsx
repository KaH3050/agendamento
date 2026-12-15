import { useState, type ChangeEvent, type ReactNode } from 'react'
import { Avatar } from '../booking/Avatar'
import { useApi } from '../data/apiContext'
import { ACCEPT_ATTRIBUTE, checkPhotoFile, cropToSquare } from './profilePhoto'

interface ProfilePhotoFieldProps {
  name: string
  photoUrl?: string
  /** Shown beside the photo, above the buttons: the page's greeting. */
  children?: ReactNode
}

/**
 * The customer's photo, with ways to choose a new one or remove it.
 * The photo itself comes from the session, which the back end updates after
 * each change, so this component keeps no copy of it.
 */
export function ProfilePhotoField({ name, photoUrl, children }: ProfilePhotoFieldProps) {
  const api = useApi()
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(photo: Blob | null) {
    setIsSaving(true)
    setError(null)
    try {
      await api.setMyPhoto(photo)
    } catch {
      setError('Não foi possível salvar a foto. Tente de novo.')
    } finally {
      setIsSaving(false)
    }
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Clearing the input lets the same file be chosen again after an error.
    event.target.value = ''
    if (!file) return
    const problem = checkPhotoFile(file)
    if (problem) {
      setError(problem)
      return
    }
    let photo: Blob
    try {
      photo = await cropToSquare(file)
    } catch {
      setError('Não foi possível abrir esta foto. Tente outra.')
      return
    }
    await save(photo)
  }

  return (
    <div className="profile-photo">
      <Avatar person={{ name, photoUrl }} size="huge" />
      <div className="profile-photo__controls">
        {children}
        <div className="profile-photo__actions">
          {/* A label styled as a button opens the file picker, keyboard included. */}
          <label
            className="secondary-button profile-photo__choose"
            data-disabled={isSaving || undefined}
          >
            {isSaving ? 'Salvando…' : photoUrl ? 'Trocar foto' : 'Adicionar foto'}
            <input
              type="file"
              accept={ACCEPT_ATTRIBUTE}
              className="visually-hidden"
              disabled={isSaving}
              onChange={choose}
            />
          </label>
          {photoUrl && (
            <button
              type="button"
              className="link-button"
              disabled={isSaving}
              onClick={() => save(null)}
            >
              Remover
            </button>
          )}
        </div>
        <p className="profile-photo__hint">
          JPG, PNG ou WebP. Usamos o centro da foto, em formato quadrado.
        </p>
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
