import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useApi } from '../data/apiContext'
import { DEMO_CUSTOMER_LOGIN, DEMO_LOGIN } from '../data/mockApi'
import { WrongCredentialsError, type Role } from '../data/types'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useAuth } from './authContext'
import { safeRedirect } from './redirect'

/** What changes between the owner's login and the customer's. */
const AREAS = {
  owner: {
    title: 'Entrar no painel',
    lead: 'Onde o dono vê a agenda e ajusta serviços e horários.',
    demo: DEMO_LOGIN,
    wrongAccount:
      'Esta é uma conta de cliente. Para ver seus agendamentos, use a área do cliente.',
    otherArea: { to: '/conta/entrar', label: 'Sou cliente' },
  },
  customer: {
    title: 'Entrar na sua conta',
    lead: 'Veja seus agendamentos e cancele quando precisar.',
    demo: DEMO_CUSTOMER_LOGIN,
    wrongAccount: 'Esta é a conta do dono. Use a entrada do painel.',
    otherArea: { to: '/painel/entrar', label: 'Sou o dono' },
  },
} satisfies Record<Role, unknown>

/** The same login form for both kinds of account, at /painel/entrar and /conta/entrar. */
export function LoginPage({ role }: { role: Role }) {
  const area = AREAS[role]
  useDocumentTitle(area.title)
  const api = useApi()
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const target = safeRedirect((location.state as { from?: unknown } | null)?.from, role)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Already signed in with the right kind of account: nothing to do here.
  if (auth.status === 'signedIn' && auth.session.role === role && !isSubmitting) {
    return <Navigate to={target} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Informe o e-mail e a senha.')
      return
    }
    setIsSubmitting(true)
    setError(null)
    try {
      const session = await api.signIn(email, password)
      if (session.role !== role) {
        // Right password, wrong door. Do not stay signed in by surprise.
        await api.signOut()
        setError(area.wrongAccount)
        setIsSubmitting(false)
        return
      }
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
    setEmail(area.demo.email)
    setPassword(area.demo.password)
    setError(null)
  }

  return (
    <div className="login">
      <p className="demo-note">Demonstração com dados fictícios</p>
      <h1>{area.title}</h1>
      <p className="login__lead">{area.lead}</p>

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

      {role === 'customer' && (
        <p className="login__switch">
          Ainda não tem conta?{' '}
          <Link to="/conta/criar" state={location.state}>
            Criar conta
          </Link>
        </p>
      )}

      <div className="demo-box">
        <p>
          Conta de demonstração: {area.demo.email}, senha {area.demo.password}.
        </p>
        <button type="button" className="secondary-button" onClick={fillDemo}>
          Preencher com a conta de demonstração
        </button>
      </div>

      <nav className="login__back" aria-label="Outras entradas">
        <Link to={area.otherArea.to}>{area.otherArea.label}</Link>
        <Link to="/">Voltar ao início</Link>
      </nav>
    </div>
  )
}
