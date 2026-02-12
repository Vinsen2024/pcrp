import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode.react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { apiDelete, apiGet, apiGetBlob, apiPatch, apiPost, apiPut, apiUpload } from '../../../api/client'
import { getStoredUser, type AuthUser } from '../../../utils/auth'
import { useEntitlements } from '../../../hooks/useEntitlements'
import type {
  AssetAnnotation,
  BookAsset,
  BookAssetRole,
  BookAssetType,
  NormalizedBbox,
  MachineReviewScanHit,
  MachineReviewFeedback,
  MachineReviewFinding,
  RiskFact,
  RiskFactLevel,
  ReviewDecision,
  ReviewDecisionHistoryItem,
  TaskItem,
  UploadSessionResp,
} from '../../../types/dto'
import { resolveAssetUrl } from '../review/utils'
import type { RedactRow } from '../review/types'
import { parsePages } from '../../../utils/parsePages'
import { type MachineReviewStatusFilter } from './modules/riskProfile'
import { ASSESSMENT_SCAN_FIELDS } from './modules/assessmentScanFields'
import { META_FIELD_KEYS } from './modules/ruleScopeFields'
import { HighlightedText, type HighlightRange } from './modules/hit/HighlightedText'
import { MetaPickHint } from './modules/metadata/MetaPickHint'
import { MetaPickMode, type MetaPickSelection } from './modules/metadata/MetaPickMode'
import { detectLanguage } from './modules/metadata/detectLanguage'
import { MetaPickTextBlock } from './modules/metadata/MetaPickTextBlock'
import { DIMENSION_OPTIONS, getReasonOptions } from '../admin-sensitive/riskDimensions'
import { getFindingDetail } from './services/findingDetail'
import { createRule } from '../../../api/machineReviewRules'
import {
  EVIDENCE_ELEMENT_LABELS,
  EVIDENCE_ELEMENT_OPTIONS,
  EVIDENCE_ELEMENT_TYPES,
  EVIDENCE_SOURCE_LABELS,
  HIT_KIND,
  RULE_PREFIXES,
  type EvidenceElementType,
} from './modules/reviewConstants'

type ScanHit = MachineReviewScanHit

type ScanResult = {
  hits: ScanHit[]
  configVersion?: string | null
}

type DecisionAction = 'AUTO_PASS' | 'AUTO_BLOCK' | 'NO_DECISION'
type DecisionSource = 'LIST' | 'NONE'

type DecisionGroupSummary = {
  groupId: number
  groupName: string
  listType?: 'WHITE' | 'BLACK' | null
}

type DecisionLayer = {
  action: DecisionAction
  source: DecisionSource
  reason: string
  configVersion: string | null
  list: { listType: 'WHITE' | 'BLACK'; groupsSummary: DecisionGroupSummary[] } | null
}

type ScanResponse = {
  ok: true
  configVersion?: string | null
  bundleId?: string | null
  bundleVersion?: number | null
  scanResult: ScanResult
  decision?: DecisionLayer
  warningCode?: string | null
}

type MachineReviewTab = 'SELF' | 'PLATFORM'

type RuleMetaStatus = 'ACTIVE' | 'DEPRECATED'

type RuleMetaItem = {
  ruleId: string
  ruleType: string
  configVersion: string | null
  publishedAt: string | null
  status: RuleMetaStatus
  deprecatedAt: string | null
  deprecatedBy: string | null
}

type RuleMetaResponse = {
  ok: true
  items: RuleMetaItem[]
}

type AssetsResponse = {
  ok: true
  assets: BookAsset[]
}

type RiskFactsResponse = {
  ok: true
  riskFacts: RiskFact[]
}

type AnnotationPayload = {
  id: string
  label?: string | null
  note?: string | null
  bbox: NormalizedBbox
  raw: AssetAnnotation
}

type ViewerState = {
  asset: BookAsset
  isMock?: boolean
}

type LeadStatus = 'UNHANDLED' | 'FALSE_POSITIVE' | 'CONVERTED' | 'DEPRECATED'

type LeadLocation = {
  place: string
  text: string
  highlights: HighlightRange[]
  canHighlight: boolean
  reason?: string
}

type LeadCardItem = {
  key: string
  term: string
  dimension: string
  reasonCode: string
  ruleId: string | null
  ruleMeta: RuleMetaItem | null
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW'
  hits: ScanHit[]
  locations: LeadLocation[]
  hitCount: number
  status: LeadStatus
  convertedAt?: string | null
  feedbackAt?: string | null
  falsePositiveNote?: string
}

type EvidenceAuditEntry = {
  id: string
  action: 'CREATE' | 'UPDATE' | 'DELETE'
  scope: 'TEXT' | 'IMAGE'
  targetId: string
  summary: string
  actor: string
  createdAt: string
  extra?: string
}

type MetaPickLanguageMode = 'AUTO' | 'ZH' | 'EN' | 'UNKNOWN'
type MetadataSelectionDraft = {
  fieldKey: string
  fieldLabel: string
  selectionText: string
  context: {
    before: string
    selected: string
    after: string
  }
}

type PendingElementType = 'TERM' | 'COOCCURRENCE' | 'ENTITY' | 'THEME'
type PendingElementBinding = {
  taskId: number
  bookId: string
  fieldKey: string
  fieldLabel: string
  selectionText: string
  context: MetadataSelectionDraft['context']
}

type SecureImageMode = 'thumb' | 'viewer'

type SecureImageProps = {
  src: string
  alt: string
  className?: string
  mode?: SecureImageMode
}

type AuthenticatedImageProps = {
  src: string
  alt: string
  className?: string
  onError?: () => void
}

const authImageCache = new Map<string, { objectUrl: string; count: number }>()

const ROLE_LABEL: Record<BookAssetRole, string> = {
  METADATA: '元数据',
  CONTENT: '内容证据',
  EVIDENCE: '现场证据',
}

const TYPE_LABEL: Record<BookAssetType, string> = {
  COVER: '封面',
  ILLUSTRATION: '插图',
  TOC: '目录',
  COPYRIGHT: '版权页',
  OTHER: '其他',
}

const CONTENT_ROLES: BookAssetRole[] = ['CONTENT', 'EVIDENCE']
const CONTENT_TYPES: BookAssetType[] = ['ILLUSTRATION', 'TOC', 'COPYRIGHT', 'OTHER']

const IMAGE_EVIDENCE_TYPE_OPTIONS = [
  '封面',
  '封底',
  '扉页',
  '版权页',
  '目录',
  '正文页',
  '插图',
  '截图',
  '其它',
] as const

const TASK_STATUS_LABELS: Record<string, string> = {
  PENDING_DECISION: '待裁决',
  DRAFT: '暂存',
  SUBMITTED: '已裁决',
  AUTO_APPROVED: '免审通过',
}

const TASK_TYPE_LABELS: Record<string, string> = {
  ORDER: '订单',
  PHYSICAL: '实物',
}

const TASK_SOURCE_LABELS: Record<string, string> = {
  RBS: 'RBS',
  ERP: 'ERP',
  PHYSICAL: '实物',
}

const DECISION_TYPE_OPTIONS = [
  { value: 'PASS_ONCE', label: '单次通过' },
  { value: 'PASS_FOREVER', label: '永久通过（免人审）' },
  { value: 'PASS_WITH_ACTION', label: '处置后通过' },
  { value: 'REJECT', label: '不通过' },
] as const

const SCOPE_TYPE_OPTIONS = [
  { value: 'GLOBAL', label: '全局' },
  { value: 'CUSTOMER', label: '指定客户' },
] as const

type DecisionResponse = {
  decision: ReviewDecision | null
  taskStatus?: string
}

type DecisionHistoryResponse = {
  items: ReviewDecisionHistoryItem[]
}

type DecisionFormState = {
  decisionType: ReviewDecision['decisionType']
  scopeType: ReviewDecision['scopeType']
  scopeCustomerIdsText: string
  useRedact: boolean
  useTear: boolean
  useStamp: boolean
  redactRows: RedactRow[]
  tearPagesText: string
  remark: string
}

const DEFAULT_DECISION_FORM: DecisionFormState = {
  decisionType: 'PASS_ONCE',
  scopeType: 'GLOBAL',
  scopeCustomerIdsText: '',
  useRedact: false,
  useTear: false,
  useStamp: false,
  redactRows: [],
  tearPagesText: '',
  remark: '',
}

function useQuery() {
  const location = useLocation()
  return useMemo(() => new URLSearchParams(location.search), [location.search])
}

function parseAnnotation(raw: AssetAnnotation): AnnotationPayload | null {
  try {
    const bbox = JSON.parse(raw.bbox) as NormalizedBbox
    return {
      id: raw.id,
      label: raw.label ?? null,
      note: raw.note ?? null,
      bbox,
      raw,
    }
  } catch (_error) {
    return null
  }
}

function buildMetadataSegments(task: TaskItem | null) {
  if (!task?.book) return []
  type MetadataSegment = {
    field: (typeof ASSESSMENT_SCAN_FIELDS)[number]['key']
    source: 'TEXT'
    text: string
  }
  return ASSESSMENT_SCAN_FIELDS
    .map(({ key }) => {
      const value = task.book?.[key]
      if (typeof value !== 'string' || !value.trim()) return null
      return {
        field: key,
        source: 'TEXT',
        text: String(value).trim(),
      }
    })
    .filter((seg): seg is MetadataSegment => Boolean(seg))
}

function getBookValue(book: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = book[key]
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }
  return ''
}

function formatBookTitle(book: Record<string, unknown>) {
  const title = getBookValue(book, ['title', 'bookName', 'name'])
  const subtitle = getBookValue(book, ['subtitle', 'subTitle'])
  const translated = getBookValue(book, ['translatedTitle', 'translationTitle', 'foreignTitle'])
  const parts = [title || '—']
  if (subtitle) parts.push(`副书名：${subtitle}`)
  if (translated) parts.push(`译名：${translated}`)
  return parts.join(' · ')
}

function getCoverAsset(taskAssets: BookAsset[], bookAssets: BookAsset[], mockAssets: BookAsset[]) {
  const isCover = (asset: BookAsset) => asset.role === 'METADATA' && asset.type === 'COVER' && asset.status === 'ACTIVE'
  return taskAssets.find(isCover) || bookAssets.find(isCover) || mockAssets.find(isCover) || null
}

function filterContentAssets(assets: BookAsset[]) {
  return assets.filter((asset) => CONTENT_ROLES.includes(asset.role) && asset.status === 'ACTIVE')
}

function hasNonMetadataAssets(assets: BookAsset[]) {
  return assets.some((asset) => asset.status === 'ACTIVE' && asset.role !== 'METADATA')
}

function createMockAssets(bookId: string, taskId: number) {
  const createdAt = new Date().toISOString()
  const mock = (
    id: string,
    role: BookAssetRole,
    type: BookAssetType,
    url: string,
    annotations: AssetAnnotation[] = [],
  ): BookAsset => ({
    id,
    tenantId: -1,
    bookId,
    taskId,
    role,
    type,
    source: 'IMPORT',
    url,
    status: 'ACTIVE',
    createdAt,
    annotations,
    recognition: {},
  })

  const annotatedContentId = 'mock-content-annotated'
  const annotatedAssetAnnotations: AssetAnnotation[] = [
    {
      id: 'mock-annotation-1',
      assetId: annotatedContentId,
      tenantId: -1,
      kind: 'BOX',
      label: 'Mock Data · 敏感图像',
      bbox: JSON.stringify({ x: 0.18, y: 0.22, w: 0.46, h: 0.38 }),
      note: 'Mock Data：示例标注框',
      createdBy: -1,
      createdAt,
    },
  ]

  return [
    mock('mock-cover-1', 'METADATA', 'COVER', 'https://dummyimage.com/600x800/e2e8f0/0f172a&text=Mock+Cover'),
    mock(
      annotatedContentId,
      'CONTENT',
      'ILLUSTRATION',
      'https://dummyimage.com/600x800/edf2f7/475569&text=Mock+Content+A',
      annotatedAssetAnnotations,
    ),
    mock('mock-content-2', 'CONTENT', 'TOC', 'https://dummyimage.com/600x800/e0f2fe/075985&text=Mock+Content+TOC'),
    mock('mock-evidence-1', 'EVIDENCE', 'OTHER', 'https://dummyimage.com/600x800/fef3c7/92400e&text=Mock+Evidence'),
  ]
}

function isDevEnv() {
  return typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV)
}

function normalizeStringArray(value: Array<string | null | undefined>) {
  const normalized = value.map((item) => String(item || '').trim()).filter(Boolean)
  return Array.from(new Set(normalized))
}

const LEVEL_RANK: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 }

function levelRank(level: string | null | undefined) {
  const key = String(level || '').toUpperCase()
  return LEVEL_RANK[key] || 0
}

function pickHighestLevel(hits: ScanHit[]) {
  return hits.reduce<string | null>((best, hit) => {
    const currentRank = levelRank(best)
    const nextRank = levelRank(hit.level)
    return nextRank > currentRank ? String(hit.level || '').toUpperCase() : best
  }, null)
}

function normalizeRiskLevel(value: unknown): 'HIGH' | 'MEDIUM' | 'LOW' | null {
  const level = String(value || '').toUpperCase()
  if (level === 'HIGH' || level === 'MEDIUM' || level === 'LOW') return level
  return null
}

function riskLevelOfHit(
  hit: ScanHit,
  ruleMeta?: RuleMetaItem | null,
  onSource?: (source: 'evidence' | 'hit' | 'ruleMeta' | 'fallback') => void
): 'HIGH' | 'MEDIUM' | 'LOW' {
  const evidence = hit.explain?.evidence as Record<string, unknown> | null | undefined
  const evidenceLevel = normalizeRiskLevel(evidence?.level || evidence?.severity || evidence?.riskLevel)
  if (evidenceLevel) {
    onSource?.('evidence')
    return evidenceLevel
  }
  const hitLevel = normalizeRiskLevel(hit.level)
  if (hitLevel) {
    onSource?.('hit')
    return hitLevel
  }
  const ruleLevel = normalizeRiskLevel((ruleMeta as Record<string, unknown> | null)?.severity || (ruleMeta as Record<string, unknown> | null)?.level)
  if (ruleLevel) {
    onSource?.('ruleMeta')
    return ruleLevel
  }
  onSource?.('fallback')
  return 'LOW'
}

function buildMetadataTooltip(hits: ScanHit[]) {
  return hits
    .map((hit) => {
      const explainRecord = hit.explain as Record<string, unknown> | null | undefined
      const matchedByRaw = explainRecord?.matchedBy
      const matchedBy = typeof matchedByRaw === 'string' && matchedByRaw ? ` · ${matchedByRaw}` : ''
      return `${hit.termMain || hit.term || '命中项'} · ${hit.level || 'MEDIUM'}${matchedBy}`
    })
    .join('\\n')
}

function formatDate(dateStr: string | null | undefined) {
  if (!dateStr) return '—'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function formatDateTime(dateStr: string | null | undefined) {
  if (!dateStr) return '—'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function formatTokyoDateTime(dateStr: string | null | undefined) {
  if (!dateStr) return '—'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '—'
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (type: string) => parts.find((part) => part.type === type)?.value || '00'
  return `${get('year')}/${get('month')}/${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`
}

function normalizeEvidenceElementType(value: unknown): EvidenceElementType {
  if (value === EVIDENCE_ELEMENT_TYPES.COOCCURRENCE) return EVIDENCE_ELEMENT_TYPES.COOCCURRENCE
  if (value === EVIDENCE_ELEMENT_TYPES.PERSON) return EVIDENCE_ELEMENT_TYPES.PERSON
  if (value === EVIDENCE_ELEMENT_TYPES.TOPIC) return EVIDENCE_ELEMENT_TYPES.TOPIC
  return 'TERM'
}

function formatEvidenceElementType(value: EvidenceElementType) {
  return EVIDENCE_ELEMENT_LABELS[value]
}

function formatRiskLevel(level: RiskFactLevel | string | null | undefined) {
  if (level === 'HIGH') return '高'
  if (level === 'MEDIUM') return '中'
  if (level === 'LOW') return '低'
  return '—'
}

function getEvidenceCategory(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const raw = evidence?.dimension ?? (fact as Record<string, unknown>).dimension
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return '未分类'
}

function getEvidenceReasonCode(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const raw = evidence?.reasonCode
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return ''
}

function getEvidenceNote(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const raw = evidence?.note
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return ''
}

function getEvidenceElementType(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  return normalizeEvidenceElementType(evidence?.elementType)
}

function getEvidenceSource(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  return typeof evidence?.source === 'string' ? evidence.source : 'MANUAL'
}

function getEvidenceUpdatedAt(fact: RiskFact) {
  const updatedAtRaw = (fact as Record<string, unknown>).updatedAt
  return typeof updatedAtRaw === 'string' ? updatedAtRaw : fact.createdAt
}

function getImageEvidenceAssetId(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const location = fact.locationJson as Record<string, unknown> | null | undefined
  // Trace fields: fact.id/fact.type + evidenceJson.assetId + locationJson.assetId
  const rawAssetId = evidence?.assetId ?? location?.assetId
  if (typeof rawAssetId === 'string' || typeof rawAssetId === 'number') return String(rawAssetId)
  return null
}

function getImageEvidenceCategory(fact: RiskFact, asset?: BookAsset | null) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const raw = evidence?.dimension ?? evidence?.dimensionLv1 ?? (asset as Record<string, unknown> | undefined)?.dimension
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return '未分类'
}

function getImageEvidenceType(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const raw = evidence?.imageType
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return '未填写'
}

function resolveCreatedByLabel(fact: RiskFact, currentUser: AuthUser | null) {
  const creator = fact.creator
  if (creator) {
    return creator.displayName || creator.username
  }
  if (fact.createdBy == null) return '未知'
  if (currentUser?.id != null && Number(currentUser.id) === Number(fact.createdBy)) {
    return currentUser.displayName || currentUser.username || `用户#${fact.createdBy}`
  }
  return `用户#${fact.createdBy}`
}

function getImageEvidenceUrl(fact: RiskFact, asset?: BookAsset | null) {
  // Trace fields: asset.url / asset.storageKey + evidenceJson.url / evidenceJson.storageKey
  if (asset?.url) return asset.url
  if (asset?.storageKey) return asset.storageKey
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const raw = evidence?.url ?? evidence?.storageKey
  return typeof raw === 'string' ? raw : ''
}

function isProtectedFileUrl(url: string) {
  if (!url || typeof window === 'undefined') return false
  const parsed = new URL(url, window.location.origin)
  return parsed.pathname.startsWith('/api/files/')
}

function SecureImage({ src, alt, className, mode = 'thumb' }: SecureImageProps) {
  const targetClass = className || (mode === 'thumb' ? 'secure-image-thumb' : 'secure-image-viewer')
  if (isProtectedFileUrl(src)) {
    return <AuthenticatedImage src={src} alt={alt} className={targetClass} />
  }
  return <img className={targetClass} src={src} alt={alt} loading="lazy" />
}

function AuthenticatedImage({ src, alt, className, onError }: AuthenticatedImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!src) return undefined
    setError(null)
    let active = true
    let released = false
    const release = () => {
      if (released) return
      released = true
      const cachedNext = authImageCache.get(src)
      if (!cachedNext) return
      cachedNext.count = Math.max(0, cachedNext.count - 1)
      if (cachedNext.count === 0) {
        URL.revokeObjectURL(cachedNext.objectUrl)
        authImageCache.delete(src)
      }
    }

    const cached = authImageCache.get(src)
    if (cached) {
      cached.count += 1
      setObjectUrl(cached.objectUrl)
      return () => {
        active = false
        release()
      }
    }

    apiGetBlob(src)
      .then((blob) => {
        if (!active) return
        const nextUrl = URL.createObjectURL(blob)
        authImageCache.set(src, { objectUrl: nextUrl, count: 1 })
        setObjectUrl(nextUrl)
      })
      .catch((err) => {
        if (!active) return
        const status = err instanceof Error && 'status' in err ? Number((err as { status?: number }).status) : NaN
        const message = status === 401 || status === 403
          ? '无权限/请登录'
          : status === 404
            ? '文件不存在'
            : '加载失败'
        setError(message)
        onError?.()
      })

    return () => {
      active = false
      release()
    }
  }, [onError, src])

  if (error) {
    return <div className={`secure-image-placeholder small muted ${className || ''}`.trim()}>{error}</div>
  }

  if (!objectUrl) {
    return <div className={`secure-image-placeholder small muted ${className || ''}`.trim()}>加载中…</div>
  }

  return <img className={className} src={objectUrl} alt={alt} loading="lazy" />
}

function buildManualLocationJson(taskId: number, bookId: string) {
  if (!Number.isFinite(taskId) || !bookId) return null
  return {
    source: 'MANUAL',
    taskId,
    bookId,
  }
}

function parseTextList(value: string) {
  return value
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function parseCompanionTokens(value: string) {
  const tokens = parseTextList(value)
  const invalid = tokens.find((token) => token.length > 20)
  if (invalid) {
    return { ok: false as const, message: '伴随词请控制在20字以内', tokens: [] as string[] }
  }
  return { ok: true as const, tokens: Array.from(new Set(tokens)) }
}

function buildThemeCode(name: string) {
  const cleaned = name
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '')
    .slice(0, 24)
    .toUpperCase()
  if (cleaned) return `META_${cleaned}`
  return `META_${Date.now()}`
}

function normalizeEvidenceKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function buildEvidenceDedupKey({
  termMain,
  dimension,
  level,
  elementType,
}: {
  termMain: string
  dimension: string
  level: RiskFactLevel
  elementType: EvidenceElementType
}) {
  return [
    normalizeEvidenceKey(termMain),
    normalizeEvidenceKey(dimension),
    level,
    elementType,
  ].join('::')
}

function getEvidenceLocationField(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const location = fact.locationJson as Record<string, unknown> | null | undefined
  const raw = evidence?.locationField ?? location?.locationField
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return ''
}

function getLeadSnapshot(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const snapshot = evidence?.leadSnapshot
  return snapshot && typeof snapshot === 'object' ? (snapshot as Record<string, unknown>) : null
}

type ContextResult = {
  text: string
  canHighlight: boolean
  reason?: string
}

function extractHighlightRanges(hit: ScanHit): HighlightRange[] {
  const ranges: HighlightRange[] = []
  if (typeof hit.span?.start === 'number' && typeof hit.span?.end === 'number') {
    ranges.push({ start: hit.span.start, end: hit.span.end })
  }
  const evidence = hit.explain?.evidence as Record<string, unknown> | null | undefined
  const rawHighlights = Array.isArray(evidence?.highlights) ? evidence?.highlights : []
  rawHighlights.forEach((item) => {
    if (!item || typeof item !== 'object') return
    const start = Number((item as Record<string, unknown>).start)
    const end = Number((item as Record<string, unknown>).end)
    if (!Number.isFinite(start) || !Number.isFinite(end)) return
    ranges.push({
      start,
      end,
      term: typeof (item as Record<string, unknown>).term === 'string' ? String((item as Record<string, unknown>).term) : undefined,
    })
  })
  return ranges
}

function resolveContextText(hit: ScanHit): ContextResult {
  const fullText = hit.segmentText
  if (typeof fullText === 'string' && fullText.trim()) {
    return { text: fullText, canHighlight: true }
  }
  if (hit.snippet) {
    return { text: hit.snippet, canHighlight: false, reason: '缺少段落上下文，已降级为纯文本' }
  }
  return { text: '', canHighlight: false, reason: '暂无上下文' }
}

function getHitReasonCode(hit: ScanHit) {
  const raw = hit.explain?.evidence?.reasonCode
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return '—'
}

function getHitDimension(hit: ScanHit) {
  const raw = hit.explain?.evidence?.dimension
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return '未分类'
}

function formatLeadPlace(hit: ScanHit) {
  const raw = hit.field || hit.location?.field || 'content'
  const normalized = String(raw || '').toLowerCase()
  if (normalized.includes('title')) return '书名'
  if (normalized.includes('summary') || normalized.includes('intro')) return '内容简介'
  if (normalized.includes('author')) return '作者'
  if (normalized.includes('publisher')) return '出版社'
  if (normalized.includes('catalog') || normalized.includes('toc')) return '目录'
  if (normalized.includes('content') || normalized.includes('body')) return '正文'
  return '正文'
}

const LEAD_PLACE_OPTIONS = ['书名', '内容简介', '作者', '出版社', '目录', '正文'] as const

function getHitTerm(hit: ScanHit) {
  if (hit.termMain) return hit.termMain
  if (hit.term) return hit.term
  const companion = Array.isArray(hit.termCompanions) && hit.termCompanions.length > 0 ? hit.termCompanions[0] : ''
  return companion || '命中项'
}

function fallbackTermFromContext(hit: ScanHit) {
  const context = resolveContextText(hit)
  if (!context.text) return '命中项'
  const trimmed = context.text.trim()
  return trimmed.length > 20 ? `${trimmed.slice(0, 20)}…` : trimmed
}

function buildContextShort(hit: ScanHit) {
  const context = resolveContextText(hit)
  const text = context.text || ''
  if (!text) return ''
  return text.length > 200 ? `${text.slice(0, 200)}…` : text
}

function isListSignal(hit: ScanHit) {
  return hit.type === 'LIST_SIGNAL'
}

function isMatrixLikeHit(hit: ScanHit) {
  const explain = hit.explain || {}
  const origin = typeof explain?.evidence?.origin === 'string' ? String(explain.evidence.origin).toUpperCase() : ''
  return Boolean(explain.ruleName || explain.ruleId) || origin === 'PLATFORM'
}

function isSignalLikeHit(hit: ScanHit) {
  return isMatrixLikeHit(hit)
}

function getAssessmentHitStatus(
  key: string,
  statusMap: Record<string, Exclude<MachineReviewStatusFilter, 'ALL' | 'UNHANDLED'>>
): Exclude<MachineReviewStatusFilter, 'ALL'> {
  return statusMap[key] || 'UNHANDLED'
}

function normalizeKeyPart(value: unknown) {
  if (value == null) return ''
  return String(value)
}

function getLocationMetaValue(location: ScanHit['location'], key: 'chapter' | 'page' | 'paragraph') {
  const record = location as Record<string, unknown> | null | undefined
  const value = record?.[key]
  return typeof value === 'string' ? value : undefined
}

