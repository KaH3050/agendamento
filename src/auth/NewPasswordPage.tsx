import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { MIN_PASSWORD_LENGTH } from '../account/signUp'
import { useApi } from '../data/apiContext'
import { isDemoEmail } from '../data/demoLogins'
import {
  NotSignedInError,
  SamePasswordError,
  TooManyAttemptsError,
  ValidationError,
} from '../data/types'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useAuth } from './authContext'
import { FORGOT_PATH_OF, HOME_OF } from './redirect'

function messageFor(error: unknown): string {
  if (error instanceof SamePasswordError) return 'Escolha uma senha diferente da atual.'
  if (error instanceof ValidationError) return 'Escolha uma senha mais forte.'
  if (error instanceof NotSignedInError) return 'O link expirou. Peça um novo.'
  if (error instanceof TooManyAttemptsError) {
    return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.'
  }
  return 'Não foi possível salvar a senha. Tente de novo.'
}

/**
 * Where the link in the e-mail lands. The link signs the person in, so having
 * a session is what proves they own the address. With no session, the link was
 * old, already used, or never there.
 */
export function NewPasswordPage() {
  useDocumentTitle('Criar senha nova')
  const api = useApi()
  const auth = useAuth()
  const navigate = useNavigate()
  const { hash } = useLocation()
  // An expired link comes back with the error after the "#". It is read once,
  // so someone already signed in is not offered the form by mistake.
  const [linkFailed] = useState(() => new URLSearchParams(hash.slice(1)).has('error'))

  const [password, setPassword] = useState('')
  const [repeated, setRepeated] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (auth.status === 'loading') return <p className="page-status">Abrindo o link…</p>

  if (linkFailed || auth.status === 'signedOut') {
    return (
      <div className="login">
        <h1>Este link não vale mais</h1>
        <p className="login__lead">
          O link para criar uma senha nova expira e só funciona uma vez. Peça outro para
          continuar.
        </p>
        <Link className="primary-button" to={FORGOT_PATH_OF.customer}>
          Pedir um link novo
        </Link>
      </div>
    )
  }

  const { session } = auth

  if (isDemoEmail(session.email)) {
    return (
      <div className="login">
        <h1>Conta de demonstração</h1>
        <p className="login__lead">
          Esta conta é usada por todos os visitantes, por isso a senha dela não muda.
        </p>
        <Link className="primary-button" to={HOME_OF[session.role]}>
          Continuar
        </Link>
      </div>
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
      return
    }
    if (password !== repeated) {
      setError('As duas senhas estão diferentes.')
      return
    }
    setIsSubmitting(true)
    setError(null)
    try {
      await api.updatePassword(password)
      navigate(HOME_OF[session.role], { replace: true })
    } catch (caught) {
      setError(messageFor(caught))
      setIsSubmitting(false)
    }
  }

  return (
    <div className="login">
      <h1>Criar senha nova</h1>
      <p className="login__lead">
        Para a conta <strong>{session.email}</strong>.
      </p>

      <form className="customer-form login__sheet" onSubmit={handleSubmit} noValidate>
        {/* Lets password managers save the new password under the right account. */}
        <input
          type="text"
          autoComplete="username"
          value={session.email}
          readOnly
          hidden
        />
        <div className="field">
          <label htmlFor="new-password">Senha nova</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            aria-describedby="new-password-hint"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p id="new-password-hint" className="field__hint">
            Pelo menos {MIN_PASSWORD_LENGTH} caracteres.
          </p>
        </div>
        <div className="field">
          <label htmlFor="repeat-password">Repita a senha</label>
          <input
            id="repeat-password"
            type="password"
            autoComplete="new-password"
            value={repeated}
            onChange={(event) => setRepeated(event.target.value)}
          />
        </div>

        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="primary-button" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando…' : 'Salvar senha'}
        </button>
      </form>
    </div>
  )
}
