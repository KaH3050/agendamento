import type { Role } from '../data/types'

/** The page each kind of account lands on after signing in. */
export const HOME_OF: Record<Role, string> = {
  owner: '/painel',
  customer: '/conta',
}

export const LOGIN_PATH_OF: Record<Role, string> = {
  owner: '/painel/entrar',
  customer: '/conta/entrar',
}

export const FORGOT_PATH_OF: Record<Role, string> = {
  owner: '/painel/esqueci-senha',
  customer: '/conta/esqueci-senha',
}

/**
 * Where to go after signing in. Only paths on this site are accepted, so a
 * crafted link cannot send people to another site ("//evil.com" is a full
 * address to the browser). Owners only go inside the panel; customers go
 * anywhere but the panel, for example back to the booking page.
 */
export function safeRedirect(from: unknown, role: Role): string {
  if (typeof from !== 'string') return HOME_OF[role]
  const isSitePath =
    from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/\\')
  const isPanel =
    from === '/painel' || from.startsWith('/painel/') || from.startsWith('/painel?')
  if (!isSitePath) return HOME_OF[role]
  if (role === 'owner') return isPanel ? from : HOME_OF.owner
  return isPanel ? HOME_OF.customer : from
}
