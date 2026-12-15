import '@fontsource/michroma'
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/inter'
import '@fontsource-variable/big-shoulders-display'
import '@fontsource-variable/figtree'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App.tsx'
import { ApiProvider } from './data/ApiProvider'
import { createSupabaseApi } from './data/supabaseApi'
import type { Api } from './data/types'
import { AuthProvider } from './auth/AuthProvider'
import './index.css'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// With the keys in .env the app talks to Supabase. Without them it runs on
// the in-memory demo data, loaded only then, so it never ships with the real build.
const api: Api =
  url && key
    ? createSupabaseApi({ url, key })
    : (await import('./data/mockApi')).createMockApi({ latencyMs: 300 })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ApiProvider api={api}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ApiProvider>
    </BrowserRouter>
  </StrictMode>,
)
