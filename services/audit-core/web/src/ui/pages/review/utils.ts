import type { MachineReviewFinding, PlatformBookResponse, RiskSignal } from '../../../types/dto'
import type { MachineRiskLevel, PlatformField } from './types'

export const defaultAiPrompt =
  '你是审读系统的AI助手，请基于图书信息、风险点与历史记录，给出风险概要、可能问题与建议处置。'

const isString = (value: unknown): value is string => typeof value === 'string'

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const getStringValue = (value: unknown): string | undefined => {
  if (isString(value)) return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

export type MachineReviewContext = {
  origin?: string
  ruleId?: number
  ruleName?: string
  score?: number | null
  patternId?: number
  patternName?: string
  tag?: string
  segmentIndex?: number
  segmentSource?: string
  highlights?: Array<{ term: string; start: number; end: number }>
  suppressed?: boolean
  suppressedReason?: string | null
  patternType?: string
  termGroupId?: number | null
  anchorGroupId?: number | null
  contextGroupId?: number | null
  distance?: number | null
  scope?: string | null
  excludeGroupId?: number | null
  excludeDistance?: number | null
}

type HighlightRange = { term: string; start: number; end: number }

function normalizeHighlight(hit: HighlightRange, fallbackTerm: string) {
  const term = isString(hit.term) ? hit.term : fallbackTerm
  return { term, start: hit.start, end: hit.end }
}

export function parseMachineContext(raw?: string | null): MachineReviewContext {
  if (!raw) return { highlights: [] }
  try {
    const parsed = JSON.parse(raw) as MachineReviewContext
    const highlights = Array.isArray(parsed.highlights) ? parsed.highlights.filter(Boolean) : []
    return { ...parsed, highlights }
  } catch {
    return { highlights: [] }
  }
}


export function isMatrixLikeFindingContext(raw?: string | null) {
  if (!raw) return false
  try {
    const parsed = JSON.parse(raw)
    if (!isRecord(parsed)) return false
    return isString(parsed.ruleName) || isString(parsed.origin)
  } catch {
    return false
  }
}
function safeParseJson(raw: unknown) {
  if (!raw) return null
  if (typeof raw !== 'string') return raw
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function parsePlatformEvidence(evidence: unknown) {
  const parsed = safeParseJson(evidence)
  const obj = parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {}
  const origin = typeof obj.origin === 'string' ? obj.origin.toUpperCase() : ''
  if (origin !== 'PLATFORM') return null
  return obj
}

export function parsePlatformContext(raw?: string | null) {
  const parsed = parseMachineContext(raw)
  const origin = typeof parsed.origin === 'string' ? parsed.origin.toUpperCase() : ''
  if (origin !== 'PLATFORM') return null
  return parsed
}

export function resolveFindingHighlights(
  finding: MachineReviewFinding | null,
  context?: MachineReviewContext | null
) {
  const fallbackTerm = typeof finding?.term === 'string' ? finding.term : '-'
  const offsetStart = finding?.offsetStart
  const offsetEnd = finding?.offsetEnd
  if (isNumber(offsetStart) && isNumber(offsetEnd) && offsetEnd > offsetStart) {
    return {
      source: 'finding',
      missingCoordinates: false,
      highlights: [{ term: fallbackTerm, start: offsetStart, end: offsetEnd }],
    }
  }

  const rawHighlights = Array.isArray(context?.highlights) ? context?.highlights : []
  const firstHit = rawHighlights.find((hit) => hit && isNumber(hit.start) && isNumber(hit.end) && hit.end > hit.start)
  if (firstHit) {
    return {
      source: 'context',
      missingCoordinates: false,
      highlights: [normalizeHighlight(firstHit, fallbackTerm)],
    }
  }

  return { source: 'none', missingCoordinates: true, highlights: [] as HighlightRange[] }
}

export function getErrorMessage(error: unknown, fallback = '请求失败') {
  if (error instanceof Error && error.message) return error.message
  if (isString(error)) return error
  return fallback
}

export function resolveAssetUrl(url: string) {
  if (!url) return ''
  if (url.startsWith('http') || url.startsWith('data:') || url.startsWith('blob:')) return url
  if (typeof window === 'undefined') return url
  const normalized = url.startsWith('/') ? url.slice(1) : url
  if (normalized.startsWith('local:') || normalized.startsWith('local/')) {
    const localName = normalized.replace(/^local[:/]/, '')
    return `${window.location.origin}/api/files/${localName}`
  }
  if (!normalized.includes('/')) return `${window.location.origin}/${normalized}`
  const prefix = url.startsWith('/') ? '' : '/'
  return `${window.location.origin}${prefix}${url}`
}

export function toRiskLevel(code: string): MachineRiskLevel {
  if (!code) return { level: '-', code: '-' }
  const value = String(code).toUpperCase()
  if (value.includes('HIGH') || value.includes('BLACK')) return { level: '高', code }
  if (value.includes('MEDIUM') || value.includes('GRAY') || value.includes('YELLOW')) return { level: '中', code }
  return { level: '低', code }
}

export function toMachineRiskCategories(findings: MachineReviewFinding[]) {
  const categories = new Set<string>()
  findings.forEach((finding) => {
    const mapped = mapCategoryToRiskType(finding.dimension)
    if (mapped) categories.add(mapped)
  })
  return Array.from(categories)
}

export function mapCategoryToRiskType(dimension: string) {
  if (!dimension) return ''
  if (dimension.includes('政治')) return '政治'
  if (dimension.includes('宗教')) return '宗教'
  if (dimension.includes('暴力')) return '暴力'
  if (dimension.includes('色情')) return '色情'
  if (dimension.includes('低俗')) return '低俗'
  return '其它'
}

export function formatSignalText(signal: RiskSignal) {
  const evidence = isRecord(signal.evidence) ? signal.evidence : {}
  const fields = ['topic', 'theme', 'term', 'text']
  const text = fields.map((key) => getStringValue(evidence[key])).find(Boolean)
  return text || String(signal.dimension)
}

export function getSensitiveImages(signals: RiskSignal[]) {
  const urls: string[] = []
  signals.forEach((signal) => {
    const evidence = isRecord(signal.evidence) ? signal.evidence : {}
    const candidates: Array<unknown> = [evidence.url, evidence.imageUrl, evidence.image, evidence.cover]
    candidates.filter(Boolean).forEach((item) => {
      if (isString(item)) urls.push(item)
      if (Array.isArray(item)) item.filter(isString).forEach((x) => urls.push(x))
    })
    const images = evidence.images
    if (Array.isArray(images)) {
      images.filter(isString).forEach((x) => urls.push(x))
    }
  })
  return Array.from(new Set(urls)).slice(0, 5)
}

export function getPlatformCover(info: PlatformBookResponse | null) {
  if (!info?.data) return ''
  const data = isRecord(info.data) ? info.data : {}
  const candidates = ['coverUrl', 'cover', 'coverImage', 'cover_image', 'cover_url']
  for (const key of candidates) {
    const value = getStringValue(data[key])
    if (value) return value
  }
  return ''
}

export function getPlatformFields(info: PlatformBookResponse | null): PlatformField[] {
  const data = info?.data && isRecord(info.data) ? info.data : {}
  const fields = [
    { label: '书名', keys: ['title', 'bookName', 'name'] },
    { label: 'ISBN', keys: ['isbn', 'bookNo', 'bookNumber'] },
    { label: '作者', keys: ['author'] },
    { label: '出版社', keys: ['publisher'] },
    { label: '出版时间', keys: ['publishDate', 'publish_date', 'publishTime'] },
    { label: '装帧', keys: ['binding'] },
    { label: '页数', keys: ['pages', 'pageCount', 'page_count'] },
    { label: '内容简介', keys: ['summary', 'contentSummary', 'contentIntro'] },
    { label: '作者简介', keys: ['authorIntro', 'authorSummary'] },
    { label: '分类', keys: ['dimension', 'dimension'] },
    { label: '语种', keys: ['language'] },
    { label: '丛书', keys: ['series'] },
    { label: '版次', keys: ['edition'] },
  ]
  return fields.map((field) => ({
    label: field.label,
    value: field.keys.map((key) => getStringValue(data[key])).find(Boolean),
  }))
}

export function getPlatformImages(info: PlatformBookResponse | null) {
  if (!info?.data) return []
  const data = isRecord(info.data) ? info.data : {}
  const candidates = ['innerPages', 'innerImages', 'pageImages', 'inner_page_images', 'page_images', 'insideImages']
  for (const key of candidates) {
    const value = data[key]
    if (!value) continue
    if (Array.isArray(value)) {
      return value.filter(isString).slice(0, 5)
    }
    if (isString(value)) {
      try {
        const parsed = JSON.parse(value) as unknown
        if (Array.isArray(parsed)) {
          return parsed.filter(isString).slice(0, 5)
        }
      } catch {
        return value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 5)
      }
      return value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 5)
    }
  }
  return []
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}
