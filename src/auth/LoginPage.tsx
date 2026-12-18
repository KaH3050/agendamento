import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useApi } from '../data/apiContext'
import { DEMO_CLINIC_LOGIN, DEMO_CUSTOMER_LOGIN, DEMO_LOGIN } from '../data/demoLogins'
import {
  EmailNotConfirmedError,
  TooManyAttemptsError,
  WrongCredentialsError,
  type Role,
} from '../data/types'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useAuth } from './authContext'
import { FORGOT_PATH_OF, safeRedirect } from './redirect'

/** What changes between the owner's login and the customer's. */
const AREAS = {
  owner: {
    title: 'Entrar no painel',
    lead: 'Cada dono vê só a agenda, os serviços e os horários da própria empresa.',
    demo: [
      { label: 'Barbearia Exemplo', ...DEMO_LOGIN },
      { label: 'Clínica Sorriso', ...DEMO_CLINIC_LOGIN },
    ],
    wrongAccount:
      'Esta é uma conta de cliente. Para ver seus agendamentos, use a área do cliente.',
    otherArea: { to: '/conta/entrar', label: 'Sou cliente' },
  },
  customer: {
    title: 'Entrar na sua conta',
    lead: 'Uma conta para todas as empresas: veja seus horários e cancele quando precisar.',
    demo: [{ label: 'Cliente', ...DEMO_CUSTOMER_LOGIN }],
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
          : caught instanceof EmailNotConfirmedError
            ? 'Confirme seu e-mail pelo link que enviamos e depois entre.'
            : caught instanceof TooManyAttemptsError
              ? 'Muitas tentativas seguidas. Espere um minuto e tente de novo.'
              : 'Não foi possível entrar. Tente de novo.',
      )
      setIsSubmitting(false)
    }
  }

  function fillDemo(account: { email: string; password: string }) {
    setEmail(account.email)
    setPassword(account.password)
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

      <p className="login__switch">
        {/* Takes the typed e-mail along, so nobody has to type it twice. */}
        <Link to={FORGOT_PATH_OF[role]} state={{ email }}>
          Esqueci minha senha
        </Link>
      </p>

      {role === 'customer' && (
        <p className="login__switch">
          Ainda não tem conta?{' '}
          <Link to="/conta/criar" state={location.state}>
            Criar conta
          </Link>
        </p>
      )}

      <div className="demo-box">
        {area.demo.map((account) => (
          <div key={account.email} className="demo-box__account">
            <p>
              {area.demo.length > 1 ? `${account.label}: ` : 'Conta de demonstração: '}
              {account.email}, senha {account.password}.
            </p>
            <button
              type="button"
              className="secondary-button"
              onClick={() => fillDemo(account)}
              aria-label={`Preencher com a conta de demonstração: ${account.label}`}
            >
              Preencher
            </button>
          </div>
        ))}
      </div>

      <nav className="login__back" aria-label="Outras entradas">
        <Link to={area.otherArea.to}>{area.otherArea.label}</Link>
        <Link to="/">Voltar ao início</Link>
      </nav>
    </div>
  )
}
