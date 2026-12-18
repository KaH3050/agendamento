import type { CSSProperties } from 'react'
import type { Slot } from '../scheduling/types'

interface SlotPickerProps {
  slots: Slot[]
  dateLabel: string
  selectedStart: number | null
  onSelect: (start: number) => void
  /** Radio group name. Needs to be unique when two pickers share a page. */
  name?: string
}

const PERIODS = [
  { name: 'Manhã', until: 12 },
  { name: 'Tarde', until: 18 },
  { name: 'Noite', until: 24 },
]

/** Splits the times into morning, afternoon and evening, leaving out empty ones. */
function byPeriod(slots: Slot[]) {
  let from = 0
  return PERIODS.map((period) => {
    const inPeriod = slots.filter((slot) => {
      const hour = Number(slot.label.slice(0, 2))
      return hour >= from && hour < period.until
    })
    from = period.until
    return { name: period.name, slots: inPeriod }
  }).filter((group) => group.slots.length > 0)
}

/** Free times as buttons, grouped by part of the day so a long list is easy to scan. */
export function SlotPicker({
  slots,
  dateLabel,
  selectedStart,
  onSelect,
  name = 'slot',
}: SlotPickerProps) {
  if (slots.length === 0) {
    return (
      <p className="empty">Nenhum horário livre em {dateLabel}. Escolha outro dia.</p>
    )
  }

  return (
    <fieldset className="times">
      <legend className="times__date">{dateLabel}</legend>
      {byPeriod(slots).map((group) => (
        <div key={group.name} className="times__group">
          <p className="times__period" aria-hidden="true">
            {group.name}
          </p>
          <div className="times__grid">
            {group.slots.map((slot, index) => {
              const start = slot.start.getTime()
              return (
                <label
                  key={start}
                  className="times__slot"
                  // Lets the CSS bring the times in one after the other.
                  style={{ '--i': index } as CSSProperties}
                >
                  <input
                    type="radio"
                    name={name}
                    value={slot.label}
                    checked={selectedStart === start}
                    onChange={() => onSelect(start)}
                  />
                  <span>{slot.label}</span>
                </label>
              )
            })}
          </div>
        </div>
      ))}
    </fieldset>
  )
}
