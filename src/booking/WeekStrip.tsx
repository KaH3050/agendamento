import type { CSSProperties } from 'react'
import { formatDateRange, formatLongDate, formatWeekday } from '../lib/format'
import { addDays } from '../scheduling/time'
import type { DateString } from '../scheduling/types'

interface WeekStripProps {
  /** First day shown. The strip always shows seven days from here. */
  start: DateString
  today: DateString
  /** The last day that can be booked. */
  lastDate: DateString
  selectedDate: DateString | null
  /** How many times are free on a day, or null while they load. */
  freeCount: (date: DateString) => number | null
  onWeekChange: (start: DateString) => void
  onSelect: (date: DateString) => void
}

/**
 * A week at a time, starting today. A month grid is the wrong default here:
 * most people book within a few days, and a week shows how full each day is.
 */
export function WeekStrip({
  start,
  today,
  lastDate,
  selectedDate,
  freeCount,
  onWeekChange,
  onSelect,
}: WeekStripProps) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const end = days[6]
  // The fullest bar is the day with the most free times this week.
  const mostFree = Math.max(1, ...days.map((day) => freeCount(day) ?? 0))
  const canGoBack = start > today
  const canGoForward = end < lastDate

  return (
    <div className="day-strip">
      <div className="day-strip__head">
        <button
          type="button"
          className="day-strip__nav"
          aria-label="Semana anterior"
          disabled={!canGoBack}
          onClick={() =>
            onWeekChange(addDays(start, -7) < today ? today : addDays(start, -7))
          }
        >
          ‹
        </button>
        <p className="day-strip__range" aria-live="polite">
          {formatDateRange(start, end)}
        </p>
        <button
          type="button"
          className="day-strip__nav"
          aria-label="Próxima semana"
          disabled={!canGoForward}
          onClick={() => onWeekChange(addDays(start, 7))}
        >
          ›
        </button>
      </div>

      {/* A new key for each week replays the days arriving. */}
      <ol className="day-strip__days" key={start}>
        {days.map((day) => {
          const count = day > lastDate ? 0 : freeCount(day)
          const isFull = count === 0
          return (
            <li key={day}>
              <button
                type="button"
                className="day-strip__day"
                aria-label={formatLongDate(day)}
                aria-pressed={selectedDate === day}
                disabled={count === null || isFull}
                onClick={() => onSelect(day)}
              >
                <span className="day-strip__weekday">
                  {day === today ? 'Hoje' : formatWeekday(day)}
                </span>
                <span className="day-strip__date">{Number(day.slice(8))}</span>
                <span className="day-strip__count">
                  {count === null ? (
                    '…'
                  ) : isFull ? (
                    <>
                      <span className="day-strip__dash" aria-hidden="true">
                        —
                      </span>
                      <span className="day-strip__word">sem vagas</span>
                    </>
                  ) : (
                    <>
                      {count}
                      {/* Hidden on narrow phones, where only the number fits. */}
                      <span className="day-strip__word">
                        {' '}
                        {count === 1 ? 'vaga' : 'vagas'}
                      </span>
                    </>
                  )}
                </span>
                {/* How free the day is, at a glance; the number says it in words. */}
                <span
                  className="day-strip__meter"
                  aria-hidden="true"
                  style={{ '--free': (count ?? 0) / mostFree } as CSSProperties}
                />
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
