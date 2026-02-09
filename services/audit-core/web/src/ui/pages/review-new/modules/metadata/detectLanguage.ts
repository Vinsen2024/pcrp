export const detectLanguage = (text: string) => {
  const trimmed = text.trim()
  if (!trimmed) return 'unknown'
  const zh = trimmed.match(/[\u4e00-\u9fa5]/g)?.length ?? 0
  const en = trimmed.match(/[A-Za-z]/g)?.length ?? 0
  if (zh >= en && zh > 0) return 'zh'
  if (en > zh && en > 0) return 'en'
  return 'unknown'
}
