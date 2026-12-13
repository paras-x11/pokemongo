import imageCompression from 'browser-image-compression'

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const MAX_INPUT_BYTES = 15 * 1024 * 1024
export const MAX_DIMENSION = 1600

export class ImageValidationError extends Error {}

/**
 * Resize an image to at most 1600 px on its longest side and convert it to WebP
 * (about 150-300 KB). Falls back to JPEG on browsers that can't encode WebP.
 */
export async function compressImage(file: File): Promise<File> {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new ImageValidationError('Use a JPG, PNG or WebP image.')
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new ImageValidationError('That image is larger than 15 MB. Choose a smaller one.')
  }

  const options = {
    maxWidthOrHeight: MAX_DIMENSION,
    maxSizeMB: 0.4,
    initialQuality: 0.8,
    // Off on purpose: the library's web-worker mode downloads a script from a CDN, which the
    // site's security policy (and good sense) does not allow. One photo at a time is fast enough.
    useWebWorker: false,
  }

  let output: Blob = await imageCompression(file, { ...options, fileType: 'image/webp' })
  if (output.type !== 'image/webp') {
    // Older Safari can't encode WebP; JPEG is the next smallest option.
    output = await imageCompression(file, { ...options, fileType: 'image/jpeg' })
  }

  const ext = output.type === 'image/webp' ? 'webp' : 'jpg'
  const base = file.name.replace(/\.[^.]+$/, '') || 'image'
  return new File([output], `${base}.${ext}`, { type: output.type, lastModified: Date.now() })
}
