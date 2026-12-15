import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/authContext'
import { safeRedirect } from '../auth/redirect'
import { useApi } from '../data/apiContext'
import { EmailTakenError, type SignUpInput } from '../data/types'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { MIN_PASSWORD_LENGTH, validateSignUp, type SignUpErrors } from './signUp'

const FIELDS: {
  name: keyof SignUpInput
  label: string
  type: string
  autoComplete: string
  inputMode?: 'tel' | 'email'
  hint?: string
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
  {
    name: 'password',
    label: 'Senha',
    type: 'password',
    autoComplete: 'new-password',
    hint: `Pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
  },
]

const EMPTY: SignUpInput = { name: '', phone: '', email: '', password: '' }

/** Creating a customer account is optional: booking works without one. */
export function SignUpPage() {
  useDocumentTitle('Criar conta')
  const api = useApi()
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const target = safeRedirect(
    (location.state as { from?: unknown } | null)?.from,
    'customer',
  )

  const [values, setValues] = useState<SignUpInput>(EMPTY)
  const [errors, setErrors] = useState<SignUpErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  if (auth.status === 'signedIn' && auth.session.role === 'customer' && !isSubmitting) {
    return <Navigate to={target} replace />
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const field = event.target.name as keyof SignUpInput
    setValues((current) => ({ ...current, [field]: event.target.value }))
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = validateSignUp(values)
    setErrors(found)
    setFormError(null)

    const firstInvalid = FIELDS.find((field) => found[field.name])
    if (firstInvalid) {
      formRef.current
        ?.querySelector<HTMLInputElement>(`[name="${firstInvalid.name}"]`)
        ?.focus()
      return
    }

    setIsSubmitting(true)
    try {
      await api.signUp(values)
      navigate(target, { replace: true })
    } catch (caught) {
      if (caught instanceof EmailTakenError) {
        setErrors({ email: 'Já existe uma conta com este e-mail. Entre com ela.' })
      } else {
        setFormError('Não foi possível criar a conta. Tente de novo.')
      }
      setIsSubmitting(false)
    }
  }

  return (
    <div className="login">
      <p className="demo-note">Demonstração com dados fictícios</p>
      <h1>Criar conta</h1>
      <p className="login__lead">
        Com uma conta, seus agendamentos ficam salvos e o formulário já vem preenchido.
      </p>

      <form
        ref={formRef}
        className="customer-form login__sheet"
        onSubmit={handleSubmit}
        noValidate
      >
        {FIELDS.map((field) => {
          const id = `signup-${field.name}`
          const error = errors[field.name]
          // The hint is replaced by the error, so only point at what is on the page.
          const describedBy = [
            error && `${id}-error`,
            field.hint && !error && `${id}-hint`,
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <div className="field" key={field.name}>
              <label htmlFor={id}>{field.label}</label>
              <input
                id={id}
                name={field.name}
                type={field.type}
                autoComplete={field.autoComplete}
                inputMode={field.inputMode}
                value={values[field.name]}
                onChange={handleChange}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy || undefined}
              />
              {field.hint && !error && (
                <p id={`${id}-hint`} className="field__hint">
                  {field.hint}
                </p>
              )}
              {error && (
                <p id={`${id}-error`} className="field__error">
                  {error}
                </p>
              )}
            </div>
          )
        })}

        {formError && (
          <p className="notice" role="alert">
            {formError}
          </p>
        )}

        <button type="submit" className="primary-button" disabled={isSubmitting}>
          {isSubmitting ? 'Criando conta…' : 'Criar conta'}
        </button>
      </form>

      <p className="login__switch">
        Já tem conta?{' '}
        <Link to="/conta/entrar" state={location.state}>
          Entrar
        </Link>
      </p>
      <p className="login__note">
        Nesta demonstração a conta fica só na memória do navegador e some ao recarregar a
        página.
      </p>
    </div>
  )
}
