/**
 * The fictional demo accounts, shown on the login pages so visitors can try
 * the system. They exist in the mock and in the Supabase demo project alike.
 * Kept apart from the mock so the real build does not carry the mock along.
 */
export const DEMO_LOGIN = { email: 'dono@exemplo.com', password: 'demo1234' }
export const DEMO_CLINIC_LOGIN = { email: 'clinica@exemplo.com', password: 'demo1234' }
export const DEMO_CUSTOMER_LOGIN = { email: 'cliente@exemplo.com', password: 'demo1234' }

/** Everyone shares these accounts, so the app does not offer to change their password. */
export function isDemoEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase()
  return [DEMO_LOGIN, DEMO_CLINIC_LOGIN, DEMO_CUSTOMER_LOGIN].some(
    (login) => login.email === normalized,
  )
}
