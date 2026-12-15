import { useId } from 'react'
import type { PublicProfessional } from '../data/types'
import { formatLongDate } from '../lib/format'
import type { TeamSlot } from '../scheduling/team'
import { addDays } from '../scheduling/time'
import type { DateString } from '../scheduling/types'
import { Avatar } from './Avatar'

/** The first day with free times for someone, and the first few of them. */
export interface NextFree {
  date: DateString
  slots: TeamSlot[]
}

interface ProfessionalPickerProps {
  professionals: PublicProfessional[]
  /** null means "no preference". */
  selectedId: string | null
  onSelect: (professionalId: string | null) => void
  /**
   * Keyed by professional id, and '' for "no preference". Missing while the
   * agenda loads; null when nothing is free in the coming weeks.
   */
  nextFree: Map<string, NextFree | null>
  today: DateString
  /** Books straight from a time on a card. */
  onPickSlot: (professionalId: string | null, date: DateString, start: number) => void
}

function dayWord(date: DateString, today: DateString): string {
  if (date === today) return 'hoje'
  if (date === addDays(today, 1)) return 'amanhã'
  return formatLongDate(date)
}

interface NextTimesProps {
  next: NextFree | null | undefined
  today: DateString
  who: string
  onPick: (date: DateString, start: number) => void
}

/** "Próximo horário: amanhã" and the first free times, each one a shortcut. */
function NextTimes({ next, today, who, onPick }: NextTimesProps) {
  if (next === undefined) return <p className="pro__next-label">Procurando horários…</p>
  if (next === null) {
    return <p className="pro__next-label">Sem horários livres nas próximas semanas</p>
  }
  const day = dayWord(next.date, today)
  return (
    <div className="pro__next">
      <p className="pro__next-label">
        Próximo horário: <strong>{day}</strong>
      </p>
      <div className="pro__chips">
        {next.slots.map((slot) => (
          <button
            key={slot.start.getTime()}
            type="button"
            className="chip"
            aria-label={`Agendar ${who} ${day}, às ${slot.label}`}
            onClick={() => onPick(next.date, slot.start.getTime())}
          >
            {slot.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Who to book with. Each person's card says when they are next free, so the
 * customer can book in one tap, or pick the person and then any day.
 * The radios underneath are native, so keyboards and screen readers work.
 */
export function ProfessionalPicker({
  professionals,
  selectedId,
  onSelect,
  nextFree,
  today,
  onPickSlot,
}: ProfessionalPickerProps) {
  const id = useId()

  return (
    <fieldset className="pros">
      <legend className="visually-hidden">Profissional</legend>

      <div className={selectedId === null ? 'pro is-selected' : 'pro'}>
        <label className="pro__main">
          <input
            type="radio"
            name="professional"
            value=""
            className="visually-hidden"
            checked={selectedId === null}
            aria-labelledby={`${id}-any-name`}
            aria-describedby={`${id}-any-note`}
            onChange={() => onSelect(null)}
          />
          <span className="pro__faces" aria-hidden="true">
            {professionals.slice(0, 3).map((professional) => (
              <Avatar key={professional.id} professional={professional} size="small" />
            ))}
          </span>
          <span className="pro__text">
            <span id={`${id}-any-name`} className="pro__name">
              Sem preferência
            </span>
            <span id={`${id}-any-note`} className="pro__specialty">
              Quem estiver livre. Mostra mais horários.
            </span>
          </span>
        </label>
        <NextTimes
          next={nextFree.get('')}
          today={today}
          who="com quem estiver livre"
          onPick={(date, start) => onPickSlot(null, date, start)}
        />
      </div>

      {professionals.map((professional) => {
        const base = `${id}-${professional.id}`
        const described = [
          professional.specialty && `${base}-specialty`,
          professional.bio && `${base}-bio`,
        ]
          .filter(Boolean)
          .join(' ')
        const isSelected = selectedId === professional.id

        return (
          <div key={professional.id} className={isSelected ? 'pro is-selected' : 'pro'}>
            <label className="pro__main">
              <input
                type="radio"
                name="professional"
                value={professional.id}
                className="visually-hidden"
                checked={isSelected}
                aria-labelledby={`${base}-name`}
                aria-describedby={described || undefined}
                onChange={() => onSelect(professional.id)}
              />
              <Avatar professional={professional} />
              <span className="pro__text">
                <span id={`${base}-name`} className="pro__name">
                  {professional.name}
                </span>
                {professional.specialty && (
                  <span id={`${base}-specialty`} className="pro__specialty">
                    {professional.specialty}
                  </span>
                )}
                {professional.bio && (
                  <span id={`${base}-bio`} className="pro__bio">
                    {professional.bio}
                  </span>
                )}
              </span>
            </label>
            <NextTimes
              next={nextFree.get(professional.id)}
              today={today}
              who={`com ${professional.name}`}
              onPick={(date, start) => onPickSlot(professional.id, date, start)}
            />
          </div>
        )
      })}
    </fieldset>
  )
}
