import { render, screen } from '@testing-library/react'
import { lazy, Suspense } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { LoadErrorBoundary } from './LoadErrorBoundary'

describe('LoadErrorBoundary', () => {
  it('offers to reload when a page fails to download', async () => {
    // React reports the caught error on the console; keep the test output clean.
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = lazy(() => Promise.reject(new Error('Failed to fetch module')))

    render(
      <LoadErrorBoundary>
        <Suspense fallback="Carregando…">
          <Broken />
        </Suspense>
      </LoadErrorBoundary>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível abrir esta página',
    )
    expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument()
    log.mockRestore()
  })
})
