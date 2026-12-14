import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import type { Customer } from '../data/types'
import { normalizeCustomer, validateCustomer, type CustomerErrors } from './customer'

interface CustomerFormProps {
  /**
   * The values live in the parent, so they survive when the form is hidden
   * and shown again, for example after picking another time.
   */
  values: Customer
  onValuesChange: (values: Customer) => void
  /** Shown above the button so people see what they are confirming. */
  summary: ReactNode
  onSubmit: (customer: Customer) => Promise<void>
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
  summary,
  onSubmit,
}: CustomerFormProps) {
  const [errors, setErrors] = useState<CustomerErrors>({})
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
    setErrors(found)

    const firstInvalid = FIELDS.find((field) => found[field.name])
    if (firstInvalid) {
      formRef.current
        ?.querySelector<HTMLInputElement>(`[name="${firstInvalid.name}"]`)
        ?.focus()
      return
    }

    setIsSubmitting(true)
    try {
      await onSubmit(normalizeCustomer(values))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form ref={formRef} className="customer-form" onSubmit={handleSubmit} noValidate>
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

      {summary}

      <button type="submit" className="primary-button" disabled={isSubmitting}>
        {isSubmitting ? 'Confirmando…' : 'Confirmar agendamento'}
      </button>
    </form>
  )
}
