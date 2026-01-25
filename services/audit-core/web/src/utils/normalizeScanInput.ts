export function normalizeTextForKey(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  const collapsed = trimmed.replace(/\s+/g, ' ')
  return collapsed.replace(/[A-Z]/g, (match) => match.toLowerCase())
}

export function normalizeIsbn(isbn: string): string {
  return isbn.replace(/[-\s]/g, '').trim()
}

export function buildSegmentKey(field: string, text: string): string {
  const normalizedField = field.toLowerCase()
  if (normalizedField === 'isbn') {
    return `${normalizedField}::${normalizeIsbn(text)}`
  }
  return `${normalizedField}::${normalizeTextForKey(text)}`
}
