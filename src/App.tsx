import { Navigate, Route, Routes } from 'react-router'
import { BookingDetailsPage } from './booking/BookingDetailsPage'
import { BookingPage } from './booking/BookingPage'
import { DEMO_BUSINESS } from './data/mockApi'
import { NotFoundPage } from './NotFoundPage'

function App() {
  return (
    <main className="app">
      <Routes>
        {/* For now the home page sends visitors straight to the demo business. */}
        <Route path="/" element={<Navigate to={`/${DEMO_BUSINESS.slug}`} replace />} />
        <Route path="/agendamento/:token" element={<BookingDetailsPage />} />
        <Route path="/:slug" element={<BookingPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </main>
  )
}

export default App
