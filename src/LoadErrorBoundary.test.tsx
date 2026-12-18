import { render, screen } from '@testing-library/react'
import { lazy, Suspense } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { LoadErrorBoundary } from './LoadErrorBoundary'

describe('LoadErrorBoundary', () => {
  it('offers to reload when a page fails to download', async () => {
    // React reports the caught error on the console; keep the test output clean.
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = lazy(() => Promise.reject(new Error('Failed to fetch module')))

    const { rerender } = render(
      <LoadErrorBoundary page="/a">
        <Suspense fallback="Carregando…">
          <Broken />
        </Suspense>
      </LoadErrorBoundary>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível abrir esta página',
    )
    expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument()

    // Another page gets its own chance.
    rerender(<LoadErrorBoundary page="/b">Outra página</LoadErrorBoundary>)
    expect(screen.getByText('Outra página')).toBeInTheDocument()
    log.mockRestore()
  })
})
