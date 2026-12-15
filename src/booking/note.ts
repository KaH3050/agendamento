/**
 * The optional note a customer leaves with a booking, such as the reason for
 * a dental visit. It can hold health details (sensitive data under the LGPD),
 * so it is kept short, shown only to the business's owner and erased when the
 * booking is cancelled.
 */
export const MAX_NOTE_LENGTH = 300

// Control characters other than the line break (\n, which is \u000A).
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0009\u000B-\u001F\u007F]/g

/** Cleans a note before saving. A blank note becomes no note at all. */
export function normalizeNote(text: string | undefined): string | undefined {
  if (text === undefined) return undefined
  const cleaned = text
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARACTERS, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return cleaned === '' ? undefined : cleaned
}

/** A message when the note is too long, or undefined when it is fine. */
export function validateNote(text: string | undefined): string | undefined {
  const note = normalizeNote(text)
  if (note && note.length > MAX_NOTE_LENGTH) {
    return `Use no máximo ${MAX_NOTE_LENGTH} caracteres.`
  }
  return undefined
}
