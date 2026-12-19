import { useId, useState, type CSSProperties, type FormEvent } from 'react'
import { useApi } from '../../data/apiContext'
import { isValidGoal } from '../../data/goalInput'
import type { Goal } from '../../data/types'
import { formatPrice, pluralize } from '../../lib/format'
import { formatPriceInput, parsePrice } from '../../lib/money'
import type { GoalProgress } from './metrics'

interface GoalPanelProps {
  progress: GoalProgress | null
  monthName: string
  onChanged: () => void
}

/** The month's goal: what came in, what is booked, and what is still missing. */
export function GoalPanel({ progress, monthName, onChanged }: GoalPanelProps) {
  const [isEditing, setIsEditing] = useState(false)

  return (
    <section className="panel goal" aria-labelledby="goal-title">
      <div className="panel__head">
        <h2 id="goal-title">Meta de {monthName}</h2>
        {!isEditing && (
          <button
            type="button"
            className="link-button"
            onClick={() => setIsEditing(true)}
          >
            {progress ? 'Mudar meta' : 'Definir meta'}
          </button>
        )}
      </div>
      {isEditing ? (
        <GoalForm
          goal={progress?.goal ?? null}
          onCancel={() => setIsEditing(false)}
          onSaved={() => {
            setIsEditing(false)
            onChanged()
          }}
        />
      ) : progress ? (
        <Progress {...progress} />
      ) : (
        <p className="empty">
          Escolha um valor ou um número de atendimentos e acompanhe aqui quanto falta.
        </p>
      )}
    </section>
  )
}

function Progress({
  goal,
  done,
  expected,
  missing,
  openDaysLeft,
  perDay,
  pace,
}: GoalProgress) {
  const show = (value: number) =>
    goal.kind === 'revenue'
      ? formatPrice(value)
      : pluralize(value, 'atendimento', 'atendimentos')
  const share = (value: number) => Math.min(1, value / goal.target)
  const perDayText =
    perDay === null
      ? 'Não há mais dias abertos neste mês.'
      : `São ${show(perDay)} em cada um dos ${pluralize(openDaysLeft, 'dia aberto', 'dias abertos')} que restam.`

  return (
    <>
      <p className="goal__numbers">
        <strong>{goal.kind === 'revenue' ? formatPrice(done) : done}</strong> de{' '}
        {show(goal.target)}
      </p>
      <div
        className="goal__bar"
        role="img"
        aria-label={`${Math.floor((done / goal.target) * 100)}% da meta realizada`}
        style={
          {
            '--done': share(done),
            '--expected': share(done + expected),
          } as CSSProperties
        }
      >
        <span className="goal__expected" />
        <span className="goal__done" />
      </div>
      <p className="goal__legend">
        <span data-mark="done">Realizado, {show(done)}</span>
        <span data-mark="expected">Já marcado, {show(expected)}</span>
      </p>
      <p className="goal__pace" data-pace={pace}>
        {pace === 'reached' && <strong>Meta batida.</strong>}
        {pace === 'booked' && (
          <>
            <strong>Faltam {show(missing)}.</strong> O que já está marcado cobre isso, se
            todos vierem.
          </>
        )}
        {pace === 'onTrack' && (
          <>
            <strong>No ritmo: faltam {show(missing)}.</strong> {perDayText}
          </>
        )}
        {pace === 'behind' && (
          <>
            <strong>Abaixo do ritmo: faltam {show(missing)}.</strong> {perDayText}
          </>
        )}
      </p>
    </>
  )
}

function GoalForm({
  goal,
  onCancel,
  onSaved,
}: {
  goal: Goal | null
  onCancel: () => void
  onSaved: () => void
}) {
  const api = useApi()
  const id = useId()
  const [kind, setKind] = useState<Goal['kind']>(goal?.kind ?? 'revenue')
  const [text, setText] = useState(() =>
    !goal
      ? ''
      : goal.kind === 'revenue'
        ? formatPriceInput(goal.target)
        : String(goal.target),
  )
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  async function save(next: Goal | null) {
    setIsSaving(true)
    setError(null)
    try {
      await api.saveGoal(next)
      onSaved()
    } catch {
      setError('Não foi possível salvar a meta. Tente de novo.')
      setIsSaving(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const target =
      kind === 'revenue' ? parsePrice(text) : /^\d+$/.test(text.trim()) ? +text : null
    if (target === null || !isValidGoal({ kind, target })) {
      setError(
        kind === 'revenue'
          ? 'Informe um valor, por exemplo 8.000,00.'
          : 'Informe um número inteiro, por exemplo 120.',
      )
      return
    }
    void save({ kind, target })
  }

  return (
    <form className="goal__form" onSubmit={submit} noValidate>
      <fieldset className="segmented segmented--radio">
        <legend className="visually-hidden">Tipo de meta</legend>
        {(
          [
            ['revenue', 'Faturamento'],
            ['visits', 'Atendimentos'],
          ] as const
        ).map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              name={`${id}-kind`}
              checked={kind === value}
              onChange={() => {
                setKind(value)
                setText('')
                setError(null)
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-target`}>
          {kind === 'revenue' ? 'Valor por mês (R$)' : 'Atendimentos por mês'}
        </label>
        <input
          id={`${id}-target`}
          type="text"
          inputMode={kind === 'revenue' ? 'decimal' : 'numeric'}
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => setText(event.target.value)}
        />
        {error && (
          <p className="field__error" id={`${id}-error`} role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="actions">
        <button type="submit" className="primary-button" disabled={isSaving}>
          Salvar meta
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={onCancel}
          disabled={isSaving}
        >
          Voltar
        </button>
        {goal && (
          <button
            type="button"
            className="link-button"
            onClick={() => void save(null)}
            disabled={isSaving}
          >
            Remover meta
          </button>
        )}
      </div>
    </form>
  )
}
