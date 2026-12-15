import { describe, expect, it } from 'vitest'
import { MAX_NOTE_LENGTH, normalizeNote, validateNote } from './note'

describe('normalizeNote', () => {
  it('trims the text and treats a blank note as no note', () => {
    expect(normalizeNote('  Tenho sensibilidade nos dentes.  ')).toBe(
      'Tenho sensibilidade nos dentes.',
    )
    expect(normalizeNote('   \n  ')).toBeUndefined()
    expect(normalizeNote(undefined)).toBeUndefined()
  })

  it('keeps line breaks but drops control characters and extra blank lines', () => {
    expect(normalizeNote('Linha 1\r\nLinha 2\n\n\n\nLinha 3\u0000\u0007')).toBe(
      'Linha 1\nLinha 2\n\nLinha 3',
    )
  })
})

describe('validateNote', () => {
  it('accepts no note and notes up to the limit', () => {
    expect(validateNote('')).toBeUndefined()
    expect(validateNote('a'.repeat(MAX_NOTE_LENGTH))).toBeUndefined()
  })

  it('refuses a note over the limit, counted after cleaning', () => {
    expect(validateNote('a'.repeat(MAX_NOTE_LENGTH + 1))).toBe(
      `Use no máximo ${MAX_NOTE_LENGTH} caracteres.`,
    )
    expect(validateNote(`  ${'a'.repeat(MAX_NOTE_LENGTH)}  `)).toBeUndefined()
  })
})
