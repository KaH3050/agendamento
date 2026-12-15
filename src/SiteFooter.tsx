import { Link } from 'react-router'
import { KynexMark } from './KynexMark'

/** Credits the studio that built the system. The business shown is fictional. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <Link to="/" className="site-footer__brand" aria-label="KYNEX, voltar ao início">
        <KynexMark className="site-footer__mark" />
        <span>KYNEX</span>
      </Link>
      <p className="site-footer__text">
        Sistema de agendamento feito pela KYNEX, estúdio independente de sites.
      </p>
    </footer>
  )
}
