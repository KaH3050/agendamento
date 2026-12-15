import type { PublicProfessional } from '../data/types'

interface ProfessionalPickerProps {
  professionals: PublicProfessional[]
  /** null means "no preference". */
  selectedId: string | null
  onSelect: (professionalId: string | null) => void
}

/** Same radio rows as the services. "No preference" comes first and shows the most times. */
export function ProfessionalPicker({
  professionals,
  selectedId,
  onSelect,
}: ProfessionalPickerProps) {
  return (
    <fieldset className="choice-list">
      <legend className="visually-hidden">Profissional</legend>
      <label className="choice choice--short">
        <input
          type="radio"
          name="professional"
          value=""
          checked={selectedId === null}
          onChange={() => onSelect(null)}
        />
        <span className="choice__name">Sem preferência</span>
        <span className="choice__meta">Mostra mais horários</span>
      </label>
      {professionals.map((professional) => (
        <label key={professional.id} className="choice choice--short">
          <input
            type="radio"
            name="professional"
            value={professional.id}
            checked={selectedId === professional.id}
            onChange={() => onSelect(professional.id)}
          />
          <span className="choice__name">{professional.name}</span>
        </label>
      ))}
    </fieldset>
  )
}
