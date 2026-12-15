import { useId, useState, type FormEvent } from 'react'
import {
  validateProfessionalInput,
  type ProfessionalErrors,
} from '../data/professionalInput'
import {
  LastProfessionalError,
  ProfessionalHasBookingsError,
  type Professional,
  type ProfessionalInput,
} from '../data/types'

interface ProfessionalFormProps {
  /** The person being edited. Leave out to add someone new. */
  professional?: Professional
  onSave: (input: ProfessionalInput) => Promise<void>
  onCancel: () => void
}

/** The back end's reasons to refuse, said in the owner's words. */
function saveErrorMessage(error: unknown, name: string): string {
  if (error instanceof ProfessionalHasBookingsError) {
    return `${name} tem horários marcados. Remarque ou cancele esses horários antes de tirar da agenda.`
  }
  if (error instanceof LastProfessionalError) {
    return 'A equipe precisa de pelo menos uma pessoa atendendo.'
  }
  return 'Não foi possível salvar. Tente de novo.'
}

export function ProfessionalForm({
  professional,
  onSave,
  onCancel,
}: ProfessionalFormProps) {
  const id = useId()
  const [name, setName] = useState(professional?.name ?? '')
  const [active, setActive] = useState(professional?.active ?? true)
  const [errors, setErrors] = useState<ProfessionalErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input: ProfessionalInput = { name: name.trim(), active }
    const found = validateProfessionalInput(input)
    setErrors(found)
    if (found.name) {
      document.getElementById(`${id}-name`)?.focus()
      return
    }

    setIsSaving(true)
    setSaveError(null)
    try {
      await onSave(input)
    } catch (error) {
      setSaveError(saveErrorMessage(error, professional?.name ?? input.name))
      setIsSaving(false)
    }
  }

  const label = professional ? `Editar ${professional.name}` : 'Nova pessoa na equipe'

  return (
    <form className="panel-form" onSubmit={handleSubmit} noValidate aria-label={label}>
      <h2 className="panel-form__title">{label}</h2>

      <div className="field">
        <label htmlFor={`${id}-name`}>Nome</label>
        <input
          id={`${id}-name`}
          value={name}
          autoComplete="off"
          maxLength={60}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${id}-name-error` : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        {errors.name && (
          <p id={`${id}-name-error`} className="field__error">
            {errors.name}
          </p>
        )}
      </div>

      <label className="checkbox">
        <input
          type="checkbox"
          checked={active}
          onChange={(event) => setActive(event.target.checked)}
        />
        Atendendo: aparece para os clientes
      </label>

      {saveError && (
        <p className="notice" role="alert">
          {saveError}
        </p>
      )}

      <div className="actions">
        <button type="submit" className="primary-button" disabled={isSaving}>
          {isSaving ? 'Salvando…' : 'Salvar'}
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={onCancel}
          disabled={isSaving}
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}
