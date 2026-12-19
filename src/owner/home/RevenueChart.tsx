import { useState, type CSSProperties, type PointerEvent } from 'react'
import { formatDayMonth, formatPrice } from '../../lib/format'
import type { DateString } from '../../scheduling/types'
import { runningTotal, type PeriodSummary } from './metrics'
import { niceMax, shortReais } from './scale'

interface RevenueChartProps {
  month: PeriodSummary
  lastMonth: PeriodSummary
  today: DateString
  /** Drawn as a line across the chart when the goal is money. */
  goalCents: number | null
}

/**
 * The month's revenue adding up day by day: a solid line for what came in, a
 * dashed one for what is booked, and last month behind them to compare with.
 * Adding up (instead of a bar per day) is what makes the goal and last month
 * readable as lines on the same scale.
 */
export function RevenueChart({ month, lastMonth, today, goalCents }: RevenueChartProps) {
  const [active, setActive] = useState<number | null>(null)

  const dayCount = month.days.length
  const todayIndex = month.days.findIndex((d) => d.date === today)
  const done = runningTotal(month.days.map((d) => d.doneCents))
  const before = runningTotal(lastMonth.days.map((d) => d.doneCents)).slice(0, dayCount)
  // The forecast starts at today's total and only then adds what is booked.
  const expected = runningTotal(month.days.map((d) => d.expectedCents)).map(
    (cents, index) => done[index] + (index === todayIndex ? 0 : cents),
  )

  const top = niceMax(Math.max(...expected, ...before, goalCents ?? 0))
  const x = (index: number) => ((index + 0.5) / dayCount) * 100
  const y = (cents: number) => 100 - (cents / top) * 100
  const line = (values: number[], first = 0) =>
    values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(first + i)} ${y(v)}`).join('')

  function follow(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - box.left) / box.width) * dayCount)
    setActive(Math.max(0, Math.min(dayCount - 1, index)))
  }

  const isPast = active !== null && active <= todayIndex
  const dayLabels = [1, 5, 10, 15, 20, 25, dayCount]

  return (
    <figure className="revenue">
      <div className="revenue__chart">
        <div className="revenue__scale" aria-hidden="true">
          {[top, top / 2, 0].map((cents) => (
            <span key={cents} style={{ top: `${y(cents)}%` }}>
              {shortReais(cents)}
            </span>
          ))}
        </div>
        <div
          className="revenue__plot"
          onPointerMove={follow}
          onPointerDown={follow}
          onPointerLeave={() => setActive(null)}
        >
          {/* The drawing stretches to the box; the strokes keep their width. */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            role="img"
            aria-label={`Faturamento acumulado: ${formatPrice(month.doneCents)} realizados e ${formatPrice(month.expectedCents)} previstos. Os valores de cada dia estão na tabela.`}
          >
            {[top, top / 2, 0].map((cents) => (
              <path key={cents} className="revenue__grid" d={`M0 ${y(cents)}H100`} />
            ))}
            <g className="revenue__lines">
              <path className="revenue__before" d={line(before)} />
              <path
                className="revenue__expected"
                d={line(expected.slice(todayIndex), todayIndex)}
              />
              <path className="revenue__done" d={line(done.slice(0, todayIndex + 1))} />
            </g>
            {goalCents !== null && (
              <path className="revenue__goal" d={`M0 ${y(goalCents)}H100`} />
            )}
          </svg>
          {goalCents !== null && (
            <span className="revenue__goal-label" style={{ top: `${y(goalCents)}%` }}>
              Meta
            </span>
          )}
          <span
            className="revenue__dot"
            style={{ left: `${x(todayIndex)}%`, top: `${y(done[todayIndex])}%` }}
          />
          {active !== null && (
            <>
              <span className="revenue__cursor" style={{ left: `${x(active)}%` }} />
              <div
                className="chart-tip"
                data-side={active > dayCount / 2 ? 'left' : 'right'}
                style={{ '--x': `${x(active)}%` } as CSSProperties}
              >
                <strong>{formatDayMonth(month.days[active].date)}</strong>
                {isPast ? (
                  <>
                    <span>No dia: {formatPrice(month.days[active].doneCents)}</span>
                    <span>Até aqui: {formatPrice(done[active])}</span>
                  </>
                ) : (
                  <>
                    <span>Marcado: {formatPrice(month.days[active].expectedCents)}</span>
                    <span>Previsto até aqui: {formatPrice(expected[active])}</span>
                  </>
                )}
                {before[active] !== undefined && (
                  <span>Mês passado: {formatPrice(before[active])}</span>
                )}
              </div>
            </>
          )}
        </div>
        <div className="revenue__days" aria-hidden="true">
          {dayLabels.map((day) => (
            <span key={day} style={{ left: `${x(day - 1)}%` }}>
              {day}
            </span>
          ))}
        </div>
      </div>
      <figcaption className="chart-legend">
        <span data-mark="done">Realizado</span>
        <span data-mark="expected">Previsto</span>
        <span data-mark="before">Mês passado</span>
      </figcaption>
      <details className="chart-table">
        <summary>Ver os valores em tabela</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Dia</th>
              <th scope="col">Realizado</th>
              <th scope="col">Previsto</th>
            </tr>
          </thead>
          <tbody>
            {month.days
              .filter((d) => d.doneCents > 0 || d.expectedCents > 0)
              .map((d) => (
                <tr key={d.date}>
                  <th scope="row">{formatDayMonth(d.date)}</th>
                  <td>{formatPrice(d.doneCents)}</td>
                  <td>{formatPrice(d.expectedCents)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
