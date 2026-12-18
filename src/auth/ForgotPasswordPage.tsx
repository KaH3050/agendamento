import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { validateEmail } from '../booking/customer'
import { useApi } from '../data/apiContext'
import { isDemoEmail } from '../data/demoLogins'
import { TooManyAttemptsError, type Role } from '../data/types'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { LOGIN_PATH_OF } from './redirect'

/** Asks for the e-mail and sends a link to choose a new password. */
export function ForgotPasswordPage({ role }: { role: Role }) {
  useDocumentTitle('Esqueci minha senha')
  const api = useApi()
  const typedAtLogin = (useLocation().state as { email?: unknown } | null)?.email

  const [email, setEmail] = useState(typeof typedAtLogin === 'string' ? typedAtLogin : '')
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const address = email.trim().toLowerCase()
    const invalid = validateEmail(address)
    if (invalid) {
      setError(invalid)
      return
    }
    if (isDemoEmail(address)) {
      setError('Esta é uma conta de demonstração: a senha está na tela de entrada.')
      return
    }
    setIsSubmitting(true)
    setError(null)
    try {
      await api.requestPasswordReset(address)
      setSentTo(address)
    } catch (caught) {
      setError(
        caught instanceof TooManyAttemptsError
          ? 'Muitas tentativas seguidas. Espere um minuto e tente de novo.'
          : 'Não foi possível enviar o link. Tente de novo.',
      )
    }
    setIsSubmitting(false)
  }

  if (sentTo) {
    return (
      <div className="login">
        <h1>Confira seu e-mail</h1>
        {/* "Se existir": the page must not reveal who has an account. */}
        <p className="login__lead" role="status">
          Se existir uma conta com <strong>{sentTo}</strong>, enviamos um link para criar
          uma senha nova.
        </p>
        <p className="login__note">
          Não chegou? Confira a caixa de spam. O link pode levar alguns minutos.
        </p>
        <Link className="primary-button" to={LOGIN_PATH_OF[role]}>
          Voltar para a entrada
        </Link>
      </div>
    )
  }

  return (
    <div className="login">
      <h1>Esqueci minha senha</h1>
      <p className="login__lead">
        Informe o e-mail da sua conta. Enviamos um link para você criar uma senha nova.
      </p>

      <form className="customer-form login__sheet" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="forgot-email">E-mail</label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="username"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="primary-button" disabled={isSubmitting}>
          {isSubmitting ? 'Enviando…' : 'Enviar link'}
        </button>
      </form>

      <p className="login__switch">
        <Link to={LOGIN_PATH_OF[role]}>Voltar para a entrada</Link>
      </p>
    </div>
  )
}
