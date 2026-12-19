import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react'
import type { Customer } from '../data/types'
import { normalizeCustomer, validateCustomer, type CustomerErrors } from './customer'
import { MAX_NOTE_LENGTH, normalizeNote, validateNote } from './note'

interface CustomerFormProps {
  /**
   * The values live in the parent, so they survive when the form is hidden
   * and shown again, for example after picking another time.
   */
  values: Customer
  onValuesChange: (values: Customer) => void
  /** The optional note. Kept in the parent for the same reason as the values. */
  note: string
  onNoteChange: (note: string) => void
  /** Who will read the note, for the hint under it. */
  businessName: string
  /** Shown above the button so people see what they are confirming. */
  summary: ReactNode
  onSubmit: (customer: Customer, note: string | undefined) => Promise<void>
}

const FIELDS: {
  name: keyof Customer
  label: string
  type: string
  autoComplete: string
  inputMode?: 'tel' | 'email'
}[] = [
  { name: 'name', label: 'Nome', type: 'text', autoComplete: 'name' },
  {
    name: 'phone',
    label: 'Telefone com DDD',
    type: 'tel',
    autoComplete: 'tel',
    inputMode: 'tel',
  },
  {
    name: 'email',
    label: 'E-mail',
    type: 'email',
    autoComplete: 'email',
    inputMode: 'email',
  },
]

export function CustomerForm({
  values,
  onValuesChange,
  note,
  onNoteChange,
  businessName,
  summary,
  onSubmit,
}: CustomerFormProps) {
  const noteId = useId()
  const [errors, setErrors] = useState<CustomerErrors>({})
  const [noteError, setNoteError] = useState<string | undefined>()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  // One handler for every field: the input's name says which value to change.
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const field = event.target.name as keyof Customer
    onValuesChange({ ...values, [field]: event.target.value })
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = validateCustomer(values)
    const foundNote = validateNote(note)
    setErrors(found)
    setNoteError(foundNote)

    const firstInvalid =
      FIELDS.find((field) => found[field.name])?.name ?? (foundNote && 'note')
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus()
      return
    }

    setIsSubmitting(true)
    try {
      await onSubmit(normalizeCustomer(values), normalizeNote(note))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form ref={formRef} className="customer-form" onSubmit={handleSubmit} noValidate>
      <p className="demo-warning">
        <strong>Isto é uma demonstração.</strong> Use dados inventados: o horário não vale
        de verdade, e as marcações são apagadas toda madrugada.
      </p>

      {FIELDS.map((field) => {
        const error = errors[field.name]
        const errorId = `${field.name}-error`
        return (
          <div key={field.name} className="field">
            <label htmlFor={field.name}>{field.label}</label>
            <input
              id={field.name}
              name={field.name}
              type={field.type}
              autoComplete={field.autoComplete}
              inputMode={field.inputMode}
              value={values[field.name]}
              onChange={handleChange}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
            {error && (
              <p id={errorId} className="field__error">
                {error}
              </p>
            )}
          </div>
        )
      })}

      <div className="field">
        <label htmlFor={noteId}>Observação (opcional)</label>
        <textarea
          id={noteId}
          name="note"
          rows={3}
          // May hold health details: do not let the browser keep it for autofill.
          autoComplete="off"
          maxLength={MAX_NOTE_LENGTH}
          value={note}
          onChange={(event) => {
            onNoteChange(event.target.value)
            setNoteError(undefined)
          }}
          aria-invalid={noteError ? true : undefined}
          aria-describedby={noteError ? `${noteId}-error` : `${noteId}-hint`}
        />
        {noteError ? (
          <p id={`${noteId}-error`} className="field__error">
            {noteError}
          </p>
        ) : (
          <p id={`${noteId}-hint`} className="field__hint">
            Algo que {businessName} precisa saber antes do atendimento. Só a equipe vê.
            Escreva apenas o necessário.
          </p>
        )}
        <p className="field__count" aria-hidden="true">
          {note.length}/{MAX_NOTE_LENGTH}
        </p>
      </div>

      {summary}

      <button type="submit" className="primary-button" disabled={isSubmitting}>
        {isSubmitting ? 'Confirmando…' : 'Confirmar agendamento'}
      </button>
    </form>
  )
}