function toAssessmentHitKey(hit: ScanHit) {
  const chapter = hit.chapter ?? getLocationMetaValue(hit.location, 'chapter') ?? ''
  const page = hit.page ?? getLocationMetaValue(hit.location, 'page') ?? ''
  const paragraph = hit.paragraph ?? getLocationMetaValue(hit.location, 'paragraph') ?? ''
  return [
    normalizeKeyPart(getHitDimension(hit)),
    normalizeKeyPart(hit.termMain || hit.term),
    normalizeKeyPart(hit.field || hit.location?.field),
    normalizeKeyPart(hit.span?.start),
    normalizeKeyPart(hit.span?.end),
    normalizeKeyPart(chapter),
    normalizeKeyPart(page),
    normalizeKeyPart(paragraph),
  ].join('::')
}

function toPersistedFindingKey(finding: MachineReviewFinding) {
  return [
    normalizeKeyPart(finding.dimension),
    normalizeKeyPart(finding.term),
    normalizeKeyPart(finding.field),
    normalizeKeyPart(finding.offsetStart),
    normalizeKeyPart(finding.offsetEnd),
    normalizeKeyPart(finding.chapter),
    normalizeKeyPart(finding.page),
    normalizeKeyPart(finding.paragraph),
  ].join('::')
}

function toRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function mapMatchSourceLabel(source: unknown) {
  const key = typeof source === 'string' ? source.toUpperCase() : ''
  if (key === 'PRIMARY') return '直接命中'
  if (key === 'ALIAS') return '别名命中'
  if (key === 'VARIANT') return '变体命中'
  if (key === 'CODE') return '编码命中'
  if (key === 'LIST') return '清单命中'
  if (key === 'MATRIX') return '搭配命中'
  if (key === 'COOCCUR') return '共现命中'
  return '未分类'
}

function mapDecisionLabel(decision: unknown) {
  const key = String(decision || '').toUpperCase()
  if (key === 'PROHIBIT') return '拦截（PROHIBIT）'
  if (key === 'EXEMPT') return '免审放行（EXEMPT）'
  if (key === 'REVIEW') return '进入审读（REVIEW）'
  if (key === 'NONE') return '无命中（NONE）'
  return '未知（UNKNOWN）'
}

function toUpperText(value: unknown) {
  return String(value || '').trim().toUpperCase()
}

function dispatchToast(message: string, variant: 'success' | 'error' | 'info' = 'info') {
  window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant } }))
}

function normalizeFeedbackFromResponse(
  payload: unknown,
  status: 'FALSE_POSITIVE'
): MachineReviewFeedback {
  const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null
  const feedbackRaw = (record?.feedback && typeof record.feedback === 'object' ? record.feedback : record?.item && typeof record.item === 'object' ? (record.item as Record<string, unknown>).feedback : null) as Record<string, unknown> | null
  return {
    id: Number(feedbackRaw?.id || Date.now()),
    reviewer: String(feedbackRaw?.reviewer || 'CURRENT_USER'),
    status: 'FALSE_POSITIVE',
    note: feedbackRaw?.note == null ? null : String(feedbackRaw.note),
    createdAt: String(feedbackRaw?.createdAt || new Date().toISOString()),
  }
}

function isEntityHit(hit: ScanHit) {
  return hit.type === HIT_KIND.PERSON
}

function isThemeHit(hit: ScanHit) {
  return hit.type === HIT_KIND.SUBJECT
}

function isMetadataHit(hit: ScanHit) {
  return isEntityHit(hit) || isThemeHit(hit)
}

function getHitRuleId(hit: ScanHit) {
  const candidate = hit.explain?.ruleId || hit.termMain || hit.term
  const normalized = String(candidate || '').trim()
  return normalized || null
}

function buildMetaQuery(ruleIds: string[], configVersions: string[], ruleType?: string | null) {
  const params = new URLSearchParams()
  ruleIds.forEach((ruleId) => params.append('ruleIds', ruleId))
  configVersions.forEach((version) => params.append('configVersions', version))
  if (ruleType) params.set('ruleType', ruleType)
  const query = params.toString()
  return query ? `/api/sensitive/rules/meta?${query}` : '/api/sensitive/rules/meta'
}

function normalizeAssetUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl, window.location.origin)
    return `${parsed.pathname}${parsed.search}`
  } catch {
    return rawUrl
  }
}

type UploadActionType = 'cover' | 'content'

type UploadPanelProps = {
  taskId: number
  bookId: string
  onUploaded: () => Promise<void> | void
  disabledReason?: string | null
  existingAssetUrls?: string[]
  onAssetCreated?: (asset: BookAsset) => Promise<void> | void
  fixedRole?: BookAssetRole
  hideRoleSelect?: boolean
  allowCoverUpload?: boolean
  fixedType?: BookAssetType
  hideTypeSelect?: boolean
  roleLabelOverride?: string
}

function UploadPanel({
  taskId,
  bookId,
  onUploaded,
  disabledReason,
  existingAssetUrls = [],
  onAssetCreated,
  fixedRole,
  hideRoleSelect = false,
  allowCoverUpload = true,
  fixedType,
  hideTypeSelect = false,
  roleLabelOverride,
}: UploadPanelProps) {
  const [session, setSession] = useState<UploadSessionResp | null>(null)
  const [sessionErr, setSessionErr] = useState<string | null>(null)
  const [role, setRole] = useState<BookAssetRole>('CONTENT')
  const [type, setType] = useState<BookAssetType>('ILLUSTRATION')
  const [uploading, setUploading] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const recentUploadsRef = useRef<Map<string, number>>(new Map())
  const isDisabled = Boolean(disabledReason)

  const ensureSession = useCallback(async () => {
    if (isDisabled) return null
    if (session) return session
    try {
      const created = await apiPost<UploadSessionResp>('/api/upload-sessions', { taskId })
      setSession(created)
      setSessionErr(null)
      return created
    } catch (error) {
      setSessionErr(error instanceof Error ? error.message : '生成上传会话失败')
      return null
    }
  }, [isDisabled, session, taskId])

  const handleUpload = useCallback(async (actionType: UploadActionType) => {
    if (isDisabled) return
    if (actionType === 'cover' && !allowCoverUpload) return
    if (uploading) return
    const file = fileRef.current?.files?.[0]
    if (!file) return
    const fingerprint = `${file.name}:${file.size}:${file.lastModified}`
    const now = Date.now()
    recentUploadsRef.current.forEach((timestamp, key) => {
      if (now - timestamp > 30000) recentUploadsRef.current.delete(key)
    })
    const lastSubmittedAt = recentUploadsRef.current.get(fingerprint)
    if (lastSubmittedAt && now - lastSubmittedAt < 30000) {
      dispatchToast('已提交相同图片，请勿重复上传', 'info')
      return
    }
    recentUploadsRef.current.set(fingerprint, now)

    setUploading(true)
    let succeeded = false
    try {
      const currentSession = await ensureSession()
      if (!currentSession) return
      const form = new FormData()
      form.append('file', file)
      const attachment = await apiUpload<{ url: string }>(`/api/upload-sessions/${currentSession.sessionId}/files-multipart`, form)
      const existingUrlSet = new Set(
        existingAssetUrls
          .filter((url) => typeof url === 'string' && url.trim())
          .map((url) => normalizeAssetUrl(url)),
      )
      if (existingUrlSet.has(normalizeAssetUrl(attachment.url))) {
        dispatchToast('该图片已存在', 'info')
        return
      }
      const effectiveRole = fixedRole ?? role
      const payloadRole: BookAssetRole = actionType === 'cover' ? 'METADATA' : effectiveRole
      const effectiveType = fixedType ?? type
      const payloadType: BookAssetType = actionType === 'cover' ? 'COVER' : effectiveType
      const resp = await apiPost<{ asset: BookAsset }>(`/api/books/${bookId}/assets`, {
        taskId,
        role: payloadRole,
        type: payloadType,
        source: actionType === 'cover' ? 'UPLOAD' : 'UPLOAD',
        url: attachment.url,
      })
      if (resp?.asset && onAssetCreated) {
        await onAssetCreated(resp.asset)
      }
      if (fileRef.current) fileRef.current.value = ''
      await onUploaded()
      succeeded = true
    } finally {
      if (!succeeded) {
        recentUploadsRef.current.delete(fingerprint)
      }
      setUploading(false)
    }
  }, [allowCoverUpload, bookId, ensureSession, existingAssetUrls, fixedRole, fixedType, isDisabled, onUploaded, role, taskId, type, uploading])

  const openQrModal = useCallback(async () => {
    if (isDisabled) return
    const currentSession = await ensureSession()
    if (!currentSession) return
    setQrOpen(true)
  }, [ensureSession, isDisabled])

  return (
    <div className="asset-upload-panel">
      <div className="asset-upload-row">
        <input ref={fileRef} type="file" accept="image/*" disabled={isDisabled} />
        <button className="btn btn-primary" disabled={uploading || isDisabled} title={disabledReason || ''} onClick={() => handleUpload('content')}>
          {uploading ? '上传中…' : '上传图片'}
        </button>
        {allowCoverUpload && (
          <button className="btn btn-secondary" disabled={uploading || isDisabled} title={disabledReason || ''} onClick={() => handleUpload('cover')}>
            上传封面
          </button>
        )}
        <button className="btn btn-ghost" disabled={uploading || isDisabled} title={disabledReason || ''} onClick={openQrModal}>
          扫码上传
        </button>
      </div>
      <div className="asset-upload-row">
        {!hideRoleSelect && (
          <label className="asset-upload-field">
            <span>用途</span>
            <select value={role} disabled={isDisabled} onChange={(e) => setRole(e.target.value as BookAssetRole)}>
              <option value="CONTENT">内容证据</option>
              <option value="EVIDENCE">现场证据</option>
            </select>
          </label>
        )}
        {!hideTypeSelect && (
          <label className="asset-upload-field">
            <span>类型</span>
            <select value={type} disabled={isDisabled} onChange={(e) => setType(e.target.value as BookAssetType)}>
              {CONTENT_TYPES.map((option) => (
                <option key={option} value={option}>
                  {TYPE_LABEL[option]}
                </option>
              ))}
            </select>
          </label>
        )}
        {session && (
          <div className="asset-upload-session small">会话有效期至：{new Date(session.expireAt).toLocaleString()}</div>
        )}
      </div>
      {isDisabled && disabledReason && <div className="small" style={{ color: '#b45309' }}>{disabledReason}</div>}
      {sessionErr && <div className="asset-upload-error small">{sessionErr}</div>}
      {qrOpen && session && (
        (() => {
          const effectiveRole = fixedRole ?? role
          const effectiveType = fixedType ?? type
          const titleLabel = roleLabelOverride || ROLE_LABEL[effectiveRole]
          return (
        <QrUploadModal
          session={session}
          taskId={taskId}
          bookId={bookId}
          role={effectiveRole}
          type={effectiveType}
          roleLabel={titleLabel}
          existingAssetUrls={existingAssetUrls}
          onAssetCreated={onAssetCreated}
          onClose={() => setQrOpen(false)}
          onUploaded={onUploaded}
        />
          )
        })()
      )}
    </div>
  )
}

type QrUploadModalProps = {
  session: UploadSessionResp
  taskId: number
  bookId: string
  role: BookAssetRole
  type: BookAssetType
  roleLabel?: string
  existingAssetUrls?: string[]
  onAssetCreated?: (asset: BookAsset) => Promise<void> | void
  onClose: () => void
  onUploaded: () => Promise<void> | void
}

