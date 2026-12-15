/** The kinds of image a phone or computer usually has, and that every browser can draw. */
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** A phone photo is often 3–8 MB; past this it is probably not a photo. */
const MAX_FILE_BYTES = 15 * 1024 * 1024

/** The photo is shown at 6rem at most; twice that keeps it sharp on dense screens. */
export const PHOTO_SIZE = 320

/** For the file input's accept attribute. */
export const ACCEPT_ATTRIBUTE = ACCEPTED_TYPES.join(',')

/** Says what is wrong with the chosen file, or null if it can be used. */
export function checkPhotoFile(file: { type: string; size: number }): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Use uma foto em JPG, PNG ou WebP.'
  if (file.size > MAX_FILE_BYTES) return 'A foto passa de 15 MB. Escolha uma menor.'
  return null
}

/**
 * Cuts the middle square out of the photo and shrinks it, on the device.
 * A 5 MB phone photo becomes about 20 KB before it is sent anywhere, so the
 * upload is quick and the server never stores more than it shows.
 */
export async function cropToSquare(file: Blob, size = PHOTO_SIZE): Promise<Blob> {
  // createImageBitmap also applies the photo's rotation (EXIF) in current browsers.
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available')
  context.drawImage(
    image,
    (image.width - side) / 2,
    (image.height - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  )
  image.close()

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', 0.85),
  )
  if (!blob) throw new Error('Could not encode the photo')
  return blob
}
