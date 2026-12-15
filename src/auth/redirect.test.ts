import { describe, expect, it } from 'vitest'
import { safeRedirect } from './redirect'

describe('safeRedirect', () => {
  it('keeps owners inside the panel', () => {
    expect(safeRedirect('/painel/servicos', 'owner')).toBe('/painel/servicos')
    expect(safeRedirect('/painel?dia=2026-12-15', 'owner')).toBe('/painel?dia=2026-12-15')
    expect(safeRedirect('/conta', 'owner')).toBe('/painel')
    expect(safeRedirect('/painelfalso', 'owner')).toBe('/painel')
  })

  it('sends customers back to any page but the panel', () => {
    expect(safeRedirect('/barbearia-exemplo', 'customer')).toBe('/barbearia-exemplo')
    expect(safeRedirect('/painel', 'customer')).toBe('/conta')
  })

  it('refuses other sites and anything that is not a path', () => {
    for (const from of ['//evil.com', '/\\evil.com', 'https://evil.com', 42, null]) {
      expect(safeRedirect(from, 'customer')).toBe('/conta')
      expect(safeRedirect(from, 'owner')).toBe('/painel')
    }
  })
})
