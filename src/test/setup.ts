import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Unmount rendered components after each test so tests stay independent.
afterEach(() => {
  cleanup()
})

// jsdom has no layout, so it only prints an error for this one.
if (typeof window !== 'undefined') window.scrollTo = () => {}
