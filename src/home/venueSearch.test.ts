import { describe, expect, it } from 'vitest'
import { DEMO_BUSINESS, DEMO_CLINIC } from '../data/demoData'
import type { Service } from '../data/types'
import { listCategories, searchVenues } from './venueSearch'

const service = (businessId: string, name: string): Service => ({
  id: name,
  businessId,
  name,
  durationMin: 30,
  priceCents: 1000,
  active: true,
})

const services = [
  service(DEMO_BUSINESS.id, 'Corte e barba'),
  service(DEMO_BUSINESS.id, 'Corte'),
  service(DEMO_CLINIC.id, 'Restauração'),
]

function search(query: string, category: string | null = null) {
  return searchVenues([DEMO_BUSINESS, DEMO_CLINIC], services, { query, category }).map(
    (r) => [r.business.slug, r.service?.name ?? null],
  )
}

describe('searchVenues', () => {
  it('shows everything before anything is typed', () => {
    expect(search('  ')).toHaveLength(2)
  })

  it('finds a business by name, ignoring accents and capitals', () => {
    expect(search('CLINICA')).toEqual([['clinica-sorriso', null]])
  })

  it('finds a business by a service, preferring the closest name', () => {
    expect(search('corte')).toEqual([['barbearia-exemplo', 'Corte']])
    expect(search('restauracao')).toEqual([['clinica-sorriso', 'Restauração']])
  })

  it('needs every word, from the business or the same service', () => {
    expect(search('corte exemplo')).toEqual([['barbearia-exemplo', 'Corte']])
    expect(search('corte sorriso')).toEqual([])
  })

  it('understands other words for a category', () => {
    expect(search('dentista')).toEqual([['clinica-sorriso', null]])
  })

  it('searches inside the chosen category only', () => {
    expect(search('', 'Odontologia')).toEqual([['clinica-sorriso', null]])
    expect(search('corte', 'Odontologia')).toEqual([])
  })
})

it('lists each category once, in alphabetical order', () => {
  const again = { ...DEMO_BUSINESS, id: 'other' }
  expect(listCategories([DEMO_CLINIC, DEMO_BUSINESS, again])).toEqual([
    'Barbearia',
    'Odontologia',
  ])
})
