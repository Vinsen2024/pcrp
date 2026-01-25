export function splitMultiValue(value: string): string[] {
  const trimmed = value.trim()
  if (!trimmed) return []
  const entries = trimmed
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean)
  return Array.from(new Set(entries))
}
