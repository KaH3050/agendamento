import { useEffect, useState } from 'react'

/**
 * The current time, refreshed every minute.
 *
 * Calling `new Date()` straight in a component makes each render give a
 * different answer. Keeping the time in state makes renders predictable, and
 * the interval is a proper use of an effect: syncing with the clock outside React.
 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])

  return now
}
