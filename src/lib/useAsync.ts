import { useCallback, useEffect, useState, type DependencyList } from 'react'

/**
 * A "discriminated union": the status field tells TypeScript which other
 * fields exist, so `data` can only be read after checking for 'success'.
 */
export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: Error }

type Settled<T> = Exclude<AsyncState<T>, { status: 'loading' }>

interface StoredResult<T> {
  deps: DependencyList
  attempt: number
  state: Settled<T>
}

function sameDeps(a: DependencyList, b: DependencyList): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]))
}

/**
 * Runs an async function when the component mounts and again whenever
 * `deps` change, and tracks its result.
 *
 * `reload` runs it again but keeps showing the previous result until the new
 * one arrives, so the page does not flash a loading state.
 */
export function useAsync<T>(
  load: () => Promise<T>,
  deps: DependencyList,
): AsyncState<T> & { reload: () => void } {
  const [result, setResult] = useState<StoredResult<T> | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // If deps change before the request finishes, ignore the stale answer.
    let ignore = false
    const settle = (state: Settled<T>) => {
      if (!ignore) setResult({ deps, attempt, state })
    }
    load().then(
      (data) => settle({ status: 'success', data }),
      (error: unknown) =>
        settle({
          status: 'error',
          error: error instanceof Error ? error : new Error(String(error)),
        }),
    )
    return () => {
      ignore = true
    }
    // The caller lists the dependencies, like with useEffect itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])

  // "Loading" is not stored: it is worked out from whether the saved result
  // belongs to the current deps. No extra render, no setState inside the effect.
  const isForCurrentDeps = result !== null && sameDeps(result.deps, deps)
  const state: AsyncState<T> = isForCurrentDeps ? result.state : { status: 'loading' }
  return { ...state, reload }
}
