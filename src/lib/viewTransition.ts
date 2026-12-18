/** Resolves when the element is on the page, or after `timeoutMs` at the latest. */
async function appears(selector: string, timeoutMs: number) {
  const giveUpAt = Date.now() + timeoutMs
  // A timer, not requestAnimationFrame: the browser stops drawing frames
  // while it waits for the new page, so a frame callback would never run.
  while (!document.querySelector(selector) && Date.now() < giveUpAt) {
    await new Promise((resolve) => setTimeout(resolve, 16))
  }
}

/**
 * Changes page with the browser's View Transitions: it takes a picture of the
 * old page, waits for the new one and animates between them. Elements with the
 * same view-transition-name in both (here, the venue's photo) grow from one
 * place to the other. Answers false, having done nothing, when the browser
 * cannot do it or the person prefers less motion.
 */
export function morphTo({
  from,
  name,
  waitFor,
  update,
}: {
  from: HTMLElement | null
  name: string
  waitFor: string
  update: () => void
}): boolean {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!from || !document.startViewTransition || reduceMotion) return false

  from.style.viewTransitionName = name
  const transition = document.startViewTransition(async () => {
    update()
    await appears(waitFor, 800)
  })
  // A skipped transition (a second click, say) still changes the page.
  transition.ready.catch(() => {})
  transition.finished.finally(() => {
    from.style.viewTransitionName = ''
  })
  return true
}
