import { Navigate, Route, Routes } from 'react-router'
import { BookingDetailsPage } from './booking/BookingDetailsPage'
import { BookingPage } from './booking/BookingPage'
import { DEMO_BUSINESS } from './data/mockApi'
import { NotFoundPage } from './NotFoundPage'
import { AgendaPage } from './owner/AgendaPage'
import { HoursPage } from './owner/HoursPage'
import { LoginPage } from './owner/LoginPage'
import { OwnerLayout } from './owner/OwnerLayout'
import { RequireOwner } from './owner/RequireOwner'
import { ServicesPage } from './owner/ServicesPage'
import { SiteFooter } from './SiteFooter'

function App() {
  return (
    <>
      <main className="app">
        <Routes>
          {/* For now the home page sends visitors straight to the demo business. */}
          <Route path="/" element={<Navigate to={`/${DEMO_BUSINESS.slug}`} replace />} />

          {/* Owner panel. Routes inside RequireOwner need a signed-in owner. */}
          <Route path="/painel/entrar" element={<LoginPage />} />
          <Route path="/painel" element={<RequireOwner />}>
            <Route element={<OwnerLayout />}>
              <Route index element={<AgendaPage />} />
              <Route path="servicos" element={<ServicesPage />} />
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
    </>
  )
}

export default App
