import { useId, useState } from 'react'
import type { PublicProfessional } from '../data/types'
import { Avatar } from './Avatar'

interface ProfessionalPickerProps {
  professionals: PublicProfessional[]
  /** null means "no preference". */
  selectedId: string | null
  onSelect: (professionalId: string | null) => void
}

/**
 * The person without a background, standing in the card's frame. If there is
 * no cut-out (someone the owner just added) or it fails to load, the round
 * avatar takes its place.
 */
function Portrait({ professional }: { professional: PublicProfessional }) {
  const [failed, setFailed] = useState(false)
  if (!professional.cutoutUrl || failed) {
    return (
      <span className="team-card__fallback">
        <Avatar professional={professional} />
      </span>
    )
  }
  return (
    <img
      className="team-card__person"
      src={professional.cutoutUrl}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}

/**
 * One card per person, plus "no preference" first. Under the cards are native
 * radio buttons, so arrow keys and screen readers work as before. Each radio is
 * named by the person's name alone; the specialty and the bio are read as its
 * description.
 */
export function ProfessionalPicker({
  professionals,
  selectedId,
  onSelect,
}: ProfessionalPickerProps) {
  const id = useId()

  return (
    <fieldset className="team-picker">
      <legend className="visually-hidden">Profissional</legend>

      <label className="team-card team-card--any">
        <input
          type="radio"
          name="professional"
          value=""
          className="visually-hidden"
          checked={selectedId === null}
          aria-labelledby={`${id}-any-name`}
          aria-describedby={`${id}-any-note`}
          onChange={() => onSelect(null)}
        />
        <span className="team-card__stage" aria-hidden="true">
          <span className="team-card__faces">
            {professionals.slice(0, 3).map((professional) => (
              <Avatar key={professional.id} professional={professional} size="small" />
            ))}
          </span>
        </span>
        <span className="team-card__text">
          <span id={`${id}-any-name`} className="team-card__name">
            Sem preferência
          </span>
          <span id={`${id}-any-note`} className="team-card__specialty">
            Mostra mais horários
          </span>
        </span>
      </label>

      {professionals.map((professional) => {
        const base = `${id}-${professional.id}`
        const described = [
          professional.specialty && `${base}-specialty`,
          professional.bio && `${base}-bio`,
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <label key={professional.id} className="team-card">
            <input
              type="radio"
              name="professional"
              value={professional.id}
              className="visually-hidden"
              checked={selectedId === professional.id}
              aria-labelledby={`${base}-name`}
              aria-describedby={described || undefined}
              onChange={() => onSelect(professional.id)}
            />
            <span className="team-card__stage">
              <span className="team-card__figure" aria-hidden="true">
                <Portrait professional={professional} />
              </span>
              {professional.bio && (
                <span id={`${base}-bio`} className="team-card__bio">
                  {professional.bio}
                </span>
              )}
            </span>
            <span className="team-card__text">
              <span id={`${base}-name`} className="team-card__name">
                {professional.name}
              </span>
              {professional.specialty && (
                <span id={`${base}-specialty`} className="team-card__specialty">
                  {professional.specialty}
                </span>
              )}
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}
