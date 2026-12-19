import type { Business, Service } from '../data/types'

/**
 * Other words people type for each kind of business. Someone looking for a
 * "dentista" should find the clinic, whose category is "Odontologia".
 */
const ALSO_KNOWN_AS: Record<string, string> = {
  Barbearia: 'barbeiro cabelo cabeleireiro',
  Odontologia: 'dentista dente',
}

export interface VenueResult {
  business: Business
  /** The service that best answers the search, if it was about a service. */
  service: Service | null
}

/** Lower case and without accents, so "clinica" finds "Clínica". */
export function simplify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

/** The categories in use, each once, in alphabetical order. */
export function listCategories(businesses: Business[]): string[] {
  return [...new Set(businesses.map((b) => b.category))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  )
}

/** How well a service's name answers the words: the lower, the better. */
function rank(service: Service, words: string[]): number {
  const name = simplify(service.name)
  if (name === words.join(' ')) return 0
  return name.startsWith(words[0]) ? 1 : 2
}

/**
 * The businesses in the category where every word typed appears somewhere: in
 * the name, the category or a service.
 */
export function searchVenues(
  businesses: Business[],
  services: Service[],
  { query, category }: { query: string; category: string | null },
): VenueResult[] {
  const words = simplify(query).split(/\s+/).filter(Boolean)

  return businesses
    .filter((business) => category === null || business.category === category)
    .flatMap((business): VenueResult[] => {
      const about = simplify(
        `${business.name} ${business.category} ${ALSO_KNOWN_AS[business.category] ?? ''}`,
      )
      // What the business's own name does not explain must be a service.
      const serviceWords = words.filter((word) => !about.includes(word))
      if (serviceWords.length === 0) return [{ business, service: null }]

      const [best] = services
        .filter((service) => service.businessId === business.id)
        .filter((service) => {
          const name = simplify(service.name)
          return serviceWords.every((word) => name.includes(word))
        })
        // sort() keeps the owner's order between equals.
        .sort((a, b) => rank(a, serviceWords) - rank(b, serviceWords))
      return best ? [{ business, service: best }] : []
    })
}
