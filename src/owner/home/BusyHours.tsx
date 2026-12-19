import { useState, type CSSProperties } from 'react'
import type { BusyCell, BusyGrid } from './metrics'

const SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

const percent = (share: number) => `${Math.round(share * 100)}%`
const describe = (cell: BusyCell) =>
  `${LONG[cell.weekday]}, ${cell.hour}h às ${cell.hour + 1}h`

/**
 * Weekday by hour, darker where the team is busier. A real table: a screen
 * reader walks through it cell by cell, with each one's day and hour.
 */
export function BusyHours({ grid }: { grid: BusyGrid }) {
  const [active, setActive] = useState<BusyCell | null>(null)

  const open = grid.cells.filter((c) => c.share !== null) as (BusyCell & {
    share: number
  })[]
  if (!open.some((c) => c.share > 0)) {
    return <p className="empty">Ainda não há histórico suficiente para mostrar.</p>
  }
  const fullest = open.reduce((a, b) => (b.share > a.share ? b : a))
  const emptiest = open.reduce((a, b) => (b.share < a.share ? b : a))

  return (
    <div className="busy">
      <p className="busy__note" aria-live="off">
        {active?.share != null ? (
          <>
            <strong>{percent(active.share)} ocupado</strong> em {describe(active)}
          </>
        ) : (
          <>
            Mais cheio: <strong>{describe(fullest)}</strong> ({percent(fullest.share)}).
            Mais vazio: <strong>{describe(emptiest)}</strong> ({percent(emptiest.share)}).
          </>
        )}
      </p>
      <table className="busy__grid" onPointerLeave={() => setActive(null)}>
        <thead>
          <tr>
            <td />
            {grid.hours.map((hour) => (
              <th key={hour} scope="col">
                {hour}
                <span className="visually-hidden">h</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.weekdays.map((weekday) => (
            <tr key={weekday}>
              <th scope="row">{SHORT[weekday]}</th>
              {grid.cells
                .filter((c) => c.weekday === weekday)
                .map((cell) => (
                  <td
                    key={cell.hour}
                    data-closed={cell.share === null || undefined}
                    style={{ '--share': cell.share ?? 0 } as CSSProperties}
                    onPointerEnter={() => setActive(cell)}
                    onPointerDown={() => setActive(cell)}
                  >
                    <span className="visually-hidden">
                      {cell.share === null ? 'fechado' : percent(cell.share)}
                    </span>
                  </td>
                ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="busy__scale" aria-hidden="true">
        Vazio <span /> Cheio
      </p>
    </div>
  )
}