function QrUploadModal({
  session,
  taskId,
  bookId,
  role,
  type,
  roleLabel,
  existingAssetUrls = [],
  onAssetCreated,
  onClose,
  onUploaded,
}: QrUploadModalProps) {
  const [files, setFiles] = useState<{ id: number; url: string }[]>([])
  const processedIdsRef = useRef<Set<number>>(new Set())
  const existingUrlsRef = useRef<Set<string>>(new Set(existingAssetUrls))

  useEffect(() => {
    existingUrlsRef.current = new Set(existingAssetUrls)
  }, [existingAssetUrls])

  const loadFiles = useCallback(async () => {
    const list = await apiGet<{ id: number; url: string }[]>(`/api/upload-sessions/${session.sessionId}/files`)
    const deduped: { id: number; url: string }[] = []
    const idSet = new Set<number>()
    const urlSet = new Set<string>()
    list.forEach((item) => {
      if (idSet.has(item.id) || urlSet.has(item.url)) return
      idSet.add(item.id)
      urlSet.add(item.url)
      deduped.push(item)
    })
    setFiles(deduped)
    return deduped
  }, [session.sessionId])

  useEffect(() => {
    let cancelled = false
    const tick = async () => {
      if (cancelled) return
      const list = await loadFiles()
      for (let index = 0; index < list.length; index += 1) {
        const file = list[index]
        if (processedIdsRef.current.has(file.id)) continue
        if (existingUrlsRef.current.has(file.url)) continue
        processedIdsRef.current.add(file.id)
        const resp = await apiPost<{ asset: BookAsset }>(`/api/books/${bookId}/assets`, {
          taskId,
          role,
          type,
          source: 'QR_UPLOAD',
          url: file.url,
        })
        if (resp?.asset && onAssetCreated) {
          await onAssetCreated(resp.asset)
        }
        existingUrlsRef.current.add(file.url)
        await onUploaded()
      }
    }

    tick()
    const timer = window.setInterval(tick, 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [bookId, loadFiles, onAssetCreated, onUploaded, role, taskId, type])

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title">扫码上传（{roleLabel || ROLE_LABEL[role]}）</div>
          <button className="btn btn-ghost" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="modal-body">
          <div className="qr-panel">
            <QRCode value={session.mobileUrl} size={180} />
            <div className="small qr-url">{session.mobileUrl}</div>
          </div>
          <div className="qr-files">
            <div className="small">已收到 {files.length} 张图片，系统会自动入库。</div>
            <div className="qr-file-list">
              {files.map((file) => (
                <SecureImage key={file.id} src={resolveAssetUrl(file.url)} alt="扫码上传" className="qr-file-thumb" mode="thumb" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

type RecognitionBadgeProps = {
  asset: BookAsset
}

function RecognitionBadge({ asset }: RecognitionBadgeProps) {
  const latest = asset.recognition?.latestJob
  if (!latest) return <span className="badge badge-muted">识别未运行</span>
  const status = latest.status
  const cls = status === 'SUCCEEDED' ? 'badge-success' : status === 'FAILED' ? 'badge-danger' : 'badge-warn'
  return <span className={`badge ${cls}`}>{latest.provider}: {status}</span>
}

type AssetCardProps = {
  asset: BookAsset
  isMock?: boolean
  onOpen: (asset: BookAsset, isMock?: boolean) => void
}

function AssetCard({ asset, isMock, onOpen }: AssetCardProps) {
  const annotationCount = asset.annotations?.length ?? 0
  const assetTitle = '图片证据'
  return (
    <button className={`asset-card ${isMock ? 'is-mock' : ''}`} onClick={() => onOpen(asset, isMock)}>
      <div className="asset-card-thumb">
        <SecureImage src={resolveAssetUrl(asset.url)} alt={assetTitle} className="asset-card-thumb-image" mode="thumb" />
      </div>
      <div className="asset-card-meta">
        <div className="asset-card-title">
          <span>{assetTitle}</span>
          {isMock && <span className="badge badge-muted">Mock Data</span>}
        </div>
        <div className="asset-card-sub">
          <RecognitionBadge asset={asset} />
          <span className="small">标注 {annotationCount}</span>
        </div>
      </div>
    </button>
  )
}

type AssetsPanelProps = {
  assets: BookAsset[]
  mockAssets: BookAsset[]
  onOpen: (asset: BookAsset, isMock?: boolean) => void
}

function AssetsPanel({ assets, mockAssets, onOpen }: AssetsPanelProps) {
  const grouped = useMemo(() => {
    const map: Record<BookAssetRole, BookAsset[]> = {
      METADATA: [],
      CONTENT: [],
      EVIDENCE: [],
    }
    assets.forEach((asset) => {
      map[asset.role].push(asset)
    })
    return map
  }, [assets])
  const combinedAssets = useMemo(() => [...grouped.CONTENT, ...grouped.EVIDENCE], [grouped])

  return (
    <div className="assets-panel">
      <div className="assets-panel-section">
        <div className="assets-panel-title">图片证据</div>
        <div className="assets-panel-grid">
          {combinedAssets.map((asset) => (
            <AssetCard key={asset.id} asset={asset} onOpen={onOpen} />
          ))}
          {combinedAssets.length === 0 && mockAssets.map((asset) => (
            <AssetCard key={asset.id} asset={asset} isMock onOpen={onOpen} />
          ))}
          {combinedAssets.length === 0 && mockAssets.length === 0 && assets.length === 0 && (
            <div className="small">暂无图片证据</div>
          )}
        </div>
      </div>
    </div>
  )
}

type AnnotationCanvasProps = {
  asset: BookAsset
  annotations: AnnotationPayload[]
  onCreate: (bbox: NormalizedBbox, label?: string, note?: string) => Promise<void>
  disabledReason?: string | null
}

function clamp01(value: number) {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

type DraftBox = {
  startX: number
  startY: number
  endX: number
  endY: number
}

function draftToNormalized(draft: DraftBox): NormalizedBbox {
  const x1 = clamp01(Math.min(draft.startX, draft.endX))
  const y1 = clamp01(Math.min(draft.startY, draft.endY))
  const x2 = clamp01(Math.max(draft.startX, draft.endX))
  const y2 = clamp01(Math.max(draft.startY, draft.endY))
  return {
    x: x1,
    y: y1,
    w: clamp01(x2 - x1),
    h: clamp01(y2 - y1),
  }
}

function AnnotationCanvas({ asset, annotations, onCreate, disabledReason }: AnnotationCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [draft, setDraft] = useState<DraftBox | null>(null)
  const [pending, setPending] = useState<NormalizedBbox | null>(null)
  const [label, setLabel] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const isDisabled = Boolean(disabledReason)

  const toNormalizedPoint = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return null
    const x = clamp01((clientX - rect.left) / rect.width)
    const y = clamp01((clientY - rect.top) / rect.height)
    return { x, y }
  }, [])

  const handleMouseDown = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (isDisabled) return
    if (pending) return
    const point = toNormalizedPoint(event.clientX, event.clientY)
    if (!point) return
    setDraft({ startX: point.x, startY: point.y, endX: point.x, endY: point.y })
  }, [isDisabled, pending, toNormalizedPoint])

  const handleMouseMove = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (isDisabled) return
    if (!draft) return
    const point = toNormalizedPoint(event.clientX, event.clientY)
    if (!point) return
    setDraft((prev) => (prev ? { ...prev, endX: point.x, endY: point.y } : prev))
  }, [draft, isDisabled, toNormalizedPoint])

  const handleMouseUp = useCallback(() => {
    if (isDisabled) return
    if (!draft) return
    const normalized = draftToNormalized(draft)
    setDraft(null)
    if (normalized.w < 0.01 || normalized.h < 0.01) return
    setPending(normalized)
    setLabel('')
    setNote('')
  }, [draft, isDisabled])

  const handleSavePending = useCallback(async () => {
    if (isDisabled) return
    if (!pending) return
    setSaving(true)
    try {
      await onCreate(pending, label.trim() || undefined, note.trim() || undefined)
      setPending(null)
    } finally {
      setSaving(false)
    }
  }, [isDisabled, label, note, onCreate, pending])

  return (
    <div className="annotation-canvas">
      <div
        className="annotation-stage"
        ref={containerRef}
        title={disabledReason || ''}
        style={isDisabled ? { cursor: 'not-allowed', opacity: 0.9 } : undefined}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <SecureImage className="annotation-image" src={resolveAssetUrl(asset.url)} alt="图片证据" mode="viewer" />
        {annotations.map((annotation) => (
          <div
            key={annotation.id}
            className="annotation-box"
            style={{
              left: `${annotation.bbox.x * 100}%`,
              top: `${annotation.bbox.y * 100}%`,
              width: `${annotation.bbox.w * 100}%`,
              height: `${annotation.bbox.h * 100}%`,
            }}
            title={annotation.label || '标注'}
          />
        ))}
        {draft && (
          <div
            className="annotation-box is-draft"
            style={{
              left: `${Math.min(draft.startX, draft.endX) * 100}%`,
              top: `${Math.min(draft.startY, draft.endY) * 100}%`,
              width: `${Math.abs(draft.endX - draft.startX) * 100}%`,
              height: `${Math.abs(draft.endY - draft.startY) * 100}%`,
            }}
          />
        )}
      </div>
      {pending && (
        <div className="annotation-editor">
          <div className="annotation-editor-title">新标注</div>
          <label>
            标签
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="例如：敏感图像" />
          </label>
          <label>
            备注
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="可选" rows={3} />
          </label>
          <div className="annotation-editor-actions">
            <button className="btn btn-primary" disabled={saving} onClick={handleSavePending}>
              {saving ? '保存中…' : '保存标注'}
            </button>
            <button className="btn btn-ghost" disabled={saving} onClick={() => setPending(null)}>
              取消
            </button>
          </div>
        </div>
      )}
      {isDisabled && disabledReason && <div className="small" style={{ color: '#b45309' }}>{disabledReason}</div>}
    </div>
  )
}

type AssetViewerProps = {
  state: ViewerState
  onClose: () => void
  onChanged: () => Promise<void> | void
  disabledReason?: string | null
}

function AssetViewerModal({ state, onClose, onChanged, disabledReason }: AssetViewerProps) {
  const { asset, isMock } = state
  const taskIdForOps = asset.taskId ?? null
  const taskIdQuery = taskIdForOps != null ? `?taskId=${taskIdForOps}` : ''
  const annotations = useMemo(
    () => (asset.annotations ?? []).map(parseAnnotation).filter(Boolean) as AnnotationPayload[],
    [asset.annotations],
  )
  const effectiveDisabledReason = disabledReason && !isMock ? disabledReason : null
  const isDisabled = Boolean(effectiveDisabledReason)

  const createAnnotation = useCallback(async (bbox: NormalizedBbox, label?: string, note?: string) => {
    if (isMock || isDisabled) return
    await apiPost(`/api/assets/${asset.id}/annotations${taskIdQuery}`, {
      kind: 'BOX',
      bbox,
      label,
      note,
    })
    await onChanged()
  }, [asset.id, isDisabled, isMock, onChanged, taskIdQuery])

  const handleDelete = useCallback(async (annotation: AnnotationPayload) => {
    if (isMock || isDisabled) return
    await apiDelete(`/api/assets/${asset.id}/annotations/${annotation.id}`)
    await onChanged()
  }, [asset.id, isDisabled, isMock, onChanged])

  const handleEdit = useCallback(async (annotation: AnnotationPayload) => {
    if (isMock || isDisabled) return
    const nextLabel = window.prompt('标签', annotation.label ?? '')
    if (nextLabel == null) return
    const nextNote = window.prompt('备注', annotation.note ?? '')
    if (nextNote == null) return
    await apiPatch(`/api/assets/${asset.id}/annotations/${annotation.id}`, {
      label: nextLabel,
      note: nextNote,
    })
    await onChanged()
  }, [asset.id, isDisabled, isMock, onChanged])

  const handleUpgrade = useCallback(async (annotation: AnnotationPayload) => {
    if (isMock || isDisabled) return
    await apiPost(`/api/assets/${asset.id}/annotations/${annotation.id}/to-risk-fact${taskIdQuery}`, {
      level: 'MEDIUM',
    })
    await onChanged()
  }, [asset.id, isDisabled, isMock, onChanged, taskIdQuery])

  const runRecognition = useCallback(async (provider: 'OCR' | 'VISION') => {
    if (isMock || isDisabled) return
    await apiPost(`/api/assets/${asset.id}/recognition-jobs${taskIdQuery}`, { provider })
    await onChanged()
  }, [asset.id, isDisabled, isMock, onChanged, taskIdQuery])

  const handleDeleteAsset = useCallback(async () => {
    if (isMock || isDisabled) return
    const confirmed = window.confirm('确认删除当前图片吗？删除后不可恢复。')
    if (!confirmed) return
    await apiDelete(`/api/assets/${asset.id}${taskIdQuery}`)
    await onChanged()
    onClose()
  }, [asset.id, isDisabled, isMock, onChanged, onClose, taskIdQuery])

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card modal-card-large">
        <div className="modal-header">
          <div className="modal-title">图片证据</div>
          <div className="modal-actions">
            <button className="btn btn-secondary" disabled={Boolean(isMock) || isDisabled} title={effectiveDisabledReason || ''} onClick={() => runRecognition('OCR')}>
              运行 OCR
            </button>
            <button className="btn btn-secondary" disabled={Boolean(isMock) || isDisabled} title={effectiveDisabledReason || ''} onClick={() => runRecognition('VISION')}>
              运行识别
            </button>
            <button className="btn btn-secondary" disabled={Boolean(isMock) || isDisabled} title={effectiveDisabledReason || ''} onClick={handleDeleteAsset}>
              删除图片
            </button>
            <button className="btn btn-ghost" onClick={onClose}>关闭</button>
          </div>
        </div>
        <div className="modal-body modal-body-split">
          <AnnotationCanvas asset={asset} annotations={annotations} onCreate={createAnnotation} disabledReason={effectiveDisabledReason} />
          <div className="asset-annotation-list">
            <div className="asset-annotation-list-title">标注列表</div>
            {effectiveDisabledReason && (
              <div className="alert alert-info" style={{ marginBottom: 8 }}>
                名单自动裁决时为只读模式。
              </div>
            )}
            {annotations.length === 0 && <div className="small">暂无标注，可在左侧拖拽画框。</div>}
            {annotations.map((annotation) => (
              <div key={annotation.id} className="asset-annotation-item">
                <div className="asset-annotation-item-title">{annotation.label || '未命名标注'}</div>
                {annotation.note && <div className="small">{annotation.note}</div>}
                <div className="asset-annotation-actions">
                  <button className="btn btn-ghost" disabled={Boolean(isMock) || isDisabled} title={effectiveDisabledReason || ''} onClick={() => handleEdit(annotation)}>
                    编辑
                  </button>
                  <button className="btn btn-ghost" disabled={Boolean(isMock) || isDisabled} title={effectiveDisabledReason || ''} onClick={() => handleDelete(annotation)}>
                    删除
                  </button>
                  <button className="btn btn-primary" disabled={Boolean(isMock) || isDisabled} title={effectiveDisabledReason || ''} onClick={() => handleUpgrade(annotation)}>
                    升级为风险点
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

type DecisionDockProps = {
  taskId: number
  task: TaskItem | null
  onTaskChanged: () => Promise<void>
  evidenceFacts: RiskFact[]
}

function parseScopeCustomerIds(text: string) {
  return text
    .split(/[,\n\s]+/)
    .map((v) => Number(v.trim()))
    .filter((v) => Number.isFinite(v))
}

function parseActionDetails(actionDetails?: Record<string, unknown> | null) {
  const redact = Array.isArray(actionDetails?.redact) ? (actionDetails?.redact as RedactRow[]) : []
  const tear = Array.isArray(actionDetails?.tear) ? (actionDetails?.tear as number[]) : []
  const stamp = Boolean(actionDetails?.stamp)
  return {
    useRedact: redact.length > 0,
    useTear: tear.length > 0,
    useStamp: stamp,
    redactRows: redact,
    tearPagesText: tear.length > 0 ? tear.join(',') : '',
  }
}

function buildActionDetails(form: DecisionFormState) {
  const actionDetails: Record<string, unknown> = {}
  if (form.useRedact && form.redactRows.length > 0) {
    actionDetails.redact = form.redactRows
  }
  if (form.useTear) {
    const tearPages = parsePages(form.tearPagesText)
    if (tearPages.length > 0) {
      actionDetails.tear = tearPages
    }
  }
  if (form.useStamp) {
    actionDetails.stamp = true
  }
  return Object.keys(actionDetails).length > 0 ? actionDetails : null
}



type LeadCardProps = {
  item: LeadCardItem
  pending: boolean
  disabledReason?: string | null
  showNoteEditor: boolean
  noteValue: string
  onNoteChange: (value: string) => void
  onStartFalsePositive: () => void
  onCancelFalsePositive: () => void
  onSubmitFalsePositive: () => void
  onConvert: () => void
  onOpenExplain?: (hit: ScanHit) => void
  canOpenExplain?: (hit: ScanHit) => boolean
}

function LeadCard({
  item,
  pending,
  disabledReason,
  showNoteEditor,
  noteValue,
  onNoteChange,
  onStartFalsePositive,
  onCancelFalsePositive,
  onSubmitFalsePositive,
  onConvert,
  onOpenExplain,
  canOpenExplain,
}: LeadCardProps) {
  const [expanded, setExpanded] = useState(false)
  const groupedLocations = useMemo(() => {
    const map = new Map<string, LeadLocation[]>()
    item.locations.forEach((location) => {
      const list = map.get(location.place) || []
      list.push(location)
      map.set(location.place, list)
    })
    return Array.from(map.entries())
  }, [item.locations])

  const showActions = item.status === 'UNHANDLED'
  const actionDisabled = pending || Boolean(disabledReason)
  const convertedText = item.convertedAt ? `已于 ${formatTokyoDateTime(item.convertedAt)} 确认为证据` : '已确认为证据'
  const statusLabel = item.status === 'CONVERTED'
    ? convertedText
    : item.status === 'FALSE_POSITIVE'
      ? `已误报${item.feedbackAt ? ` · ${formatTokyoDateTime(item.feedbackAt)}` : ''}`
      : item.status === 'DEPRECATED'
        ? '已失效'
        : ''

  const riskBadgeClass = item.riskLevel ? `badge level-${item.riskLevel.toLowerCase()}` : 'badge'
  const displayGroups = expanded
    ? groupedLocations
    : groupedLocations.map(([place, locations]) => [place, locations.slice(0, 1)] as [string, LeadLocation[]])
  const hasMore = groupedLocations.some(([, locations]) => locations.length > 1)

  return (
    <div className={`lead-card status-${item.status.toLowerCase()}`}>
      <div className="lead-card-header">
        <div className="lead-card-title">
          <span className="lead-term">{item.term}</span>
          <span className="small muted">命中 {item.hitCount} 次</span>
        </div>
        <span className={riskBadgeClass}>{formatRiskLevel(item.riskLevel)}</span>
      </div>
      <div className="lead-card-meta">
        <span className="pill muted">{item.dimension}</span>
        {item.reasonCode && item.reasonCode !== '—' && <span className="pill muted">{item.reasonCode}</span>}
        {item.ruleId && (
          <Link className="small" to={`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`} style={{ marginLeft: 6 }}>
            规则：{item.ruleId}
          </Link>
        )}
      </div>
      <div className="lead-card-body">
        {displayGroups.length === 0 && <div className="small muted">暂无上下文</div>}
        {displayGroups.map(([place, locations]) => (
          <div key={place} className="lead-card-location">
            <div className="lead-card-location-title">{place}</div>
            {locations.map((location, index) => (
              <div key={`${place}-${index}`} className="lead-card-context">
                {location.canHighlight && location.highlights.length > 0 ? (
                  <HighlightedText text={location.text} highlights={location.highlights} />
                ) : (
                  <span>{location.text}</span>
                )}
                {!location.canHighlight && location.reason && (
                  <div className="small muted">{location.reason}</div>
                )}
              </div>
            ))}
          </div>
        ))}
        {hasMore && (
          <button className="btn btn-ghost" type="button" onClick={() => setExpanded((prev) => !prev)}>
            {expanded ? '收起上下文' : '展开更多上下文'}
          </button>
        )}
      </div>

      {item.hits.length > 0 && (
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          {item.hits.map((hit, index) => {
            const enabled = canOpenExplain ? canOpenExplain(hit) : false
            return (
              <button
                key={`${item.key}-explain-${index}`}
                className="btn btn-ghost"
                type="button"
                disabled={!enabled}
                title={enabled ? '查看该命中的解释' : '该命中暂无可读取的落库详情'}
                onClick={() => onOpenExplain?.(hit)}
              >
                查看解释 #{index + 1}
              </button>
            )
          })}
        </div>
      )}

      {statusLabel && <div className="lead-card-status small">{statusLabel}</div>}
      {item.status === 'FALSE_POSITIVE' && item.falsePositiveNote && (
        <div className="lead-card-status small">备注：{item.falsePositiveNote}</div>
      )}

      {showActions && (
        <div className="lead-card-actions">
          {!showNoteEditor && (
            <button className="btn btn-secondary" type="button" disabled={actionDisabled} onClick={onStartFalsePositive}>
              误报
            </button>
          )}
          <button className="btn btn-primary" type="button" disabled={actionDisabled} title={disabledReason || ''} onClick={onConvert}>
            转为证据
          </button>
        </div>
      )}

      {showNoteEditor && (
        <div className="lead-card-note">
          <textarea
            className="textarea"
            rows={2}
            value={noteValue}
            placeholder="误报备注（可选）"
            onChange={(event) => onNoteChange(event.target.value)}
          />
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
            <button className="btn btn-ghost" type="button" onClick={onCancelFalsePositive}>
              取消
            </button>
            <button className="btn btn-secondary" type="button" disabled={actionDisabled} onClick={onSubmitFalsePositive}>
              提交误报
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

type RedactEditorProps = {
  rows: RedactRow[]
  onChange: (rows: RedactRow[]) => void
  disabled?: boolean
}

function RedactEditor({ rows, onChange, disabled = false }: RedactEditorProps) {
  return (
    <div>
      <div className="row small" style={{ fontWeight: 700 }}>
        <div style={{ width: 70 }}>页码</div>
        <div style={{ flex: 1 }}>涂改内容</div>
        <div style={{ width: 80 }} />
      </div>
      {rows.map((r, idx) => (
        <div key={idx} className="row" style={{ marginTop: 6 }}>
          <input
            className="input"
            style={{ width: 70 }}
            value={String(r.page)}
            disabled={disabled}
            onChange={(e) => {
              const n = Number(e.target.value)
              const next = [...rows]
              next[idx] = { ...next[idx], page: Number.isFinite(n) ? n : 0 }
              onChange(next)
            }}
          />
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder="涂改内容"
            value={r.text}
            disabled={disabled}
            onChange={(e) => {
              const next = [...rows]
              next[idx] = { ...next[idx], text: e.target.value }
              onChange(next)
            }}
          />
          <button className="btn btn-ghost" disabled={disabled} onClick={() => onChange(rows.filter((_, i) => i !== idx))}>
            删除
          </button>
        </div>
      ))}
      <button
        className="btn btn-secondary"
        style={{ marginTop: 8 }}
        disabled={disabled}
        onClick={() => onChange([...rows, { page: 0, text: '' }])}
      >
        + 添加一行
      </button>
    </div>
  )
}

function decisionHint(decision: ReviewDecision | null) {
  if (!decision) return { badge: '⚪ 未裁决', locked: false, editable: true, message: '请选择裁决并暂存/提交' }
  if (decision.status === 'DRAFT') return { badge: '🟡 暂存', locked: false, editable: true, message: '当前为暂存裁决' }
  if (decision.consumedAt) {
    return { badge: '🔒 已生效', locked: true, editable: false, message: '已生效（裁决已被使用，需重新发起审读）' }
  }
  return { badge: '🟢 已提交', locked: false, editable: true, message: '已提交（尚未生效，可修改）' }
}

function DecisionDock({ taskId, task, onTaskChanged, evidenceFacts }: DecisionDockProps) {
  const [decision, setDecision] = useState<ReviewDecision | null>(null)
  const [history, setHistory] = useState<ReviewDecisionHistoryItem[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [form, setForm] = useState<DecisionFormState>(DEFAULT_DECISION_FORM)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const evidenceCount = evidenceFacts.length

  const sortedEvidenceFacts = useMemo(
    () =>
      [...evidenceFacts].sort((a, b) => {
        const levelRank = (value?: RiskFactLevel | null) => (value === 'HIGH' ? 3 : value === 'MEDIUM' ? 2 : value === 'LOW' ? 1 : 0)
        const levelDiff = levelRank(b.level || null) - levelRank(a.level || null)
        if (levelDiff !== 0) return levelDiff
        const timeA = new Date(a.createdAt).getTime()
        const timeB = new Date(b.createdAt).getTime()
        return timeB - timeA
      }),
    [evidenceFacts],
  )

  const applyDecisionToForm = useCallback((next: ReviewDecision | null) => {
    if (!next) {
      setForm(DEFAULT_DECISION_FORM)
      return
    }
    const parsedAction = parseActionDetails(next.actionDetails)
    setForm({
      decisionType: next.decisionType,
      scopeType: next.scopeType,
      scopeCustomerIdsText: next.scopeCustomerIds.join(','),
      ...parsedAction,
      remark: next.remark || '',
    })
  }, [])

  const loadHistory = useCallback(async () => {
    if (!Number.isFinite(taskId)) return
    try {
      const resp = await apiGet<DecisionHistoryResponse>(`/api/review-tasks/${taskId}/decision/history`)
      setHistory(resp.items || [])
    } catch (_err) {
      setHistory([])
    }
  }, [taskId])

  const loadDecision = useCallback(async () => {
    if (!Number.isFinite(taskId)) return
    setLoading(true)
    try {
      const resp = await apiGet<DecisionResponse>(`/api/review-tasks/${taskId}/decision`)
      setDecision(resp.decision)
      applyDecisionToForm(resp.decision)
      setError(null)
      await loadHistory()
    } catch (err) {
      setError(err instanceof Error ? err.message : '裁决加载失败')
    } finally {
      setLoading(false)
    }
  }, [applyDecisionToForm, loadHistory, taskId])

  useEffect(() => {
    loadDecision()
  }, [loadDecision])

  useEffect(() => {
    setSuccess(null)
    setFormError(null)
  }, [
    form.decisionType,
    form.scopeType,
    form.scopeCustomerIdsText,
    form.useRedact,
    form.useTear,
    form.useStamp,
    form.redactRows,
    form.tearPagesText,
    form.remark,
  ])

  const hint = decisionHint(decision)
  const isDraft = decision?.status === 'DRAFT'
  const isSubmitted = decision?.status === 'SUBMITTED'
  const isLocked = Boolean(decision?.consumedAt)
  const editable = hint.editable && !isLocked

  const formatDecisionType = useCallback((value: ReviewDecision['decisionType'] | undefined) => {
    switch (value) {
      case 'PASS_ONCE':
        return '单次通过'
      case 'PASS_FOREVER':
        return '永久通过'
      case 'PASS_WITH_ACTION':
        return '处置后通过'
      case 'REJECT':
        return '不通过'
      default:
        return value || '-'
    }
  }, [])

  const formatScopeType = useCallback((value: ReviewDecision['scopeType'] | undefined) => {
    if (value === 'GLOBAL') return '全局'
    if (value === 'CUSTOMER') return '客户'
    return value || '-'
  }, [])

  const formatDateTime = useCallback((value?: string | null) => {
    if (!value) return '-'
    return String(value).slice(0, 19).replace('T', ' ')
  }, [])

  const summaryStart = '—— 证据摘要（自动生成）——'
  const summaryEnd = '—— 结束 ——'

  const buildEvidenceSummary = useCallback(() => {
    if (sortedEvidenceFacts.length === 0) return ''
    const top = sortedEvidenceFacts.slice(0, 5)
    const lines = top.map((fact, index) => {
      const elementType = formatEvidenceElementType(getEvidenceElementType(fact))
      const level = formatRiskLevel(fact.level || null)
      const dimension = getEvidenceCategory(fact)
      const note = getEvidenceNote(fact)
      const snapshot = getLeadSnapshot(fact)
      const contextShort = snapshot && typeof snapshot.contextShort === 'string' ? snapshot.contextShort : ''
      return `${index + 1}. ${fact.termMain || '未命名'}｜${elementType}｜${level}｜${dimension}${note ? `｜备注:${note}` : ''}${contextShort ? `｜上下文:${contextShort}` : ''}`
    })
    return `${summaryStart}\n证据池摘要（Top${top.length}）\n${lines.join('\n')}\n${summaryEnd}`
  }, [sortedEvidenceFacts])

  const handleGenerateSummary = useCallback(() => {
    if (form.remark.includes(summaryStart)) {
      setFormError(null)
      setSuccess('已生成摘要')
      return
    }
    const summary = buildEvidenceSummary()
    if (!summary) {
      setFormError('暂无证据可生成摘要')
      return
    }
    setForm((prev) => ({
      ...prev,
      remark: prev.remark ? `${prev.remark}\n\n${summary}` : summary,
    }))
    setSuccess('已生成裁决摘要')
    setFormError(null)
  }, [buildEvidenceSummary, form.remark, summaryStart])

  const buildPayload = useCallback(() => {
    const scopeCustomerIds = form.scopeType === 'CUSTOMER' ? parseScopeCustomerIds(form.scopeCustomerIdsText) : []
    const actionDetails = buildActionDetails(form)

    if (form.decisionType === 'PASS_WITH_ACTION' && !actionDetails) {
      return { error: '处置后通过需要选择处置方式' }
    }
    if (form.scopeType === 'CUSTOMER' && scopeCustomerIds.length === 0) {
      return { error: 'CUSTOMER 作用域需要填写客户 ID' }
    }

    return {
      payload: {
        decisionType: form.decisionType,
        scopeType: form.scopeType,
        scopeCustomerIds,
        actionDetails,
        remark: form.remark.trim() || null,
      },
    }
  }, [form])

  const handleDraft = useCallback(async () => {
    const built = buildPayload()
    if ('error' in built) {
      setFormError(built.error ?? '裁决暂存失败')
      return
    }
    setSaving(true)
    try {
      const resp = await apiPost<{ decision: ReviewDecision }>(`/api/review-tasks/${taskId}/decision/draft`, built.payload)
      setDecision(resp.decision)
      applyDecisionToForm(resp.decision)
      setFormError(null)
      setSuccess('裁决已暂存')
    } catch (err) {
      setSuccess(null)
      setFormError(err instanceof Error ? err.message : '裁决暂存失败')
    } finally {
      setSaving(false)
    }
  }, [applyDecisionToForm, buildPayload, taskId])

  const handleSubmit = useCallback(async () => {
    const built = buildPayload()
    if ('error' in built) {
      setFormError(built.error ?? '裁决提交失败')
      return
    }
    setSaving(true)
    try {
      const resp = await apiPost<{ decision: ReviewDecision }>(`/api/review-tasks/${taskId}/decision/submit`, built.payload)
      setDecision(resp.decision)
      applyDecisionToForm(resp.decision)
      setFormError(null)
      setSuccess('裁决已提交')
      await onTaskChanged()
      await loadDecision()
    } catch (err) {
      setSuccess(null)
      setFormError(err instanceof Error ? err.message : '裁决提交失败')
    } finally {
      setSaving(false)
    }
  }, [applyDecisionToForm, buildPayload, loadDecision, onTaskChanged, taskId])

  const handleRevise = useCallback(async () => {
    const built = buildPayload()
    if ('error' in built) {
      setFormError(built.error ?? '裁决更新失败')
      return
    }
    setSaving(true)
    try {
      const resp = await apiPut<{ decision: ReviewDecision }>(`/api/review-tasks/${taskId}/decision/submitted`, built.payload)
      setDecision(resp.decision)
      applyDecisionToForm(resp.decision)
      setFormError(null)
      setSuccess('修订已保存')
      await onTaskChanged()
      await loadDecision()
    } catch (err) {
      setSuccess(null)
      setFormError(err instanceof Error ? err.message : '修订保存失败')
    } finally {
      setSaving(false)
    }
  }, [applyDecisionToForm, buildPayload, loadDecision, onTaskChanged, taskId])

  return (
    <section className="review-section decision-dock">
      <div className="section-title">审读裁决 Dock</div>
      <div className="small muted" style={{ marginBottom: 4 }}>
        证据池 {evidenceCount} 条（提交裁决时将自动关联证据池作为依据，无需手动选择）
      </div>
      <div className="small" style={{ marginBottom: 8 }}>{hint.badge} · {hint.message}</div>
      {task?.status === 'AUTO_APPROVED' && (
        <div className="alert alert-info" style={{ marginBottom: 8 }}>
          <div style={{ fontWeight: 600 }}>本次审读因历史裁决免审</div>
          <div className="small" style={{ marginTop: 4 }}>
            裁决：{formatDecisionType(task.autoApprovedDecision?.decisionType)} · 作用域：{formatScopeType(task.autoApprovedDecision?.scopeType)}
          </div>
          <div className="small">
            提交时间：{formatDateTime(task.autoApprovedDecision?.decidedAt)} · 提交人：{task.autoApprovedDecision?.decidedBy ?? '-'}
          </div>
        </div>
      )}
      {task?.autoApproved && task?.status !== 'AUTO_APPROVED' && (
        <div className="alert alert-info" style={{ marginBottom: 8 }}>因历史裁决命中 PASS_FOREVER，任务已自动免审。</div>
      )}
      {(loading || saving) && <div className="small">处理中…</div>}
      {error && <div className="small page-error">{error}</div>}
      {formError && <div className="small page-error">{formError}</div>}
      {success && <div className="small" style={{ color: '#0a7a0a' }}>{success}</div>}

      <div className="decision-form-grid">
        <label className="decision-field">
          <span className="meta-label">裁决类型</span>
          <select
            className="select"
            value={form.decisionType}
            disabled={!editable}
            onChange={(e) => setForm((prev) => ({ ...prev, decisionType: e.target.value as DecisionFormState['decisionType'] }))}
          >
            {DECISION_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>

        <label className="decision-field">
          <span className="meta-label">作用域</span>
          <select
            className="select"
            value={form.scopeType}
            disabled={!editable}
            onChange={(e) => setForm((prev) => ({ ...prev, scopeType: e.target.value as DecisionFormState['scopeType'] }))}
          >
            {SCOPE_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>
      </div>

      {form.scopeType === 'CUSTOMER' && (
        <label className="decision-field" style={{ marginTop: 8 }}>
          <span className="meta-label">客户 ID（逗号分隔）</span>
          <input
            className="input"
            value={form.scopeCustomerIdsText}
            disabled={!editable}
            placeholder="例如：101,102"
            onChange={(e) => setForm((prev) => ({ ...prev, scopeCustomerIdsText: e.target.value }))}
          />
        </label>
      )}

      {form.decisionType === 'PASS_WITH_ACTION' && (
        <div className="decision-field" style={{ marginTop: 8 }}>
          <div className="section-title" style={{ marginBottom: 4 }}>处置方式</div>
          <div className="small">当裁决类型选择“处置后通过”时可勾选</div>
          <label className="row" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={form.useRedact}
              disabled={!editable}
              onChange={(e) => setForm((prev) => ({ ...prev, useRedact: e.target.checked }))}
            />
            <span>涂改</span>
          </label>
          {form.useRedact && (
            <div style={{ marginTop: 8 }}>
              <RedactEditor
                rows={form.redactRows}
                onChange={(rows) => setForm((prev) => ({ ...prev, redactRows: rows }))}
                disabled={!editable}
              />
            </div>
          )}
          <label className="row" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={form.useTear}
              disabled={!editable}
              onChange={(e) => setForm((prev) => ({ ...prev, useTear: e.target.checked }))}
            />
            <span>撕页</span>
          </label>
          {form.useTear && (
            <div className="row" style={{ marginTop: 8 }}>
              <div className="small" style={{ width: 120 }}>页码</div>
              <input
                className="input"
                style={{ flex: 1 }}
                placeholder="例如 13,14-16"
                value={form.tearPagesText}
                disabled={!editable}
                onChange={(e) => setForm((prev) => ({ ...prev, tearPagesText: e.target.value }))}
              />
            </div>
          )}
          <label className="row" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={form.useStamp}
              disabled={!editable}
              onChange={(e) => setForm((prev) => ({ ...prev, useStamp: e.target.checked }))}
            />
            <span>盖章</span>
          </label>
        </div>
      )}

      <label className="decision-field" style={{ marginTop: 8 }}>
        <span className="meta-label">备注</span>
        <textarea
          className="textarea"
          rows={3}
          value={form.remark}
          disabled={!editable}
          placeholder="补充说明（可选）"
          onChange={(e) => setForm((prev) => ({ ...prev, remark: e.target.value }))}
        />
      </label>
      <div className="row" style={{ marginTop: 8 }}>
        <button
          className="btn btn-secondary"
          type="button"
          disabled={!editable || evidenceCount === 0}
          onClick={handleGenerateSummary}
          title="仅生成备注摘要，不影响证据池作为裁决依据"
        >
          生成裁决摘要（从证据池）
        </button>
      </div>

      {!decision && <div className="small" style={{ marginTop: 8 }}>请选择裁决并暂存/提交。</div>}

      <div className="row" style={{ marginTop: 12, gap: 8 }}>
        {(isDraft || !decision) && (
          <>
            <button className={`btn btn-secondary ${saving ? 'is-loading' : ''}`} disabled={saving || !editable} onClick={handleDraft}>
              暂存
            </button>
            <button className={`btn btn-primary ${saving ? 'is-loading' : ''}`} disabled={saving || !editable} onClick={handleSubmit}>
              提交裁决
            </button>
          </>
        )}
        {isSubmitted && !isLocked && (
          <button className={`btn btn-primary ${saving ? 'is-loading' : ''}`} disabled={saving || !editable} onClick={handleRevise}>
            保存修订
          </button>
        )}
        {isSubmitted && isLocked && <div className="small">已锁定</div>}
      </div>

      <div className="decision-history" style={{ marginTop: 12 }}>
        <button className="btn btn-ghost" type="button" onClick={() => setHistoryOpen((prev) => !prev)}>
          历史裁决记录 {historyOpen ? '▲' : '▼'}
        </button>
        {historyOpen && (
          <div className="decision-history-list">
            {history.length === 0 && <div className="small muted">暂无历史记录</div>}
            {history.map((item) => (
              <details key={item.id} className="decision-history-item">
                <summary>
                  <span>{formatDateTime(item.operatedAt)}</span>
                  <span style={{ marginLeft: 8 }}>
                    {item.operation === 'SUBMIT' ? '提交' : item.operation === 'UPDATE' ? '修订' : '创建'}
                  </span>
                  <span style={{ marginLeft: 8 }}>操作人：{item.operatedBy}</span>
                  <span style={{ marginLeft: 8 }}>裁决：{formatDecisionType(item.decisionType)}</span>
                </summary>
                <div className="small" style={{ marginTop: 6 }}>
                  作用域：{formatScopeType(item.scopeType)}
                  {item.scopeType === 'CUSTOMER' && item.scopeCustomerIds.length > 0 && (
                    <> · 客户：{item.scopeCustomerIds.join(',')}</>
                  )}
                </div>
                {item.actionDetails && (
                  <pre className="decision-history-json">{JSON.stringify(item.actionDetails, null, 2)}</pre>
                )}
                {item.remark && <div className="small">备注：{item.remark}</div>}
              </details>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export function NewReviewPage() {
  const navigate = useNavigate()
  const { taskId: rawTaskId } = useParams()
  const query = useQuery()
  const taskId = Number(rawTaskId)
  const entitlements = useEntitlements()
  const [task, setTask] = useState<TaskItem | null>(null)
  const currentUser = useMemo(() => getStoredUser(), [])
  const [taskErr, setTaskErr] = useState<string | null>(null)
  const [scanHits, setScanHits] = useState<ScanHit[]>([])
  const [scanConfigVersion, setScanConfigVersion] = useState<string | null>(null)
  const [scanBundleVersion, setScanBundleVersion] = useState<number | null>(null)
  const [scanWarningCode, setScanWarningCode] = useState<string | null>(null)
  const [decision, setDecision] = useState<DecisionLayer | null>(null)
  const [scanErr, setScanErr] = useState<string | null>(null)
  const [ruleMetaMap, setRuleMetaMap] = useState<Map<string, RuleMetaItem>>(new Map())
  const [ruleMetaErr, setRuleMetaErr] = useState<string | null>(null)
  const [loadingRuleMeta, setLoadingRuleMeta] = useState(false)
  const [taskAssets, setTaskAssets] = useState<BookAsset[]>([])
  const [bookAssets, setBookAssets] = useState<BookAsset[]>([])
  const [assetsErr, setAssetsErr] = useState<string | null>(null)
  const [riskFacts, setRiskFacts] = useState<RiskFact[]>([])
  const [riskErr, setRiskErr] = useState<string | null>(null)
  const [viewer, setViewer] = useState<ViewerState | null>(null)
  const [loadingAssets, setLoadingAssets] = useState(false)
  const [platformScanHits, setPlatformScanHits] = useState<ScanHit[]>([])
  const [platformScanConfigVersion, setPlatformScanConfigVersion] = useState<string | null>(null)
  const [platformScanErr, setPlatformScanErr] = useState<string | null>(null)
  const [platformScanLoading, setPlatformScanLoading] = useState(false)
  const [machineReviewTab, setMachineReviewTab] = useState<MachineReviewTab>('SELF')
  const [assessmentHitStatusMap, setAssessmentHitStatusMap] = useState<Record<string, 'FALSE_POSITIVE'>>({})
  const [assessmentHitFindingIdMap, setAssessmentHitFindingIdMap] = useState<Record<string, number>>({})
  const [assessmentHitPendingMap, setAssessmentHitPendingMap] = useState<Record<string, boolean>>({})
  const [assessmentHitFeedbackMap, setAssessmentHitFeedbackMap] = useState<Record<string, MachineReviewFeedback>>({})
  const [assessmentFeedbackErr, setAssessmentFeedbackErr] = useState<string | null>(null)
  const [leadTab, setLeadTab] = useState<'LEADS' | 'FALSE_POSITIVE'>('LEADS')
  const [leadDimensionFilter, setLeadDimensionFilter] = useState<string>('全部')
  const [leadHistoryOpen, setLeadHistoryOpen] = useState(false)
  const [leadHistoryStatusFilter, setLeadHistoryStatusFilter] = useState<LeadStatus | 'ALL'>('ALL')
  const [leadHistoryDimensionFilter, setLeadHistoryDimensionFilter] = useState<string>('全部')
  const [falsePositiveNotes, setFalsePositiveNotes] = useState<Record<string, string>>({})
  const [falsePositiveEditorKey, setFalsePositiveEditorKey] = useState<string | null>(null)
  const [selectedHitFindingId, setSelectedHitFindingId] = useState<number | null>(null)
  const [selectedFindingDetail, setSelectedFindingDetail] = useState<MachineReviewFinding | null>(null)
  const [isExplainOpen, setIsExplainOpen] = useState(false)
  const [loadingExplain, setLoadingExplain] = useState(false)
  const [evidenceTab, setEvidenceTab] = useState<'TEXT' | 'IMAGE'>('TEXT')
  const [evidenceDimensionFilter, setEvidenceDimensionFilter] = useState<string>('全部')
  const [evidenceDrawerOpen, setEvidenceDrawerOpen] = useState(false)
  const [evidenceDrawerMode, setEvidenceDrawerMode] = useState<'TEXT' | 'IMAGE'>('TEXT')
  const [auditOpen, setAuditOpen] = useState(false)
  const [auditTrail, setAuditTrail] = useState<EvidenceAuditEntry[]>([])
  const [imageEvidenceDimension, setImageEvidenceDimension] = useState('')
  const [imageEvidenceReasonCode, setImageEvidenceReasonCode] = useState('')
  const [imageEvidenceNote, setImageEvidenceNote] = useState('')
  const [imageEvidenceType, setImageEvidenceType] = useState<string>('正文页')
  const [manualEvidenceElementType, setManualEvidenceElementType] = useState<EvidenceElementType>('TERM')
  const [manualRiskDimension, setManualRiskDimension] = useState('')
  const [manualRiskReasonCode, setManualRiskReasonCode] = useState('')
  const [manualRiskTerm, setManualRiskTerm] = useState('')
  const [manualRiskLevel, setManualRiskLevel] = useState<RiskFactLevel>('MEDIUM')
  const [manualRiskNote, setManualRiskNote] = useState('')
  const [manualRiskLocationField, setManualRiskLocationField] = useState('')
  const [manualRiskLoading, setManualRiskLoading] = useState(false)
  const [manualRiskDraftSource, setManualRiskDraftSource] = useState<'MANUAL' | 'METADATA_SELECTION'>('MANUAL')
  const [metaPickMode, setMetaPickMode] = useState(true)
  const [metaPickHintOpen, setMetaPickHintOpen] = useState(false)
  const [metaPickHintRect, setMetaPickHintRect] = useState<DOMRect | null>(null)
  const [metadataSelectionDraft, setMetadataSelectionDraft] = useState<MetadataSelectionDraft | null>(null)
  const [metaPickPendingOpen, setMetaPickPendingOpen] = useState(false)
  const [metaPickPendingAfterEvidence, setMetaPickPendingAfterEvidence] = useState<{
    elementType: PendingElementType
    payload: Record<string, unknown> | null
    binding: PendingElementBinding | null
  } | null>(null)
  const [metaPickRiskFactId, setMetaPickRiskFactId] = useState<string | null>(null)
  const [metaPickPostSubmitOpen, setMetaPickPostSubmitOpen] = useState(false)
  const [metaPickCreateRuleDraft, setMetaPickCreateRuleDraft] = useState(false)
  const [metaPickCreatedTerm, setMetaPickCreatedTerm] = useState('')
  const [metaPickCreatedRuleId, setMetaPickCreatedRuleId] = useState('')
  const [metaPickLanguageMode, setMetaPickLanguageMode] = useState<MetaPickLanguageMode>('AUTO')
  const [metaPickDetectedLanguage, setMetaPickDetectedLanguage] = useState<'zh' | 'en' | 'unknown'>('unknown')
  const [pendingElementType, setPendingElementType] = useState<PendingElementType>('TERM')
  const [pendingTermForm, setPendingTermForm] = useState({
    term: '',
    language: 'ZH',
    dimension: '',
    reasonCode: '',
    level: 'MEDIUM' as RiskFactLevel,
  })
  const [pendingCooccurrenceForm, setPendingCooccurrenceForm] = useState({
    anchor: '',
    companions: [] as string[],
    slop: 60,
    level: 'MEDIUM' as RiskFactLevel,
  })
  const [pendingEntityForm, setPendingEntityForm] = useState({
    name: '',
    type: 'CONTRIBUTOR',
    aliasesText: '',
    dimension: '',
    reasonCode: '',
    level: 'MEDIUM' as RiskFactLevel,
  })
  const [pendingThemeForm, setPendingThemeForm] = useState({
    code: '',
    name: '',
    description: '',
    dimension: '',
    reasonCode: '',
    level: 'MEDIUM' as RiskFactLevel,
  })
  const [editingRiskId, setEditingRiskId] = useState<string | null>(null)
  const [editingEvidenceElementType, setEditingEvidenceElementType] = useState<EvidenceElementType>('TERM')
  const [editingEvidenceCategory, setEditingEvidenceCategory] = useState('未分类')
  const [editingEvidenceReasonCode, setEditingEvidenceReasonCode] = useState('')
  const [editingRiskTerm, setEditingRiskTerm] = useState('')
  const [editingRiskLevel, setEditingRiskLevel] = useState<RiskFactLevel>('MEDIUM')
  const [editingRiskNote, setEditingRiskNote] = useState('')
  const [editingRiskLocationField, setEditingRiskLocationField] = useState('')
  const [editingEvidenceSource, setEditingEvidenceSource] = useState<'MACHINE_LEAD' | 'MANUAL'>('MANUAL')
  const [editingLeadSnapshot, setEditingLeadSnapshot] = useState<Record<string, unknown> | null>(null)
  const [editingLeadHitKey, setEditingLeadHitKey] = useState<string | null>(null)
  const [editingLeadRuleId, setEditingLeadRuleId] = useState<string | null>(null)
  const [optimisticLeadKeys, setOptimisticLeadKeys] = useState<Set<string>>(new Set())
  const [leadEvidenceDrawerOpen, setLeadEvidenceDrawerOpen] = useState(false)
  const [leadEvidencePending, setLeadEvidencePending] = useState(false)
  const [leadEvidenceHit, setLeadEvidenceHit] = useState<ScanHit | null>(null)
  const [leadEvidenceRuleId, setLeadEvidenceRuleId] = useState<string | null>(null)
  const [leadEvidenceRuleVersion, setLeadEvidenceRuleVersion] = useState<string | null>(null)
  const [leadEvidenceHitKey, setLeadEvidenceHitKey] = useState<string | null>(null)
  const [leadEvidenceCategory, setLeadEvidenceCategory] = useState('未分类')
  const [leadEvidenceLevel, setLeadEvidenceLevel] = useState<RiskFactLevel>('MEDIUM')
  const [leadEvidenceElementType, setLeadEvidenceElementType] = useState<EvidenceElementType>('TERM')
  const [leadEvidenceNote, setLeadEvidenceNote] = useState('')
  const evidenceFacts = useMemo(() => riskFacts, [riskFacts])
  const [newlyCreatedEvidence, setNewlyCreatedEvidence] = useState<{
    id?: string
    type: 'TEXT' | 'IMAGE'
    termMain?: string
    dimension?: string
    assetId?: string
  } | null>(null)
  const [focusTick, setFocusTick] = useState(0)
  const focusStateRef = useRef({ attempts: 0, done: false, lastId: '', toastShown: false })
  const focusTimerRef = useRef<number | null>(null)
  const riskFactsLoadedRef = useRef(false)
  const metadataRef = useRef<HTMLElement | null>(null)

  const bookIdFromQuery = query.get('bookId')
  const focusRiskFactId = query.get('focusRiskFact')?.trim() || ''
  const bookId = task?.isbn || bookIdFromQuery || ''
  const hitsWithoutList = useMemo(() => scanHits.filter((hit) => !isListSignal(hit)), [scanHits])
  const isAutoDecision = decision?.action === 'AUTO_PASS' || decision?.action === 'AUTO_BLOCK'
  const nonListHitsCount = hitsWithoutList.length
  const isListAutoDecisionOnly = isAutoDecision && nonListHitsCount === 0
  const decisionDisabledReason = isListAutoDecisionOnly ? '名单自动裁决时为只读模式' : null
  const platformEntitlement = useMemo(
    () => entitlements.entitlements.find((item) => item.feature === 'PLATFORM_MACHINE_REVIEW') || null,
    [entitlements.entitlements],
  )
  const platformEnabled = platformEntitlement?.enabled === true

  const reloadTask = useCallback(async () => {
    if (!Number.isFinite(taskId)) return
    try {
      const detail = await apiGet<TaskItem>(`/api/review-tasks/${taskId}`)
      setTask(detail)
      setTaskErr(null)
    } catch (error) {
      setTaskErr(error instanceof Error ? error.message : '任务加载失败')
    }
  }, [taskId])

  const reloadAssets = useCallback(async () => {
    if (!bookId || !Number.isFinite(taskId)) return
    setLoadingAssets(true)
    try {
      const taskResp = await apiGet<AssetsResponse>(`/api/books/${bookId}/assets?taskId=${taskId}`)
      setTaskAssets(taskResp.assets)
      setAssetsErr(null)
      if (filterContentAssets(taskResp.assets).length === 0) {
        const bookResp = await apiGet<AssetsResponse>(`/api/books/${bookId}/assets`)
        setBookAssets(bookResp.assets)
      } else {
        setBookAssets([])
      }
    } catch (error) {
      setAssetsErr(error instanceof Error ? error.message : '资产加载失败')
    } finally {
      setLoadingAssets(false)
    }
  }, [bookId, taskId])

  const reloadRiskFacts = useCallback(async () => {
    if (!bookId || !Number.isFinite(taskId)) return
    try {
      const resp = await apiGet<RiskFactsResponse>(`/api/books/${bookId}/risk-facts?taskId=${taskId}`)
      setRiskFacts(resp.riskFacts)
      setRiskErr(null)
    } catch (error) {
      setRiskErr(error instanceof Error ? error.message : '风险点加载失败')
    } finally {
      riskFactsLoadedRef.current = true
    }
  }, [bookId, taskId])

  const reloadAll = useCallback(async () => {
    await reloadAssets()
    await reloadRiskFacts()
  }, [reloadAssets, reloadRiskFacts])

  const locateEvidenceById = useCallback((targetId: string) => {
    if (!targetId || typeof document === 'undefined') return false
    const el = document.getElementById(`evidence-${targetId}`)
    if (!el) return false
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('evidence-focus')
    if (focusTimerRef.current) {
      window.clearTimeout(focusTimerRef.current)
    }
    focusTimerRef.current = window.setTimeout(() => {
      if (!document.body.contains(el)) return
      el.classList.remove('evidence-focus')
      focusTimerRef.current = null
    }, 2500)
    return true
  }, [])

  useEffect(() => {
    return () => {
      if (focusTimerRef.current) {
        window.clearTimeout(focusTimerRef.current)
        focusTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!focusRiskFactId) return
    if (focusStateRef.current.lastId !== focusRiskFactId) {
      focusStateRef.current = { attempts: 0, done: false, lastId: focusRiskFactId, toastShown: false }
      riskFactsLoadedRef.current = false
    }
    if (focusStateRef.current.done) return
    const target = evidenceFacts.find((fact) => String(fact.id) === focusRiskFactId)
    if (target) {
      const nextTab = target.type === 'IMAGE' ? 'IMAGE' : 'TEXT'
      if (evidenceTab !== nextTab) {
        setEvidenceTab(nextTab)
      }
    }
    if (evidenceDimensionFilter !== '全部') {
      setEvidenceDimensionFilter('全部')
    }
    const found = locateEvidenceById(focusRiskFactId)
    if (found) {
      focusStateRef.current.done = true
      return
    }
    if (!riskFactsLoadedRef.current) return
    focusStateRef.current.attempts += 1
    if (focusStateRef.current.attempts < 10) {
      const timer = window.setTimeout(() => setFocusTick((prev) => prev + 1), 250)
      return () => window.clearTimeout(timer)
    }
    if (!focusStateRef.current.toastShown) {
      dispatchToast('未找到对应证据', 'info')
      focusStateRef.current.toastShown = true
    }
  }, [evidenceDimensionFilter, evidenceFacts, evidenceTab, focusRiskFactId, locateEvidenceById, focusTick])

  const logAudit = useCallback(
    (action: EvidenceAuditEntry['action'], scope: EvidenceAuditEntry['scope'], targetId: string, summary: string, extra?: string) => {
      const actor = currentUser?.displayName || currentUser?.username || (currentUser?.id ? `用户#${currentUser.id}` : 'UNKNOWN_USER')
      const entry: EvidenceAuditEntry = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        action,
        scope,
        targetId,
        summary,
        actor,
        createdAt: new Date().toISOString(),
        extra,
      }
      setAuditTrail((prev) => [entry, ...prev])
    },
    [currentUser],
  )

  useEffect(() => {
    reloadTask()
  }, [reloadTask])

  useEffect(() => {
    if (!task) return
    const runScan = async () => {
      try {
        const segments = buildMetadataSegments(task)
        const resp = await apiPost<ScanResponse>(`/api/machine-review/scan?dryRun=true&includeDecision=1`, {
          taskId: task.id,
          segments,
        })
        setScanHits(resp.scanResult.hits)
        setScanConfigVersion(resp.configVersion ?? resp.scanResult.configVersion ?? null)
        setScanBundleVersion(typeof resp.bundleVersion === 'number' ? resp.bundleVersion : null)
        setDecision(resp.decision ?? null)
        setScanWarningCode(resp.warningCode || null)
        setScanErr(null)
      } catch (error) {
        setScanConfigVersion(null)
        setScanBundleVersion(null)
        setDecision(null)
        setScanWarningCode(null)
        setScanErr(error instanceof Error ? error.message : '机审加载失败')
      }
    }
    runScan()
  }, [task])

  useEffect(() => {
    if (!task) {
      setAssessmentHitFindingIdMap({})
      setAssessmentHitStatusMap({})
      return
    }
    let cancelled = false
    const loadPersistedFindings = async () => {
      try {
        const resp = await apiGet<{ items: MachineReviewFinding[] }>(`/api/machine-review/findings?taskId=${task.id}`)
        if (cancelled) return
        const idMap: Record<string, number> = {}
        const statusMap: Record<string, 'FALSE_POSITIVE'> = {}
        const feedbackMap: Record<string, MachineReviewFeedback> = {}
        ;(resp.items || []).forEach((finding) => {
          const key = toPersistedFindingKey(finding)
          if (!(key in idMap)) idMap[key] = Number(finding.id)
          if (finding.feedback?.status === 'FALSE_POSITIVE') {
            statusMap[key] = 'FALSE_POSITIVE'
            feedbackMap[key] = finding.feedback
          }
        })
        setAssessmentHitFindingIdMap(idMap)
        setAssessmentHitStatusMap(statusMap)
        setAssessmentHitFeedbackMap(feedbackMap)
      } catch {
        if (!cancelled) {
          setAssessmentHitFindingIdMap({})
          setAssessmentHitStatusMap({})
          setAssessmentHitFeedbackMap({})
        }
      }
    }
    loadPersistedFindings()
    return () => {
      cancelled = true
    }
  }, [task])

  useEffect(() => {
    if (!platformEnabled) {
      setPlatformScanHits([])
      setPlatformScanConfigVersion(null)
      setPlatformScanErr(null)
      setPlatformScanLoading(false)
      if (machineReviewTab === 'PLATFORM') setMachineReviewTab('SELF')
      return
    }
    if (!task || machineReviewTab !== 'PLATFORM') return
    const runPlatformScan = async () => {
      setPlatformScanLoading(true)
      try {
        const segments = buildMetadataSegments(task)
        const resp = await apiPost<ScanResponse>('/api/platform-machine-review/scan?dryRun=true', {
          taskId: task.id,
          segments,
        })
        setPlatformScanHits(resp.scanResult.hits)
        setPlatformScanConfigVersion(resp.configVersion ?? resp.scanResult.configVersion ?? null)
        setPlatformScanErr(null)
      } catch (error) {
        setPlatformScanConfigVersion(null)
        setPlatformScanErr(error instanceof Error ? error.message : '平台机审加载失败')
      } finally {
        setPlatformScanLoading(false)
      }
    }
    runPlatformScan()
  }, [machineReviewTab, platformEnabled, task])

  useEffect(() => {
    if (!platformEnabled && machineReviewTab === 'PLATFORM') {
      setMachineReviewTab('SELF')
    }
  }, [machineReviewTab, platformEnabled])

  const scanRuleIds = useMemo(() => normalizeStringArray(scanHits.map((hit) => getHitRuleId(hit))), [scanHits])
  const scanRuleVersions = useMemo(() => normalizeStringArray([scanConfigVersion]), [scanConfigVersion])
  const listRuleIds = useMemo(() => scanRuleIds.filter((ruleId) => ruleId.startsWith(RULE_PREFIXES.LIST_GROUP)), [scanRuleIds])
  const personRuleIds = useMemo(() => scanRuleIds.filter((ruleId) => ruleId.startsWith(RULE_PREFIXES.PERSON)), [scanRuleIds])
  const subjectRuleIds = useMemo(() => scanRuleIds.filter((ruleId) => ruleId.startsWith(RULE_PREFIXES.SUBJECT)), [scanRuleIds])
  const otherRuleIds = useMemo(
    () =>
      scanRuleIds.filter(
        (ruleId) =>
          !ruleId.startsWith(RULE_PREFIXES.LIST_GROUP) && !ruleId.startsWith(RULE_PREFIXES.PERSON) && !ruleId.startsWith(RULE_PREFIXES.SUBJECT),
      ),
    [scanRuleIds],
  )

  useEffect(() => {
    if (scanRuleIds.length === 0 || scanRuleVersions.length === 0) {
      setRuleMetaMap(new Map())
      setRuleMetaErr(null)
      setLoadingRuleMeta(false)
      return
    }
    let cancelled = false
    const run = async () => {
      setLoadingRuleMeta(true)
      try {
        const requests: Array<Promise<RuleMetaResponse>> = []
        if (otherRuleIds.length > 0) {
          requests.push(apiGet<RuleMetaResponse>(buildMetaQuery(otherRuleIds, scanRuleVersions)))
        }
        if (listRuleIds.length > 0) {
          requests.push(apiGet<RuleMetaResponse>(buildMetaQuery(listRuleIds, scanRuleVersions, 'LIST')))
        }
        if (personRuleIds.length > 0) {
          requests.push(apiGet<RuleMetaResponse>(buildMetaQuery(personRuleIds, scanRuleVersions, HIT_KIND.PERSON)))
        }
        if (subjectRuleIds.length > 0) {
          requests.push(apiGet<RuleMetaResponse>(buildMetaQuery(subjectRuleIds, scanRuleVersions, HIT_KIND.SUBJECT)))
        }
        const responses = requests.length > 0 ? await Promise.all(requests) : []
        if (cancelled) return
        const next = new Map<string, RuleMetaItem>()
        responses.forEach((resp) => {
          resp.items.forEach((item) => {
            next.set(item.ruleId, item)
          })
        })
        setRuleMetaMap(next)
        setRuleMetaErr(null)
      } catch (error) {
        if (cancelled) return
        setRuleMetaMap(new Map())
        setRuleMetaErr(error instanceof Error ? error.message : '规则元信息加载失败')
      } finally {
        if (!cancelled) setLoadingRuleMeta(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [personRuleIds, listRuleIds, otherRuleIds, scanRuleIds.length, scanRuleVersions, subjectRuleIds])

  const scanHitsWithMeta = useMemo(
    () =>
      scanHits.map((hit) => {
        const ruleId = getHitRuleId(hit)
        const ruleMeta = ruleId ? ruleMetaMap.get(ruleId) || null : null
        return { hit, ruleId, ruleMeta }
      }),
    [ruleMetaMap, scanHits],
  )

  const textHitsWithMeta = useMemo(
    () => scanHitsWithMeta.filter(({ hit }) => !isMetadataHit(hit) && !isListSignal(hit)),
    [scanHitsWithMeta],
  )
  const contentHitsWithMeta = useMemo(
    () => textHitsWithMeta.filter(({ hit }) => !isSignalLikeHit(hit)),
    [textHitsWithMeta],
  )
  const submitFindingFeedback = useCallback(async (
    hit: ScanHit,
    status: 'FALSE_POSITIVE'
  ) => {
    const key = toAssessmentHitKey(hit)
    const findingId = assessmentHitFindingIdMap[key]
    if (!findingId) {
      setAssessmentFeedbackErr('该命中暂无可回写的落库记录，请先执行正式机审后再反馈')
      return
    }
    const prevStatus = assessmentHitStatusMap[key]
    setAssessmentFeedbackErr(null)
    setAssessmentHitPendingMap((prev) => ({ ...prev, [key]: true }))
    setAssessmentHitStatusMap((prev) => ({ ...prev, [key]: status }))
    try {
      const resp = await apiPost(`/api/machine-review/findings/${findingId}/feedback`, { status })
      const feedback = normalizeFeedbackFromResponse(resp, status)
      const nextStatusMap = { ...assessmentHitStatusMap, [key]: feedback.status }
      setAssessmentHitStatusMap(nextStatusMap)
      setAssessmentHitFeedbackMap((prev) => ({ ...prev, [key]: feedback }))
      dispatchToast('已标记为误报', 'success')
    } catch (error) {
      setAssessmentHitStatusMap((prev) => {
        const next = { ...prev }
        if (prevStatus) next[key] = prevStatus
        else delete next[key]
        return next
      })
      setAssessmentHitFeedbackMap((prev) => {
        const next = { ...prev }
        if (prevStatus && prevStatus !== status && next[key]) {
          return next
        }
        delete next[key]
        return next
      })
      setAssessmentFeedbackErr(error instanceof Error ? error.message : '反馈提交失败，请稍后重试')
    } finally {
      setAssessmentHitPendingMap((prev) => ({ ...prev, [key]: false }))
    }
  }, [assessmentHitFindingIdMap, assessmentHitStatusMap])

  const openExplain = useCallback(async (hit: ScanHit) => {
    const key = toAssessmentHitKey(hit)
    const findingId = assessmentHitFindingIdMap[key]
    if (!findingId) {
      dispatchToast('该命中暂无可读取的落库记录，请先执行正式机审', 'info')
      return
    }

    setSelectedHitFindingId(findingId)
    setIsExplainOpen(true)
    setLoadingExplain(true)
    try {
      const detail = await getFindingDetail(findingId)
      setSelectedFindingDetail(detail)
    } catch (error) {
      setSelectedFindingDetail(null)
      dispatchToast(error instanceof Error ? error.message : '命中解释加载失败', 'error')
    } finally {
      setLoadingExplain(false)
    }
  }, [assessmentHitFindingIdMap])

  const leadContext = useMemo(
    () => (leadEvidenceHit ? resolveContextText(leadEvidenceHit) : { text: '', canHighlight: false, reason: '暂无上下文' }),
    [leadEvidenceHit],
  )
  const leadHighlightRanges = useMemo(
    () => (leadEvidenceHit ? extractHighlightRanges(leadEvidenceHit) : []),
    [leadEvidenceHit],
  )
  const leadShowHighlight = Boolean(leadContext.text && leadHighlightRanges.length > 0 && leadContext.canHighlight)

  useEffect(() => {
    reloadAll()
  }, [reloadAll])

  const contentAssets = useMemo(() => filterContentAssets(taskAssets), [taskAssets])
  const bookContentAssets = useMemo(() => filterContentAssets(bookAssets), [bookAssets])
  const displayAssets = useMemo(() => (contentAssets.length > 0 ? contentAssets : bookContentAssets), [bookContentAssets, contentAssets])
  const imageEvidenceAssets = useMemo(() => displayAssets.filter((asset) => asset.role !== 'METADATA'), [displayAssets])
  const mockAssets = useMemo(() => {
    if (!isDevEnv()) return []
    if (!bookId || !Number.isFinite(taskId)) return []
    const hasTaskContent = hasNonMetadataAssets(taskAssets)
    const hasBookContent = hasNonMetadataAssets(bookAssets)
    if (hasTaskContent || hasBookContent) return []
    return createMockAssets(bookId, taskId)
  }, [bookAssets, bookId, taskAssets, taskId])
  const coverAsset = useMemo(() => getCoverAsset(taskAssets, bookAssets, mockAssets), [bookAssets, mockAssets, taskAssets])
  const coverUrl = useMemo(() => {
    const url = task?.book?.coverUrl
    return typeof url === 'string' && url.trim() ? url.trim() : ''
  }, [task?.book?.coverUrl])
  const coverUrls = useMemo(() => {
    const urls = (task?.book as Record<string, unknown> | undefined)?.coverUrls
    if (Array.isArray(urls) && urls.length > 0) {
      return urls
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean)
    }
    return coverUrl ? [coverUrl] : []
  }, [coverUrl, task?.book])
  const [coverIndex, setCoverIndex] = useState(0)
  const [coverViewerIndex, setCoverViewerIndex] = useState<number | null>(null)
  const mockContentAssets = useMemo(() => filterContentAssets(mockAssets), [mockAssets])
  const textEvidence = useMemo(() => evidenceFacts.filter((fact) => fact.type !== 'IMAGE'), [evidenceFacts])
  const imageEvidenceFacts = useMemo(() => evidenceFacts.filter((fact) => fact.type === 'IMAGE'), [evidenceFacts])
  const imageEvidenceItems = useMemo(() => {
    const assets = [...taskAssets, ...bookAssets]
    const assetMap = new Map<string, BookAsset>()
    assets.forEach((asset) => assetMap.set(String(asset.id), asset))
    return imageEvidenceFacts.map((fact) => {
      // Trace fields: fact.id/fact.type + evidenceJson.assetId/url/storageKey; join -> asset.id/url/storageKey
      const assetId = getImageEvidenceAssetId(fact)
      const asset = assetId ? assetMap.get(assetId) || null : null
      const dimension = getImageEvidenceCategory(fact, asset)
      return { fact, asset, assetId, dimension }
    })
  }, [bookAssets, imageEvidenceFacts, taskAssets])
  const evidenceDimensions = useMemo(() => {
    const dims = new Set<string>()
    if (evidenceTab === 'IMAGE') {
      imageEvidenceItems.forEach((item) => dims.add(item.dimension || '未分类'))
    } else {
      textEvidence.forEach((fact) => dims.add(getEvidenceCategory(fact)))
    }
    return ['全部', ...Array.from(dims)]
  }, [evidenceTab, imageEvidenceItems, textEvidence])

  useEffect(() => {
    if (!evidenceDimensions.includes(evidenceDimensionFilter)) {
      setEvidenceDimensionFilter('全部')
    }
  }, [evidenceDimensionFilter, evidenceDimensions])

  const filteredTextEvidence = useMemo(() => {
    if (evidenceDimensionFilter === '全部') return textEvidence
    return textEvidence.filter((fact) => getEvidenceCategory(fact) === evidenceDimensionFilter)
  }, [evidenceDimensionFilter, textEvidence])
  const filteredImageEvidenceItems = useMemo(() => {
    if (evidenceDimensionFilter === '全部') return imageEvidenceItems
    return imageEvidenceItems.filter((item) => item.dimension === evidenceDimensionFilter)
  }, [evidenceDimensionFilter, imageEvidenceItems])

  const evidenceRiskStats = useMemo(() => {
    const stats = { HIGH: 0, MEDIUM: 0, LOW: 0 }
    textEvidence.forEach((fact) => {
      const level = (fact.level as RiskFactLevel) || 'LOW'
      stats[level] += 1
    })
    return stats
  }, [textEvidence])

  const latestEvidenceTime = useMemo(() => {
    const times = [
      ...textEvidence.map((fact) => getEvidenceUpdatedAt(fact)),
      ...imageEvidenceFacts.map((fact) => getEvidenceUpdatedAt(fact)),
    ].filter(Boolean)
    if (times.length === 0) return null
    return times.sort().slice(-1)[0]
  }, [imageEvidenceFacts, textEvidence])
  const latestActionTime = latestEvidenceTime || task?.latestRecord?.createdAt || task?.autoApprovedDecision?.decidedAt || null
  const bookRecord = useMemo(() => (task?.book ? (task.book as Record<string, unknown>) : {}), [task?.book])
  const titleText = useMemo(() => formatBookTitle(bookRecord), [bookRecord])
  const authorText = useMemo(() => getBookValue(bookRecord, ['author', 'authors']), [bookRecord])
  const editorText = useMemo(() => getBookValue(bookRecord, ['editor', 'chiefEditor']), [bookRecord])
  const translatorText = useMemo(() => getBookValue(bookRecord, ['translator', 'translation']), [bookRecord])
  const languageText = useMemo(() => getBookValue(bookRecord, ['language', 'lang']), [bookRecord])
  const publishCountryText = useMemo(() => getBookValue(bookRecord, ['publishCountry', 'country', 'region']), [bookRecord])
  const categoryText = useMemo(() => getBookValue(bookRecord, ['dimension']), [bookRecord])
  const subjectText = useMemo(() => getBookValue(bookRecord, ['keywords', 'subject', 'topic']), [bookRecord])
  const audienceText = useMemo(() => getBookValue(bookRecord, ['targetAudience', 'ageRange', 'audience']), [bookRecord])
  const summaryText = useMemo(() => getBookValue(bookRecord, ['summary', 'contentSummary', 'contentIntro']), [bookRecord])
  const authorIntroText = useMemo(() => getBookValue(bookRecord, ['authorIntro', 'authorSummary']), [bookRecord])
  const catalogText = useMemo(() => getBookValue(bookRecord, ['catalog', 'contents', 'toc']), [bookRecord])
  const otherIntroText = useMemo(
    () => getBookValue(bookRecord, ['reviewExcerpt', 'awards', 'seriesIntro', 'otherInfo']),
    [bookRecord],
  )
  const bindingText = useMemo(() => getBookValue(bookRecord, ['binding']), [bookRecord])
  const editionText = useMemo(() => getBookValue(bookRecord, ['edition', 'version']), [bookRecord])
  const pagesText = useMemo(() => getBookValue(bookRecord, ['pages', 'pageCount', 'page_count']), [bookRecord])
  const sizeText = useMemo(() => getBookValue(bookRecord, ['size', 'dimensions']), [bookRecord])
  const weightText = useMemo(() => getBookValue(bookRecord, ['weight']), [bookRecord])
  const priceText = useMemo(() => getBookValue(bookRecord, ['price', 'pricing', 'listPrice']), [bookRecord])
  const taskStatusText = task
    ? (() => {
        if (task.statusDetail && TASK_STATUS_LABELS[task.statusDetail]) return TASK_STATUS_LABELS[task.statusDetail]
        if (task.status === 'AUTO_APPROVED') return TASK_STATUS_LABELS.AUTO_APPROVED
        if (task.status === 'DONE') return TASK_STATUS_LABELS.SUBMITTED
        return TASK_STATUS_LABELS.PENDING_DECISION
      })()
    : '—'
  const taskTypeText = task?.taskType ? TASK_TYPE_LABELS[task.taskType] || task.taskType : '—'
  const taskSourceText = task?.source ? TASK_SOURCE_LABELS[task.source] || task.source : '—'
  const taskCreatedAtText = task?.createdAt ? formatTokyoDateTime(task.createdAt) : '—'
  const leadEvidenceMap = useMemo(() => {
    const map = new Map<string, RiskFact>()
    evidenceFacts.forEach((fact) => {
      if (fact.taskId && Number.isFinite(taskId) && fact.taskId !== taskId) return
      if (getEvidenceSource(fact) !== 'MACHINE_LEAD') return
      const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
      const leadKey = typeof evidence?.leadHitKey === 'string' ? evidence?.leadHitKey : ''
      if (leadKey) map.set(leadKey, fact)
    })
    return map
  }, [evidenceFacts, taskId])

  const leadEvidenceKeys = useMemo(() => {
    const keys = new Set<string>(optimisticLeadKeys)
    leadEvidenceMap.forEach((_value, key) => keys.add(key))
    return keys
  }, [leadEvidenceMap, optimisticLeadKeys])
  const metadataHits = useMemo(() => scanHits.filter((hit) => isMetadataHit(hit)), [scanHits])
  const metadataHitsByField = useMemo(() => {
    const map = new Map<string, ScanHit[]>()
    metadataHits.forEach((hit) => {
      const key = String(hit.field || 'unknown')
      const next = map.get(key) || []
      next.push(hit)
      map.set(key, next)
    })
    return map
  }, [metadataHits])

  const authorFieldHits = useMemo(() => {
    const keys = ['author', 'translator', 'editor', 'contributor_other']
    return keys.flatMap((key) => metadataHitsByField.get(key) || [])
  }, [metadataHitsByField])
  const publisherFieldHits = useMemo(() => metadataHitsByField.get('publisher') || [], [metadataHitsByField])

  const leadCards = useMemo(() => {
    const map = new Map<string, { item: LeadCardItem; hitKeys: Set<string> }>()
    contentHitsWithMeta.forEach(({ hit, ruleId, ruleMeta }) => {
      const term = getHitTerm(hit)
      const dimension = getHitDimension(hit)
      const reasonCode = getHitReasonCode(hit)
      const key = [term, dimension, reasonCode, hit.field || hit.location?.field || '', ruleId || ''].join('::')
      const hitKey = toAssessmentHitKey(hit)
      const context = resolveContextText(hit)
      const location: LeadLocation = {
        place: formatLeadPlace(hit),
        text: context.text,
        highlights: context.canHighlight ? extractHighlightRanges(hit) : [],
        canHighlight: context.canHighlight,
        reason: context.reason,
      }
      const riskLevel = riskLevelOfHit(hit, ruleMeta)
      const existing = map.get(key)
      if (!existing) {
        map.set(key, {
          item: {
            key,
            term,
            dimension,
            reasonCode,
            ruleId,
            ruleMeta,
            riskLevel,
            hits: [hit],
            locations: location.text ? [location] : [],
            hitCount: 1,
            status: 'UNHANDLED',
            convertedAt: null,
            feedbackAt: null,
            falsePositiveNote: falsePositiveNotes[key],
          },
          hitKeys: new Set([hitKey]),
        })
      } else {
        existing.item.hits.push(hit)
        existing.item.hitCount += 1
        if (levelRank(riskLevel) > levelRank(existing.item.riskLevel)) {
          existing.item.riskLevel = riskLevel
        }
        if (location.text) existing.item.locations.push(location)
        existing.hitKeys.add(hitKey)
      }
    })

    return Array.from(map.values()).map(({ item, hitKeys }) => {
      const hitKeyList = Array.from(hitKeys)
      const feedbackItems = hitKeyList
        .map((key) => assessmentHitFeedbackMap[key])
        .filter(Boolean) as MachineReviewFeedback[]
      const feedbackAt = feedbackItems.length > 0
        ? feedbackItems.map((item) => item.createdAt).sort().slice(-1)[0]
        : null
      const isDeprecated = item.ruleMeta?.status === 'DEPRECATED'
      const isFalsePositive = hitKeyList.some((key) => assessmentHitStatusMap[key] === 'FALSE_POSITIVE')
      const evidenceTimes = hitKeyList
        .map((key) => leadEvidenceMap.get(key))
        .filter(Boolean)
        .map((fact) => getEvidenceUpdatedAt(fact as RiskFact))
      const convertedAt = evidenceTimes.length > 0 ? evidenceTimes.sort().slice(-1)[0] : null
      const hasOptimistic = hitKeyList.some((key) => leadEvidenceKeys.has(key))
      const status: LeadStatus = isDeprecated
        ? 'DEPRECATED'
        : isFalsePositive
          ? 'FALSE_POSITIVE'
          : convertedAt || hasOptimistic
            ? 'CONVERTED'
            : 'UNHANDLED'
      return {
        ...item,
        status,
        convertedAt,
        feedbackAt,
        falsePositiveNote: falsePositiveNotes[item.key],
      }
    })
  }, [assessmentHitFeedbackMap, assessmentHitStatusMap, contentHitsWithMeta, falsePositiveNotes, leadEvidenceKeys, leadEvidenceMap])

  const leadDimensions = useMemo(() => {
    const dims = new Set<string>()
    leadCards.forEach((item) => {
      if (item.status === 'DEPRECATED') return
      dims.add(item.dimension)
    })
    return ['全部', ...Array.from(dims)]
  }, [leadCards])

  useEffect(() => {
    if (!leadDimensions.includes(leadDimensionFilter)) {
      setLeadDimensionFilter('全部')
    }
  }, [leadDimensionFilter, leadDimensions])

  const leadStats = useMemo(() => {
    const counts = { total: 0, converted: 0, falsePositive: 0, risk: { HIGH: 0, MEDIUM: 0, LOW: 0 } }
    leadCards.forEach((item) => {
      if (item.status === 'DEPRECATED') return
      counts.risk[item.riskLevel] += 1
      if (item.status === 'FALSE_POSITIVE') {
        counts.falsePositive += 1
        return
      }
      counts.total += 1
      if (item.status === 'CONVERTED') counts.converted += 1
    })
    return counts
  }, [leadCards])
  const leadCount = leadStats.total
  const textEvidenceCount = textEvidence.length
  const imageEvidenceCount = imageEvidenceFacts.length
  const imageEvidenceDisabledReason = decisionDisabledReason || (!imageEvidenceDimension ? '请选择图片证据维度' : null)

  const filteredLeadCards = useMemo(() => {
    const base = leadCards.filter((item) => item.status !== 'DEPRECATED')
    const tabFiltered = base.filter((item) => (leadTab === 'FALSE_POSITIVE' ? item.status === 'FALSE_POSITIVE' : item.status !== 'FALSE_POSITIVE'))
    const dimensionFiltered = leadDimensionFilter === '全部' ? tabFiltered : tabFiltered.filter((item) => item.dimension === leadDimensionFilter)
    return [...dimensionFiltered].sort((a, b) => {
      const weight = (status: LeadStatus) => (status === 'UNHANDLED' ? 0 : status === 'CONVERTED' ? 1 : 2)
      const weightDiff = weight(a.status) - weight(b.status)
      if (weightDiff !== 0) return weightDiff
      return b.hitCount - a.hitCount
    })
  }, [leadCards, leadDimensionFilter, leadTab])

  const historyLeadCards = useMemo(() => {
    const statusMatches = (status: LeadStatus) => leadHistoryStatusFilter === 'ALL' || status === leadHistoryStatusFilter
    const dimensionMatches = (dimension: string) => leadHistoryDimensionFilter === '全部' || dimension === leadHistoryDimensionFilter
    return leadCards.filter((item) => statusMatches(item.status) && dimensionMatches(item.dimension))
  }, [leadCards, leadHistoryDimensionFilter, leadHistoryStatusFilter])

  function renderFieldRiskIcon(hits: ScanHit[]) {
    if (!hits.length) return null
    const highestLevel = pickHighestLevel(hits) || 'MEDIUM'
    const tone = highestLevel === 'HIGH' ? '#b45309' : highestLevel === 'LOW' ? '#0ea5e9' : '#6b7280'
    return (
      <span
        title={buildMetadataTooltip(hits)}
        style={{
          marginLeft: 6,
          cursor: 'help',
          color: tone,
          fontSize: 14,
        }}
        aria-label={`metadata-risk-${highestLevel}`}
      >
        ⚑
      </span>
    )
  }

  const openViewer = useCallback((asset: BookAsset, isMock?: boolean) => {
    setViewer({ asset, isMock })
  }, [])

  useEffect(() => {
    if (!newlyCreatedEvidence) return
    if (riskFacts.length === 0) return
    const resolveTargetId = () => {
      if (newlyCreatedEvidence.id) return newlyCreatedEvidence.id
      if (newlyCreatedEvidence.type === 'IMAGE' && newlyCreatedEvidence.assetId) {
        const match = riskFacts.find((fact) => fact.type === 'IMAGE' && getImageEvidenceAssetId(fact) === newlyCreatedEvidence.assetId)
        return match?.id
      }
      if (newlyCreatedEvidence.type === 'TEXT' && newlyCreatedEvidence.termMain) {
        const match = riskFacts.find(
          (fact) =>
            fact.type !== 'IMAGE' &&
            fact.termMain === newlyCreatedEvidence.termMain &&
            getEvidenceCategory(fact) === newlyCreatedEvidence.dimension,
        )
        return match?.id
      }
      return undefined
    }
    const targetId = resolveTargetId()
    if (!targetId) {
      setNewlyCreatedEvidence(null)
      return
    }
    const target = document.getElementById(`evidence-${targetId}`)
    if (!target) return
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target.classList.add('evidence-flash')
    const timer = window.setTimeout(() => {
      target.classList.remove('evidence-flash')
    }, 2000)
    setNewlyCreatedEvidence(null)
    return () => window.clearTimeout(timer)
  }, [newlyCreatedEvidence, riskFacts])

  useEffect(() => {
    setCoverIndex(0)
  }, [coverUrls.length])

  const handleViewerChanged = useCallback(async () => {
    await reloadAll()
  }, [reloadAll])

  const renderLeadsSection = () => {
    const latestScanAt = task?.latestRecord?.createdAt || null
    const summaryTime = latestScanAt ? formatTokyoDateTime(latestScanAt) : '—'
    return (
      <section className="review-section leads-section">
        <div className="section-title">线索</div>
        {scanErr && <div className="small page-error">{scanErr}</div>}
        {scanWarningCode === 'MISSING_ACTIVE_BUNDLE' && (
          <div className="card" style={{ borderColor: '#facc15', color: '#854d0e', marginBottom: 8 }}>
            未发布规则包，请先到发布中心发布后再进行机审。
          </div>
        )}
        {ruleMetaErr && <div className="small page-error">{ruleMetaErr}</div>}
        {loadingRuleMeta && <div className="small">规则元信息加载中…</div>}
        {assessmentFeedbackErr && <div className="small page-error">{assessmentFeedbackErr}</div>}

        <div className="leads-summary softPanel">
          <div className="summary-row">
            <div className="summary-main">共 {leadStats.total} 条</div>
            <div className="summary-time">更新时间：{summaryTime}</div>
          </div>
          <div className="summary-row">
            <div className="summary-sub">维度筛选：{leadDimensionFilter}</div>
            <div className="summary-time">规则版本：{scanConfigVersion || '—'}</div>
            <div className="summary-time">规则包版本：{scanBundleVersion == null ? '—' : `v${scanBundleVersion}`}</div>
          </div>
        </div>

        <div className="leads-toolbar">
          <div className="tabs">
            <button className={`tab ${leadTab === 'LEADS' ? 'active' : ''}`} onClick={() => setLeadTab('LEADS')}>
              线索（{leadStats.total}）
            </button>
            <button className={`tab ${leadTab === 'FALSE_POSITIVE' ? 'active' : ''}`} onClick={() => setLeadTab('FALSE_POSITIVE')}>
              误报（{leadStats.falsePositive}）
            </button>
          </div>
          <button className="btn btn-ghost" type="button" onClick={() => setLeadHistoryOpen(true)}>
            查看历史线索（含已失效）
          </button>
        </div>

        <div className="pill-list">
          {leadDimensions.map((dimension) => (
            <button
              key={dimension}
              className={`pill ${leadDimensionFilter === dimension ? 'active' : ''}`}
              onClick={() => setLeadDimensionFilter(dimension)}
            >
              {dimension}
            </button>
          ))}
        </div>

        {filteredLeadCards.length === 0 ? (
          <div className="small">暂无线索。</div>
        ) : (
          <div className="leads-card-list">
            {filteredLeadCards.map((item) => {
              const isPending = item.hits.some((hit) => assessmentHitPendingMap[toAssessmentHitKey(hit)] === true)
              const showNoteEditor = falsePositiveEditorKey === item.key
              const noteValue = falsePositiveNotes[item.key] || ''
              return (
                <LeadCard
                  key={item.key}
                  item={item}
                  pending={isPending}
                  disabledReason={decisionDisabledReason}
                  showNoteEditor={showNoteEditor}
                  noteValue={noteValue}
                  onNoteChange={(value) => setFalsePositiveNotes((prev) => ({ ...prev, [item.key]: value }))}
                  onStartFalsePositive={() => setFalsePositiveEditorKey(item.key)}
                  onCancelFalsePositive={() => setFalsePositiveEditorKey(null)}
                  onSubmitFalsePositive={async () => {
                    if (!item.hits[0]) return
                    await submitFindingFeedback(item.hits[0], 'FALSE_POSITIVE')
                    setFalsePositiveEditorKey(null)
                  }}
                  onConvert={() => {
                    const hit = item.hits[0]
                    if (!hit) return
                    const ruleId = item.ruleId
                    openLeadEvidenceDrawer(hit, ruleId, item.ruleMeta || null, toAssessmentHitKey(hit))
                  }}
                  onOpenExplain={openExplain}
                  canOpenExplain={(hit) => Boolean(assessmentHitFindingIdMap[toAssessmentHitKey(hit)])}
                />
              )
            })}
          </div>
        )}
      </section>
    )
  }

  const renderPlatformScanSections = () => (
    <section className="review-section">
      <div className="section-title">平台机审命中</div>
      {platformScanLoading && <div className="small">平台机审加载中…</div>}
      {platformScanErr && <div className="small page-error">{platformScanErr}</div>}
      <div className="small muted" style={{ marginBottom: 8 }}>
        配置版本：{platformScanConfigVersion || '—'}
      </div>
      <div className="scan-hit-list">
        {platformScanHits.map((hit, index) => {
          const displayTerm = hit.term || hit.termMain || '命中项'
          return (
            <div key={`${displayTerm}-${index}`} className="scan-hit-item">
              <div className="scan-hit-header">
                <div className="scan-hit-title">
                  <span>{displayTerm}</span>
                  {hit.level && <span className={`scan-hit-level level-${String(hit.level).toLowerCase()}`}>{hit.level}</span>}
                </div>
                <div className="small muted">{hit.field || 'unknown field'}</div>
              </div>
              {hit.snippet && <div className="scan-hit-snippet">{hit.snippet}</div>}
              <details className="scan-hit-details">
                <summary>查看结构化解释</summary>
                <div className="scan-hit-meta">
                  <div className="scan-hit-meta-row">
                    <span className="meta-label">ruleId</span>
                    <span className="meta-value">{getHitRuleId(hit) || '—'}</span>
                  </div>
                </div>
                {hit.explain && (
                  <pre className="decision-history-json">{JSON.stringify(hit.explain, null, 2)}</pre>
                )}
              </details>
            </div>
          )
        })}
        {!platformScanLoading && platformScanHits.length === 0 && <div className="small">暂无平台机审命中。</div>}
      </div>
    </section>
  )

  const renderMachineReviewTabs = () => (
    <section className="review-section">
      {platformEnabled && (
        <div className="tabs">
          <button className={`tab ${machineReviewTab === 'SELF' ? 'active' : ''}`} onClick={() => setMachineReviewTab('SELF')}>
            自主机审
          </button>
          <button className={`tab ${machineReviewTab === 'PLATFORM' ? 'active' : ''}`} onClick={() => setMachineReviewTab('PLATFORM')}>
            平台机审
          </button>
        </div>
      )}
      {machineReviewTab === 'PLATFORM' && platformEnabled ? renderPlatformScanSections() : renderLeadsSection()}
    </section>
  )

  const renderMetaRow = (label: string, value: string, suffix?: React.ReactNode, fieldKey?: string) => (
    <div className="meta-row">
      <span className="meta-label">{label}：</span>
      <span
        className="meta-value"
        data-meta-field={fieldKey || META_FIELD_KEYS[label] || label}
        data-meta-label={label}
      >
        {value}
        {suffix}
      </span>
    </div>
  )

  const normalizeMetaValue = (value?: string | null) => {
    if (value == null) return ''
    const text = String(value).trim()
    return text
  }

  const versionFieldRows = useMemo(
    () => [
      { label: '装帧', value: normalizeMetaValue(bindingText || task?.book?.binding), fieldKey: META_FIELD_KEYS.装帧 },
      { label: '版次', value: normalizeMetaValue(editionText), fieldKey: META_FIELD_KEYS.版次 },
      { label: '页数', value: normalizeMetaValue(pagesText), fieldKey: META_FIELD_KEYS.页数 },
      { label: '尺寸', value: normalizeMetaValue(sizeText), fieldKey: META_FIELD_KEYS.尺寸 },
      { label: '重量', value: normalizeMetaValue(weightText), fieldKey: META_FIELD_KEYS.重量 },
      { label: '定价', value: normalizeMetaValue(priceText), fieldKey: META_FIELD_KEYS.定价 },
    ],
    [bindingText, editionText, pagesText, priceText, sizeText, task?.book?.binding, weightText],
  )
  const metaRows = useMemo(
    () => [
      {
        label: '出版社',
        value: normalizeMetaValue(task?.book?.publisher || ''),
        suffix: renderFieldRiskIcon(publisherFieldHits),
        fieldKey: META_FIELD_KEYS.出版社,
      },
      { label: '出版时间', value: normalizeMetaValue(task?.book?.publishDate || ''), fieldKey: META_FIELD_KEYS.出版时间 },
      { label: '语种', value: normalizeMetaValue(languageText), fieldKey: META_FIELD_KEYS.语种 },
      { label: '出版国别/地区', value: normalizeMetaValue(publishCountryText), fieldKey: META_FIELD_KEYS['出版国别/地区'] },
      { label: '分类', value: normalizeMetaValue(categoryText), fieldKey: META_FIELD_KEYS.分类 },
      { label: '主题词', value: normalizeMetaValue(subjectText), fieldKey: META_FIELD_KEYS.主题词 },
      { label: '目标读者/年龄段', value: normalizeMetaValue(audienceText), fieldKey: META_FIELD_KEYS['目标读者/年龄段'] },
      { label: 'ISBN', value: normalizeMetaValue(bookId), fieldKey: META_FIELD_KEYS.ISBN },
    ].filter((row) => row.value),
    [
      audienceText,
      bookId,
      categoryText,
      languageText,
      publishCountryText,
      publisherFieldHits,
      subjectText,
      task?.book?.publishDate,
      task?.book?.publisher,
    ],
  )
  const versionRows = useMemo(() => versionFieldRows.filter((row) => row.value), [versionFieldRows])
  const versionInfoText = useMemo(
    () => (versionRows.length > 0 ? versionRows.map((row) => `${row.label}：${row.value}`).join('\n') : ''),
    [versionRows],
  )

  const openLeadEvidenceDrawer = useCallback((hit: ScanHit, ruleId: string | null, ruleMeta: RuleMetaItem | null, hitKey: string) => {
    const machineCategory = getHitDimension(hit)
    const machineLevel = riskLevelOfHit(hit, ruleMeta)
    const elementType = hit.type === HIT_KIND.PERSON
      ? EVIDENCE_ELEMENT_TYPES.PERSON
      : hit.type === HIT_KIND.SUBJECT
        ? EVIDENCE_ELEMENT_TYPES.TOPIC
        : EVIDENCE_ELEMENT_TYPES.TERM
    setLeadEvidenceHit(hit)
    setLeadEvidenceRuleId(ruleId)
    setLeadEvidenceRuleVersion(ruleMeta?.configVersion || null)
    setLeadEvidenceHitKey(hitKey)
    setLeadEvidenceCategory(machineCategory || '未分类')
    setLeadEvidenceLevel(machineLevel)
    setLeadEvidenceElementType(elementType)
    setLeadEvidenceNote('')
    setLeadEvidenceDrawerOpen(true)
  }, [])

  const closeLeadEvidenceDrawer = useCallback(() => {
    if (leadEvidencePending) return
    setLeadEvidenceDrawerOpen(false)
    setLeadEvidenceHit(null)
    setLeadEvidenceRuleId(null)
    setLeadEvidenceRuleVersion(null)
    setLeadEvidenceHitKey(null)
    setLeadEvidenceNote('')
  }, [leadEvidencePending])

  const handleSubmitLeadEvidence = useCallback(async () => {
    if (!leadEvidenceHit || !leadEvidenceHitKey || !bookId || !Number.isFinite(taskId)) return
    const termMain = leadEvidenceHit.termMain || leadEvidenceHit.term || fallbackTermFromContext(leadEvidenceHit)
    const machineCategory = getHitDimension(leadEvidenceHit)
    const machineLevel = riskLevelOfHit(leadEvidenceHit, leadEvidenceRuleId ? ruleMetaMap.get(leadEvidenceRuleId) || null : null)
    const machineReasonCode = getHitReasonCode(leadEvidenceHit)
    const contextShort = buildContextShort(leadEvidenceHit)
    setLeadEvidencePending(true)
    try {
      await apiPost(`/api/books/${bookId}/risk-facts`, {
        taskId,
        dimension: leadEvidenceCategory.trim() || machineCategory || '未分类',
        termMain,
        level: leadEvidenceLevel,
        type: 'TEXT',
        note: leadEvidenceNote.trim(),
        evidenceJson: {
          source: 'MACHINE_LEAD',
          dimension: leadEvidenceCategory.trim() || machineCategory || '未分类',
          reasonCode: machineReasonCode || null,
          elementType: leadEvidenceElementType,
          note: leadEvidenceNote.trim() || null,
          leadHitKey: leadEvidenceHitKey,
          leadRuleId: leadEvidenceRuleId,
          leadSnapshot: {
            source: 'MACHINE_LEAD',
            leadHitKey: leadEvidenceHitKey,
            machineCategory,
            machineLevel,
            machineReasonCode,
            ruleId: leadEvidenceRuleId,
            ruleVersion: leadEvidenceRuleVersion,
            contextShort,
          },
        },
      })
      setOptimisticLeadKeys((prev) => new Set(prev).add(leadEvidenceHitKey))
      logAudit('CREATE', 'TEXT', leadEvidenceHitKey, `线索转证据：${termMain}`)
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '已加入证据池', variant: 'success' } }))
      closeLeadEvidenceDrawer()
      await reloadRiskFacts()
    } catch (error) {
      const message = error instanceof Error ? error.message : '加入证据失败'
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant: 'error' } }))
    } finally {
      setLeadEvidencePending(false)
    }
  }, [
    bookId,
    closeLeadEvidenceDrawer,
    leadEvidenceCategory,
    leadEvidenceElementType,
    leadEvidenceHit,
    leadEvidenceHitKey,
    leadEvidenceLevel,
    leadEvidenceNote,
    leadEvidenceRuleId,
    leadEvidenceRuleVersion,
    logAudit,
    reloadRiskFacts,
    ruleMetaMap,
    taskId,
  ])

  const hydratePendingForms = useCallback((selection: MetaPickSelection, detected: 'zh' | 'en' | 'unknown') => {
    const language = detected === 'en' ? 'EN' : 'ZH'
    setPendingElementType('TERM')
    setPendingTermForm({
      term: selection.selectionText,
      language,
      dimension: manualRiskDimension || '',
      reasonCode: manualRiskReasonCode || '',
      level: manualRiskLevel,
    })
    setPendingCooccurrenceForm({
      anchor: selection.selectionText,
      companionsText: '',
      slop: 60,
      level: manualRiskLevel,
    })
    setPendingEntityForm({
      name: selection.selectionText,
      type: 'CONTRIBUTOR',
      aliasesText: '',
      dimension: manualRiskDimension || '',
      reasonCode: manualRiskReasonCode || '',
      level: manualRiskLevel,
    })
    setPendingThemeForm({
      code: buildThemeCode(selection.selectionText),
      name: selection.selectionText,
      description: '',
      dimension: manualRiskDimension || '',
      reasonCode: manualRiskReasonCode || '',
      level: manualRiskLevel,
    })
  }, [manualRiskDimension, manualRiskLevel, manualRiskReasonCode])

  const handleMetaPickSelection = useCallback((selection: MetaPickSelection) => {
    const detected = detectLanguage(selection.selectionText)
    setMetadataSelectionDraft({
      fieldKey: selection.fieldKey,
      fieldLabel: selection.fieldLabel,
      selectionText: selection.selectionText,
      context: selection.context,
    })
    setMetaPickRiskFactId(null)
    setMetaPickPendingAfterEvidence(null)
    setMetaPickDetectedLanguage(detected)
    setMetaPickLanguageMode('AUTO')
    setMetaPickHintRect(selection.rect)
    setMetaPickHintOpen(true)
    hydratePendingForms(selection, detected)
  }, [hydratePendingForms])

  const validatePendingPayload = useCallback(() => {
    if (pendingElementType === 'TERM') {
      const term = pendingTermForm.term.trim()
      const dimension = pendingTermForm.dimension.trim()
      if (!term) return { ok: false, message: '请填写待入库的单一词' }
      if (!dimension) return { ok: false, message: '请选择待入库的风险维度' }
      return {
        ok: true,
        payload: {
          term,
          language: pendingTermForm.language || 'ZH',
          dimension,
          reasonCode: pendingTermForm.reasonCode || null,
          level: pendingTermForm.level,
          enabled: true,
        },
      }
    }
    if (pendingElementType === 'COOCCURRENCE') {
      const anchor = pendingCooccurrenceForm.anchor.trim()
      const parsed = parseCompanionTokens(pendingCooccurrenceForm.companionsText)
      if (!parsed.ok) return { ok: false, message: parsed.message }
      const companions = parsed.tokens.filter((item) => item !== anchor)
      if (!anchor) return { ok: false, message: '请填写组合词主词' }
      if (companions.length === 0) return { ok: false, message: '请填写组合词伴随词' }
      return {
        ok: true,
        payload: {
          anchor,
          companions: companions.filter((item) => item !== anchor),
          slop: Number.isFinite(Number(pendingCooccurrenceForm.slop)) ? Number(pendingCooccurrenceForm.slop) : 60,
          level: pendingCooccurrenceForm.level,
          enabled: true,
        },
      }
    }
    if (pendingElementType === 'ENTITY') {
      const name = pendingEntityForm.name.trim()
      const dimension = pendingEntityForm.dimension.trim()
      if (!name) return { ok: false, message: '请填写主体名称' }
      if (!dimension) return { ok: false, message: '请选择主体风险维度' }
      return {
        ok: true,
        payload: {
          name,
          type: pendingEntityForm.type || 'CONTRIBUTOR',
          aliases: parseTextList(pendingEntityForm.aliasesText),
          dimension,
          reasonCode: pendingEntityForm.reasonCode || null,
          level: pendingEntityForm.level,
          enabled: true,
        },
      }
    }
    const code = pendingThemeForm.code.trim()
    const name = pendingThemeForm.name.trim()
    const dimension = pendingThemeForm.dimension.trim()
    if (!code) return { ok: false, message: '请填写主题编码' }
    if (!name) return { ok: false, message: '请填写主题名称' }
    if (!dimension) return { ok: false, message: '请选择主题风险维度' }
    return {
      ok: true,
      payload: {
        code,
        name,
        description: pendingThemeForm.description.trim() || null,
        dimension,
        reasonCode: pendingThemeForm.reasonCode || null,
        level: pendingThemeForm.level,
        enabled: true,
      },
    }
  }, [
    pendingCooccurrenceForm.anchor,
    pendingCooccurrenceForm.companions,
    pendingCooccurrenceForm.level,
    pendingCooccurrenceForm.slop,
    pendingElementType,
    pendingEntityForm.aliasesText,
    pendingEntityForm.dimension,
    pendingEntityForm.level,
    pendingEntityForm.name,
    pendingEntityForm.reasonCode,
    pendingEntityForm.type,
    pendingTermForm.dimension,
    pendingTermForm.language,
    pendingTermForm.level,
    pendingTermForm.reasonCode,
    pendingTermForm.term,
    pendingThemeForm.code,
    pendingThemeForm.description,
    pendingThemeForm.dimension,
    pendingThemeForm.level,
    pendingThemeForm.name,
    pendingThemeForm.reasonCode,
  ])

  const resolveMetaLanguage = useCallback(() => {
    if (metaPickLanguageMode === 'AUTO') return metaPickDetectedLanguage
    if (metaPickLanguageMode === 'ZH') return 'zh'
    if (metaPickLanguageMode === 'EN') return 'en'
    return 'unknown'
  }, [metaPickDetectedLanguage, metaPickLanguageMode])

  const buildPendingBinding = useCallback(
    (draft: MetadataSelectionDraft | null): PendingElementBinding | null => {
      if (!draft || !bookId || !Number.isFinite(taskId)) return null
      return {
        taskId,
        bookId,
        fieldKey: draft.fieldKey,
        fieldLabel: draft.fieldLabel,
        selectionText: draft.selectionText,
        context: draft.context,
      }
    },
    [bookId, taskId],
  )

  const isValidPendingBinding = useCallback((binding: PendingElementBinding | null) => {
    if (!binding) return false
    return Boolean(binding.taskId) && Boolean(binding.bookId) && Boolean(binding.fieldKey) && Boolean(binding.fieldLabel) && Boolean(binding.selectionText)
  }, [])

  const openMetaEvidenceDrawer = useCallback((selection: MetadataSelectionDraft) => {
    setManualRiskTerm(selection.selectionText)
    setManualEvidenceElementType('TERM')
    setManualRiskLocationField('')
    setManualRiskDraftSource('METADATA_SELECTION')
    setMetadataSelectionDraft(selection)
    setEvidenceDrawerMode('TEXT')
    setEvidenceDrawerOpen(true)
    setMetaPickHintOpen(false)
  }, [])

  const handleAddEvidenceFromHint = useCallback(() => {
    if (!metadataSelectionDraft) return
    openMetaEvidenceDrawer(metadataSelectionDraft)
  }, [metadataSelectionDraft, openMetaEvidenceDrawer])

  const handleAddPendingFromHint = useCallback(() => {
    if (!metadataSelectionDraft) return
    const frozenBinding = buildPendingBinding(metadataSelectionDraft)
    setMetaPickPendingAfterEvidence({
      elementType: pendingElementType,
      payload: null,
      binding: frozenBinding,
    })
    setMetaPickPendingOpen(true)
    setMetaPickHintOpen(false)
  }, [buildPendingBinding, metadataSelectionDraft, pendingElementType])

  const postPendingElement = useCallback(async (
    riskFactId: string,
    payload: Record<string, unknown>,
    elementType: PendingElementType,
    binding: PendingElementBinding,
  ) => {
    await apiPost('/api/admin/sensitive/pending-elements', {
      elementType,
      elementPayload: payload,
      binding: {
        ...binding,
        riskFactId,
        field: binding.fieldKey,
      },
    })
  }, [])

  const handleSubmitPendingElement = useCallback(async () => {
    if (!metadataSelectionDraft) return
    if (!bookId || !Number.isFinite(taskId)) return
    const pendingPayload = validatePendingPayload()
    if (!pendingPayload.ok) {
      dispatchToast(pendingPayload.message, 'error')
      return
    }
    if (!metaPickRiskFactId) {
      const frozenBinding = buildPendingBinding(metadataSelectionDraft)
      if (!isValidPendingBinding(frozenBinding)) {
        dispatchToast('入库信息丢失，请重新选词提交', 'error')
        setMetaPickPendingAfterEvidence(null)
        setMetaPickPendingOpen(false)
        return
      }
      setMetaPickPendingAfterEvidence({
        elementType: pendingElementType,
        payload: pendingPayload.payload,
        binding: frozenBinding,
      })
      setMetaPickPendingOpen(false)
      openMetaEvidenceDrawer(metadataSelectionDraft)
      dispatchToast('请先确认新增证据，再提交入库', 'info')
      return
    }
    try {
      const frozenBinding = metaPickPendingAfterEvidence?.binding ?? buildPendingBinding(metadataSelectionDraft)
      if (!isValidPendingBinding(frozenBinding)) {
        dispatchToast('入库信息丢失，请重新选词提交', 'error')
        setMetaPickPendingAfterEvidence(null)
        setMetaPickPendingOpen(false)
        return
      }
      await postPendingElement(metaPickRiskFactId, pendingPayload.payload, pendingElementType, frozenBinding)
      dispatchToast('元素草稿已入库；不会立即影响机审，请在规则库发布后生效。', 'success')
      setMetaPickCreatedTerm(pendingElementType === 'TERM' ? pendingTermForm.term.trim() : (metadataSelectionDraft?.selectionText || ''))
      setMetaPickCreatedRuleId('')
      setMetaPickCreateRuleDraft(false)
      setMetaPickPostSubmitOpen(true)
      setMetaPickPendingAfterEvidence(null)
      setMetaPickPendingOpen(false)
    } catch (error) {
      dispatchToast(error instanceof Error ? error.message : '提交入库失败', 'error')
    }
  }, [
    bookId,
    buildPendingBinding,
    isValidPendingBinding,
    metadataSelectionDraft,
    metaPickRiskFactId,
    metaPickPendingAfterEvidence,
    openMetaEvidenceDrawer,
    pendingElementType,
    postPendingElement,
    taskId,
    validatePendingPayload,
  ])


  const handleCreateOrViewRuleDraftAfterPending = useCallback(async () => {
    const existingRuleId = metaPickCreatedRuleId.trim()
    if (existingRuleId) {
      navigate(`/app/admin/sensitive/rules/${encodeURIComponent(existingRuleId)}`)
      setMetaPickPostSubmitOpen(false)
      return
    }

    const term = metaPickCreatedTerm.trim()
    if (metaPickCreateRuleDraft && term) {
      try {
        const resp = await createRule({
          ruleType: 'TERM',
          canonical: term,
          language: pendingTermForm.language || 'ZH',
          summary: `来自审读选词：${term}`,
        })
        const createdRuleId = String((resp as any)?.ruleId || '').trim()
        if (createdRuleId) {
          setMetaPickCreatedRuleId(createdRuleId)
          navigate(`/app/admin/sensitive/rules/${encodeURIComponent(createdRuleId)}`)
          setMetaPickPostSubmitOpen(false)
          return
        }
      } catch (error) {
        dispatchToast(error instanceof Error ? error.message : '创建 TERM 规则草稿失败', 'error')
      }
    }
    const params = new URLSearchParams({
      create: '1',
      prefillType: 'TERM',
      prefillCanonical: term,
      prefillLanguage: pendingTermForm.language || 'ZH',
    })
    navigate(`/app/admin/sensitive/rules?${params.toString()}`)
    setMetaPickPostSubmitOpen(false)
  }, [metaPickCreateRuleDraft, metaPickCreatedRuleId, metaPickCreatedTerm, navigate, pendingTermForm.language])

  const handleSearchRulesAfterPending = useCallback(() => {
    const term = metaPickCreatedTerm.trim()
    navigate(`/app/admin/sensitive/rules?q=${encodeURIComponent(term)}`)
    setMetaPickPostSubmitOpen(false)
  }, [metaPickCreatedTerm, navigate])

  const handleAddManualRisk = useCallback(async () => {
    if (!bookId || !Number.isFinite(taskId)) return
    const term = manualRiskTerm.trim()
    const locationField = manualRiskLocationField.trim()
    const metadataMode = manualRiskDraftSource === 'METADATA_SELECTION' && Boolean(metadataSelectionDraft)
    const metadataDraft = metadataMode ? metadataSelectionDraft : null
    if (!term) {
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '请填写敏感要素', variant: 'error' } }))
      return
    }
    if (!manualRiskDimension) {
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '请选择敏感维度', variant: 'error' } }))
      return
    }
    if (!manualRiskReasonCode) {
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '请选择命中原因', variant: 'error' } }))
      return
    }
    const dedupKey = buildEvidenceDedupKey({
      termMain: term,
      dimension: manualRiskDimension,
      level: manualRiskLevel,
      elementType: manualEvidenceElementType,
    })
    const hasDup = evidenceFacts.some((fact) => {
      const elementType = getEvidenceElementType(fact)
      const dimension = getEvidenceCategory(fact)
      const level = (fact.level as RiskFactLevel) || manualRiskLevel
      const termMain = fact.termMain || ''
      return buildEvidenceDedupKey({ termMain, dimension, level, elementType }) === dedupKey
    })
    if (hasDup) {
      const confirmed = window.confirm('证据池已存在相同要素，仍要新增吗？')
      if (!confirmed) return
    }
    const locationJson = metadataMode
      ? {
        source: 'METADATA',
        field: metadataDraft?.fieldKey,
        fieldKey: metadataDraft?.fieldKey,
        fieldLabel: metadataDraft?.fieldLabel,
        selectionText: metadataDraft?.selectionText,
        context: metadataDraft?.context,
      }
      : buildManualLocationJson(taskId, bookId)
    if (!locationJson) {
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '缺少位置信息，暂不支持手工新增，请联系开发', variant: 'error' } }))
      return
    }
    setManualRiskLoading(true)
    try {
      const resolvedLanguage = metadataMode ? resolveMetaLanguage() : null
      const evidenceJson: Record<string, unknown> = {
        source: metadataMode ? 'METADATA_SELECTION' : 'MANUAL',
        dimension: manualRiskDimension,
        reasonCode: manualRiskReasonCode || null,
        elementType: metadataMode ? 'TERM' : manualEvidenceElementType,
        note: manualRiskNote.trim() || null,
        locationField: metadataMode ? metadataDraft?.fieldKey : locationField || null,
      }
      if (metadataMode) {
        evidenceJson.language = resolvedLanguage
        evidenceJson.fieldKey = metadataDraft?.fieldKey
        evidenceJson.fieldLabel = metadataDraft?.fieldLabel
        evidenceJson.selectionText = metadataDraft?.selectionText
      }
      const resp = await apiPost<{ riskFact?: RiskFact; item?: RiskFact; fact?: RiskFact }>(`/api/books/${bookId}/risk-facts`, {
        taskId,
        dimension: manualRiskDimension,
        termMain: term,
        level: manualRiskLevel,
        note: manualRiskNote.trim(),
        type: 'TEXT',
        locationJson,
        evidenceJson,
      })
      const created = resp?.riskFact || resp?.item || resp?.fact
      const newRiskFactId = created?.id ? String(created.id) : null
      logAudit('CREATE', 'TEXT', term, `新增证据：${term}`)
      setManualRiskTerm('')
      setManualRiskNote('')
      setManualEvidenceElementType('TERM')
      setManualRiskDimension('')
      setManualRiskReasonCode('')
      setManualRiskLocationField('')
      setManualRiskDraftSource('MANUAL')
      setEvidenceDrawerOpen(false)
      if (metadataMode && newRiskFactId) {
        setMetaPickRiskFactId(newRiskFactId)
      }
      if (metadataMode && !metaPickPendingAfterEvidence) {
        setMetadataSelectionDraft(null)
      }
      setEvidenceTab('TEXT')
      setEvidenceDimensionFilter('全部')
      setNewlyCreatedEvidence({
        id: created?.id,
        type: 'TEXT',
        termMain: term,
        dimension: manualRiskDimension,
      })
      await reloadRiskFacts()
      if (metadataMode && newRiskFactId && metaPickPendingAfterEvidence?.payload) {
        try {
          const frozenBinding = metaPickPendingAfterEvidence.binding
          if (!isValidPendingBinding(frozenBinding)) {
            dispatchToast('入库信息丢失，请重新选词提交', 'error')
            setMetaPickPendingAfterEvidence(null)
            setMetadataSelectionDraft(null)
          } else {
            await postPendingElement(
              newRiskFactId,
              metaPickPendingAfterEvidence.payload,
              metaPickPendingAfterEvidence.elementType,
              frozenBinding,
            )
            dispatchToast('证据已创建；元素草稿已入库，请前往规则库发布后生效。', 'success')
            setMetaPickCreatedTerm(metaPickPendingAfterEvidence.elementType === 'TERM' ? (pendingTermForm.term.trim() || metadataSelectionDraft?.selectionText || '') : (metadataSelectionDraft?.selectionText || ''))
            setMetaPickCreateRuleDraft(false)
            setMetaPickPostSubmitOpen(true)
            setMetaPickPendingAfterEvidence(null)
            setMetaPickRiskFactId(newRiskFactId)
            setMetadataSelectionDraft(null)
          }
        } catch (error) {
          dispatchToast(error instanceof Error ? error.message : '提交入库失败', 'error')
          setMetaPickPendingAfterEvidence(null)
          setMetadataSelectionDraft(null)
        }
      }
    } catch (error) {
      const raw = error instanceof Error ? error.message : '新增敏感信息失败'
      const message = raw.toLowerCase().includes('location')
        ? '缺少位置信息，暂不支持手工新增，请联系开发'
        : raw
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant: 'error' } }))
    } finally {
      setManualRiskLoading(false)
    }
  }, [
    bookId,
    evidenceFacts,
    logAudit,
    manualEvidenceElementType,
    manualRiskDimension,
    manualRiskLevel,
    manualRiskNote,
    manualRiskLocationField,
    manualRiskReasonCode,
    manualRiskTerm,
    manualRiskDraftSource,
    metadataSelectionDraft,
    metaPickPendingAfterEvidence,
    isValidPendingBinding,
    postPendingElement,
    reloadRiskFacts,
    resolveMetaLanguage,
    taskId,
  ])

  const startEditManualRisk = useCallback((fact: RiskFact) => {
    const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
    const source = typeof evidence?.source === 'string' && evidence.source === 'MACHINE_LEAD' ? 'MACHINE_LEAD' : 'MANUAL'
    setEditingRiskId(fact.id)
    setEditingEvidenceElementType(normalizeEvidenceElementType(evidence?.elementType))
    setEditingEvidenceCategory(getEvidenceCategory(fact))
    setEditingEvidenceReasonCode(typeof evidence?.reasonCode === 'string' ? evidence.reasonCode : '')
    setEditingRiskTerm(fact.termMain || '')
    setEditingRiskLevel((fact.level as RiskFactLevel) || 'MEDIUM')
    setEditingRiskNote(typeof evidence?.note === 'string' ? evidence?.note : '')
    setEditingRiskLocationField(getEvidenceLocationField(fact))
    setEditingEvidenceSource(source)
    setEditingLeadSnapshot(getLeadSnapshot(fact))
    setEditingLeadHitKey(typeof evidence?.leadHitKey === 'string' ? evidence?.leadHitKey : null)
    setEditingLeadRuleId(typeof evidence?.leadRuleId === 'string' ? evidence?.leadRuleId : null)
  }, [])

  const cancelEditManualRisk = useCallback(() => {
    setEditingRiskId(null)
    setEditingRiskTerm('')
    setEditingRiskNote('')
    setEditingRiskLocationField('')
    setEditingEvidenceSource('MANUAL')
    setEditingEvidenceCategory('未分类')
    setEditingEvidenceReasonCode('')
    setEditingEvidenceElementType('TERM')
    setEditingLeadSnapshot(null)
    setEditingLeadHitKey(null)
    setEditingLeadRuleId(null)
  }, [])

  const saveEditManualRisk = useCallback(async () => {
    if (!bookId || !Number.isFinite(taskId) || !editingRiskId) return
    const term = editingRiskTerm.trim()
    if (!term) {
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '请填写敏感要素', variant: 'error' } }))
      return
    }
    setManualRiskLoading(true)
    try {
      const evidenceJson: Record<string, unknown> = {
        source: editingEvidenceSource,
        dimension: editingEvidenceCategory.trim() || '未分类',
        reasonCode: editingEvidenceReasonCode || null,
        elementType: editingEvidenceElementType,
        note: editingRiskNote.trim() || null,
        ...(editingRiskLocationField ? { locationField: editingRiskLocationField } : {}),
      }
      if (editingEvidenceSource === 'MACHINE_LEAD') {
        if (editingLeadHitKey) evidenceJson.leadHitKey = editingLeadHitKey
        if (editingLeadRuleId) evidenceJson.leadRuleId = editingLeadRuleId
      }
      await apiPatch(`/api/books/${bookId}/risk-facts/${editingRiskId}`, {
        taskId,
        dimension: editingEvidenceCategory.trim() || '未分类',
        termMain: term,
        level: editingRiskLevel,
        note: editingRiskNote.trim(),
        type: 'TEXT',
        evidenceJson,
      })
      logAudit('UPDATE', 'TEXT', editingRiskId, `修改证据：${term}`)
      cancelEditManualRisk()
      await reloadRiskFacts()
    } catch (error) {
      const message = error instanceof Error ? error.message : '修改敏感信息失败'
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant: 'error' } }))
    } finally {
      setManualRiskLoading(false)
    }
  }, [
    bookId,
    cancelEditManualRisk,
    editingEvidenceCategory,
    editingEvidenceElementType,
    editingEvidenceReasonCode,
    editingEvidenceSource,
    editingLeadHitKey,
    editingLeadRuleId,
    editingLeadSnapshot,
    editingRiskId,
    editingRiskLevel,
    editingRiskLocationField,
    editingRiskNote,
    editingRiskTerm,
    logAudit,
    reloadRiskFacts,
    taskId,
  ])

  const deleteManualRisk = useCallback(async (fact: RiskFact) => {
    if (!bookId || !Number.isFinite(taskId)) return
    const confirmed = window.confirm('确认删除该敏感信息吗？删除后会保留记录。')
    if (!confirmed) return
    setManualRiskLoading(true)
    try {
      await apiDelete(`/api/books/${bookId}/risk-facts/${fact.id}?taskId=${taskId}`)
      if (getEvidenceSource(fact) === 'MACHINE_LEAD') {
        const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
        const leadKey = typeof evidence?.leadHitKey === 'string' ? evidence?.leadHitKey : ''
        if (leadKey) {
          setOptimisticLeadKeys((prev) => {
            const next = new Set(prev)
            next.delete(leadKey)
            return next
          })
        }
      }
      if (editingRiskId === fact.id) cancelEditManualRisk()
      const deleteScope: EvidenceAuditEntry['scope'] = fact.type === 'IMAGE' ? 'IMAGE' : 'TEXT'
      const deleteSummary = fact.type === 'IMAGE'
        ? `删除图片证据：${fact.termMain || '未命名证据'}`
        : `删除文本证据：${fact.termMain || '未命名证据'}`
      logAudit('DELETE', deleteScope, fact.id, deleteSummary)
      await reloadRiskFacts()
    } catch (error) {
      const message = error instanceof Error ? error.message : '删除敏感信息失败'
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant: 'error' } }))
    } finally {
      setManualRiskLoading(false)
    }
  }, [bookId, cancelEditManualRisk, editingRiskId, logAudit, reloadRiskFacts, taskId])

  const createImageEvidenceRiskFact = useCallback(async (asset: BookAsset) => {
    if (!bookId || !Number.isFinite(taskId)) return
    if (asset.role === 'METADATA' && asset.type === 'COVER') return
    if (!imageEvidenceDimension) {
      dispatchToast('请先选择图片证据维度', 'error')
      return
    }
    if (!imageEvidenceType) {
      dispatchToast('请先选择位置特征', 'error')
      return
    }
    const existing = imageEvidenceFacts.some((fact) => getImageEvidenceAssetId(fact) === String(asset.id))
    if (existing) {
      dispatchToast('该图片已在证据池中', 'info')
      return
    }
    try {
      const resp = await apiPost<{ riskFact?: RiskFact; item?: RiskFact; fact?: RiskFact }>(`/api/books/${bookId}/risk-facts`, {
        taskId,
        type: 'IMAGE',
        termMain: '图片证据',
        dimension: imageEvidenceDimension,
        level: 'LOW',
        assetId: asset.id,
        locationJson: { source: 'IMAGE', assetId: asset.id },
        evidenceJson: {
          source: 'MANUAL',
          type: 'IMAGE',
          assetId: asset.id,
          url: asset.url || null,
          storageKey: asset.storageKey || null,
          imageType: imageEvidenceType,
          dimension: imageEvidenceDimension,
          dimensionLv1: imageEvidenceDimension,
          dimensionLv2: imageEvidenceReasonCode || null,
          reasonCode: imageEvidenceReasonCode || null,
          note: imageEvidenceNote.trim() || null,
        },
      })
      const created = resp?.riskFact || resp?.item || resp?.fact
      logAudit('CREATE', 'IMAGE', asset.id, `新增图片证据：${imageEvidenceDimension || '未分类'}`, imageEvidenceDimension)
      setImageEvidenceNote('')
      setEvidenceDrawerOpen(false)
      setEvidenceTab('IMAGE')
      setEvidenceDimensionFilter('全部')
      setNewlyCreatedEvidence({
        id: created?.id,
        type: 'IMAGE',
        assetId: String(asset.id),
      })
      await reloadAll()
    } catch (error) {
      dispatchToast(error instanceof Error ? error.message : '新增图片证据失败', 'error')
    }
  }, [bookId, imageEvidenceDimension, imageEvidenceFacts, imageEvidenceNote, imageEvidenceReasonCode, imageEvidenceType, logAudit, reloadAll, taskId])

  const deleteImageEvidenceFact = useCallback(async (fact: RiskFact) => {
    if (!bookId || !Number.isFinite(taskId) || decisionDisabledReason) return
    const confirmed = window.confirm('确认删除该图片证据吗？删除后证据记录不可恢复。')
    if (!confirmed) return
    try {
      await apiDelete(`/api/books/${bookId}/risk-facts/${fact.id}?taskId=${taskId}`)
      if (getEvidenceSource(fact) === 'MACHINE_LEAD') {
        const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
        const leadKey = typeof evidence?.leadHitKey === 'string' ? evidence.leadHitKey : ''
        if (leadKey) {
          setOptimisticLeadKeys((prev) => {
            const next = new Set(prev)
            next.delete(leadKey)
            return next
          })
        }
      }
      logAudit('DELETE', 'IMAGE', fact.id, `删除图片证据：${fact.termMain || '未命名'}`)
      await reloadRiskFacts()
    } catch (error) {
      dispatchToast(error instanceof Error ? error.message : '删除图片证据失败', 'error')
    }
  }, [bookId, decisionDisabledReason, logAudit, reloadRiskFacts, taskId])

  const openEvidenceDrawer = useCallback((mode: 'TEXT' | 'IMAGE') => {
    setEvidenceDrawerMode(mode)
    setEvidenceDrawerOpen(true)
    setManualRiskDraftSource('MANUAL')
  }, [])

  const closeEvidenceDrawer = useCallback(() => {
    setEvidenceDrawerOpen(false)
    setMetadataSelectionDraft(null)
    setMetaPickPendingAfterEvidence(null)
    setManualRiskDraftSource('MANUAL')
    setPendingSubmitEnabled(false)
  }, [])

  return (
    <div className="review-new-page assessment-page">
      <div className="review-new-header">
        <div>
          <div className="page-title">风险评估</div>
          <div className="small">任务 #{Number.isFinite(taskId) ? taskId : '未知'} / ISBN: {bookId || '未解析'}</div>
        </div>
        <div className="row" style={{ gap: 8, alignItems: 'center' }}>
          {taskErr && <div className="page-error small">{taskErr}</div>}
          <button className="ghostButton" onClick={() => navigate('/app/order/pending')}>
            返回
          </button>
        </div>
      </div>

      <div className="task-summary-bar">
        <div className="task-summary-row">
          <span className="task-summary-item">任务来源：{taskSourceText || '—'}</span>
          <span className="task-summary-item">任务类型：{taskTypeText || '—'}</span>
          <span className="task-summary-item">生成时间：{taskCreatedAtText || '—'}</span>
        </div>
        <div className="task-summary-row">
          <span className="task-summary-sub-item">任务状态：{taskStatusText || '—'}</span>
          <span className="task-summary-sub-item">线索 {leadCount} 条</span>
          <span className="task-summary-sub-item">证据 {textEvidenceCount + imageEvidenceCount} 条</span>
        </div>
      </div>

      <div className="assessment-grid">
        <div className="assessment-main">
          <section className="review-section metadata-card" style={{ position: 'relative' }} ref={metadataRef}>
            <div className="metadata-cover" style={{ position: 'relative' }}>
              {coverAsset ? (
                <button className="cover-thumb" onClick={() => openViewer(coverAsset)}>
                  <SecureImage src={resolveAssetUrl(coverAsset.url)} alt="封面" mode="thumb" />
                </button>
              ) : coverUrls.length > 0 ? (
                <div className="cover-carousel">
                  <button className="cover-thumb" onClick={() => setCoverViewerIndex(coverIndex)}>
                    <SecureImage src={resolveAssetUrl(coverUrls[coverIndex])} alt="封面" mode="thumb" />
                  </button>
                  {coverUrls.length > 1 && (
                    <div className="book-metadata-carousel">
                      <button
                        type="button"
                        className="ghostButton"
                        disabled={coverIndex === 0}
                        onClick={() => setCoverIndex((prev) => Math.max(0, prev - 1))}
                      >
                        上一张
                      </button>
                      <div className="book-metadata-carousel-indicators">
                        {coverUrls.map((url, index) => (
                          <button
                            key={`${url}-${index}`}
                            type="button"
                            className={`book-metadata-carousel-dot ${index === coverIndex ? 'active' : ''}`}
                            onClick={() => setCoverIndex(index)}
                            aria-label={`切换到第${index + 1}张`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        className="ghostButton"
                        disabled={coverIndex >= coverUrls.length - 1}
                        onClick={() => setCoverIndex((prev) => Math.min(coverUrls.length - 1, prev + 1))}
                      >
                        下一张
                      </button>
                    </div>
                  )}
                  {coverUrls.length > 1 && (
                    <div className="small muted">第 {coverIndex + 1} / {coverUrls.length} 张</div>
                  )}
                </div>
              ) : (
                <div className="cover-placeholder">暂无封面</div>
              )}
            </div>
            <div className="metadata-info">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div className="small muted">元数据</div>
                <MetaPickMode
                  enabled={metaPickMode}
                  disabled={evidenceDrawerOpen || metaPickPendingOpen}
                  metadataRef={metadataRef}
                  onToggle={() => {
                    setMetaPickMode((prev) => !prev)
                    setMetaPickHintOpen(false)
                  }}
                  onSelection={handleMetaPickSelection}
                  onSelectionError={(message) => dispatchToast(message, 'error')}
                />
              </div>
              <div className="metadata-title" data-meta-field={META_FIELD_KEYS.书名} data-meta-label="书名">
                {titleText}
              </div>
              <div className="metadata-contributors">
                {authorText && renderMetaRow('作者', authorText, renderFieldRiskIcon(authorFieldHits), META_FIELD_KEYS.作者)}
                {editorText && renderMetaRow('编者', editorText, undefined, META_FIELD_KEYS.编者)}
                {translatorText && renderMetaRow('译者', translatorText, undefined, META_FIELD_KEYS.译者)}
              </div>
              {metaRows.length > 0 && (
                <div className="metadata-grid" style={{ marginTop: 8 }}>
                  {metaRows.map((row) => (
                    <div key={row.label}>{renderMetaRow(row.label, row.value, row.suffix, row.fieldKey)}</div>
                  ))}
                </div>
              )}
            </div>
            <div className="metadata-bottom">
              <MetaPickTextBlock label="内容简介" fieldKey={META_FIELD_KEYS.内容简介} value={summaryText} />
              <div className="metadata-divider" />
              <MetaPickTextBlock label="作者简介" fieldKey={META_FIELD_KEYS.作者简介} value={authorIntroText} />
              <div className="metadata-divider" />
              <MetaPickTextBlock label="目录/摘要" fieldKey={META_FIELD_KEYS['目录/摘要']} value={catalogText} />
              <div className="metadata-divider" />
              <MetaPickTextBlock label="其他" fieldKey={META_FIELD_KEYS.其他} value={otherIntroText} />
              <div className="metadata-divider" />
              <MetaPickTextBlock label="版本信息" fieldKey={META_FIELD_KEYS.版本信息} value={versionInfoText} />
            </div>
          </section>

          {renderMachineReviewTabs()}

          <section className="review-section evidence-section">
            <div className="section-title">证据</div>
            <div className="evidence-summary softPanel">
              <div className="evidence-summary-row">
                <div className="summary-main">共 {textEvidenceCount + imageEvidenceCount} 条</div>
                <div className="summary-time">更新时间：{latestEvidenceTime ? formatTokyoDateTime(latestEvidenceTime) : '—'}</div>
              </div>
              <div className="summary-sub">证据风险等级分布：高 {evidenceRiskStats.HIGH} · 中 {evidenceRiskStats.MEDIUM} · 低 {evidenceRiskStats.LOW}</div>
            </div>

            <div className="evidence-scroll">
              <div className="evidence-scroll-header">
                <div className="evidence-toolbar">
                  <div className="tabs">
                    <button className={`tab ${evidenceTab === 'TEXT' ? 'active' : ''}`} onClick={() => setEvidenceTab('TEXT')}>
                      文本证据（{textEvidenceCount}）
                    </button>
                    <button className={`tab ${evidenceTab === 'IMAGE' ? 'active' : ''}`} onClick={() => setEvidenceTab('IMAGE')}>
                      图片证据（{imageEvidenceCount}）
                    </button>
                  </div>
                  <div className="evidence-actions">
                    <details className="evidence-add-menu">
                      <summary className="btn btn-primary">+ 新增证据</summary>
                      <div className="evidence-add-menu-list">
                        <button
                          type="button"
                          onClick={(event) => {
                            openEvidenceDrawer('TEXT')
                            event.currentTarget.closest('details')?.removeAttribute('open')
                          }}
                        >
                          新增文本证据
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            openEvidenceDrawer('IMAGE')
                            event.currentTarget.closest('details')?.removeAttribute('open')
                          }}
                        >
                          新增图片证据
                        </button>
                      </div>
                    </details>
                    <button className="btn btn-ghost" type="button" onClick={() => setAuditOpen(true)}>
                      查看操作记录
                    </button>
                  </div>
                </div>

                <div className="pill-list">
                  {evidenceDimensions.map((dimension) => (
                    <button
                      key={dimension}
                      className={`pill ${evidenceDimensionFilter === dimension ? 'active' : ''}`}
                      onClick={() => setEvidenceDimensionFilter(dimension)}
                    >
                      {dimension}
                    </button>
                  ))}
                </div>
              </div>

              {evidenceTab === 'TEXT' ? (
                <>
                  {riskErr && <div className="small page-error">{riskErr}</div>}
                  {filteredTextEvidence.length === 0 ? (
                    <div className="small muted">暂无文本证据。</div>
                  ) : (
                    <div className="evidence-card-list">
                      {filteredTextEvidence.map((fact) => {
                        const source = getEvidenceSource(fact)
                        const isLead = source === 'MACHINE_LEAD'
                        const isEditing = editingRiskId === fact.id
                        const elementType = getEvidenceElementType(fact)
                        const level = (fact.level as RiskFactLevel) || 'LOW'
                        const dimension = getEvidenceCategory(fact)
                        const locationField = getEvidenceLocationField(fact)
                        const createdByLabel = resolveCreatedByLabel(fact, currentUser)
                        const leadSnapshot = getLeadSnapshot(fact)
                        const contextShort = leadSnapshot && typeof leadSnapshot.contextShort === 'string' ? leadSnapshot.contextShort : ''
                        const note = getEvidenceNote(fact)
                        const excerpt = contextShort || note
                        const title = isLead ? `来自线索：${fact.termMain || '命中项'}` : fact.termMain || '未命名证据'
                        const sourceLabel = isLead ? '线索导入' : '人工添加'
                        return (
                          <div
                            key={fact.id}
                            id={`evidence-${fact.id}`}
                            data-evidence-id={fact.id}
                            className={`evidence-card ${isLead ? 'is-lead' : ''}`}
                          >
                            {isEditing ? (
                              <div className="evidence-edit">
                                <div className="evidence-edit-row">
                                  <div className="evidence-edit-label">
                                    <span>来源：</span>
                                    <span className={`evidence-tag ${isLead ? 'tag-lead' : 'tag-manual'}`}>
                                      {isLead ? EVIDENCE_SOURCE_LABELS.MACHINE_LEAD : EVIDENCE_SOURCE_LABELS.MANUAL}
                                    </span>
                                  </div>
                                  {isLead && <div className="small muted">来源于机审线索（溯源只读）</div>}
                                  <div className="evidence-edit-label">
                                    <span>要素：</span>
                                    {isLead ? (
                                      <span className="small">{fact.termMain || '未命名'}</span>
                                    ) : (
                                      <input
                                        className="input"
                                        value={editingRiskTerm}
                                        onChange={(e) => setEditingRiskTerm(e.target.value)}
                                        placeholder="要素"
                                      />
                                    )}
                                  </div>
                                </div>
                                <div className="evidence-edit-grid">
                                  <label>
                                    <span>元素类别</span>
                                    <select
                                      className="select"
                                      value={editingEvidenceElementType}
                                      onChange={(e) => setEditingEvidenceElementType(e.target.value as EvidenceElementType)}
                                    >
                                      {EVIDENCE_ELEMENT_OPTIONS.map((option) => (
                                        <option key={option} value={option}>{EVIDENCE_ELEMENT_LABELS[option]}</option>
                                      ))}
                                    </select>
                                  </label>
                                  <label>
                                    <span>证据等级</span>
                                    <select
                                      className="select"
                                      value={editingRiskLevel}
                                      onChange={(e) => setEditingRiskLevel(e.target.value as RiskFactLevel)}
                                    >
                                      <option value="HIGH">高</option>
                                      <option value="MEDIUM">中</option>
                                      <option value="LOW">低</option>
                                    </select>
                                  </label>
                                  <label>
                                    <span>证据维度</span>
                                    <input
                                      className="input"
                                      value={editingEvidenceCategory}
                                      onChange={(e) => setEditingEvidenceCategory(e.target.value)}
                                      list="evidence-dimension-options"
                                      placeholder="例如：政治/历史"
                                    />
                                  </label>
                                </div>
                                <label style={{ marginTop: 8 }}>
                                  <span>备注</span>
                                  <textarea
                                    className="textarea"
                                    rows={2}
                                    value={editingRiskNote}
                                    onChange={(e) => setEditingRiskNote(e.target.value)}
                                    placeholder="可选"
                                  />
                                </label>
                                <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
                                  <button className="btn btn-secondary" type="button" onClick={cancelEditManualRisk}>取消</button>
                                  <button className="btn btn-primary" type="button" onClick={saveEditManualRisk} disabled={manualRiskLoading}>
                                    保存
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="evidence-card-header">
                                  <div>
                                    <div className="evidence-card-title">{title}</div>
                                    <div className="evidence-card-tags">
                                      <span className="pill muted">{dimension}</span>
                                      <span className="pill muted">{formatEvidenceElementType(elementType)}</span>
                                    </div>
                                  </div>
                                  <span className={`badge level-${String(level).toLowerCase()}`}>{formatRiskLevel(level)}</span>
                                </div>
                                {excerpt && (
                                  <details className="evidence-card-excerpt">
                                    <summary>查看证据正文</summary>
                                    <div className="small">{excerpt}</div>
                                  </details>
                                )}
                                <div className="evidence-card-meta">
                                  <span>来源：{sourceLabel}</span>
                                  {locationField && <span>命中位置：{locationField}</span>}
                                  <span>添加人：{createdByLabel}</span>
                                </div>
                                <div className="evidence-card-actions">
                                  <button className="btn btn-ghost" type="button" onClick={() => startEditManualRisk(fact)}>
                                    编辑
                                  </button>
                                  <button className="btn btn-ghost" type="button" onClick={() => deleteManualRisk(fact)}>
                                    删除
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {assetsErr && <div className="small page-error">{assetsErr}</div>}
                  {loadingAssets && <div className="small">加载中…</div>}
                  {filteredImageEvidenceItems.length === 0 ? (
                    <div className="small muted">暂无图片证据。</div>
                  ) : (
                    <div className="image-evidence-grid">
                      {filteredImageEvidenceItems.map(({ fact, asset, dimension }) => {
                        const imageUrl = resolveAssetUrl(getImageEvidenceUrl(fact, asset))
                        const level = (fact.level as RiskFactLevel) || 'LOW'
                        const displayName = '图片证据'
                        const createdByLabel = resolveCreatedByLabel(fact, currentUser)
                        const imageType = getImageEvidenceType(fact)
                        return (
                          <div key={fact.id} id={`evidence-${fact.id}`} data-evidence-id={fact.id} className="image-evidence-card">
                            {asset && imageUrl ? (
                              <button className="image-evidence-thumb" onClick={() => openViewer(asset)}>
                                <SecureImage src={imageUrl} alt={displayName} className="image-evidence-thumb-image" mode="thumb" />
                              </button>
                            ) : (
                              <div className="image-evidence-thumb small muted">图片资源缺失</div>
                            )}
                            <span className={`badge level-${String(level).toLowerCase()} image-evidence-badge`}>{formatRiskLevel(level)}</span>
                            <div className="image-evidence-meta">
                              <span>{displayName}</span>
                              <span className="small muted" title={`维度：${dimension}`}>维度：{dimension}</span>
                              <span className="small muted">位置特征：{imageType}</span>
                              <span className="small muted">添加人：{createdByLabel}</span>
                            </div>
                            <div className="image-evidence-actions">
                              <button className="btn btn-ghost" type="button" disabled={Boolean(decisionDisabledReason)} onClick={() => deleteImageEvidenceFact(fact)}>
                                删除
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </div>

        <aside className="assessment-decision">
          {Number.isFinite(taskId) && (
            <DecisionDock taskId={taskId} task={task} onTaskChanged={reloadTask} evidenceFacts={evidenceFacts} />
          )}
        </aside>
      </div>

      <MetaPickHint
        open={metaPickHintOpen}
        rect={metaPickHintRect}
        selectionText={metadataSelectionDraft?.selectionText || ''}
        onAddEvidence={handleAddEvidenceFromHint}
        onAddPending={handleAddPendingFromHint}
        onClose={() => setMetaPickHintOpen(false)}
      />

      {metaPickPendingOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onMouseDown={() => setMetaPickPendingOpen(false)}>
          <div className="modal-card" style={{ width: 'min(720px, 100%)' }} onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">加入识别元素（草稿）</div>
              <button className="btn btn-ghost" type="button" onClick={() => setMetaPickPendingOpen(false)}>关闭</button>
            </div>
            <div className="modal-body">
              <div className="evidence-summary softPanel" style={{ marginBottom: 16 }}>
                <div className="summary-main">{metadataSelectionDraft?.selectionText || ''}</div>
                <div className="summary-sub">来源字段：{metadataSelectionDraft?.fieldLabel || '—'}</div>
              </div>
              <label className="evidence-field">
                <span>元素类型</span>
                <select
                  className="select"
                  value={pendingElementType}
                  onChange={(e) => setPendingElementType(e.target.value as PendingElementType)}
                >
                  <option value="TERM">单一词</option>
                  <option value="COOCCURRENCE">组合词</option>
                  <option value="ENTITY">主体</option>
                  <option value="THEME">主题</option>
                </select>
              </label>

              {pendingElementType === 'TERM' && (
                <div className="evidence-form-grid">
                  <label className="evidence-field">
                    <span>term</span>
                    <input
                      className="input"
                      value={pendingTermForm.term}
                      onChange={(e) => setPendingTermForm((prev) => ({ ...prev, term: e.target.value }))}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>语言</span>
                    <select
                      className="select"
                      value={pendingTermForm.language}
                      onChange={(e) => setPendingTermForm((prev) => ({ ...prev, language: e.target.value }))}
                    >
                      <option value="ZH">中文</option>
                      <option value="EN">英文</option>
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>风险维度</span>
                    <select
                      className="select"
                      value={pendingTermForm.dimension}
                      onChange={(e) => {
                        const next = e.target.value
                        setPendingTermForm((prev) => ({ ...prev, dimension: next, reasonCode: '' }))
                      }}
                    >
                      <option value="">请选择</option>
                      {DIMENSION_OPTIONS.map((dimension) => (
                        <option key={dimension} value={dimension}>{dimension}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>命中原因</span>
                    <select
                      className="select"
                      value={pendingTermForm.reasonCode}
                      onChange={(e) => setPendingTermForm((prev) => ({ ...prev, reasonCode: e.target.value }))}
                      disabled={!pendingTermForm.dimension}
                    >
                      <option value="">请选择</option>
                      {pendingTermForm.dimension && getReasonOptions(pendingTermForm.dimension).map((reason) => (
                        <option key={reason} value={reason}>{reason}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>风险等级</span>
                    <select
                      className="select"
                      value={pendingTermForm.level}
                      onChange={(e) => setPendingTermForm((prev) => ({ ...prev, level: e.target.value as RiskFactLevel }))}
                    >
                      <option value="HIGH">高</option>
                      <option value="MEDIUM">中</option>
                      <option value="LOW">低</option>
                    </select>
                  </label>
                </div>
              )}

              {pendingElementType === 'COOCCURRENCE' && (
                <div className="evidence-form-grid">
                  <label className="evidence-field">
                    <span>anchor</span>
                    <input
                      className="input"
                      value={pendingCooccurrenceForm.anchor}
                      onChange={(e) => setPendingCooccurrenceForm((prev) => ({ ...prev, anchor: e.target.value }))}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>slop</span>
                    <input
                      className="input"
                      type="number"
                      value={pendingCooccurrenceForm.slop}
                      onChange={(e) => setPendingCooccurrenceForm((prev) => ({ ...prev, slop: Number(e.target.value) }))}
                    />
                  </label>
                  <label className="evidence-field" style={{ gridColumn: '1 / -1' }}>
                    <span>companions（换行/逗号分隔）</span>
                    <textarea
                      className="textarea"
                      rows={2}
                      value={pendingCooccurrenceForm.companionsText}
                      onChange={(e) => setPendingCooccurrenceForm((prev) => ({ ...prev, companionsText: e.target.value }))}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>风险等级</span>
                    <select
                      className="select"
                      value={pendingCooccurrenceForm.level}
                      onChange={(e) => setPendingCooccurrenceForm((prev) => ({ ...prev, level: e.target.value as RiskFactLevel }))}
                    >
                      <option value="HIGH">高</option>
                      <option value="MEDIUM">中</option>
                      <option value="LOW">低</option>
                    </select>
                  </label>
                </div>
              )}

              {pendingElementType === 'ENTITY' && (
                <div className="evidence-form-grid">
                  <label className="evidence-field">
                    <span>name</span>
                    <input
                      className="input"
                      value={pendingEntityForm.name}
                      onChange={(e) => setPendingEntityForm((prev) => ({ ...prev, name: e.target.value }))}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>type</span>
                    <select
                      className="select"
                      value={pendingEntityForm.type}
                      onChange={(e) => setPendingEntityForm((prev) => ({ ...prev, type: e.target.value }))}
                    >
                      <option value="CONTRIBUTOR">作者/贡献者</option>
                      <option value="PUBLISHER">出版社</option>
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>aliases</span>
                    <textarea
                      className="textarea"
                      rows={2}
                      value={pendingEntityForm.aliasesText}
                      onChange={(e) => setPendingEntityForm((prev) => ({ ...prev, aliasesText: e.target.value }))}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>风险维度</span>
                    <select
                      className="select"
                      value={pendingEntityForm.dimension}
                      onChange={(e) => {
                        const next = e.target.value
                        setPendingEntityForm((prev) => ({ ...prev, dimension: next, reasonCode: '' }))
                      }}
                    >
                      <option value="">请选择</option>
                      {DIMENSION_OPTIONS.map((dimension) => (
                        <option key={dimension} value={dimension}>{dimension}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>命中原因</span>
                    <select
                      className="select"
                      value={pendingEntityForm.reasonCode}
                      onChange={(e) => setPendingEntityForm((prev) => ({ ...prev, reasonCode: e.target.value }))}
                      disabled={!pendingEntityForm.dimension}
                    >
                      <option value="">请选择</option>
                      {pendingEntityForm.dimension && getReasonOptions(pendingEntityForm.dimension).map((reason) => (
                        <option key={reason} value={reason}>{reason}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>风险等级</span>
                    <select
                      className="select"
                      value={pendingEntityForm.level}
                      onChange={(e) => setPendingEntityForm((prev) => ({ ...prev, level: e.target.value as RiskFactLevel }))}
                    >
                      <option value="HIGH">高</option>
                      <option value="MEDIUM">中</option>
                      <option value="LOW">低</option>
                    </select>
                  </label>
                </div>
              )}

              {pendingElementType === 'THEME' && (
                <div className="evidence-form-grid">
                  <label className="evidence-field">
                    <span>code</span>
                    <input
                      className="input"
                      value={pendingThemeForm.code}
                      onChange={(e) => setPendingThemeForm((prev) => ({ ...prev, code: e.target.value }))}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>name</span>
                    <input
                      className="input"
                      value={pendingThemeForm.name}
                      onChange={(e) => setPendingThemeForm((prev) => ({ ...prev, name: e.target.value }))}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>description</span>
                    <textarea
                      className="textarea"
                      rows={2}
                      value={pendingThemeForm.description}
                      onChange={(e) => setPendingThemeForm((prev) => ({ ...prev, description: e.target.value }))}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>风险维度</span>
                    <select
                      className="select"
                      value={pendingThemeForm.dimension}
                      onChange={(e) => {
                        const next = e.target.value
                        setPendingThemeForm((prev) => ({ ...prev, dimension: next, reasonCode: '' }))
                      }}
                    >
                      <option value="">请选择</option>
                      {DIMENSION_OPTIONS.map((dimension) => (
                        <option key={dimension} value={dimension}>{dimension}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>命中原因</span>
                    <select
                      className="select"
                      value={pendingThemeForm.reasonCode}
                      onChange={(e) => setPendingThemeForm((prev) => ({ ...prev, reasonCode: e.target.value }))}
                      disabled={!pendingThemeForm.dimension}
                    >
                      <option value="">请选择</option>
                      {pendingThemeForm.dimension && getReasonOptions(pendingThemeForm.dimension).map((reason) => (
                        <option key={reason} value={reason}>{reason}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>风险等级</span>
                    <select
                      className="select"
                      value={pendingThemeForm.level}
                      onChange={(e) => setPendingThemeForm((prev) => ({ ...prev, level: e.target.value as RiskFactLevel }))}
                    >
                      <option value="HIGH">高</option>
                      <option value="MEDIUM">中</option>
                      <option value="LOW">低</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" type="button" onClick={handleSubmitPendingElement}>
                提交入库
              </button>
            </div>
          </div>
        </div>
      )}

      {viewer && (
        <AssetViewerModal state={viewer} onClose={() => setViewer(null)} onChanged={handleViewerChanged} disabledReason={decisionDisabledReason} />
      )}
      {leadEvidenceDrawerOpen && leadEvidenceHit && (
        <div className="drawer-backdrop" role="dialog" aria-modal="true">
          <div className="drawer-panel">
            <div className="drawer-header">
              <div>
                <div className="drawer-title">转为证据</div>
                <div className="small muted">以下为机审原始判断，仅用于溯源参考</div>
              </div>
              <button className="btn btn-ghost" type="button" disabled={leadEvidencePending} onClick={closeLeadEvidenceDrawer}>
                关闭
              </button>
            </div>
            <div className="drawer-body">
              <div className="drawer-section">
                <div className="section-title">线索原始信息（只读）</div>
                <div className="small">机审维度：{getHitDimension(leadEvidenceHit)}</div>
                <div className="small">机审等级：{formatRiskLevel(riskLevelOfHit(leadEvidenceHit, leadEvidenceRuleId ? ruleMetaMap.get(leadEvidenceRuleId) || null : null))}</div>
                <div className="small">命中原因：{getHitReasonCode(leadEvidenceHit)}</div>
                <div className="small">规则：{leadEvidenceRuleId || '—'} · {leadEvidenceRuleVersion || '—'}</div>
                <div className="drawer-context">
                  <div className="small muted">上下文</div>
                  <div className="drawer-context-text">
                    {leadContext.text ? (
                      leadShowHighlight ? <HighlightedText text={leadContext.text} highlights={leadHighlightRanges} /> : leadContext.text
                    ) : '暂无上下文'}
                  </div>
                  {!leadShowHighlight && leadContext.text && (
                    <div className="small muted">{leadContext.reason || '坐标不足，已降级纯文本'}</div>
                  )}
                </div>
              </div>

              <div className="drawer-section">
                <div className="section-title">证据字段（可编辑纠偏）</div>
                <div className="drawer-form-grid">
                  <label>
                    <span>证据维度</span>
                    <input
                      className="input"
                      list="evidence-dimension-options"
                      value={leadEvidenceCategory}
                      onChange={(e) => setLeadEvidenceCategory(e.target.value)}
                    />
                  </label>
                  <label>
                    <span>证据等级</span>
                    <select
                      className="select"
                      value={leadEvidenceLevel}
                      onChange={(e) => setLeadEvidenceLevel(e.target.value as RiskFactLevel)}
                    >
                      <option value="HIGH">高</option>
                      <option value="MEDIUM">中</option>
                      <option value="LOW">低</option>
                    </select>
                  </label>
                  <label>
                    <span>元素类别</span>
                    <select
                      className="select"
                      value={leadEvidenceElementType}
                      onChange={(e) => setLeadEvidenceElementType(e.target.value as EvidenceElementType)}
                    >
                      {EVIDENCE_ELEMENT_OPTIONS.map((option) => (
                        <option key={option} value={option}>{EVIDENCE_ELEMENT_LABELS[option]}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>要素</span>
                    <input className="input" value={getHitTerm(leadEvidenceHit)} disabled />
                  </label>
                </div>
                <label style={{ marginTop: 8 }}>
                  <span>备注</span>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={leadEvidenceNote}
                    onChange={(e) => setLeadEvidenceNote(e.target.value)}
                    placeholder="可选"
                  />
                </label>
              </div>
            </div>
            <div className="drawer-footer">
              <button className="btn btn-secondary" type="button" disabled={leadEvidencePending} onClick={closeLeadEvidenceDrawer}>
                取消
              </button>
              <button className="btn btn-primary" type="button" disabled={leadEvidencePending} onClick={handleSubmitLeadEvidence}>
                {leadEvidencePending ? '加入中…' : '加入证据'}
              </button>
            </div>
          </div>
        </div>
      )}
      {evidenceDrawerOpen && (
        <div className="drawer-backdrop" role="dialog" aria-modal="true">
          <div className="drawer-panel drawer-panel-wide">
            <div className="drawer-header">
              <div className="drawer-title">{evidenceDrawerMode === 'TEXT' ? '新增文本证据' : '新增图片证据'}</div>
              <button className="btn btn-ghost" type="button" onClick={closeEvidenceDrawer}>
                关闭
              </button>
            </div>
            <div className="drawer-body">
              {evidenceDrawerMode === 'TEXT' ? (
                <div className="evidence-form">
                  {metadataSelectionDraft && (
                    <div className="alert alert-info">
                      元数据选词：{metadataSelectionDraft.fieldLabel} · {metadataSelectionDraft.selectionText}
                    </div>
                  )}
                  <div className="evidence-form-grid">
                    <label className="evidence-field">
                      <span>要素</span>
                      <input
                        className="input"
                        value={manualRiskTerm}
                        onChange={(e) => setManualRiskTerm(e.target.value)}
                        placeholder="输入命中项/要素"
                      />
                    </label>
                    <label className="evidence-field">
                      <span>元素类别</span>
                      <select
                        className="select"
                        value={manualEvidenceElementType}
                        onChange={(e) => setManualEvidenceElementType(e.target.value as EvidenceElementType)}
                      >
                        {EVIDENCE_ELEMENT_OPTIONS.map((option) => (
                          <option key={option} value={option}>{EVIDENCE_ELEMENT_LABELS[option]}</option>
                        ))}
                      </select>
                    </label>
                    {metadataSelectionDraft && (
                      <label className="evidence-field">
                        <span>语种</span>
                        <select
                          className="select"
                          value={metaPickLanguageMode}
                          onChange={(e) => setMetaPickLanguageMode(e.target.value as MetaPickLanguageMode)}
                        >
                          <option value="AUTO">自动</option>
                          <option value="ZH">中文</option>
                          <option value="EN">英文</option>
                          <option value="UNKNOWN">未知</option>
                        </select>
                      </label>
                    )}
                    <label className="evidence-field">
                      <span>证据等级</span>
                      <select
                        className="select"
                        value={manualRiskLevel}
                        onChange={(e) => setManualRiskLevel(e.target.value as RiskFactLevel)}
                      >
                        <option value="HIGH">高</option>
                        <option value="MEDIUM">中</option>
                        <option value="LOW">低</option>
                      </select>
                    </label>
                    <label className="evidence-field">
                      <span>敏感维度（一级）</span>
                      <select
                        className="select"
                        value={manualRiskDimension}
                        onChange={(e) => {
                          const next = e.target.value
                          setManualRiskDimension(next)
                          setManualRiskReasonCode('')
                        }}
                      >
                        <option value="">请选择</option>
                        {DIMENSION_OPTIONS.map((dimension) => (
                          <option key={dimension} value={dimension}>{dimension}</option>
                        ))}
                      </select>
                    </label>
                    <label className="evidence-field">
                      <span>命中原因（二级）</span>
                      <select
                        className="select"
                        value={manualRiskReasonCode}
                        onChange={(e) => setManualRiskReasonCode(e.target.value)}
                        disabled={!manualRiskDimension}
                      >
                        <option value="">请选择</option>
                        {manualRiskDimension && getReasonOptions(manualRiskDimension).map((reason) => (
                          <option key={reason} value={reason}>{reason}</option>
                        ))}
                      </select>
                    </label>
                    <label className="evidence-field">
                      <span>命中位置</span>
                      <select
                        className="select"
                        value={manualRiskLocationField}
                        onChange={(e) => setManualRiskLocationField(e.target.value)}
                      >
                        <option value="">请选择</option>
                        {LEAD_PLACE_OPTIONS.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <datalist id="evidence-dimension-options">
                    {DIMENSION_OPTIONS.map((dimension) => (
                      <option key={dimension} value={dimension} />
                    ))}
                  </datalist>
                  <label className="evidence-field" style={{ marginTop: 8 }}>
                    <span>备注</span>
                    <textarea
                      className="textarea"
                      rows={2}
                      value={manualRiskNote}
                      onChange={(e) => setManualRiskNote(e.target.value)}
                      placeholder="可选"
                    />
                  </label>
                  <button className="btn btn-primary" type="button" onClick={handleAddManualRisk} disabled={manualRiskLoading}>
                    {manualRiskLoading ? '保存中…' : '新增证据'}
                  </button>
                </div>
              ) : (
                <div className="image-evidence-panel">
                  <div className="evidence-form">
                    <div className="evidence-form-title">图片证据维度</div>
                    <div className="evidence-form-grid">
                      <label className="evidence-field">
                        <span>类型（位置特征）</span>
                        <select
                          className="select"
                          value={imageEvidenceType}
                          onChange={(e) => setImageEvidenceType(e.target.value)}
                        >
                          {IMAGE_EVIDENCE_TYPE_OPTIONS.map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </label>
                      <label className="evidence-field">
                        <span>一级维度（必填）</span>
                        <select
                          className="select"
                          value={imageEvidenceDimension}
                          onChange={(e) => {
                            const next = e.target.value
                            setImageEvidenceDimension(next)
                            setImageEvidenceReasonCode('')
                          }}
                        >
                          <option value="">请选择</option>
                          {DIMENSION_OPTIONS.map((dimension) => (
                            <option key={dimension} value={dimension}>{dimension}</option>
                          ))}
                        </select>
                      </label>
                      <label className="evidence-field">
                        <span>二级维度（可选）</span>
                        <select
                          className="select"
                          value={imageEvidenceReasonCode}
                          onChange={(e) => setImageEvidenceReasonCode(e.target.value)}
                          disabled={!imageEvidenceDimension}
                        >
                          <option value="">请选择</option>
                          {imageEvidenceDimension && getReasonOptions(imageEvidenceDimension).map((reason) => (
                            <option key={reason} value={reason}>{reason}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="evidence-field" style={{ marginTop: 8 }}>
                      <span>备注（可选）</span>
                      <textarea
                        className="textarea"
                        rows={2}
                        value={imageEvidenceNote}
                        onChange={(e) => setImageEvidenceNote(e.target.value)}
                        placeholder="可选"
                      />
                    </label>
                  </div>
                  {Number.isFinite(taskId) && bookId && (
                    <UploadPanel
                      taskId={taskId}
                      bookId={bookId}
                      onUploaded={reloadAll}
                      disabledReason={imageEvidenceDisabledReason}
                      existingAssetUrls={[...taskAssets, ...bookAssets].map((asset) => asset.url)}
                      onAssetCreated={createImageEvidenceRiskFact}
                      fixedRole="EVIDENCE"
                      hideRoleSelect
                      allowCoverUpload={false}
                      fixedType="OTHER"
                      hideTypeSelect
                      roleLabelOverride="图片证据"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {leadHistoryOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card modal-card-large">
            <div className="modal-header">
              <div className="modal-title">历史线索（含已失效）</div>
              <button className="btn btn-ghost" type="button" onClick={() => setLeadHistoryOpen(false)}>
                关闭
              </button>
            </div>
            <div className="modal-body">
              <div className="history-filters">
                <label>
                  <span>状态</span>
                  <select value={leadHistoryStatusFilter} onChange={(event) => setLeadHistoryStatusFilter(event.target.value as LeadStatus | 'ALL')}>
                    <option value="ALL">全部</option>
                    <option value="UNHANDLED">未处理</option>
                    <option value="CONVERTED">已转证据</option>
                    <option value="FALSE_POSITIVE">误报</option>
                    <option value="DEPRECATED">已失效</option>
                  </select>
                </label>
                <label>
                  <span>维度</span>
                  <select value={leadHistoryDimensionFilter} onChange={(event) => setLeadHistoryDimensionFilter(event.target.value)}>
                    {leadDimensions.map((dimension) => (
                      <option key={dimension} value={dimension}>{dimension}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="history-list">
                {historyLeadCards.length === 0 && <div className="small muted">暂无历史线索。</div>}
                {historyLeadCards.map((item) => {
                  const location = item.locations[0]
                  const statusText = item.status === 'DEPRECATED'
                    ? '已失效'
                    : item.status === 'FALSE_POSITIVE'
                      ? '误报'
                      : item.status === 'CONVERTED'
                        ? '已转证据'
                        : '未处理'
                  const timeText = item.convertedAt || item.feedbackAt
                  return (
                    <div key={item.key} className="history-item">
                      <div className="history-item-title">{item.term}</div>
                      <div className="small muted">维度：{item.dimension} · 状态：{statusText}</div>
                      {location && (
                        <div className="small">命中位置：{location.place} · {location.text ? `${location.text.slice(0, 60)}${location.text.length > 60 ? '…' : ''}` : '—'}</div>
                      )}
                      {item.status === 'FALSE_POSITIVE' && item.falsePositiveNote && (
                        <div className="small">误报备注：{item.falsePositiveNote}</div>
                      )}
                      {timeText && <div className="small muted">时间：{formatTokyoDateTime(timeText)}</div>}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}
      {isExplainOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card modal-card-large">
            <div className="modal-header">
              <div className="modal-title">命中解释（归一化）</div>
              <button className="btn btn-ghost" type="button" onClick={() => setIsExplainOpen(false)}>
                关闭
              </button>
            </div>
            <div className="modal-body">
              {loadingExplain && <div className="small muted">加载中…</div>}
              {!loadingExplain && (() => {
                const finding = selectedFindingDetail
                const normalization = toRecord(finding?.normalizationJson)
                const hit = toRecord(normalization?.hit)
                const hitMatch = toRecord(hit?.match)
                const ruleEvidence = toRecord(hit?.ruleEvidence)
                const listEvidence = toRecord(hit?.listEvidence)
                const matrixEvidence = toRecord(hit?.matrixEvidence)
                const locator = toRecord(hit?.locator)
                const span = toRecord(locator?.span)
                const decisionSummary = toRecord(finding?.decisionSummary)
                const decisionEvidence = toRecord(decisionSummary?.evidence)

                const matchKind = hitMatch?.matchKind || normalization?.matchSource || 'UNKNOWN'
                const matchedText = hitMatch?.matchedText || normalization?.matchedText || '—'
                const canonical = hitMatch?.canonical || normalization?.canonical || '—'
                const language = hitMatch?.language || normalization?.language || '—'

                const ruleId = String(finding?.ruleId || ruleEvidence?.ruleId || '').trim() || null
                const ruleType = String(ruleEvidence?.ruleType || finding?.ruleType || '').trim() || '—'
                const ruleTrack = String(ruleEvidence?.ruleTrack || '').trim() || '—'

                const listType = String(ruleEvidence?.listType || listEvidence?.listType || '').trim() || '—'
                const decisionSemantic = String(ruleEvidence?.decisionSemantic || listEvidence?.effect || '').trim() || '—'
                const matchKey = String(ruleEvidence?.matchKey || listEvidence?.matchKey || '').trim() || '—'
                const source = String(ruleEvidence?.source || listEvidence?.source || '').trim() || '—'
                const listId = ruleEvidence?.listId ?? listEvidence?.listId ?? listEvidence?.groupId ?? null

                const locatorSnippet = String(locator?.snippet || '').trim() || null
                const locatorSourceScope = String(locator?.sourceScope || '').trim() || null
                const locatorLevel = String(locator?.locatorLevel || '').trim() || null

                const hasNormalization = Boolean(normalization)
                const hasHit = Boolean(hit)
                const hasDecisionSummary = Boolean(decisionSummary?.decision || decisionSummary?.reason)

                return (
                  <>
                    {hasDecisionSummary && (
                      <div className="history-item" style={{ marginBottom: 12 }}>
                        <div className="history-item-title">决策摘要</div>
                        <div className="small">decision：{mapDecisionLabel(decisionSummary?.decision)}</div>
                        <div className="small">reason：{String(decisionSummary?.reason || 'UNKNOWN')}</div>
                        {decisionEvidence && (
                          <details style={{ marginTop: 6 }}>
                            <summary className="small">evidence（展开）</summary>
                            <pre className="decision-history-json">{JSON.stringify(decisionEvidence, null, 2)}</pre>
                          </details>
                        )}
                      </div>
                    )}

                    {ruleId && (
                      <div className="history-item" style={{ marginBottom: 12 }}>
                        <div className="history-item-title">规则关联</div>
                        <div className="small">
                          ruleId：
                          <Link to={`/app/admin/sensitive/rules/${encodeURIComponent(ruleId)}`} style={{ marginLeft: 4 }}>
                            {ruleId}
                          </Link>
                          <Link to={`/app/admin/sensitive/rules/${encodeURIComponent(ruleId)}#references`} style={{ marginLeft: 12 }}>
                            查看引用元素
                          </Link>
                        </div>
                      </div>
                    )}

                    {!hasNormalization && (
                      <div className="history-item">
                        <div className="small muted">该命中生成于归一化解释落库前</div>
                      </div>
                    )}

                    {hasNormalization && (
                      <div className="history-item">
                        {!hasHit && <div className="small muted">该结果来自历史数据结构，解释字段可能不完整。</div>}
                        <div className="history-item-title">命中解释（归一化）</div>

                        <div className="small" style={{ marginTop: 8, fontWeight: 600 }}>命中归因（hit-first）</div>
                        <div className="small">matchKind：{String(matchKind)}</div>
                        <div className="small">matchedText：{String(matchedText)}</div>
                        <div className="small">canonical：{String(canonical)}</div>
                        <div className="small">language：{String(language)}</div>
                        {!hitMatch && (
                          <div className="small muted">来源：{mapMatchSourceLabel(normalization?.matchSource)}</div>
                        )}

                        <div className="small" style={{ marginTop: 10, fontWeight: 600 }}>规则证据</div>
                        <div className="small">ruleTrack：{ruleTrack}</div>
                        <div className="small">ruleType：{ruleType}</div>

                        {(toUpperText(ruleType) === 'LIST' || toUpperText(ruleTrack) === 'AUTHORITATIVE_METADATA') && (
                          <div style={{ marginTop: 4 }}>
                            <div className="small">listType：{listType}</div>
                            <div className="small">decisionSemantic：{decisionSemantic}</div>
                            <div className="small">matchKey：{matchKey}</div>
                            <div className="small">source：{source}</div>
                            <div className="small">listId：{listId == null ? '—' : String(listId)}</div>
                          </div>
                        )}

                        {toUpperText(ruleType) === 'MATRIX' && (
                          <div style={{ marginTop: 4 }}>
                            <div className="small">relation：{String(ruleEvidence?.relation || matrixEvidence?.relation || 'CO_OCCURRENCE')}</div>
                            <div className="small">elements：</div>
                            <pre className="decision-history-json">{JSON.stringify(ruleEvidence?.elements || matrixEvidence?.elements || null, null, 2)}</pre>
                            <div className="small">conditions：</div>
                            <pre className="decision-history-json">{JSON.stringify(ruleEvidence?.conditions || matrixEvidence?.conditions || null, null, 2)}</pre>
                          </div>
                        )}

                        <div className="small" style={{ marginTop: 10, fontWeight: 600 }}>定位信息</div>
                        <div className="small">snippet：{locatorSnippet || String(normalization?.matchedText || '—')}</div>
                        <div className="small">sourceScope：{locatorSourceScope || '—'}</div>
                        <div className="small">locatorLevel：{locatorLevel || '—'}</div>
                        <div className="small">
                          span：{span?.start != null || span?.end != null ? `${String(span?.start ?? '—')} - ${String(span?.end ?? '—')}` : '—'}
                        </div>

                        {normalization?.matchedBy && <div className="small" style={{ marginTop: 8 }}>匹配方式：{String(normalization.matchedBy)}</div>}
                        {normalization?.strategyVersion && <div className="small muted">策略版本：{String(normalization.strategyVersion)}</div>}
                        {normalization?.hansEngine && (
                          <div className="small muted">
                            简繁引擎：{String(normalization.hansEngine) === 'opencc-js' ? 'OpenCC（opencc-js）' : 'Fallback'}
                          </div>
                        )}
                        {selectedHitFindingId != null && <div className="small muted">Finding ID：{selectedHitFindingId}</div>}
                      </div>
                    )}
                  </>
                )
              })()}
            </div>
          </div>
        </div>
      )}


      {metaPickPostSubmitOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onMouseDown={() => setMetaPickPostSubmitOpen(false)}>
          <div className="modal-card" style={{ width: 'min(640px, 100%)' }} onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">识别元素已保存为草稿</div>
              <button className="btn btn-ghost" type="button" onClick={() => setMetaPickPostSubmitOpen(false)}>关闭</button>
            </div>
            <div className="modal-body">
              <div className="small">该操作不会立即影响机审。下一步请在过滤规则库中创建/调整规则并发布规则集。</div>
              <div className="small" style={{ marginTop: 6 }}>加入元素只是让系统“能识别”这个词；要影响机审，需要创建规则并发布规则集。</div>
              {metaPickCreatedTerm && (
                <label className="row" style={{ marginTop: 10, gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={metaPickCreateRuleDraft}
                    onChange={(e) => setMetaPickCreateRuleDraft(e.target.checked)}
                  />
                  <span className="small">同时创建 TERM 规则草稿（默认不勾选）</span>
                </label>
              )}
              <div className="row" style={{ marginTop: 12, gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn btn-primary" type="button" onClick={handleCreateOrViewRuleDraftAfterPending}>
                  {metaPickCreatedRuleId ? '查看规则草稿' : '创建 TERM 规则草稿（推荐）'}
                </button>
                <button className="btn btn-ghost" type="button" onClick={handleSearchRulesAfterPending}>去规则库搜索</button>
                <button className="btn btn-ghost" type="button" onClick={() => setMetaPickPostSubmitOpen(false)}>知道了</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {auditOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card modal-card-large">
            <div className="modal-header">
              <div className="modal-title">证据操作记录</div>
              <button className="btn btn-ghost" type="button" onClick={() => setAuditOpen(false)}>
                关闭
              </button>
            </div>
            <div className="modal-body">
              {/* TODO(audit): 后端接口契约建议：
                  GET /api/audit/evidence?taskId=:taskId -> { items: [{ id, action, scope, targetId, summary, actor, createdAt, extra }] }
                  POST /api/audit/evidence { taskId, action, scope, targetId, summary, actor, extra }
              */}
              <div className="alert alert-info">
                仅记录本次会话内的操作，刷新页面后将清空。请接入后端审计接口以持久化历史记录。
              </div>
              <div className="history-list">
                {auditTrail.length === 0 && <div className="small muted">暂无操作记录。</div>}
                {auditTrail.map((entry) => (
                  <div key={entry.id} className="history-item">
                    <div className="history-item-title">{entry.summary}</div>
                    <div className="small muted">
                      动作：{entry.action} · 类型：{entry.scope} · 操作人：{entry.actor} · 时间：{formatTokyoDateTime(entry.createdAt)}
                    </div>
                    {entry.extra && <div className="small">{entry.extra}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {coverViewerIndex != null && coverUrls[coverViewerIndex] && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="image-viewer-card">
            <div className="image-viewer-header">
              <span>封面预览</span>
              <button type="button" className="btn btn-ghost" onClick={() => setCoverViewerIndex(null)}>关闭</button>
            </div>
            <SecureImage
              className="image-viewer-image"
              src={resolveAssetUrl(coverUrls[coverViewerIndex])}
              alt={`封面${coverViewerIndex + 1}`}
              mode="viewer"
            />
            {coverUrls.length > 1 && (
              <div className="image-viewer-controls">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={coverViewerIndex === 0}
                  onClick={() => setCoverViewerIndex((prev) => (prev == null ? 0 : Math.max(0, prev - 1)))}
                >
                  上一张
                </button>
                <div className="small muted">第 {coverViewerIndex + 1} / {coverUrls.length} 张</div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={coverViewerIndex >= coverUrls.length - 1}
                  onClick={() => setCoverViewerIndex((prev) => (prev == null ? 0 : Math.min(coverUrls.length - 1, prev + 1)))}
                >
                  下一张
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default NewReviewPage
