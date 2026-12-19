import { Route, Routes } from 'react-router'
import { NotFoundPage } from '../NotFoundPage'
import { AgendaPage } from './AgendaPage'
import { CustomersPage } from './CustomersPage'
import { OwnerHomePage } from './home/OwnerHomePage'
import { HoursPage } from './HoursPage'
import { OwnerLayout } from './OwnerLayout'
import { ServicesPage } from './ServicesPage'
import { TeamPage } from './TeamPage'
import './owner.css'

/**
 * Every page of the panel, in one file of its own. App loads it only after an
 * owner signs in, so customers never download it. One file instead of one per
 * page, so moving between the panel's tabs never waits for the network.
 */
export default function OwnerPanel() {
  return (
    <Routes>
      <Route element={<OwnerLayout />}>
        <Route index element={<OwnerHomePage />} />
        <Route path="agenda" element={<AgendaPage />} />
        <Route path="clientes" element={<CustomersPage />} />
        <Route path="servicos" element={<ServicesPage />} />
        <Route path="equipe" element={<TeamPage />} />
        <Route path="horarios" element={<HoursPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
