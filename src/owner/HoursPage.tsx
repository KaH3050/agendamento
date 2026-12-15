import { useId, useState, type FormEvent } from 'react'
import { useApi } from '../data/apiContext'
import type { BlockedDate, OwnerSchedule } from '../data/types'
import { formatLongDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useNow } from '../lib/useNow'
import { dateIn, isDateString } from '../scheduling/time'
import type { Weekday, WorkingHours } from '../scheduling/types'
import { validateWorkingHours, type WorkingHoursErrors } from '../scheduling/workingHours'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { BookingRulesForm } from './BookingRulesForm'
import { useOwnerBusiness } from './ownerContext'

const WEEKDAY_NAMES = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]

/** One row of the form. Times stay filled in even when the day is closed. */
interface DayRow {
  open: boolean
  opens: string
  closes: string
  hasBreak: boolean
  breakStart: string
  breakEnd: string
}

function toRows(hours: WorkingHours[]): DayRow[] {
  return WEEKDAY_NAMES.map((_, weekday) => {
    const day = hours.find((h) => h.weekday === weekday)
    return {
      open: Boolean(day),
      opens: day?.opens ?? '09:00',
      closes: day?.closes ?? '18:00',
      hasBreak: Boolean(day?.breakStart),
      breakStart: day?.breakStart ?? '12:00',
      breakEnd: day?.breakEnd ?? '13:00',
    }
  })
}

function toWorkingHours(rows: DayRow[]): WorkingHours[] {
  return rows.flatMap((row, weekday) =>
    row.open
      ? [
          {
            weekday: weekday as Weekday,
            opens: row.opens,
            closes: row.closes,
            ...(row.hasBreak
              ? { breakStart: row.breakStart, breakEnd: row.breakEnd }
              : {}),
          },
        ]
      : [],
  )
}

export function HoursPage() {
  useDocumentTitle('Horários')
  const api = useApi()
  const schedule = useAsync(() => api.getOwnerSchedule(), [api])

  return (
    <section className="owner-page" aria-labelledby="hours-title">
      <div className="toolbar">
        <h1 id="hours-title" className="toolbar__title">
          Horários
        </h1>
      </div>

      {schedule.status === 'loading' && <p className="page-status">Carregando…</p>}
      {schedule.status === 'error' && (
        <p className="notice" role="alert">
          Não foi possível carregar os horários.
        </p>
      )}
      {schedule.status === 'success' && (
        <>
          <WorkingHoursForm initial={schedule.data.workingHours} />
          <BookingRulesForm initial={schedule.data.rules} />
          <BlockedDates schedule={schedule.data} onChanged={schedule.reload} />
        </>
      )}
    </section>
  )
}

