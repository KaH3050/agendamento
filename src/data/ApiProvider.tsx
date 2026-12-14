import type { ReactNode } from 'react'
import { ApiContext } from './apiContext'
import type { Api } from './types'

export function ApiProvider({ api, children }: { api: Api; children: ReactNode }) {
  return <ApiContext value={api}>{children}</ApiContext>
}
