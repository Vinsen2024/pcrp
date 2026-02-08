export type MachineReviewStatusFilter = 'ALL' | 'UNHANDLED' | 'CONFIRMED' | 'FALSE_POSITIVE'

type RiskProfileRecord = {
  dimension?: string
  term?: string
  termMain?: string
  field?: string | null
  span?: { start?: number | null; end?: number | null }
  chapter?: string | null
  page?: string | null
  paragraph?: string | null
  explain?: {
    evidence?: {
      dimension?: unknown
      reasonCode?: unknown
    } | null
  }
  location?: {
    field?: string | null
    chapter?: string | null
    page?: string | null
    paragraph?: string | null
  }
}

export type RiskProfileRow = {
  dimension: string
  total: number
  unhandled: number
  confirmed: number
  falsePositive: number
}

function normalizeKeyPart(value: unknown) {
  if (value == null) return ''
  return String(value)
}

function toAssessmentHitIdentityKey(hit: RiskProfileRecord) {
  const chapter = hit.chapter ?? hit.location?.chapter ?? ''
  const page = hit.page ?? hit.location?.page ?? ''
  const paragraph = hit.paragraph ?? hit.location?.paragraph ?? ''
  return [
    normalizeKeyPart(hit.dimension),
    normalizeKeyPart(hit.termMain || hit.term),
    normalizeKeyPart(hit.field || hit.location?.field),
    normalizeKeyPart(hit.span?.start),
    normalizeKeyPart(hit.span?.end),
    normalizeKeyPart(chapter),
    normalizeKeyPart(page),
    normalizeKeyPart(paragraph),
  ].join('::')
}

function getHitStatus(
  hit: RiskProfileRecord,
  statusMap: Record<string, 'CONFIRMED' | 'FALSE_POSITIVE'>,
): Exclude<MachineReviewStatusFilter, 'ALL'> {
  return statusMap[toAssessmentHitIdentityKey(hit)] || 'UNHANDLED'
}

function getHitDimension(hit: RiskProfileRecord): string | null {
  const raw = hit.explain?.evidence?.dimension
  if (typeof raw !== 'string') return null
  const normalized = raw.trim()
  return normalized || null
}

function getHitReasonCode(hit: RiskProfileRecord): string | null {
  const raw = hit.explain?.evidence?.reasonCode
  if (typeof raw !== 'string') return null
  const normalized = raw.trim()
  return normalized || null
}

export function computeRiskProfileRows(
  hits: RiskProfileRecord[],
  statusMap: Record<string, 'CONFIRMED' | 'FALSE_POSITIVE'>,
  dimensions: readonly string[],
): RiskProfileRow[] {
  const rows = dimensions.map((dimension) => ({
    dimension,
    total: 0,
    unhandled: 0,
    confirmed: 0,
    falsePositive: 0,
  }))
  const rowMap = new Map(rows.map((row) => [row.dimension, row]))

  hits.forEach((hit) => {
    const dimension = getHitDimension(hit)
    if (!dimension) return
    const row = rowMap.get(dimension)
    if (!row) return
    const status = getHitStatus(hit, statusMap)
    row.total += 1
    if (status === 'UNHANDLED') row.unhandled += 1
    if (status === 'CONFIRMED') row.confirmed += 1
    if (status === 'FALSE_POSITIVE') row.falsePositive += 1
  })

  return rows
}

export function computeReasonCodeOptions(filteredHits: RiskProfileRecord[]) {
  const countMap = new Map<string, number>()
  filteredHits.forEach((hit) => {
    const reasonCode = getHitReasonCode(hit)
    if (!reasonCode) return
    countMap.set(reasonCode, (countMap.get(reasonCode) || 0) + 1)
  })
  return Array.from(countMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([value, count]) => ({ value, count }))
}
