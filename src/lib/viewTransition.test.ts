import { afterEach, describe, expect, it, vi } from 'vitest'
import { morphTo } from './viewTransition'

describe('morphTo', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'startViewTransition')
    document.body.innerHTML = ''
  })

  const supportTransitions = () => {
    const start = vi.fn((callback: () => Promise<void>) => {
      const done = callback()
      return { ready: done, finished: done }
    })
    Object.assign(document, { startViewTransition: start })
    return start
  }

  it('leaves the click to the link when the browser cannot do it', () => {
    const update = vi.fn()
    const from = document.createElement('img')
    expect(morphTo({ from, name: 'cover', waitFor: '#new', update })).toBe(false)
    expect(update).not.toHaveBeenCalled()
  })

  it('does not animate for people who prefer less motion', () => {
    const start = supportTransitions()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const from = document.createElement('img')
    expect(morphTo({ from, name: 'cover', waitFor: '#new', update: vi.fn() })).toBe(false)
    expect(start).not.toHaveBeenCalled()
  })

  it('changes the page and waits for the new element', async () => {
    const start = supportTransitions()
    const update = () => {
      setTimeout(() => (document.body.innerHTML = '<div id="new"></div>'), 30)
    }
    const from = document.createElement('img')
    expect(morphTo({ from, name: 'cover', waitFor: '#new', update })).toBe(true)
    await start.mock.results[0].value.finished
    expect(document.querySelector('#new')).not.toBeNull()
  })
})
