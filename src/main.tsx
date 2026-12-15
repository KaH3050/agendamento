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
import { createMockApi } from './data/mockApi'
import { AuthProvider } from './auth/AuthProvider'
import './index.css'

// Fake data for now. Step 5 swaps this for the Supabase version.
const api = createMockApi({ latencyMs: 300 })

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
