import type { Slot } from '../scheduling/types'

interface SlotPickerProps {
  slots: Slot[]
  dateLabel: string
  selectedStart: number | null
  onSelect: (start: number) => void
}

/** Free times drawn as the ruled lines of a paper appointment book. */
export function SlotPicker({
  slots,
  dateLabel,
  selectedStart,
  onSelect,
}: SlotPickerProps) {
  if (slots.length === 0) {
    return (
      <p className="empty">Nenhum horário livre em {dateLabel}. Escolha outro dia.</p>
    )
  }

  return (
    <fieldset className="agenda">
      <legend className="agenda__date">{dateLabel}</legend>
      {/* CSS columns fill top to bottom, the way a paper agenda is read. */}
      <div className="agenda__lines">
        {slots.map((slot) => {
          const start = slot.start.getTime()
          return (
            <label key={start} className="agenda__line">
              <input
                type="radio"
                name="slot"
                value={slot.label}
                checked={selectedStart === start}
                onChange={() => onSelect(start)}
              />
              <span className="agenda__time">{slot.label}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
