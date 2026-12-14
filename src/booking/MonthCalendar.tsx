import { addMonths, compareMonths, monthGrid, type Month } from '../scheduling/calendar'
import type { DateString } from '../scheduling/types'
import { formatLongDate, formatMonth } from '../lib/format'

const WEEKDAYS = [
  { short: 'D', long: 'domingo' },
  { short: 'S', long: 'segunda-feira' },
  { short: 'T', long: 'terça-feira' },
  { short: 'Q', long: 'quarta-feira' },
  { short: 'Q', long: 'quinta-feira' },
  { short: 'S', long: 'sexta-feira' },
  { short: 'S', long: 'sábado' },
]

interface MonthCalendarProps {
  month: Month
  minMonth: Month
  maxMonth: Month
  today: DateString
  selectedDate: DateString | null
  isLoading: boolean
  isAvailable: (date: DateString) => boolean
  onMonthChange: (month: Month) => void
  onSelect: (date: DateString) => void
}

export function MonthCalendar({
  month,
  minMonth,
  maxMonth,
  today,
  selectedDate,
  isLoading,
  isAvailable,
  onMonthChange,
  onSelect,
}: MonthCalendarProps) {
  const canGoBack = compareMonths(month, minMonth) > 0
  const canGoForward = compareMonths(month, maxMonth) < 0
  const title = formatMonth(month.year, month.month)

  return (
    <div className="calendar">
      <div className="calendar__header">
        <button
          type="button"
          className="icon-button"
          onClick={() => onMonthChange(addMonths(month, -1))}
          disabled={!canGoBack}
          aria-label="Mês anterior"
        >
          ‹
        </button>
        <p className="calendar__title" aria-live="polite">
          {title}
        </p>
        <button
          type="button"
          className="icon-button"
          onClick={() => onMonthChange(addMonths(month, 1))}
          disabled={!canGoForward}
          aria-label="Próximo mês"
        >
          ›
        </button>
      </div>

      <div
        className="calendar__grid"
        role="group"
        aria-label={title}
        aria-busy={isLoading}
      >
        {WEEKDAYS.map((weekday) => (
          <abbr key={weekday.long} className="calendar__weekday" title={weekday.long}>
            {weekday.short}
          </abbr>
        ))}
        {monthGrid(month).map((date, index) => {
          if (!date) return <span key={`empty-${index}`} aria-hidden="true" />

          const available = !isLoading && isAvailable(date)
          const isSelected = date === selectedDate
          const label = formatLongDate(date) + (available ? '' : ', sem horários livres')

          return (
            <button
              key={date}
              type="button"
              className="calendar__day"
              data-today={date === today || undefined}
              aria-pressed={isSelected}
              aria-label={label}
              disabled={!available}
              onClick={() => onSelect(date)}
            >
              {Number(date.slice(8))}
            </button>
          )
        })}
      </div>
    </div>
  )
}
