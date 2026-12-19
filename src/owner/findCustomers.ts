import type { OwnerCustomer } from '../data/types'

/** "José" and "jose" are the same search. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Finds by any part of the name, or by the digits of the phone however they are typed. */
export function findCustomers(
  customers: OwnerCustomer[],
  query: string,
): OwnerCustomer[] {
  const text = plain(query.trim())
  if (text === '') return customers
  const digits = query.replace(/\D/g, '')
  return customers.filter(
    (c) => plain(c.name).includes(text) || (digits !== '' && c.phone.includes(digits)),
  )
}
