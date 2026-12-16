const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])

function matchesMagicBytes(bytes: Uint8Array, contentType: string): boolean {
  if (contentType === 'image/png') {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    )
  }
  if (contentType === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  }
  if (contentType === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    )
  }
  if (contentType === 'application/pdf') {
    return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46
  }
  return false
}

export type FileValidationResult =
  | { valid: true; sizeBytes: number; sha256Hex: string }
  | { valid: false; code: 'UNSUPPORTED_CONTENT_TYPE' | 'EMPTY_FILE' | 'FILE_TOO_LARGE' | 'INVALID_FILE_SIGNATURE' }

export async function validateUploadPayload(
  buffer: ArrayBuffer,
  contentType: string,
  maxBytes = 10 * 1024 * 1024
): Promise<FileValidationResult> {
  const normalizedType = contentType.split(';')[0]?.trim().toLowerCase() ?? ''
  if (!ALLOWED_TYPES.has(normalizedType)) {
    return { valid: false, code: 'UNSUPPORTED_CONTENT_TYPE' }
  }
  if (buffer.byteLength === 0) {
    return { valid: false, code: 'EMPTY_FILE' }
  }
  if (buffer.byteLength > maxBytes) {
    return { valid: false, code: 'FILE_TOO_LARGE' }
  }
  const bytes = new Uint8Array(buffer)
  if (!matchesMagicBytes(bytes, normalizedType)) {
    return { valid: false, code: 'INVALID_FILE_SIGNATURE' }
  }
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  const sha256Hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  return { valid: true, sizeBytes: buffer.byteLength, sha256Hex }
}

export function buildPrivateObjectKey(scopeType: 'flat' | 'avatar', scopeId: string): string {
  const safeScopeId = scopeId.replace(/[^a-zA-Z0-9_-]/g, '')
  if (!safeScopeId) {
    throw new Error('INVALID_SCOPE_ID')
  }
  return `files/${scopeType}/${safeScopeId}/${crypto.randomUUID()}`
}
