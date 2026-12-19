import { useEffect } from 'react'
import type { Business } from './data/types'

/**
 * Gives the whole page the business's own look while it is open. The theme
 * goes on <html> so the page background and the top bar change too.
 */
export function useBusinessTheme(theme: Business['theme']) {
  useEffect(() => {
    if (!theme) return
    const root = document.documentElement
    root.dataset.theme = theme
    return () => {
      delete root.dataset.theme
    }
  }, [theme])
}
