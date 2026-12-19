import { useLayoutEffect } from 'react'
import type { Business } from './data/types'

/**
 * Gives the whole page the business's own look while it is open. The theme
 * goes on <html> so the page background and the top bar change too.
 */
export function useBusinessTheme(theme: Business['theme']) {
  // Before the browser paints: with useEffect the page could show a first frame
  // in the default colors.
  useLayoutEffect(() => {
    if (!theme) return
    const root = document.documentElement
    root.dataset.theme = theme
    return () => {
      delete root.dataset.theme
    }
  }, [theme])
}
