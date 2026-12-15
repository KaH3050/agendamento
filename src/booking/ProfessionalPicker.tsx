import type { PointerEvent } from 'react'
import type { PublicProfessional } from '../data/types'
import { Avatar } from './Avatar'

interface ProfessionalPickerProps {
  professionals: PublicProfessional[]
  /** null means "no preference". */
  selectedId: string | null
  onSelect: (professionalId: string | null) => void
}

/**
 * Tilts the card towards the pointer. It writes CSS variables straight onto
 * the element instead of using React state, so moving the mouse never makes
 * React render again. The CSS only uses them for mouse users who have not
 * asked for less motion.
 */
function tilt(event: PointerEvent<HTMLLabelElement>) {
  if (event.pointerType !== 'mouse') return
  const card = event.currentTarget
  const box = card.getBoundingClientRect()
  const x = (event.clientX - box.left) / box.width // 0 at the left edge, 1 at the right
  const y = (event.clientY - box.top) / box.height
  card.style.setProperty('--tilt-x', `${(0.5 - y) * 10}deg`)
  card.style.setProperty('--tilt-y', `${(x - 0.5) * 12}deg`)
  card.style.setProperty('--glare-x', `${x * 100}%`)
  card.style.setProperty('--glare-y', `${y * 100}%`)
}

function untilt(event: PointerEvent<HTMLLabelElement>) {
  const { style } = event.currentTarget
  for (const name of ['--tilt-x', '--tilt-y', '--glare-x', '--glare-y']) {
    style.removeProperty(name)
  }
}

/**
 * One card per person, plus "no preference" first. Under the cards are native
 * radio buttons, so arrow keys and screen readers work as before.
 */
export function ProfessionalPicker({
  professionals,
  selectedId,
  onSelect,
}: ProfessionalPickerProps) {
  return (
    <fieldset className="team-picker">
      <legend className="visually-hidden">Profissional</legend>

      <label className="team-card" onPointerMove={tilt} onPointerLeave={untilt}>
        <input
          type="radio"
          name="professional"
          value=""
          className="visually-hidden"
          checked={selectedId === null}
          onChange={() => onSelect(null)}
        />
        <span className="team-card__faces" aria-hidden="true">
          {professionals.slice(0, 3).map((professional) => (
            <Avatar key={professional.id} professional={professional} size="small" />
          ))}
        </span>
        <span className="team-card__name">Sem preferência</span>
        <span className="team-card__note">Mostra mais horários</span>
      </label>

      {professionals.map((professional) => (
        <label
          key={professional.id}
          className="team-card"
          onPointerMove={tilt}
          onPointerLeave={untilt}
        >
          <input
            type="radio"
            name="professional"
            value={professional.id}
            className="visually-hidden"
            checked={selectedId === professional.id}
            onChange={() => onSelect(professional.id)}
          />
          <Avatar professional={professional} />
          <span className="team-card__name">{professional.name}</span>
        </label>
      ))}
    </fieldset>
  )
}
