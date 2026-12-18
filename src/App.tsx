import { useState } from 'react'
import { Route, Routes } from 'react-router'
import { MyAccountPage } from './account/MyAccountPage'
import { SignUpPage } from './account/SignUpPage'
import { ForgotPasswordPage } from './auth/ForgotPasswordPage'
import { LoginPage } from './auth/LoginPage'
import { NewPasswordPage } from './auth/NewPasswordPage'
import { RequireRole } from './auth/RequireRole'
import { BookingDetailsPage } from './booking/BookingDetailsPage'
import { BookingPage } from './booking/BookingPage'
import { HomePage } from './HomePage'
import { NotFoundPage } from './NotFoundPage'
import { AgendaPage } from './owner/AgendaPage'
import { HoursPage } from './owner/HoursPage'
import { OwnerLayout } from './owner/OwnerLayout'
import { ServicesPage } from './owner/ServicesPage'
import { TeamPage } from './owner/TeamPage'
import { SiteFooter } from './SiteFooter'
import { SiteBrandContext, type SiteBrand } from './siteBrand'
import { SiteHeader } from './SiteHeader'

function App() {
  // The top bar shows the business whose page is open; pages set it, the bar reads it.
  const [brand, setBrand] = useState<SiteBrand | null>(null)

  return (
    <SiteBrandContext value={{ brand, setBrand }}>
      <SiteHeader />
      <main className="app">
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
          <Route path="/painel" element={<RequireRole role="owner" />}>
            <Route element={<OwnerLayout />}>
              <Route index element={<AgendaPage />} />
              <Route path="servicos" element={<ServicesPage />} />
              <Route path="equipe" element={<TeamPage />} />
              <Route path="horarios" element={<HoursPage />} />
            </Route>
          </Route>

          {/* Public pages. */}
          <Route path="/agendamento/:token" element={<BookingDetailsPage />} />
          <Route path="/:slug" element={<BookingPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <SiteFooter />
    </SiteBrandContext>
  )
}

export default App
