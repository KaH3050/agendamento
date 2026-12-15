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
  /** Books straight from a time in the spotlight. */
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
  if (next === undefined)
    return <p className="spotlight__next-label">Procurando horários…</p>
  if (next === null) {
    return (
      <p className="spotlight__next-label">Sem horários livres nas próximas semanas</p>
    )
  }
  const day = dayWord(next.date, today)
  return (
    <div className="spotlight__next">
      <p className="spotlight__next-label">
        Próximo horário: <strong>{day}</strong>
      </p>
      <div className="spotlight__chips">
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

/** A big portrait in an offset frame, with the name on a tag over its corner. */
function Portrait({ professional }: { professional: PublicProfessional }) {
  return (
    <figure className="spotlight__figure" aria-hidden="true">
      <div className="spotlight__frame">
        {professional.portraitUrl ? (
          <img
            src={professional.portraitUrl}
            alt=""
            width={640}
            height={800}
            decoding="async"
          />
        ) : (
          <div className="spotlight__no-photo">
            <Avatar professional={professional} />
          </div>
        )}
      </div>
      <figcaption className="spotlight__tag">
        <span className="spotlight__tag-name">{professional.name}</span>
        {professional.specialty && (
          <span className="spotlight__tag-role">{professional.specialty}</span>
        )}
      </figcaption>
    </figure>
  )
}

/** "No preference": the team side by side in the same frame. */
function TeamPortrait({ professionals }: { professionals: PublicProfessional[] }) {
  const shown = professionals.slice(0, 3)
  return (
    <figure className="spotlight__figure" aria-hidden="true">
      <div
        className="spotlight__frame spotlight__frame--team"
        style={{ gridTemplateColumns: `repeat(${shown.length}, 1fr)` }}
      >
        {shown.map((professional) =>
          professional.portraitUrl ? (
            <img
              key={professional.id}
              src={professional.portraitUrl}
              alt=""
              width={640}
              height={800}
              decoding="async"
            />
          ) : (
            <div key={professional.id} className="spotlight__no-photo">
              <Avatar professional={professional} />
            </div>
          ),
        )}
      </div>
      <figcaption className="spotlight__tag">
        <span className="spotlight__tag-name">Toda a equipe</span>
        <span className="spotlight__tag-role">Quem estiver livre no horário</span>
      </figcaption>
    </figure>
  )
}

/**
 * Who to book with. Tabs at the top choose; the spotlight below presents the
 * chosen person: a few words on the left, their portrait on the right, and
 * their next free times to book in one tap.
 *
 * The tabs are native radio buttons, so arrow keys and screen readers work.
 * Each is named by the person's name and described by specialty and bio.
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
  const selected = professionals.find((p) => p.id === selectedId) ?? null

  return (
    <div className="spotlight">
      <fieldset className="spotlight__tabs">
        <legend className="visually-hidden">Profissional</legend>

        <label className="spotlight__tab">
          <input
            type="radio"
            name="professional"
            value=""
            className="visually-hidden"
            checked={selectedId === null}
            aria-labelledby={`${id}-any`}
            aria-describedby={`${id}-any-note`}
            onChange={() => onSelect(null)}
          />
          <span className="spotlight__tab-faces" aria-hidden="true">
            {professionals.slice(0, 2).map((professional) => (
              <Avatar key={professional.id} professional={professional} size="small" />
            ))}
          </span>
          <span id={`${id}-any`} className="spotlight__tab-name">
            Sem preferência
          </span>
          <span id={`${id}-any-note`} className="visually-hidden">
            Quem estiver livre. Mostra mais horários.
          </span>
        </label>

        {professionals.map((professional) => {
          const base = `${id}-${professional.id}`
          const about = [professional.specialty, professional.bio]
            .filter(Boolean)
            .join(' ')
          return (
            <label key={professional.id} className="spotlight__tab">
              <input
                type="radio"
                name="professional"
                value={professional.id}
                className="visually-hidden"
                checked={selectedId === professional.id}
                aria-labelledby={`${base}-name`}
                aria-describedby={about ? `${base}-about` : undefined}
                onChange={() => onSelect(professional.id)}
              />
              <Avatar professional={professional} size="small" />
              <span id={`${base}-name`} className="spotlight__tab-name">
                {professional.name}
              </span>
              {about && (
                <span id={`${base}-about`} className="visually-hidden">
                  {about}
                </span>
              )}
            </label>
          )
        })}
      </fieldset>

      {/* The key makes React build this block anew for each person, which replays the fade. */}
      <div className="spotlight__stage" key={selectedId ?? ''}>
        <div className="spotlight__text">
          {selected ? (
            <>
              {selected.specialty && (
                <p className="spotlight__role">{selected.specialty}</p>
              )}
              <h3 className="spotlight__name">{selected.name}</h3>
              {selected.bio && <p className="spotlight__bio">{selected.bio}</p>}
            </>
          ) : (
            <>
              <p className="spotlight__role">Sem preferência</p>
              <h3 className="spotlight__name">Quem estiver livre</h3>
              <p className="spotlight__bio">
                Você escolhe o horário e o atendimento fica com quem da equipe estiver
                livre. Assim aparecem mais horários.
              </p>
            </>
          )}
          <NextTimes
            next={nextFree.get(selectedId ?? '')}
            today={today}
            who={selected ? `com ${selected.name}` : 'com quem estiver livre'}
            onPick={(date, start) => onPickSlot(selectedId, date, start)}
          />
        </div>

        {selected ? (
          <Portrait professional={selected} />
        ) : (
          <TeamPortrait professionals={professionals} />
        )}
      </div>
    </div>
  )
}
