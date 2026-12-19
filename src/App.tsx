import { lazy, Suspense, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import { SignUpPage } from './account/SignUpPage'
import { ForgotPasswordPage } from './auth/ForgotPasswordPage'
import { LoginPage } from './auth/LoginPage'
import { NewPasswordPage } from './auth/NewPasswordPage'
import { RequireRole } from './auth/RequireRole'
import { HomePage } from './home/HomePage'
import { LoadErrorBoundary } from './LoadErrorBoundary'
import { NotFoundPage } from './NotFoundPage'
import { ScrollToTop } from './ScrollToTop'
import { SiteFooter } from './SiteFooter'
import { SiteBrandContext, type SiteBrand } from './siteBrand'
import { SiteHeader } from './SiteHeader'

// Each of these becomes a file of its own, downloaded the first time it is
// needed. The small pages (home, login, sign-up) stay in the first download.
const OwnerPanel = lazy(() => import('./owner/OwnerPanel'))
const BookingPage = lazy(() =>
  import('./booking/BookingPage').then((m) => ({ default: m.BookingPage })),
)
const BookingDetailsPage = lazy(() =>
  import('./booking/BookingDetailsPage').then((m) => ({ default: m.BookingDetailsPage })),
)
const MyAccountPage = lazy(() =>
  import('./account/MyAccountPage').then((m) => ({ default: m.MyAccountPage })),
)

function App() {
  // The top bar shows the business whose page is open; pages set it, the bar reads it.
  const { pathname } = useLocation()
  const [brand, setBrand] = useState<SiteBrand | null>(null)

  return (
    <SiteBrandContext value={{ brand, setBrand }}>
      <ScrollToTop />
      <SiteHeader />
      <main className="app">
        <LoadErrorBoundary page={pathname}>
          <Suspense fallback={<p className="page-status">Carregando…</p>}>
            <Routes>
              {/* The way in: customers on one side, the owner on the other. */}
              <Route path="/" element={<HomePage />} />

              {/* Customer accounts are optional. Only /conta itself needs one. */}
              <Route path="/conta/entrar" element={<LoginPage role="customer" />} />
              <Route path="/conta/criar" element={<SignUpPage />} />
              <Route
                path="/conta/esqueci-senha"
                element={<ForgotPasswordPage role="customer" />}
              />
              {/* Where the link in the password e-mail lands, for both kinds of account. */}
              <Route path="/nova-senha" element={<NewPasswordPage />} />
              <Route path="/conta" element={<RequireRole role="customer" />}>
                <Route index element={<MyAccountPage />} />
              </Route>

              {/* Owner panel. Routes inside need a signed-in owner. */}
              <Route path="/painel/entrar" element={<LoginPage role="owner" />} />
              <Route
                path="/painel/esqueci-senha"
                element={<ForgotPasswordPage role="owner" />}
              />
              <Route element={<RequireRole role="owner" />}>
                <Route path="/painel/*" element={<OwnerPanel />} />
              </Route>

              {/* Public pages. */}
              <Route path="/agendamento/:token" element={<BookingDetailsPage />} />
              <Route path="/:slug" element={<BookingPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </LoadErrorBoundary>
      </main>
      <SiteFooter />
    </SiteBrandContext>
  )
}

export default App
