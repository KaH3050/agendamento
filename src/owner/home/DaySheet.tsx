import { useEffect, useRef, type ReactNode } from 'react'

interface DaySheetProps {
  title: string
  onClose: () => void
  children: ReactNode
}

/**
 * Opens under the day line with one booking or one free time; on a phone it
 * rises from the bottom of the screen. The rest of the page stays usable, so
 * it is not a modal: focus moves in, but is not locked in.
 */
export function DaySheet({ title, onClose, children }: DaySheetProps) {
  const heading = useRef<HTMLHeadingElement>(null)

  // Focus goes to the title when it opens, and back to the line when it closes.
  useEffect(() => {
    const openedFrom = document.activeElement as HTMLElement | null
    heading.current?.focus({ preventScroll: true })
    heading.current?.closest('section')?.scrollIntoView?.({ block: 'nearest' })
    return () => {
      if (openedFrom?.isConnected) openedFrom.focus({ preventScroll: true })
    }
  }, [])

  return (
    <section
      className="day-sheet"
      aria-labelledby="day-sheet-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <div className="day-sheet__head">
        <h3 id="day-sheet-title" ref={heading} tabIndex={-1}>
          {title}
        </h3>
        <button
          type="button"
          className="icon-button"
          aria-label="Fechar"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      {children}
    </section>
  )
}
