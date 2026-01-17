// Parse '13,14-16' -> [13,14,15,16]
export function parsePages(input: string): number[] {
  const s = input.trim()
  if (!s) return []
  const out: number[] = []
  for (const part of s.split(',')) {
    const p = part.trim()
    if (!p) continue
    if (p.includes('-')) {
      const [a, b] = p.split('-').map(x => Number(x.trim()))
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const start = Math.min(a, b)
        const end = Math.max(a, b)
        for (let i = start; i <= end; i++) out.push(i)
      }
    } else {
      const n = Number(p)
      if (Number.isFinite(n)) out.push(n)
    }
  }
  return Array.from(new Set(out)).sort((x, y) => x - y)
}