function WorkingHoursForm({ initial }: { initial: WorkingHours[] }) {
  const api = useApi()
  const id = useId()
  const [rows, setRows] = useState(() => toRows(initial))
  const [errors, setErrors] = useState<WorkingHoursErrors>({})
  const [message, setMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  function update(weekday: number, change: Partial<DayRow>) {
    setRows((current) =>
      current.map((row, index) => (index === weekday ? { ...row, ...change } : row)),
    )
    setMessage(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const hours = toWorkingHours(rows)
    const found = validateWorkingHours(hours)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      setMessage('Confira os dias marcados em vermelho.')
      return
    }
    setIsSaving(true)
    try {
      await api.saveWorkingHours(hours)
      setMessage('Expediente salvo.')
    } catch {
      setMessage('Não foi possível salvar. Tente de novo.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form
      className="panel-form"
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="panel-form__title">
        Expediente
      </h2>
      <p className="owner-page__intro">
        Os clientes só veem horários dentro do expediente. Mudanças não afetam
        agendamentos já feitos.
      </p>

      <div className="week-hours">
        {rows.map((row, weekday) => {
          const name = WEEKDAY_NAMES[weekday]
          const error = errors[weekday as Weekday]
          const errorId = `${id}-${weekday}-error`
          return (
            <fieldset
              key={name}
              className="day-hours"
              data-open={row.open}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            >
              <legend className="visually-hidden">{name}</legend>
              <label className="checkbox day-hours__name">
                <input
                  type="checkbox"
                  checked={row.open}
                  onChange={(event) => update(weekday, { open: event.target.checked })}
                />
                {name}
              </label>

              {row.open ? (
                <div className="day-hours__times">
                  <div className="time-pair">
                    <TimeInput
                      label="Abre"
                      value={row.opens}
                      onChange={(opens) => update(weekday, { opens })}
                    />
                    <TimeInput
                      label="Fecha"
                      value={row.closes}
                      onChange={(closes) => update(weekday, { closes })}
                    />
                  </div>
                  <div className="time-pair">
                    <label className="checkbox day-hours__break">
                      <input
                        type="checkbox"
                        checked={row.hasBreak}
                        onChange={(event) =>
                          update(weekday, { hasBreak: event.target.checked })
                        }
                      />
                      Intervalo
                    </label>
                    {row.hasBreak && (
                      <div className="time-pair">
                        <TimeInput
                          label="Das"
                          value={row.breakStart}
                          onChange={(breakStart) => update(weekday, { breakStart })}
                        />
                        <TimeInput
                          label="Às"
                          value={row.breakEnd}
                          onChange={(breakEnd) => update(weekday, { breakEnd })}
                        />
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="day-hours__closed">Fechado</p>
              )}

              {error && (
                <p id={errorId} className="field__error day-hours__error">
                  {error}
                </p>
              )}
            </fieldset>
          )
        })}
      </div>

      <p className="status-message" role="status">
        {message}
      </p>

      <div className="actions">
        <button type="submit" className="primary-button" disabled={isSaving}>
          {isSaving ? 'Salvando…' : 'Salvar expediente'}
        </button>
      </div>
    </form>
  )
}

function TimeInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="time-input">
      <span>{label}</span>
      <input
        type="time"
        step={300}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

function BlockedDates({
  schedule,
  onChanged,
}: {
  schedule: OwnerSchedule
  onChanged: () => void
}) {
  const api = useApi()
  const business = useOwnerBusiness()
  const now = useNow()
  const id = useId()
  const today = dateIn(now, business.timeZone)

  const [date, setDate] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const upcoming = schedule.blockedDates.filter((b) => b.date >= today)

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isDateString(date) || date < today) {
      setError('Escolha uma data de hoje em diante.')
      return
    }
    setIsSaving(true)
    setError(null)
    try {
      await api.addBlockedDate({ date, reason: reason.trim() })
      setDate('')
      setReason('')
      onChanged()
    } catch {
      setError('Não foi possível bloquear a data. Tente de novo.')
    } finally {
      setIsSaving(false)
    }
  }

  async function remove(blocked: BlockedDate) {
    try {
      await api.removeBlockedDate(blocked.date)
      onChanged()
    } catch {
      setError('Não foi possível liberar a data. Tente de novo.')
    }
  }

  return (
    <div className="panel-form">
      <h2 className="panel-form__title">Folgas e bloqueios</h2>
      <p className="owner-page__intro">
        Em uma data bloqueada a página pública não oferece horários. Agendamentos já
        feitos nesse dia continuam na agenda.
      </p>

      <form className="field-row field-row--end" onSubmit={add} noValidate>
        <div className="field">
          <label htmlFor={`${id}-date`}>Data</label>
          <input
            id={`${id}-date`}
            type="date"
            min={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
        <div className="field field--grow">
          <label htmlFor={`${id}-reason`}>Motivo (opcional)</label>
          <input
            id={`${id}-reason`}
            maxLength={80}
            placeholder="Férias, feriado…"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <button type="submit" className="primary-button" disabled={isSaving}>
          Bloquear data
        </button>
      </form>

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      {upcoming.length === 0 ? (
        <p className="empty">Nenhuma data bloqueada.</p>
      ) : (
        <ul className="blocked-list">
          {upcoming.map((blocked) => (
            <li key={blocked.date}>
              <span>
                <span className="blocked-list__date">{formatLongDate(blocked.date)}</span>
                {blocked.reason && (
                  <span className="blocked-list__reason">{blocked.reason}</span>
                )}
              </span>
              <button
                type="button"
                className="secondary-button secondary-button--small"
                onClick={() => remove(blocked)}
                aria-label={`Liberar ${formatLongDate(blocked.date)}`}
              >
                Liberar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
