import type { CSSProperties } from 'react'
import { Link } from 'react-router'

/** A made-up morning for the picture. Rows are half hours, starting at 9:00. */
const COLUMNS = [
  {
    name: 'João',
    photo: '/team/pro-joao.webp',
    bookings: [
      { row: 1, span: 1, time: '09:00', who: 'Marcos', what: 'Corte' },
      { row: 3, span: 2, time: '10:00', who: 'Rafael', what: 'Corte e barba' },
      { row: 6, span: 1, time: '11:30', who: 'Téo', what: 'Corte infantil' },
    ],
  },
  {
    name: 'Pedro',
    photo: '/team/pro-pedro.webp',
    bookings: [
      { row: 2, span: 1, time: '09:30', who: 'Bruno', what: 'Barba' },
      { row: 4, span: 1, time: '10:30', who: 'Caio', what: 'Corte' },
      { row: 5, span: 2, time: '11:00', who: 'Luís', what: 'Corte e barba' },
    ],
  },
]
const HOURS = ['09:00', '10:00', '11:00']

/** The other side of the counter: what the system does for who runs a business. */
export function ForBusinesses() {
  return (
    <section className="pitch" aria-labelledby="pitch-title">
      <div className="pitch__text">
        <h2 id="pitch-title">Agendamento para empresas</h2>
        <p>
          Seus clientes marcam sozinhos, a qualquer hora, e cada horário cai direto na
          agenda de quem vai atender.
        </p>
        <ul>
          <li>Página própria, com foto, serviços e preços</li>
          <li>Agenda do dia e da semana para cada profissional</li>
          <li>Expediente, folgas e antecedência do seu jeito</li>
          <li>Dois clientes nunca ficam com o mesmo horário</li>
        </ul>
        <Link className="primary-button" to="/painel">
          Conhecer o painel
        </Link>
      </div>

      {/* A drawing of the agenda. Everything it says is in the text beside it. */}
      <div className="pitch__agenda" aria-hidden="true">
        <div className="pitch__hours">
          {HOURS.map((hour) => (
            <span key={hour}>{hour}</span>
          ))}
        </div>
        {COLUMNS.map((column, c) => (
          <div key={column.name} className="pitch__column">
            <p>
              <img src={column.photo} alt="" width={28} height={28} loading="lazy" />
              {column.name}
            </p>
            <div className="pitch__slots">
              {column.bookings.map((booking) => (
                <div
                  key={booking.time}
                  className="pitch__booking"
                  style={
                    {
                      gridRow: `${booking.row} / span ${booking.span}`,
                      // They arrive in the order of the day, across the team.
                      '--i': booking.row + c * 0.5,
                    } as CSSProperties
                  }
                >
                  <b>
                    {booking.time} {booking.who}
                  </b>
                  <span>{booking.what}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
