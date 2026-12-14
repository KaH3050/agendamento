import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useApi } from '../data/apiContext'
import { DEMO_LOGIN } from '../data/mockApi'
import { WrongCredentialsError } from '../data/types'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useAuth } from './authContext'

/** Only same-site paths inside the panel, so a crafted link cannot send people elsewhere. */
function safeRedirect(from: unknown): string {
  return typeof from === 'string' && from.startsWith('/painel') ? from : '/painel'
}

export function LoginPage() {
  useDocumentTitle('Entrar no painel')
  const api = useApi()
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const target = safeRedirect((location.state as { from?: unknown } | null)?.from)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (auth.status === 'signedIn') return <Navigate to={target} replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Informe o e-mail e a senha.')
      return
    }
    setIsSubmitting(true)
    setError(null)
    try {
      await api.signIn(email, password)
      navigate(target, { replace: true })
    } catch (caught) {
      setError(
        caught instanceof WrongCredentialsError
          ? 'E-mail ou senha incorretos.'
          : 'Não foi possível entrar. Tente de novo.',
      )
      setIsSubmitting(false)
    }
  }

  function fillDemo() {
    setEmail(DEMO_LOGIN.email)
    setPassword(DEMO_LOGIN.password)
    setError(null)
  }

  return (
    <div className="login">
      <p className="demo-note">Demonstração com dados fictícios</p>
      <h1>Entrar no painel</h1>
      <p className="login__lead">Onde o dono vê a agenda e ajusta serviços e horários.</p>

      <form className="customer-form login__sheet" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="login-email">E-mail</label>
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="login-password">Senha</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="primary-button" disabled={isSubmitting}>
          {isSubmitting ? 'Entrando…' : 'Entrar'}
        </button>
      </form>

      <div className="demo-box">
        <p>
          Esta é uma conta de demonstração: {DEMO_LOGIN.email}, senha{' '}
          {DEMO_LOGIN.password}.
        </p>
        <button type="button" className="secondary-button" onClick={fillDemo}>
          Preencher com a conta de demonstração
        </button>
      </div>

      <p className="login__back">
        <Link to="/">Ver a página de agendamento</Link>
      </p>
    </div>
  )
}
