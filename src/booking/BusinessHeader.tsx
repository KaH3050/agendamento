import type { Business } from '../data/types'
import { describeOpenStatus } from '../scheduling/openStatus'
import { summarizeHours } from '../scheduling/hoursSummary'
import type { Schedule } from '../data/types'

interface BusinessHeaderProps {
  business: Business
  schedule: Schedule
  now: Date
}

/**
 * The top of the booking page: what the place looks like, where it is and
 * whether it is open, before any choice is asked of the customer.
 */
export function BusinessHeader({ business, schedule, now }: BusinessHeaderProps) {
  const status = describeOpenStatus(
    schedule.workingHours,
    schedule.blockedDates,
    now,
    business.timeZone,
  )
  const hours = summarizeHours(schedule.workingHours)

  return (
    <header className="venue">
      {business.coverUrl && (
        <figure className="venue__cover">
          <img
            src={business.coverUrl}
            alt={`Ambiente de ${business.name}`}
            width={1280}
            height={720}
            decoding="async"
            fetchPriority="high"
          />
          <figcaption>Imagem ilustrativa, gerada por IA</figcaption>
        </figure>
      )}

      <div className="venue__body">
        <p className="venue__category">{business.category}</p>
        <h1 className="venue__name">{business.name}</h1>
        {business.tagline && <p className="venue__tagline">{business.tagline}</p>}

        <ul className="venue__facts">
          <li className={status.isOpen ? 'venue__status is-open' : 'venue__status'}>
            {status.text}
          </li>
          <li>{business.address}</li>
        </ul>

        {hours.length > 0 && (
          <details className="venue__hours">
            <summary>Horário de funcionamento</summary>
            <ul>
              {hours.map((line) => (
                <li key={line.days}>
                  <span>{line.days}</span> <span>{line.hours}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <p className="demo-note">
          Demonstração com dados fictícios: a empresa, as pessoas e as fotos.
        </p>
      </div>
    </header>
  )
}
