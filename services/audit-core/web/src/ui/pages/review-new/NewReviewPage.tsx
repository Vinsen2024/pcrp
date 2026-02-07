import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode.react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, apiUpload } from '../../../api/client'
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
  ReviewDecisionEventItem,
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
import { HitEvidencePanel } from './modules/hit/HitEvidencePanel'
import { HitCard, type HitCardLockConfig } from './modules/hit/HitCard'
import { HighlightedText, type HighlightRange } from './modules/hit/HighlightedText'
import { DIMENSION_OPTIONS, getReasonOptions } from '../admin-sensitive/riskDimensions'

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
  scanResult: ScanResult
  decision?: DecisionLayer
}

type MachineReviewTab = 'SELF' | 'PLATFORM'

const RISK_DIMENSIONS = ['领导人', '主权', '政治', '历史', '宗教', '暴恐', '色情', '低俗', '性别'] as const
const EVIDENCE_DIMENSION_OPTIONS = DIMENSION_OPTIONS.flatMap((dimension) =>
  getReasonOptions(dimension).map((reason) => `${dimension} / ${reason}`),
)

const LOCKED_UI = {
  showCopyEvidence: false,
  showRuleParams: false,
  showCoordinatesDetail: false,
  showRuleMetaExtra: false,
  showDebugInfo: false,
  showLegacyDetailPanel: false,
  showStatusFilters: false,
  showReasonFilters: false,
  showLegacyList: false,
} as const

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

type DecisionEventsResponse = {
  ok: true
  items: ReviewDecisionEventItem[]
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

function roleTypeText(asset: BookAsset) {
  return `${ROLE_LABEL[asset.role]} / ${TYPE_LABEL[asset.type]}`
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

type ReviewSummary = {
  total: number
  confirmed: number
  unhandled: number
  falsePositive: number
  riskCounts: Record<'HIGH' | 'MEDIUM' | 'LOW', number>
  overallRisk: 'HIGH' | 'MEDIUM' | 'LOW' | null
  deprecatedCount: number
}

function computeReviewSummary(
  contentHits: Array<{ hit: ScanHit; ruleId: string | null; ruleMeta: RuleMetaItem | null }>,
  assessmentHitStatusMap: Record<string, 'CONFIRMED' | 'FALSE_POSITIVE'>,
  ruleMetaMap: Map<string, RuleMetaItem>,
  riskLevelFn: (hit: ScanHit, ruleMeta?: RuleMetaItem | null) => 'HIGH' | 'MEDIUM' | 'LOW',
): ReviewSummary {
  let total = 0
  let confirmed = 0
  let unhandled = 0
  let falsePositive = 0
  let highestRank = 0
  const riskCounts: Record<'HIGH' | 'MEDIUM' | 'LOW', number> = { HIGH: 0, MEDIUM: 0, LOW: 0 }
  let deprecatedCount = 0

  contentHits.forEach(({ hit, ruleId, ruleMeta }) => {
    total += 1
    const hitKey = toAssessmentHitIdentityKey(hit)
    const mappedStatus = assessmentHitStatusMap[hitKey]
    const status: 'CONFIRMED' | 'FALSE_POSITIVE' | 'UNHANDLED' = mappedStatus ? mappedStatus : 'UNHANDLED'
    if (status === 'CONFIRMED') confirmed += 1
    if (status === 'FALSE_POSITIVE') falsePositive += 1
    if (status === 'UNHANDLED') unhandled += 1

    const meta = ruleMeta || (ruleId ? ruleMetaMap.get(ruleId) || null : null)
    const level = riskLevelFn(hit, meta)
    riskCounts[level] += 1
    highestRank = Math.max(highestRank, levelRank(level))

    if (meta?.status === 'DEPRECATED') deprecatedCount += 1
  })

  const overallRisk = highestRank === 0 ? null : highestRank === levelRank('HIGH')
    ? 'HIGH'
    : highestRank === levelRank('MEDIUM')
      ? 'MEDIUM'
      : 'LOW'

  return { total, confirmed, unhandled, falsePositive, riskCounts, overallRisk, deprecatedCount }
}

function getMatchedValue(hit: ScanHit) {
  const locationValue = hit.location?.value
  if (typeof locationValue === 'string' && locationValue.trim()) return locationValue.trim()
  return hit.termMain || hit.term || '命中项'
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

function formatDateOnly(dateStr: string | null | undefined) {
  if (!dateStr) return '—'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function formatRuleStatus(status: RuleMetaStatus | undefined) {
  return status === 'DEPRECATED' ? '已停用' : '生效中'
}

type EvidenceElementType = 'TERM' | 'ENTITY' | 'TOPIC'

function normalizeEvidenceElementType(value: unknown): EvidenceElementType {
  if (value === 'ENTITY') return 'ENTITY'
  if (value === 'TOPIC') return 'TOPIC'
  return 'TERM'
}

function formatEvidenceElementType(value: EvidenceElementType) {
  if (value === 'ENTITY') return '主体'
  if (value === 'TOPIC') return '主题'
  return '敏感词'
}

function formatRiskLevel(level: RiskFactLevel | string | null | undefined) {
  if (level === 'HIGH') return '高'
  if (level === 'MEDIUM') return '中'
  if (level === 'LOW') return '低'
  return '—'
}

function getEvidenceCategory(fact: RiskFact) {
  const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
  const raw = evidence?.category ?? (fact as Record<string, unknown>).category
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

function buildManualLocationJson(taskId: number, bookId: string) {
  if (!Number.isFinite(taskId) || !bookId) return null
  return {
    source: 'MANUAL',
    taskId,
    bookId,
  }
}

function normalizeEvidenceKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function buildEvidenceDedupKey({
  termMain,
  category,
  level,
  elementType,
}: {
  termMain: string
  category: string
  level: RiskFactLevel
  elementType: EvidenceElementType
}) {
  return [
    normalizeEvidenceKey(termMain),
    normalizeEvidenceKey(category),
    level,
    elementType,
  ].join('::')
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
  return hit.category || '未分类'
}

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

function toAssessmentHitIdentityKey(hit: ScanHit) {
  const chapter = hit.chapter ?? getLocationMetaValue(hit.location, 'chapter') ?? ''
  const page = hit.page ?? getLocationMetaValue(hit.location, 'page') ?? ''
  const paragraph = hit.paragraph ?? getLocationMetaValue(hit.location, 'paragraph') ?? ''
  return [
    normalizeKeyPart(hit.category),
    normalizeKeyPart(hit.termMain || hit.term),
    normalizeKeyPart(hit.field || hit.location?.field),
    normalizeKeyPart(hit.span?.start),
    normalizeKeyPart(hit.span?.end),
    normalizeKeyPart(chapter),
    normalizeKeyPart(page),
    normalizeKeyPart(paragraph),
  ].join('::')
}

function toPersistedFindingIdentityKey(finding: MachineReviewFinding) {
  return [
    normalizeKeyPart(finding.category),
    normalizeKeyPart(finding.term),
    normalizeKeyPart(finding.field),
    normalizeKeyPart(finding.offsetStart),
    normalizeKeyPart(finding.offsetEnd),
    normalizeKeyPart(finding.chapter),
    normalizeKeyPart(finding.page),
    normalizeKeyPart(finding.paragraph),
  ].join('::')
}

function dispatchToast(message: string, variant: 'success' | 'error' | 'info' = 'info') {
  window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant } }))
}

function normalizeFeedbackFromResponse(
  payload: unknown,
  status: 'CONFIRMED' | 'FALSE_POSITIVE'
): MachineReviewFeedback {
  const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null
  const feedbackRaw = (record?.feedback && typeof record.feedback === 'object' ? record.feedback : record?.item && typeof record.item === 'object' ? (record.item as Record<string, unknown>).feedback : null) as Record<string, unknown> | null
  return {
    id: Number(feedbackRaw?.id || Date.now()),
    reviewer: String(feedbackRaw?.reviewer || 'CURRENT_USER'),
    status: String(feedbackRaw?.status || status) === 'FALSE_POSITIVE' ? 'FALSE_POSITIVE' : 'CONFIRMED',
    note: feedbackRaw?.note == null ? null : String(feedbackRaw.note),
    createdAt: String(feedbackRaw?.createdAt || new Date().toISOString()),
  }
}

function isEntityHit(hit: ScanHit) {
  return hit.type === 'ENTITY'
}

function isThemeHit(hit: ScanHit) {
  return hit.type === 'THEME'
}

function isMetadataHit(hit: ScanHit) {
  return isEntityHit(hit) || isThemeHit(hit)
}

function formatDecisionAction(action: DecisionAction | undefined) {
  if (action === 'AUTO_PASS') return '自动通过'
  if (action === 'AUTO_BLOCK') return '自动拦截'
  return '无自动裁决'
}

function formatDecisionEventLine(event: ReviewDecisionEventItem) {
  if (event.kind === 'LIST_DECISION' && event.stillMatches === false) {
    return `${formatDateOnly(event.occurredAt)} 起不再命中（配置变更）`
  }
  const actionLabel = event.action === 'AUTO_PASS' ? '自动通过' : event.action === 'AUTO_BLOCK' ? '自动拦截' : '无动作'
  const listLabel = event.listType === 'WHITE' ? '白名单' : '黑名单'
  return `${formatDateTime(event.occurredAt)} ${actionLabel}（${listLabel}：${event.groupName}）`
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

type UploadActionType = 'cover' | 'content'

type UploadPanelProps = {
  taskId: number
  bookId: string
  onUploaded: () => Promise<void> | void
  disabledReason?: string | null
  existingAssetUrls?: string[]
}

function UploadPanel({ taskId, bookId, onUploaded, disabledReason, existingAssetUrls = [] }: UploadPanelProps) {
  const [session, setSession] = useState<UploadSessionResp | null>(null)
  const [sessionErr, setSessionErr] = useState<string | null>(null)
  const [role, setRole] = useState<BookAssetRole>('CONTENT')
  const [type, setType] = useState<BookAssetType>('ILLUSTRATION')
  const [uploading, setUploading] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)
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
    const file = fileRef.current?.files?.[0]
    if (!file) return
    const currentSession = await ensureSession()
    if (!currentSession) return

    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const attachment = await apiUpload<{ url: string }>(`/api/upload-sessions/${currentSession.sessionId}/files-multipart`, form)
      const payloadRole: BookAssetRole = actionType === 'cover' ? 'METADATA' : role
      const payloadType: BookAssetType = actionType === 'cover' ? 'COVER' : type
      await apiPost(`/api/books/${bookId}/assets`, {
        taskId,
        role: payloadRole,
        type: payloadType,
        source: actionType === 'cover' ? 'UPLOAD' : 'UPLOAD',
        url: attachment.url,
      })
      if (fileRef.current) fileRef.current.value = ''
      await onUploaded()
    } finally {
      setUploading(false)
    }
  }, [bookId, ensureSession, isDisabled, onUploaded, role, taskId, type])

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
        <button className="btn btn-secondary" disabled={uploading || isDisabled} title={disabledReason || ''} onClick={() => handleUpload('cover')}>
          上传封面
        </button>
        <button className="btn btn-ghost" disabled={uploading || isDisabled} title={disabledReason || ''} onClick={openQrModal}>
          扫码上传
        </button>
      </div>
      <div className="asset-upload-row">
        <label className="asset-upload-field">
          <span>用途</span>
          <select value={role} disabled={isDisabled} onChange={(e) => setRole(e.target.value as BookAssetRole)}>
            <option value="CONTENT">内容证据</option>
            <option value="EVIDENCE">现场证据</option>
          </select>
        </label>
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
        {session && (
          <div className="asset-upload-session small">会话有效期至：{new Date(session.expireAt).toLocaleString()}</div>
        )}
      </div>
      {isDisabled && disabledReason && <div className="small" style={{ color: '#b45309' }}>{disabledReason}</div>}
      {sessionErr && <div className="asset-upload-error small">{sessionErr}</div>}
      {qrOpen && session && (
        <QrUploadModal
          session={session}
          taskId={taskId}
          bookId={bookId}
          role={role}
          type={type}
          existingAssetUrls={existingAssetUrls}
          onClose={() => setQrOpen(false)}
          onUploaded={onUploaded}
        />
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
  existingAssetUrls?: string[]
  onClose: () => void
  onUploaded: () => Promise<void> | void
}

function QrUploadModal({ session, taskId, bookId, role, type, existingAssetUrls = [], onClose, onUploaded }: QrUploadModalProps) {
  const [files, setFiles] = useState<{ id: number; url: string }[]>([])
  const processedIdsRef = useRef<Set<number>>(new Set())
  const existingUrlsRef = useRef<Set<string>>(new Set(existingAssetUrls))

  useEffect(() => {
    existingUrlsRef.current = new Set(existingAssetUrls)
  }, [existingAssetUrls])

  const loadFiles = useCallback(async () => {
    const list = await apiGet<{ id: number; url: string }[]>(`/api/upload-sessions/${session.sessionId}/files`)
    setFiles(list)
    return list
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
        await apiPost(`/api/books/${bookId}/assets`, {
          taskId,
          role,
          type,
          source: 'QR_UPLOAD',
          url: file.url,
        })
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
  }, [bookId, loadFiles, onUploaded, role, taskId, type])

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title">扫码上传（{ROLE_LABEL[role]} / {TYPE_LABEL[type]}）</div>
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
                <img key={file.id} src={resolveAssetUrl(file.url)} alt="扫码上传" />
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
  return (
    <button className={`asset-card ${isMock ? 'is-mock' : ''}`} onClick={() => onOpen(asset, isMock)}>
      <div className="asset-card-thumb">
        <img src={resolveAssetUrl(asset.url)} alt={roleTypeText(asset)} />
      </div>
      <div className="asset-card-meta">
        <div className="asset-card-title">
          <span>{roleTypeText(asset)}</span>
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

  return (
    <div className="assets-panel">
      <div className="assets-panel-section">
        <div className="assets-panel-title">内容证据</div>
        <div className="assets-panel-grid">
          {grouped.CONTENT.map((asset) => (
            <AssetCard key={asset.id} asset={asset} onOpen={onOpen} />
          ))}
          {grouped.CONTENT.length === 0 && mockAssets.map((asset) => (
            <AssetCard key={asset.id} asset={asset} isMock onOpen={onOpen} />
          ))}
        </div>
      </div>
      <div className="assets-panel-section">
        <div className="assets-panel-title">现场证据</div>
        <div className="assets-panel-grid">
          {grouped.EVIDENCE.map((asset) => (
            <AssetCard key={asset.id} asset={asset} onOpen={onOpen} />
          ))}
          {grouped.EVIDENCE.length === 0 && mockAssets.map((asset) => (
            <AssetCard key={`mock-${asset.id}`} asset={asset} isMock onOpen={onOpen} />
          ))}
          {grouped.EVIDENCE.length === 0 && mockAssets.length === 0 && assets.length === 0 && (
            <div className="small">暂无现场证据</div>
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
        <img className="annotation-image" src={resolveAssetUrl(asset.url)} alt={roleTypeText(asset)} />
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
          <div className="modal-title">{roleTypeText(asset)}</div>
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

type TextClampBlockProps = {
  label: string
  value: string
}

function TextClampBlock({ label, value }: TextClampBlockProps) {
  const [expanded, setExpanded] = useState(false)
  const displayValue = value || '—'
  return (
    <div className="metadata-text-block">
      <div className="meta-label">{label}</div>
      <div
        className="meta-value"
        style={{
          whiteSpace: 'pre-wrap',
          overflow: expanded ? 'visible' : 'hidden',
          display: expanded ? 'block' : '-webkit-box',
          WebkitBoxOrient: 'vertical',
          WebkitLineClamp: expanded ? undefined : 5,
        }}
      >
        {displayValue}
      </div>
      {value && (
        <button
          className="btn btn-ghost"
          type="button"
          style={{ paddingLeft: 0 }}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? '收起' : '展开'}
        </button>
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
      const category = getEvidenceCategory(fact)
      const note = getEvidenceNote(fact)
      const snapshot = getLeadSnapshot(fact)
      const contextShort = snapshot && typeof snapshot.contextShort === 'string' ? snapshot.contextShort : ''
      return `${index + 1}. ${fact.termMain || '未命名'}｜${elementType}｜${level}｜${category}${note ? `｜备注:${note}` : ''}${contextShort ? `｜上下文:${contextShort}` : ''}`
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
  const [taskErr, setTaskErr] = useState<string | null>(null)
  const [scanHits, setScanHits] = useState<ScanHit[]>([])
  const [scanConfigVersion, setScanConfigVersion] = useState<string | null>(null)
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
  const [decisionEvents, setDecisionEvents] = useState<ReviewDecisionEventItem[]>([])
  const [decisionEventsOpen, setDecisionEventsOpen] = useState(false)
  const [decisionEventsLoading, setDecisionEventsLoading] = useState(false)
  const [decisionEventsErr, setDecisionEventsErr] = useState<string | null>(null)
  const [platformScanHits, setPlatformScanHits] = useState<ScanHit[]>([])
  const [platformScanConfigVersion, setPlatformScanConfigVersion] = useState<string | null>(null)
  const [platformScanErr, setPlatformScanErr] = useState<string | null>(null)
  const [platformScanLoading, setPlatformScanLoading] = useState(false)
  const [machineReviewTab, setMachineReviewTab] = useState<MachineReviewTab>('SELF')
  const [selectedRiskDimension, setSelectedRiskDimension] = useState<string | null>(null)
  const [selectedReasonCode, setSelectedReasonCode] = useState<string | null>(null)
  const [selectedHitKey, setSelectedHitKey] = useState<string | null>(null)
  const [assessmentStatusFilter, setAssessmentStatusFilter] = useState<MachineReviewStatusFilter>('UNHANDLED')
  const [assessmentHitStatusMap, setAssessmentHitStatusMap] = useState<Record<string, 'CONFIRMED' | 'FALSE_POSITIVE'>>({})
  const [assessmentHitFindingIdMap, setAssessmentHitFindingIdMap] = useState<Record<string, number>>({})
  const [assessmentHitPendingMap, setAssessmentHitPendingMap] = useState<Record<string, boolean>>({})
  const [assessmentFeedbackErr, setAssessmentFeedbackErr] = useState<string | null>(null)
  const [manualEvidenceElementType, setManualEvidenceElementType] = useState<EvidenceElementType>('TERM')
  const [manualRiskDimension, setManualRiskDimension] = useState('')
  const [manualRiskReasonCode, setManualRiskReasonCode] = useState('')
  const [manualRiskTerm, setManualRiskTerm] = useState('')
  const [manualRiskLevel, setManualRiskLevel] = useState<RiskFactLevel>('MEDIUM')
  const [manualRiskNote, setManualRiskNote] = useState('')
  const [manualRiskLoading, setManualRiskLoading] = useState(false)
  const [editingRiskId, setEditingRiskId] = useState<string | null>(null)
  const [editingEvidenceElementType, setEditingEvidenceElementType] = useState<EvidenceElementType>('TERM')
  const [editingEvidenceCategory, setEditingEvidenceCategory] = useState('未分类')
  const [editingEvidenceReasonCode, setEditingEvidenceReasonCode] = useState('')
  const [editingRiskTerm, setEditingRiskTerm] = useState('')
  const [editingRiskLevel, setEditingRiskLevel] = useState<RiskFactLevel>('MEDIUM')
  const [editingRiskNote, setEditingRiskNote] = useState('')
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
  const [reviewHint, setReviewHint] = useState<string | null>(null)
  const [focusedRenderKey, setFocusedRenderKey] = useState<string | null>(null)
  const dimensionRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const hitCardRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const hitListRefs = useRef<Record<string, HTMLDivElement | null>>({})

  const bookIdFromQuery = query.get('bookId')
  const bookId = task?.isbn || bookIdFromQuery || ''
  const listHits = useMemo(() => scanHits.filter((hit) => isListSignal(hit)), [scanHits])
  const hitsWithoutList = useMemo(() => scanHits.filter((hit) => !isListSignal(hit)), [scanHits])
  const isAutoDecision = decision?.action === 'AUTO_PASS' || decision?.action === 'AUTO_BLOCK'
  const nonListHitsCount = hitsWithoutList.length
  const isListAutoDecisionOnly = isAutoDecision && nonListHitsCount === 0
  const listDecisionWithOther = isAutoDecision && nonListHitsCount > 0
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
    }
  }, [bookId, taskId])

  const reloadAll = useCallback(async () => {
    await reloadAssets()
    await reloadRiskFacts()
  }, [reloadAssets, reloadRiskFacts])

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
        setDecision(resp.decision ?? null)
        setDecisionEvents([])
        setDecisionEventsOpen(false)
        setDecisionEventsErr(null)
        setScanErr(null)
      } catch (error) {
        setScanConfigVersion(null)
        setDecision(null)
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
        const statusMap: Record<string, 'CONFIRMED' | 'FALSE_POSITIVE'> = {}
        ;(resp.items || []).forEach((finding) => {
          const key = toPersistedFindingIdentityKey(finding)
          if (!(key in idMap)) idMap[key] = Number(finding.id)
          if (finding.feedback?.status) {
            statusMap[key] = finding.feedback.status === 'FALSE_POSITIVE' ? 'FALSE_POSITIVE' : 'CONFIRMED'
          }
        })
        setAssessmentHitFindingIdMap(idMap)
        setAssessmentHitStatusMap(statusMap)
      } catch {
        if (!cancelled) {
          setAssessmentHitFindingIdMap({})
          setAssessmentHitStatusMap({})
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

  useEffect(() => {
    setDecisionEvents([])
    setDecisionEventsOpen(false)
    setDecisionEventsErr(null)
  }, [bookId, decision?.configVersion, decision?.action])

  const loadDecisionEvents = useCallback(async () => {
    if (!bookId || !isAutoDecision) return
    setDecisionEventsLoading(true)
    setDecisionEventsErr(null)
    try {
      const resp = await apiGet<DecisionEventsResponse>(`/api/books/${bookId}/decision-events?kind=LIST_DECISION&limit=5`)
      setDecisionEvents(resp.items)
    } catch (error) {
      setDecisionEventsErr(error instanceof Error ? error.message : '历史记录加载失败')
    } finally {
      setDecisionEventsLoading(false)
    }
  }, [bookId, isAutoDecision])

  const toggleDecisionEvents = useCallback(async () => {
    const nextOpen = !decisionEventsOpen
    setDecisionEventsOpen(nextOpen)
    if (nextOpen && decisionEvents.length === 0 && !decisionEventsLoading) {
      await loadDecisionEvents()
    }
  }, [decisionEvents.length, decisionEventsLoading, decisionEventsOpen, loadDecisionEvents])

  const scanRuleIds = useMemo(() => normalizeStringArray(scanHits.map((hit) => getHitRuleId(hit))), [scanHits])
  const scanRuleVersions = useMemo(() => normalizeStringArray([scanConfigVersion]), [scanConfigVersion])
  const listRuleIds = useMemo(() => scanRuleIds.filter((ruleId) => ruleId.startsWith('LIST_GROUP_')), [scanRuleIds])
  const entityRuleIds = useMemo(() => scanRuleIds.filter((ruleId) => ruleId.startsWith('ENTITY_')), [scanRuleIds])
  const themeRuleIds = useMemo(() => scanRuleIds.filter((ruleId) => ruleId.startsWith('THEME_')), [scanRuleIds])
  const otherRuleIds = useMemo(
    () =>
      scanRuleIds.filter(
        (ruleId) =>
          !ruleId.startsWith('LIST_GROUP_') && !ruleId.startsWith('ENTITY_') && !ruleId.startsWith('THEME_'),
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
        if (entityRuleIds.length > 0) {
          requests.push(apiGet<RuleMetaResponse>(buildMetaQuery(entityRuleIds, scanRuleVersions, 'ENTITY')))
        }
        if (themeRuleIds.length > 0) {
          requests.push(apiGet<RuleMetaResponse>(buildMetaQuery(themeRuleIds, scanRuleVersions, 'THEME')))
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
  }, [entityRuleIds, listRuleIds, otherRuleIds, scanRuleIds.length, scanRuleVersions, themeRuleIds])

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
  const signalHitsWithMeta = useMemo(
    () => textHitsWithMeta.filter(({ hit }) => isSignalLikeHit(hit)),
    [textHitsWithMeta],
  )

  const reviewSummary = useMemo(
    () => computeReviewSummary(contentHitsWithMeta, assessmentHitStatusMap, ruleMetaMap, riskLevelOfHit),
    [assessmentHitStatusMap, contentHitsWithMeta, ruleMetaMap],
  )
  const riskLevelSourceCounts = useMemo(() => {
    const counts = { evidence: 0, hit: 0, ruleMeta: 0, fallback: 0 }
    contentHitsWithMeta.forEach(({ hit, ruleMeta }) => {
      riskLevelOfHit(hit, ruleMeta, (source) => {
        counts[source] += 1
      })
    })
    return counts
  }, [contentHitsWithMeta])

  const contentHitGroups = useMemo(() => {
    const map = new Map<string, Array<{ hit: ScanHit; ruleId: string | null; ruleMeta: RuleMetaItem | null }>>()
    const unhandledMap = new Map<string, number>()
    contentHitsWithMeta.forEach((item) => {
      const rawDimension = item.hit.explain?.evidence?.dimension
      const dimension = typeof rawDimension === 'string' && rawDimension.trim() ? rawDimension.trim() : item.hit.category || '未分类'
      const next = map.get(dimension) || []
      next.push(item)
      map.set(dimension, next)
      const hitKey = toAssessmentHitIdentityKey(item.hit)
      const status = assessmentHitStatusMap[hitKey] ? assessmentHitStatusMap[hitKey] : 'UNHANDLED'
      if (status === 'UNHANDLED') {
        unhandledMap.set(dimension, (unhandledMap.get(dimension) || 0) + 1)
      }
    })
    return Array.from(map.entries())
      .map(([dimension, hits]) => ({
        dimension,
        hits,
        unhandled: unhandledMap.get(dimension) || 0,
      }))
      .sort((a, b) => b.hits.length - a.hits.length)
  }, [assessmentHitStatusMap, contentHitsWithMeta])

  const contentHitRenderGroups = useMemo(() => {
    const counts = new Map<string, number>()
    contentHitGroups.forEach((group) => {
      group.hits.forEach(({ hit }) => {
        const hitKey = toAssessmentHitIdentityKey(hit)
        counts.set(hitKey, (counts.get(hitKey) || 0) + 1)
      })
    })
    const usage = new Map<string, number>()
    const groups = contentHitGroups.map((group) => ({
      ...group,
      items: group.hits.map((item) => {
        const hitKey = toAssessmentHitIdentityKey(item.hit)
        const seen = (usage.get(hitKey) || 0) + 1
        usage.set(hitKey, seen)
        const hasDup = (counts.get(hitKey) || 0) > 1
        const renderKey = hasDup ? `${hitKey}#${seen}` : hitKey
        return { ...item, hitKey, renderKey }
      }),
    }))
    const orderedItems = groups.flatMap((group) => group.items.map((item) => ({ hitKey: item.hitKey, renderKey: item.renderKey })))
    return { groups, orderedItems }
  }, [contentHitGroups])

  const filteredHitGroups = useMemo(() => {
    if (!selectedRiskDimension) return contentHitRenderGroups.groups
    return contentHitRenderGroups.groups.filter((group) => group.dimension === selectedRiskDimension)
  }, [contentHitRenderGroups.groups, selectedRiskDimension])

  const scrollHitList = useCallback((dimension: string, direction: 'prev' | 'next') => {
    const target = hitListRefs.current[dimension]
    if (!target) return
    const step = 332
    target.scrollBy({ left: direction === 'next' ? step : -step, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    if (selectedRiskDimension) return
    const firstGroup = contentHitRenderGroups.groups.find((group) => group.hits.length > 0)
    if (firstGroup) {
      setSelectedRiskDimension(firstGroup.dimension)
    }
  }, [contentHitRenderGroups.groups, selectedRiskDimension])

  const submitFindingFeedback = useCallback(async (
    hit: ScanHit,
    status: 'CONFIRMED' | 'FALSE_POSITIVE'
  ) => {
    const key = toAssessmentHitIdentityKey(hit)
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
      const orderedItems = contentHitRenderGroups.orderedItems
      const currentIndex = orderedItems.findIndex((item) => item.hitKey === key)
      const startIndex = currentIndex >= 0 ? currentIndex + 1 : 0
      const getHitStatus = (hitKey: string, statusMap: Record<string, 'CONFIRMED' | 'FALSE_POSITIVE'>) =>
        getAssessmentHitStatus(hitKey, statusMap)
      const nextItem = orderedItems.slice(startIndex).find((item) => {
        const isUnhandled = getHitStatus(item.hitKey, nextStatusMap) === 'UNHANDLED'
        const isPending = assessmentHitPendingMap[item.hitKey] === true
        return isUnhandled && !isPending
      })
      if (nextItem) {
        setSelectedHitKey(nextItem.hitKey)
        setReviewHint(null)
        requestAnimationFrame(() => {
          hitCardRefs.current[nextItem.renderKey]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          setFocusedRenderKey(nextItem.renderKey)
        })
      } else {
        setReviewHint('未处理已清零')
      }
    } catch (error) {
      setAssessmentHitStatusMap((prev) => {
        const next = { ...prev }
        if (prevStatus) next[key] = prevStatus
        else delete next[key]
        return next
      })
      setAssessmentFeedbackErr(error instanceof Error ? error.message : '反馈提交失败，请稍后重试')
    } finally {
      setAssessmentHitPendingMap((prev) => ({ ...prev, [key]: false }))
    }
  }, [assessmentHitFindingIdMap, assessmentHitPendingMap, assessmentHitStatusMap, contentHitRenderGroups.orderedItems])

  useEffect(() => {
    if (!reviewHint) return undefined
    const timer = window.setTimeout(() => setReviewHint(null), 2500)
    return () => window.clearTimeout(timer)
  }, [reviewHint])

  useEffect(() => {
    if (reviewSummary.unhandled > 0 && reviewHint === '未处理已清零') {
      setReviewHint(null)
    }
  }, [reviewHint, reviewSummary.unhandled])

  useEffect(() => {
    if (!focusedRenderKey) return undefined
    const timer = window.setTimeout(() => setFocusedRenderKey(null), 500)
    return () => window.clearTimeout(timer)
  }, [focusedRenderKey])

  const riskDimensionRows = useMemo(() => {
    const rows = RISK_DIMENSIONS.map((dimension) => ({ dimension, total: 0, unhandled: 0, confirmed: 0, falsePositive: 0 }))
    const rowMap = new Map(rows.map((row) => [row.dimension, row]))
    contentHitsWithMeta.forEach(({ hit }) => {
      const rawDimension = hit.explain?.evidence?.dimension
      const dimension = typeof rawDimension === 'string' ? rawDimension.trim() : ''
      if (!dimension) return
      const row = rowMap.get(dimension as (typeof RISK_DIMENSIONS)[number])
      if (!row) return
      const status = getAssessmentHitStatus(toAssessmentHitIdentityKey(hit), assessmentHitStatusMap)
      row.total += 1
      if (status === 'UNHANDLED') row.unhandled += 1
      if (status === 'CONFIRMED') row.confirmed += 1
      if (status === 'FALSE_POSITIVE') row.falsePositive += 1
    })
    return rows
  }, [assessmentHitStatusMap, contentHitsWithMeta])

  const reasonCodeOptions = useMemo(() => {
    const countMap = new Map<string, number>()
    contentHitsWithMeta.forEach(({ hit }) => {
      const rawDimension = hit.explain?.evidence?.dimension
      const dimension = typeof rawDimension === 'string' ? rawDimension.trim() : ''
      if (selectedRiskDimension && selectedRiskDimension !== dimension) return
      const rawReasonCode = hit.explain?.evidence?.reasonCode
      if (typeof rawReasonCode !== 'string') return
      const reasonCode = rawReasonCode.trim()
      if (!reasonCode) return
      countMap.set(reasonCode, (countMap.get(reasonCode) || 0) + 1)
    })
    return Array.from(countMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([value, count]) => ({ value, count }))
  }, [contentHitsWithMeta, selectedRiskDimension])

  const signalHitGroups = useMemo(() => {
    const map = new Map<string, Array<{ hit: ScanHit; ruleId: string | null; ruleMeta: RuleMetaItem | null }>>()
    signalHitsWithMeta.forEach((item) => {
      const rawDimension = item.hit.explain?.evidence?.dimension
      const dimension = typeof rawDimension === 'string' ? rawDimension.trim() : ''
      const label = dimension || item.hit.category || item.hit.type || '未分类'
      const next = map.get(label) || []
      next.push(item)
      map.set(label, next)
    })
    return Array.from(map.entries())
      .map(([label, hits]) => ({ label, hits }))
      .sort((a, b) => b.hits.length - a.hits.length)
  }, [signalHitsWithMeta])

  const signalGroupSummary = useMemo(
    () => (signalHitGroups.length > 0 ? signalHitGroups.map((group) => `${group.label} ${group.hits.length}`).join(' · ') : '—'),
    [signalHitGroups],
  )

  const selectedHitItem = useMemo(
    () => contentHitsWithMeta.find(({ hit }) => toAssessmentHitIdentityKey(hit) === selectedHitKey) || null,
    [contentHitsWithMeta, selectedHitKey],
  )
  const selectedHit = selectedHitItem?.hit || null
  const selectedHitKeyValue = selectedHit ? toAssessmentHitIdentityKey(selectedHit) : null
  const selectedHitStatus = selectedHitKeyValue
    ? getAssessmentHitStatus(selectedHitKeyValue, assessmentHitStatusMap)
    : 'UNHANDLED'
  const selectedHitPending = selectedHitKeyValue ? assessmentHitPendingMap[selectedHitKeyValue] === true : false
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
    setSelectedReasonCode(null)
  }, [selectedRiskDimension])

  useEffect(() => {
    if (contentHitsWithMeta.length === 0) {
      setSelectedHitKey(null)
      return
    }
    if (!selectedHitKey) {
      setSelectedHitKey(toAssessmentHitIdentityKey(contentHitsWithMeta[0].hit))
      return
    }
    const exists = contentHitsWithMeta.some(({ hit }) => toAssessmentHitIdentityKey(hit) === selectedHitKey)
    if (!exists) {
      setSelectedHitKey(toAssessmentHitIdentityKey(contentHitsWithMeta[0].hit))
    }
  }, [contentHitsWithMeta, selectedHitKey])

  const deprecatedHitCount = useMemo(() => reviewSummary.deprecatedCount, [reviewSummary.deprecatedCount])

  useEffect(() => {
    reloadAll()
  }, [reloadAll])

  const contentAssets = useMemo(() => filterContentAssets(taskAssets), [taskAssets])
  const bookContentAssets = useMemo(() => filterContentAssets(bookAssets), [bookAssets])
  const displayAssets = useMemo(() => (contentAssets.length > 0 ? contentAssets : bookContentAssets), [bookContentAssets, contentAssets])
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
  const bookRecord = useMemo(() => (task?.book ? (task.book as Record<string, unknown>) : {}), [task?.book])
  const titleText = useMemo(() => formatBookTitle(bookRecord), [bookRecord])
  const authorText = useMemo(() => getBookValue(bookRecord, ['author', 'authors']), [bookRecord])
  const editorText = useMemo(() => getBookValue(bookRecord, ['editor', 'chiefEditor']), [bookRecord])
  const translatorText = useMemo(() => getBookValue(bookRecord, ['translator', 'translation']), [bookRecord])
  const languageText = useMemo(() => getBookValue(bookRecord, ['language', 'lang']), [bookRecord])
  const publishCountryText = useMemo(() => getBookValue(bookRecord, ['publishCountry', 'country', 'region']), [bookRecord])
  const categoryText = useMemo(() => getBookValue(bookRecord, ['category', 'classification']), [bookRecord])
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

  const imageFacts = useMemo(() => riskFacts.filter((fact) => fact.type === 'IMAGE'), [riskFacts])
  const evidenceFacts = useMemo(() => riskFacts, [riskFacts])
  const leadEvidenceKeys = useMemo(() => {
    const keys = new Set<string>(optimisticLeadKeys)
    evidenceFacts.forEach((fact) => {
      if (fact.taskId && Number.isFinite(taskId) && fact.taskId !== taskId) return
      if (getEvidenceSource(fact) !== 'MACHINE_LEAD') return
      const evidence = fact.evidenceJson as Record<string, unknown> | null | undefined
      const leadKey = typeof evidence?.leadHitKey === 'string' ? evidence?.leadHitKey : ''
      if (leadKey) keys.add(leadKey)
    })
    return keys
  }, [evidenceFacts, optimisticLeadKeys, taskId])
  const metadataHits = useMemo(() => scanHits.filter((hit) => isMetadataHit(hit)), [scanHits])
  const textHits = useMemo(() => scanHits.filter((hit) => !isListSignal(hit) && !isMetadataHit(hit)), [scanHits])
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

  type MetadataRiskFact = {
    id: string
    type: 'ENTITY' | 'THEME'
    level: string | null | undefined
    termMain: string
    field: string | null | undefined
    matchedValue: string
    matchedBy: string | null
  }

  const metadataRiskFacts = useMemo<MetadataRiskFact[]>(
    () =>
      metadataHits.map((hit, index) => ({
        id: `meta-${hit.type || 'META'}-${index}`,
        type: (hit.type === 'THEME' ? 'THEME' : 'ENTITY') as 'ENTITY' | 'THEME',
        level: hit.level,
        termMain: hit.termMain || hit.term || '命中项',
        field: hit.field,
        matchedValue: getMatchedValue(hit),
        matchedBy: (() => {
          const explainRecord = hit.explain as Record<string, unknown> | null | undefined
          const matchedByRaw = explainRecord?.matchedBy
          return typeof matchedByRaw === 'string' ? matchedByRaw : null
        })(),
      })),
    [metadataHits],
  )

  const entityRiskFacts = useMemo(() => metadataRiskFacts.filter((fact) => fact.type === 'ENTITY'), [metadataRiskFacts])
  const themeRiskFacts = useMemo(() => metadataRiskFacts.filter((fact) => fact.type === 'THEME'), [metadataRiskFacts])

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

  const decisionGroups = decision?.list?.groupsSummary ?? []
  const decisionListType = decision?.list?.listType ?? null
  const decisionCardTone = decision?.action === 'AUTO_PASS'
    ? { border: '#34d399', background: '#ecfdf5', color: '#065f46' }
    : decision?.action === 'AUTO_BLOCK'
      ? { border: '#f87171', background: '#fef2f2', color: '#991b1b' }
      : null
  const decisionHint = listDecisionWithOther
    ? decision?.action === 'AUTO_BLOCK'
      ? '已命中黑名单，以下风险点仅供参考'
      : '已命中白名单，以下风险点仅供参考'
    : decision?.reason || ''

  const openViewer = useCallback((asset: BookAsset, isMock?: boolean) => {
    setViewer({ asset, isMock })
  }, [])

  useEffect(() => {
    setCoverIndex(0)
  }, [coverUrls.length])

  useEffect(() => {
    if (!isDevEnv()) return
    console.debug('[NewReviewPage] riskLevel source counts (contentHits)', riskLevelSourceCounts)
  }, [riskLevelSourceCounts])

  const handleViewerChanged = useCallback(async () => {
    await reloadAll()
  }, [reloadAll])

  const statusPills = [
    { key: 'UNHANDLED' as const, label: '未处理', count: riskDimensionRows.reduce((sum, row) => sum + row.unhandled, 0) },
    { key: 'CONFIRMED' as const, label: '已确认', count: riskDimensionRows.reduce((sum, row) => sum + row.confirmed, 0) },
    { key: 'FALSE_POSITIVE' as const, label: '误报', count: riskDimensionRows.reduce((sum, row) => sum + row.falsePositive, 0) },
    { key: 'ALL' as const, label: '全部', count: riskDimensionRows.reduce((sum, row) => sum + row.total, 0) },
  ]
  const overallRiskLabel = reviewSummary.overallRisk === 'HIGH'
    ? '高'
    : reviewSummary.overallRisk === 'MEDIUM'
      ? '中'
      : reviewSummary.overallRisk === 'LOW'
        ? '低'
        : '—'
  const latestScanAt: string | null = null
  const lockedUiKeys = useMemo(
    () => Object.entries(LOCKED_UI).filter(([, value]) => !value).map(([key]) => key).join(','),
    [],
  )

  const renderRiskSections = () => (
    <>
      <section className="review-section" data-locked-ui={lockedUiKeys}>
        <div className="section-title">
          风险评估（正文命中）
          <span
            title={'正文命中：可定位到文本落点，支持确认/误判。\n策略信号：来自名单/矩阵等策略判定，辅助审读，不参与正文命中统计。'}
            style={{ marginLeft: 6, cursor: 'help', color: '#6b7280', fontSize: 14 }}
            aria-label="content-signal-tip"
          >
            ℹ️
          </span>
        </div>
        {scanErr && <div className="small page-error">{scanErr}</div>}
        {ruleMetaErr && <div className="small page-error">{ruleMetaErr}</div>}
        {loadingRuleMeta && <div className="small">规则元信息加载中…</div>}
        <div className="assessment-summary softPanel">
            <div className="assessment-summary-main">
              <div className="summary-main">未确认 {reviewSummary.unhandled} / 共 {reviewSummary.total} 条</div>
              <div className="summary-sub">已确认 {reviewSummary.confirmed} · 误报 {reviewSummary.falsePositive}</div>
              <div className="summary-risk">风险等级分布：高 {reviewSummary.riskCounts.HIGH} · 中 {reviewSummary.riskCounts.MEDIUM} · 低 {reviewSummary.riskCounts.LOW}</div>
              <div className="summary-note">统计口径：正文命中（不含策略信号）</div>
              {reviewHint && <div className="small muted">{reviewHint}</div>}
            </div>
          <div className="assessment-summary-meta">
            <div className="summary-item">
              <div className="summary-label">整体风险</div>
              <div className="summary-value" title="整体风险按最高命中等级计算，供参考">{overallRiskLabel}</div>
              <div className="small muted">整体风险按最高命中等级计算，供参考</div>
            </div>
            <div className="summary-item">
              <div className="summary-label">最近机审</div>
              <div className="summary-value">{latestScanAt ? formatDateTime(latestScanAt) : '—' /* TODO: scan 结果未返回机审时间 */}</div>
            </div>
            <div className="summary-item">
              <div className="summary-label">规则版本</div>
              <div className="summary-value">{scanConfigVersion || '—'}</div>
            </div>
          </div>
        </div>
        {deprecatedHitCount > 0 && (
          <div className="assessment-meta-tip" style={{ marginBottom: 8 }}>
            ⚠️ 该版本包含 {deprecatedHitCount} 条已停用规则命中项，请结合发布时间判断有效性。
          </div>
        )}
        {isListAutoDecisionOnly && (
          <div className="assessment-meta-tip" style={{ marginBottom: 8 }}>
            当前仅命中策略信号（名单/矩阵），正文命中为空。
          </div>
        )}

        <div className="row risk-split-row" style={{ gap: 12, alignItems: 'stretch' }}>
          <div className="softPanel" style={{ flex: '1 1 300px', maxWidth: 360 }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <div className="small">维度导航</div>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              {riskDimensionRows.map((row) => {
                const active = selectedRiskDimension === row.dimension
                const hasUnhandled = row.unhandled > 0
                return (
                  <button
                    key={row.dimension}
                    className="row"
                    style={{
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: `1px solid ${active ? '#2563eb' : '#e2e8f0'}`,
                      background: active ? '#eff6ff' : '#fff',
                      fontWeight: hasUnhandled ? 600 : 400,
                      opacity: row.total === 0 ? 0.55 : 1,
                    }}
                    onClick={() => {
                      setSelectedRiskDimension(row.dimension)
                      const target = dimensionRefs.current[row.dimension]
                      if (target) {
                        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }
                    }}
                  >
                    <span>{hasUnhandled ? '● ' : ''}{row.dimension}</span>
                    <span className="small muted">{row.unhandled}/{row.total}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div style={{ flex: '2 1 560px', minWidth: 320 }}>
            {/* LOCKED: statusFilters 暂不展示，待 UI 成熟后统一清理 */}
            {LOCKED_UI.showStatusFilters && (
              <div className="row" style={{ gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                {statusPills.map((pill) => {
                  const active = assessmentStatusFilter === pill.key
                  return (
                    <button
                      key={pill.key}
                      className={`pill ${active ? 'active' : ''}`}
                      style={{ background: active ? '#dbeafe' : undefined, borderColor: active ? '#2563eb' : undefined }}
                      onClick={() => setAssessmentStatusFilter(pill.key)}
                    >
                      {pill.label} {pill.count}
                    </button>
                  )
                })}
              </div>
            )}
            {/* LOCKED: reasonFilters 暂不展示，待 UI 成熟后统一清理 */}
            {LOCKED_UI.showReasonFilters && selectedRiskDimension && (
              <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8 }}>
                <div className="small">
                  命中原因
                  <span
                    title="命中原因：规则/模型给出的原因标签（代码）。"
                    style={{ marginLeft: 4, cursor: 'help', color: '#6b7280' }}
                    aria-label="reason-code-tip"
                  >
                    ℹ️
                  </span>
                </div>
                <select value={selectedReasonCode || ''} onChange={(event) => setSelectedReasonCode(event.target.value || null)}>
                  <option value="">全部命中原因</option>
                  {reasonCodeOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.value} ({option.count})</option>
                  ))}
                </select>
              </div>
            )}
            {assessmentFeedbackErr && <div className="small page-error">{assessmentFeedbackErr}</div>}
            <div className="section-title" style={{ marginBottom: 8 }}>命中卡片列表</div>
            {contentHitsWithMeta.length === 0 ? (
              <div className="small">暂无正文命中。</div>
            ) : (
              <div className="hit-card-group-list">
                {filteredHitGroups.length === 0 && selectedRiskDimension ? (
                  <div className="small muted">该敏感维度暂时没有命中</div>
                ) : (
                  filteredHitGroups.map((group) => (
                    <div
                      key={group.dimension}
                      className="hit-card-group"
                      ref={(node) => {
                        dimensionRefs.current[group.dimension] = node
                      }}
                    >
                    <div className="hit-card-group-title">
                      {group.dimension} · 未处理 {group.unhandled} / 共 {group.hits.length}
                    </div>
                      <div className="hit-card-list-controls">
                        <button type="button" onClick={() => scrollHitList(group.dimension, 'prev')}>上一页</button>
                        <button type="button" onClick={() => scrollHitList(group.dimension, 'next')}>下一页</button>
                      </div>
                      <div
                        className="hit-card-list"
                        ref={(node) => {
                          hitListRefs.current[group.dimension] = node
                        }}
                      >
                        {group.items.map(({ hit, ruleId, ruleMeta, hitKey, renderKey }) => {
                          const hitStatus = getAssessmentHitStatus(hitKey, assessmentHitStatusMap)
                          const pending = assessmentHitPendingMap[hitKey] === true
                          const isSelected = selectedHitKey === hitKey
                          const evidenceAdded = leadEvidenceKeys.has(hitKey)
                          return (
                            <HitCard
                              key={renderKey}
                              ref={(node) => {
                                hitCardRefs.current[renderKey] = node
                              }}
                              className={focusedRenderKey === renderKey ? 'is-focused' : undefined}
                              hit={hit}
                              ruleMetaStatus={ruleMeta?.status || null}
                              ruleMetaDeprecatedAt={ruleMeta?.deprecatedAt || null}
                              status={hitStatus}
                              pending={pending}
                              riskLevel={riskLevelOfHit(hit, ruleMeta)}
                              evidenceAdded={evidenceAdded}
                              evidencePending={leadEvidencePending && leadEvidenceHitKey === hitKey}
                              onAddEvidence={() => openLeadEvidenceDrawer(hit, ruleId, ruleMeta || null, hitKey)}
                              isSelected={isSelected}
                              onSelect={() => setSelectedHitKey(hitKey)}
                              onConfirm={() => submitFindingFeedback(hit, 'CONFIRMED')}
                              onFalsePositive={() => submitFindingFeedback(hit, 'FALSE_POSITIVE')}
                              lockedUi={LOCKED_UI as HitCardLockConfig}
                            />
                          )
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            <section className="review-section evidence-pool">
              <div className="section-title">证据池（Evidence）</div>
              <div className="small muted">
                证据池 {evidenceFacts.length} 条（手工新增 + 线索转入）；将作为裁决依据
              </div>
              <div className="small muted">
                证据以添加时间为准；可能与机审时间/规则版本不一致
              </div>

              <div className="evidence-form">
                <div className="evidence-form-title">新增证据（手工）</div>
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
                      <option value="TERM">敏感词</option>
                      <option value="ENTITY">主体</option>
                      <option value="TOPIC">主题</option>
                    </select>
                  </label>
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
                    <span>证据维度</span>
                    <input
                      className="input"
                      list="evidence-dimension-options"
                      value={manualEvidenceCategory}
                      onChange={(e) => setManualEvidenceCategory(e.target.value)}
                      placeholder="例如：政治/历史"
                    />
                  </label>
                </div>
                <datalist id="evidence-dimension-options">
                  {RISK_DIMENSIONS.map((dimension) => (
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

              <div className="evidence-list">
                {riskErr && <div className="small page-error">{riskErr}</div>}
                {sortedEvidenceFacts.length === 0 && <div className="small muted">暂无证据。</div>}
                {sortedEvidenceFacts.map((fact) => {
                  const source = getEvidenceSource(fact)
                  const isLead = source === 'MACHINE_LEAD'
                  const isEditing = editingRiskId === fact.id
                  const note = getEvidenceNote(fact)
                  const elementType = getEvidenceElementType(fact)
                  const category = getEvidenceCategory(fact)
                  const createdByLabel = fact.createdBy ? `用户#${fact.createdBy}` : '—'
                  const updatedAtRaw = (fact as Record<string, unknown>).updatedAt
                  const updatedAt = typeof updatedAtRaw === 'string' ? updatedAtRaw : null
                  const updatedByRaw = (fact as Record<string, unknown>).updatedBy
                  const updatedBy = typeof updatedByRaw === 'number' || typeof updatedByRaw === 'string' ? String(updatedByRaw) : null
                  const leadSnapshot = getLeadSnapshot(fact)
                  return (
                    <div key={fact.id} className={`evidence-item ${isLead ? 'is-lead' : ''}`}>
                      {isEditing ? (
                        <div className="evidence-edit">
                          <div className="evidence-edit-row">
                            <div className="evidence-edit-label">
                              <span>来源：</span>
                              <span className={`evidence-tag ${isLead ? 'tag-lead' : 'tag-manual'}`}>
                                {isLead ? '来自机审线索' : '人工'}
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
                                <option value="TERM">敏感词</option>
                                <option value="ENTITY">主体</option>
                                <option value="TOPIC">主题</option>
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
                          {isLead && leadSnapshot && (
                            <details className="evidence-source" style={{ marginTop: 8 }}>
                              <summary>查看来源（溯源）</summary>
                              <div className="small">机审维度：{String(leadSnapshot.machineCategory || '—')}</div>
                              <div className="small">机审等级：{String(leadSnapshot.machineLevel || '—')}</div>
                              <div className="small">命中原因：{String(leadSnapshot.machineReasonCode || '—')}</div>
                              <div className="small">规则：{String(leadSnapshot.ruleId || '—')} · {String(leadSnapshot.ruleVersion || '—')}</div>
                              <div className="small">上下文：{String(leadSnapshot.contextShort || '—')}</div>
                            </details>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="evidence-item-header">
                            <div className="evidence-item-title">{fact.termMain || '未命名证据'}</div>
                            <span className={`evidence-tag ${isLead ? 'tag-lead' : 'tag-manual'}`}>
                              {isLead ? '来自机审线索' : '人工'}
                            </span>
                          </div>
                          <div className="small">
                            元素类别：{formatEvidenceElementType(elementType)} · 等级：{formatRiskLevel(fact.level || null)} · 维度：{category}
                          </div>
                          <div className="small">备注：{note || '—'}</div>
                          <div className="small muted">
                            添加人：{createdByLabel} · 添加时间：{formatDateTime(fact.createdAt)}
                            {updatedAt && (
                              <> · 更新：{formatDateTime(updatedAt)}{updatedBy ? `（${updatedBy}）` : ''}</>
                            )}
                            {!updatedAt && (
                              <>
                                {/* TODO: RiskFact 未暴露 updatedAt/updatedBy 时统一显示占位 */}
                                <span> · 更新：—</span>
                              </>
                            )}
                          </div>
                          <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
                            <button className="btn btn-ghost" type="button" onClick={() => startEditManualRisk(fact)}>编辑</button>
                            <button className="btn btn-ghost" type="button" onClick={() => deleteManualRisk(fact)}>删除</button>
                          </div>
                          {isLead && leadSnapshot && (
                            <details className="evidence-source" style={{ marginTop: 8 }}>
                              <summary>查看来源（溯源）</summary>
                              <div className="small">机审维度：{String(leadSnapshot.machineCategory || '—')}</div>
                              <div className="small">机审等级：{String(leadSnapshot.machineLevel || '—')}</div>
                              <div className="small">命中原因：{String(leadSnapshot.machineReasonCode || '—')}</div>
                              <div className="small">规则：{String(leadSnapshot.ruleId || '—')} · {String(leadSnapshot.ruleVersion || '—')}</div>
                              <div className="small">上下文：{String(leadSnapshot.contextShort || '—')}</div>
                            </details>
                          )}
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>

            {/* LOCKED: legacyDetailPanel 暂不展示，待 UI 成熟后统一清理 */}
            {LOCKED_UI.showLegacyDetailPanel && selectedHit && (() => {
              const selectedVariant = Array.isArray(selectedHit.termCompanions) && selectedHit.termCompanions.length > 0
                ? selectedHit.termCompanions[0]
                : ''
              const selectedLocation = selectedHit.location || {}
              const rawReasonCode = selectedHit.explain?.evidence?.reasonCode
              const hitReasonCode = typeof rawReasonCode === 'string' ? rawReasonCode.trim() : ''
              const rawDimension = selectedHit.explain?.evidence?.dimension
              const hitDimension = typeof rawDimension === 'string' && rawDimension.trim()
                ? rawDimension.trim()
                : selectedHit.category || ''
              const chapter = getLocationMetaValue(selectedHit.location, 'chapter')
              const page = getLocationMetaValue(selectedHit.location, 'page')
              const paragraph = getLocationMetaValue(selectedHit.location, 'paragraph')
              const locationText = [chapter && `章节 ${chapter}`, page && `页码 ${page}`, paragraph && `段落 ${paragraph}`].filter(Boolean).join(' / ') || '—'
              const selectedRuleId = selectedHitItem?.ruleId || '—'
              const selectedRuleVersion = selectedHitItem?.ruleMeta?.configVersion || '—'
              const selectedRuleStatus = selectedHitItem?.ruleMeta?.status ? formatRuleStatus(selectedHitItem?.ruleMeta?.status) : '—'
              return (
                <div className="card" style={{ marginTop: 10 }}>
                  <div className="section-title">命中详情</div>
                  <div className="small" style={{ marginTop: 6 }}>维度：{selectedHit.category || '—'}</div>
                  <div className="small" style={{ marginTop: 4 }}>
                    命中项：{selectedHit.termMain || selectedHit.term || '—'}{selectedVariant ? ` · 变体：${selectedVariant}` : ''}
                  </div>
                  <div className="small" style={{ marginTop: 4 }}>
                    来源：{selectedLocation.source || '—'} · 字段：{selectedHit.field || selectedLocation.field || '—'}
                  </div>
                  <div className="small" style={{ marginTop: 4 }}>
                    位置：{locationText}
                  </div>
                  <div className="small" style={{ marginTop: 4 }}>等级：{selectedHit.level || '—'}</div>
                  <div className="small" style={{ marginTop: 4 }}>
                    命中原因：{hitReasonCode || '未标注'}
                    <span
                      title="命中原因：规则/模型给出的原因标签（代码）。"
                      style={{ marginLeft: 4, cursor: 'help', color: '#6b7280' }}
                      aria-label="reason-code-tip-detail"
                    >
                      ℹ️
                    </span>
                  </div>
                  {hitDimension && <div className="small" style={{ marginTop: 4 }}>证据维度：{hitDimension}</div>}
                  <div className="small" style={{ marginTop: 4 }}>状态：{selectedHitStatus === 'UNHANDLED' ? '未处理' : selectedHitStatus === 'CONFIRMED' ? '已确认' : '误报'}</div>
                  {/* LOCKED: copyEvidence 暂不展示，待 UI 成熟后统一清理 */}
                  {LOCKED_UI.showCopyEvidence && (
                    <HitEvidencePanel
                      hit={selectedHit}
                      locationText={locationText}
                      fieldText={selectedHit.field || selectedLocation.field || '—'}
                      ruleInfo={{ ruleId: selectedRuleId, ruleVersion: selectedRuleVersion, ruleStatus: selectedRuleStatus }}
                    />
                  )}
                  <div className="row" style={{ marginTop: 8, gap: 8 }}>
                    <button
                      disabled={selectedHitPending || selectedHitStatus === 'CONFIRMED'}
                      onClick={(event) => {
                        event.stopPropagation()
                        submitFindingFeedback(selectedHit, 'CONFIRMED')
                      }}
                    >{selectedHitPending ? '提交中…' : selectedHitStatus === 'FALSE_POSITIVE' ? '改回确认' : '确认'}</button>
                    <button
                      disabled={selectedHitPending || selectedHitStatus === 'FALSE_POSITIVE'}
                      onClick={(event) => {
                        event.stopPropagation()
                        submitFindingFeedback(selectedHit, 'FALSE_POSITIVE')
                      }}
                    >{selectedHitPending ? '提交中…' : selectedHitStatus === 'CONFIRMED' ? '改回误报' : '误报'}</button>
                  </div>
                </div>
              )
            })()}
          </div>
        </div>
      </section>

      <section className="review-section evidence-pool">
        <div className="section-title">证据池（Evidence）</div>
        <div className="small muted">
          证据池 {evidenceFacts.length} 条（手工新增 + 线索转入）；将作为裁决依据
        </div>
        <div className="small muted">
          证据以添加时间为准；可能与机审时间/规则版本不一致
        </div>

        <div className="evidence-list">
          {riskErr && <div className="small page-error">{riskErr}</div>}
          {sortedEvidenceFacts.length === 0 && <div className="small muted">暂无证据。</div>}
          {sortedEvidenceFacts.map((fact) => {
            const source = getEvidenceSource(fact)
            const isLead = source === 'MACHINE_LEAD'
            const isEditing = editingRiskId === fact.id
            const note = getEvidenceNote(fact)
            const elementType = getEvidenceElementType(fact)
            const category = getEvidenceCategory(fact)
            const reasonCode = getEvidenceReasonCode(fact)
            const createdByLabel = fact.createdBy ? `用户#${fact.createdBy}` : '—'
            const updatedAtRaw = (fact as Record<string, unknown>).updatedAt
            const updatedAt = typeof updatedAtRaw === 'string' ? updatedAtRaw : null
            const updatedByRaw = (fact as Record<string, unknown>).updatedBy
            const updatedBy = typeof updatedByRaw === 'number' || typeof updatedByRaw === 'string' ? String(updatedByRaw) : null
            const leadSnapshot = getLeadSnapshot(fact)
            return (
              <div key={fact.id} className={`evidence-item ${isLead ? 'is-lead' : ''}`}>
                {isEditing ? (
                  <div className="evidence-edit">
                    <div className="evidence-edit-row">
                      <div className="evidence-edit-label">
                        <span>来源：</span>
                        <span className={`evidence-tag ${isLead ? 'tag-lead' : 'tag-manual'}`}>
                          {isLead ? '来自机审线索' : '人工'}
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
                          <option value="TERM">敏感词</option>
                          <option value="ENTITY">主体</option>
                          <option value="TOPIC">主题</option>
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
                    {isLead && leadSnapshot && (
                      <details className="evidence-source" style={{ marginTop: 8 }}>
                        <summary>查看来源（溯源）</summary>
                        <div className="small">机审维度：{String(leadSnapshot.machineCategory || '—')}</div>
                        <div className="small">机审等级：{String(leadSnapshot.machineLevel || '—')}</div>
                        <div className="small">命中原因：{String(leadSnapshot.machineReasonCode || '—')}</div>
                        <div className="small">规则：{String(leadSnapshot.ruleId || '—')} · {String(leadSnapshot.ruleVersion || '—')}</div>
                        <div className="small">上下文：{String(leadSnapshot.contextShort || '—')}</div>
                      </details>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="evidence-item-header">
                      <div className="evidence-item-title">{fact.termMain || '未命名证据'}</div>
                      <span className={`evidence-tag ${isLead ? 'tag-lead' : 'tag-manual'}`}>
                        {isLead ? '来自机审线索' : '人工'}
                      </span>
                    </div>
                    <div className="small">
                      元素类别：{formatEvidenceElementType(elementType)} · 等级：{formatRiskLevel(fact.level || null)} · 维度：{category} · 原因：{reasonCode || '—'}
                    </div>
                    <div className="small">备注：{note || '—'}</div>
                    <div className="small muted">
                      添加人：{createdByLabel} · 添加时间：{formatDateTime(fact.createdAt)}
                      {updatedAt && (
                        <> · 更新：{formatDateTime(updatedAt)}{updatedBy ? `（${updatedBy}）` : ''}</>
                      )}
                      {!updatedAt && (
                        <>
                          {/* TODO: RiskFact 未暴露 updatedAt/updatedBy 时统一显示占位 */}
                          <span> · 更新：—</span>
                        </>
                      )}
                    </div>
                    <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
                      <button className="btn btn-ghost" type="button" onClick={() => startEditManualRisk(fact)}>编辑</button>
                      <button className="btn btn-ghost" type="button" onClick={() => deleteManualRisk(fact)}>删除</button>
                    </div>
                    {isLead && leadSnapshot && (
                      <details className="evidence-source" style={{ marginTop: 8 }}>
                        <summary>查看来源（溯源）</summary>
                        <div className="small">机审维度：{String(leadSnapshot.machineCategory || '—')}</div>
                        <div className="small">机审等级：{String(leadSnapshot.machineLevel || '—')}</div>
                        <div className="small">命中原因：{String(leadSnapshot.machineReasonCode || '—')}</div>
                        <div className="small">规则：{String(leadSnapshot.ruleId || '—')} · {String(leadSnapshot.ruleVersion || '—')}</div>
                        <div className="small">上下文：{String(leadSnapshot.contextShort || '—')}</div>
                      </details>
                    )}
                  </>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section className="review-section">
        <div className="section-title">策略信号（辅助判断）</div>
        <div className="small muted" style={{ marginBottom: 6 }}>
          来自矩阵/名单等策略判定，不参与正文命中统计
        </div>
        <div className="small muted" style={{ marginBottom: 10 }}>
          总数 {signalHitsWithMeta.length} · 类型分布 {signalGroupSummary}
        </div>
        <div className="small muted" style={{ marginBottom: 10 }}>
          类型分布口径：优先使用 evidence.dimension，其次 category/type。
        </div>
        {signalHitsWithMeta.length === 0 ? (
          <div className="small">暂无策略信号。</div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {signalHitGroups.map((group) => (
              <div key={group.label} className="softPanel" style={{ padding: 12 }}>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                  <div className="small">{group.label}</div>
                  <div className="small muted">{group.hits.length}</div>
                </div>
                <div className="scan-hit-list" style={{ maxHeight: 220, overflow: 'auto' }}>
                  {group.hits.map(({ hit }, index) => {
                    const rawReasonCode = hit.explain?.evidence?.reasonCode
                    const hitReasonCode = typeof rawReasonCode === 'string' ? rawReasonCode.trim() : ''
                    const rawDimension = hit.explain?.evidence?.dimension
                    const hitDimension = typeof rawDimension === 'string' && rawDimension.trim()
                      ? rawDimension.trim()
                      : hit.category || ''
                    const term = hit.termMain || hit.term || ''
                    const field = hit.field || hit.location?.field || ''
                    const contextText = typeof hit.segmentText === 'string' && hit.segmentText.trim()
                      ? hit.segmentText
                      : hit.snippet || ''
                    const summaryParts = [
                      hitDimension ? `类型：${hitDimension}` : '',
                      term ? `命中项：${term}` : '',
                      hitReasonCode ? `命中原因：${hitReasonCode}` : '',
                      field ? `字段：${field}` : '',
                    ].filter(Boolean)
                    const summaryText = summaryParts.length > 0 ? summaryParts.join(' · ') : '—'
                    return (
                      <div key={`${group.label}-${index}`} className="scan-hit-item" style={{ cursor: 'default' }}>
                        <div className="scan-hit-header">
                          <div className="scan-hit-title">
                            <span>{hitDimension || hit.category || hit.type || '未分类'}</span>
                            {hit.level && <span className={`scan-hit-level level-${String(hit.level).toLowerCase()}`}>{hit.level}</span>}
                          </div>
                          <div className="small muted">{summaryText}</div>
                        </div>
                        {contextText ? (
                          <div className="scan-hit-snippet">{contextText}</div>
                        ) : (
                          <div className="small muted">无正文落点（信号类）</div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="review-section">
        <div className="section-title">敏感主体（ENTITY）</div>
        <div className="profile-list">
          {entityRiskFacts.map((fact) => (
            <div key={fact.id} className="profile-item is-machine">
              <div className="profile-item-title">{fact.termMain}</div>
              <div className="small">
                字段：{fact.field || 'unknown'} · 等级：{fact.level || 'MEDIUM'} · 来源：元数据
              </div>
              {fact.matchedBy && <div className="small muted">matchedBy：{fact.matchedBy}</div>}
            </div>
          ))}
          {entityRiskFacts.length === 0 && <div className="small">暂无敏感主体命中。</div>}
        </div>
      </section>

      <section className="review-section">
        <div className="section-title">敏感主题（THEME）</div>
        <div className="profile-list">
          {themeRiskFacts.map((fact) => (
            <div key={fact.id} className="profile-item is-machine">
              <div className="profile-item-title">{fact.termMain}</div>
              <div className="small">
                字段：{fact.field || 'unknown'} · 等级：{fact.level || 'MEDIUM'} · 来源：元数据
              </div>
              {fact.matchedBy && <div className="small muted">matchedBy：{fact.matchedBy}</div>}
            </div>
          ))}
          {themeRiskFacts.length === 0 && <div className="small">暂无敏感主题命中。</div>}
        </div>
      </section>

      <section className="review-section">
        <div className="section-title">已确认风险点（Profile Preview）</div>
        {riskErr && <div className="small page-error">{riskErr}</div>}
        {isListAutoDecisionOnly && (
          <div className="assessment-meta-tip" style={{ marginBottom: 8 }}>
            名单自动裁决时为只读模式。
          </div>
        )}
        <div className="profile-list">
          {imageFacts.map((fact) => (
            <div key={fact.id} className="profile-item">
              <div className="profile-item-title">IMAGE · {fact.termMain || '未命名风险点'}</div>
              <div className="small">等级：{fact.level || '未标注'}</div>
            </div>
          ))}
          {textHits.slice(0, 5).map((hit, index) => {
            const displayTerm = hit.term || hit.termMain || '机审命中'
            return (
              <div key={`scan-${index}`} className="profile-item is-machine">
                <div className="profile-item-title">{isListSignal(hit) ? 'LIST' : 'TEXT'} · {displayTerm}</div>
                <div className="small">来源：machine-review/scan</div>
              </div>
            )
          })}
          {imageFacts.length === 0 && textHits.length === 0 && metadataRiskFacts.length === 0 && (
            <div className="small">暂无风险点。</div>
          )}
        </div>
      </section>
    </>
  )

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
      {machineReviewTab === 'PLATFORM' && platformEnabled ? renderPlatformScanSections() : (
        <>
          {isAutoDecision && decisionCardTone && decisionListType && (
            <section
              className="review-section"
              style={{
                borderColor: decisionCardTone.border,
                background: decisionCardTone.background,
                color: decisionCardTone.color,
              }}
            >
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <div className="section-title" style={{ marginBottom: 6 }}>
                    名单自动裁决 · {formatDecisionAction(decision?.action)}
                  </div>
                  <div className="small" style={{ marginBottom: 6 }}>命中类型：{decisionListType === 'WHITE' ? '白名单' : '黑名单'}</div>
                  {decisionHint && <div className="small" style={{ marginBottom: 6 }}>{decisionHint}</div>}
                </div>
                <button className="ghostButton" disabled={!bookId} onClick={toggleDecisionEvents} title={bookId ? '查看最近名单裁决历史' : ''}>
                  🕘 历史
                </button>
              </div>
              <div className="row" style={{ gap: 16, flexWrap: 'wrap', marginTop: 8 }}>
                <div className="small">ISBN：{bookId || '—'}</div>
                <div className="small">配置版本：{decision?.configVersion || scanConfigVersion || '—'}</div>
                <div className="small">命中分组：{decisionGroups.map((group) => group.groupName).join('、') || '—'}</div>
              </div>
              {decisionEventsOpen && (
                <div className="card" style={{ marginTop: 12 }}>
                  <div className="section-title" style={{ marginBottom: 6 }}>最近 5 条运行时事件</div>
                  {decisionEventsLoading && <div className="small">加载中…</div>}
                  {decisionEventsErr && <div className="small page-error">{decisionEventsErr}</div>}
                  {!decisionEventsLoading && decisionEvents.length === 0 && <div className="small">暂无历史事件</div>}
                  {decisionEvents.map((event) => (
                    <div key={event.id} className="small" style={{ marginBottom: 4 }}>
                      {formatDecisionEventLine(event)}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          {listDecisionWithOther ? (
            <details className="review-section" style={{ borderStyle: 'dashed' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600 }}>名单命中 + 其它风险点（默认折叠，点击展开）</summary>
              <div style={{ marginTop: 12 }}>{renderRiskSections()}</div>
            </details>
          ) : (
            renderRiskSections()
          )}
        </>
      )}
    </section>
  )

  const renderMetaRow = (label: string, value: string, suffix?: React.ReactNode) => (
    <div className="meta-row">
      <span className="meta-label">{label}：</span>
      <span className="meta-value">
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
      { label: '装帧', value: normalizeMetaValue(bindingText || task?.book?.binding) },
      { label: '版次', value: normalizeMetaValue(editionText) },
      { label: '页数', value: normalizeMetaValue(pagesText) },
      { label: '尺寸', value: normalizeMetaValue(sizeText) },
      { label: '重量', value: normalizeMetaValue(weightText) },
      { label: '定价', value: normalizeMetaValue(priceText) },
    ],
    [bindingText, editionText, pagesText, priceText, sizeText, task?.book?.binding, weightText],
  )

  const openLeadEvidenceDrawer = useCallback((hit: ScanHit, ruleId: string | null, ruleMeta: RuleMetaItem | null, hitKey: string) => {
    const machineCategory = getHitDimension(hit)
    const machineLevel = riskLevelOfHit(hit, ruleMeta)
    const elementType = hit.type === 'ENTITY' ? 'ENTITY' : hit.type === 'THEME' ? 'TOPIC' : 'TERM'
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
        category: leadEvidenceCategory.trim() || machineCategory || '未分类',
        termMain,
        level: leadEvidenceLevel,
        type: 'TEXT',
        note: leadEvidenceNote.trim(),
        evidenceJson: {
          source: 'MACHINE_LEAD',
          category: leadEvidenceCategory.trim() || machineCategory || '未分类',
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
    reloadRiskFacts,
    ruleMetaMap,
    taskId,
  ])

  const handleAddManualRisk = useCallback(async () => {
    if (!bookId || !Number.isFinite(taskId)) return
    const term = manualRiskTerm.trim()
    if (!term) {
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '请填写敏感要素', variant: 'error' } }))
      return
    }
    if (!manualRiskDimension) {
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '请选择敏感维度', variant: 'error' } }))
      return
    }
    const reasonOptions = getReasonOptions(manualRiskDimension)
    if (reasonOptions.length > 0 && !manualRiskReasonCode) {
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '请选择命中原因', variant: 'error' } }))
      return
    }
    const dedupKey = buildEvidenceDedupKey({
      termMain: term,
      category: manualRiskDimension,
      level: manualRiskLevel,
      elementType: manualEvidenceElementType,
    })
    const hasDup = evidenceFacts.some((fact) => {
      const elementType = getEvidenceElementType(fact)
      const category = getEvidenceCategory(fact)
      const level = (fact.level as RiskFactLevel) || manualRiskLevel
      const termMain = fact.termMain || ''
      return buildEvidenceDedupKey({ termMain, category, level, elementType }) === dedupKey
    })
    if (hasDup) {
      const confirmed = window.confirm('证据池已存在相同要素，仍要新增吗？')
      if (!confirmed) return
    }
    const locationJson = buildManualLocationJson(taskId, bookId)
    if (!locationJson) {
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '缺少位置信息，暂不支持手工新增，请联系开发', variant: 'error' } }))
      return
    }
    setManualRiskLoading(true)
    try {
      await apiPost(`/api/books/${bookId}/risk-facts`, {
        taskId,
        category: manualRiskDimension,
        termMain: term,
        level: manualRiskLevel,
        note: manualRiskNote.trim(),
        type: 'TEXT',
        locationJson,
        evidenceJson: {
          source: 'MANUAL',
          category: manualRiskDimension,
          reasonCode: manualRiskReasonCode || null,
          elementType: manualEvidenceElementType,
          note: manualRiskNote.trim() || null,
        },
      })
      setManualRiskTerm('')
      setManualRiskNote('')
      setManualEvidenceElementType('TERM')
      setManualRiskDimension('')
      setManualRiskReasonCode('')
      await reloadRiskFacts()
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
    manualEvidenceElementType,
    manualRiskDimension,
    manualRiskLevel,
    manualRiskNote,
    manualRiskReasonCode,
    manualRiskTerm,
    reloadRiskFacts,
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
    setEditingEvidenceSource(source)
    setEditingLeadSnapshot(getLeadSnapshot(fact))
    setEditingLeadHitKey(typeof evidence?.leadHitKey === 'string' ? evidence?.leadHitKey : null)
    setEditingLeadRuleId(typeof evidence?.leadRuleId === 'string' ? evidence?.leadRuleId : null)
  }, [])

  const cancelEditManualRisk = useCallback(() => {
    setEditingRiskId(null)
    setEditingRiskTerm('')
    setEditingRiskNote('')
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
        category: editingEvidenceCategory.trim() || '未分类',
        reasonCode: editingEvidenceReasonCode || null,
        elementType: editingEvidenceElementType,
        note: editingRiskNote.trim() || null,
      }
      if (editingEvidenceSource === 'MACHINE_LEAD') {
        if (editingLeadHitKey) evidenceJson.leadHitKey = editingLeadHitKey
        if (editingLeadRuleId) evidenceJson.leadRuleId = editingLeadRuleId
      }
      await apiPatch(`/api/books/${bookId}/risk-facts/${editingRiskId}`, {
        taskId,
        category: editingEvidenceCategory.trim() || '未分类',
        termMain: term,
        level: editingRiskLevel,
        note: editingRiskNote.trim(),
        type: 'TEXT',
        evidenceJson,
      })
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
    editingRiskNote,
    editingRiskTerm,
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
      await reloadRiskFacts()
    } catch (error) {
      const message = error instanceof Error ? error.message : '删除敏感信息失败'
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant: 'error' } }))
    } finally {
      setManualRiskLoading(false)
    }
  }, [bookId, cancelEditManualRisk, editingRiskId, reloadRiskFacts, taskId])

  return (
    <div className="review-new-page">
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

      <div className="review-new-layout">
        <main className="review-new-main">
          <section className="review-section metadata-card" style={{ position: 'relative' }}>
            <span className="badge" style={{ position: 'absolute', top: 12, right: 12 }}>
              来源：{task?.source || '—'}
            </span>
            <div className="metadata-cover">
              {coverAsset ? (
                <button className="cover-thumb" onClick={() => openViewer(coverAsset)}>
                  <img src={resolveAssetUrl(coverAsset.url)} alt="封面" />
                </button>
              ) : coverUrls.length > 0 ? (
                <div className="cover-carousel">
                  <button className="cover-thumb" onClick={() => setCoverViewerIndex(coverIndex)}>
                    <img src={coverUrls[coverIndex]} alt="封面" />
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
              <div className="metadata-title">{titleText}</div>
              <div className="metadata-contributors">
                {authorText && renderMetaRow('作者', authorText, renderFieldRiskIcon(authorFieldHits))}
                {editorText && renderMetaRow('编者', editorText)}
                {translatorText && renderMetaRow('译者', translatorText)}
              </div>
              <div className="metadata-grid" style={{ marginTop: 8 }}>
                {renderMetaRow('出版社', task?.book?.publisher || '—', renderFieldRiskIcon(publisherFieldHits))}
                {renderMetaRow('出版时间', task?.book?.publishDate || '—')}
                {renderMetaRow('语种', languageText || '—')}
                {renderMetaRow('出版国别/地区', publishCountryText || '—')}
                {renderMetaRow('分类', categoryText || '—')}
                {renderMetaRow('主题词', subjectText || '—')}
                {renderMetaRow('目标读者/年龄段', audienceText || '—')}
                {renderMetaRow('ISBN', bookId || '—')}
              </div>
              <div className="small metadata-tip">封面被视为元数据的一部分（role=METADATA,type=COVER）。</div>
            </div>
            <div className="metadata-bottom">
              <TextClampBlock label="内容简介" value={summaryText} />
              <div className="metadata-divider" />
              <TextClampBlock label="作者简介" value={authorIntroText} />
              <div className="metadata-divider" />
              <TextClampBlock label="目录/摘要" value={catalogText} />
              <div className="metadata-divider" />
              <TextClampBlock label="其他" value={otherIntroText} />
              <div className="metadata-divider" />
              <div className="metadata-text-block">
                <div className="meta-label">版本信息</div>
                <div className="metadata-grid" style={{ marginTop: 8 }}>
                  {versionFieldRows
                    .filter((row) => row.value)
                    .map((row) => (
                      <div key={row.label}>{renderMetaRow(row.label, row.value)}</div>
                    ))}
                  {versionFieldRows.every((row) => !row.value) && (
                    <div className="small muted">暂无版本信息。</div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {renderMachineReviewTabs()}
        </main>

        <aside className="review-new-side review-new-side-sticky">
          <section className="review-section">
            <div className="section-title">图片资产（CONTENT / EVIDENCE）</div>
            {displayAssets.length === 0 && mockContentAssets.length > 0 && (
              <div className="alert alert-info">Mock Data：当前环境注入了示例图片资产与标注。</div>
            )}
            {Number.isFinite(taskId) && bookId && (
              <UploadPanel
                taskId={taskId}
                bookId={bookId}
                onUploaded={reloadAll}
                disabledReason={decisionDisabledReason}
                existingAssetUrls={[...taskAssets, ...bookAssets].map((asset) => asset.url)}
              />
            )}
            {assetsErr && <div className="small page-error">{assetsErr}</div>}
            {loadingAssets && <div className="small">加载中…</div>}
            <AssetsPanel assets={displayAssets} mockAssets={mockContentAssets} onOpen={openViewer} />
          </section>

          <section className="review-section evidence-manual">
            <div className="section-title">新增证据（手工）</div>
            <div className="evidence-form">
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
                    <option value="TERM">敏感词</option>
                    <option value="ENTITY">主体</option>
                    <option value="TOPIC">主题</option>
                  </select>
                </label>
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
          </section>

          {Number.isFinite(taskId) && (
            <DecisionDock taskId={taskId} task={task} onTaskChanged={reloadTask} evidenceFacts={evidenceFacts} />
          )}
        </aside>
      </div>

      <section className="review-section evidence-pool">
        <div className="section-title">证据池（Evidence）</div>
        <div className="small muted">
          证据池 {evidenceFacts.length} 条（手工新增 + 线索转入）；将作为裁决依据
        </div>
        <div className="small muted">
          证据以添加时间为准；可能与机审时间/规则版本不一致
        </div>

        <div className="evidence-list">
          {riskErr && <div className="small page-error">{riskErr}</div>}
          {sortedEvidenceFacts.length === 0 && <div className="small muted">暂无证据。</div>}
          {sortedEvidenceFacts.map((fact) => {
            const source = getEvidenceSource(fact)
            const isLead = source === 'MACHINE_LEAD'
            const isEditing = editingRiskId === fact.id
            const note = getEvidenceNote(fact)
            const elementType = getEvidenceElementType(fact)
            const category = getEvidenceCategory(fact)
            const createdByLabel = fact.createdBy ? `用户#${fact.createdBy}` : '—'
            const updatedAtRaw = (fact as Record<string, unknown>).updatedAt
            const updatedAt = typeof updatedAtRaw === 'string' ? updatedAtRaw : null
            const updatedByRaw = (fact as Record<string, unknown>).updatedBy
            const updatedBy = typeof updatedByRaw === 'number' || typeof updatedByRaw === 'string' ? String(updatedByRaw) : null
            const leadSnapshot = getLeadSnapshot(fact)
            return (
              <div key={fact.id} className={`evidence-item ${isLead ? 'is-lead' : ''}`}>
                {isEditing ? (
                  <div className="evidence-edit">
                    <div className="evidence-edit-row">
                      <div className="evidence-edit-label">
                        <span>来源：</span>
                        <span className={`evidence-tag ${isLead ? 'tag-lead' : 'tag-manual'}`}>
                          {isLead ? '来自机审线索' : '人工'}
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
                          <option value="TERM">敏感词</option>
                          <option value="ENTITY">主体</option>
                          <option value="TOPIC">主题</option>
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
                    {isLead && leadSnapshot && (
                      <details className="evidence-source" style={{ marginTop: 8 }}>
                        <summary>查看来源（溯源）</summary>
                        <div className="small">机审维度：{String(leadSnapshot.machineCategory || '—')}</div>
                        <div className="small">机审等级：{String(leadSnapshot.machineLevel || '—')}</div>
                        <div className="small">命中原因：{String(leadSnapshot.machineReasonCode || '—')}</div>
                        <div className="small">规则：{String(leadSnapshot.ruleId || '—')} · {String(leadSnapshot.ruleVersion || '—')}</div>
                        <div className="small">上下文：{String(leadSnapshot.contextShort || '—')}</div>
                      </details>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="evidence-item-header">
                      <div className="evidence-item-title">{fact.termMain || '未命名证据'}</div>
                      <span className={`evidence-tag ${isLead ? 'tag-lead' : 'tag-manual'}`}>
                        {isLead ? '来自机审线索' : '人工'}
                      </span>
                    </div>
                    <div className="small">
                      元素类别：{formatEvidenceElementType(elementType)} · 等级：{formatRiskLevel(fact.level || null)} · 维度：{category}
                    </div>
                    <div className="small">备注：{note || '—'}</div>
                    <div className="small muted">
                      添加人：{createdByLabel} · 添加时间：{formatDateTime(fact.createdAt)}
                      {updatedAt && (
                        <> · 更新：{formatDateTime(updatedAt)}{updatedBy ? `（${updatedBy}）` : ''}</>
                      )}
                      {!updatedAt && (
                        <>
                          {/* TODO: RiskFact 未暴露 updatedAt/updatedBy 时统一显示占位 */}
                          <span> · 更新：—</span>
                        </>
                      )}
                    </div>
                    <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
                      <button className="btn btn-ghost" type="button" onClick={() => startEditManualRisk(fact)}>编辑</button>
                      <button className="btn btn-ghost" type="button" onClick={() => deleteManualRisk(fact)}>删除</button>
                    </div>
                    {isLead && leadSnapshot && (
                      <details className="evidence-source" style={{ marginTop: 8 }}>
                        <summary>查看来源（溯源）</summary>
                        <div className="small">机审维度：{String(leadSnapshot.machineCategory || '—')}</div>
                        <div className="small">机审等级：{String(leadSnapshot.machineLevel || '—')}</div>
                        <div className="small">命中原因：{String(leadSnapshot.machineReasonCode || '—')}</div>
                        <div className="small">规则：{String(leadSnapshot.ruleId || '—')} · {String(leadSnapshot.ruleVersion || '—')}</div>
                        <div className="small">上下文：{String(leadSnapshot.contextShort || '—')}</div>
                      </details>
                    )}
                  </>
                )}
              </div>
            )
          })}
        </div>
      </section>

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
                      <option value="TERM">敏感词</option>
                      <option value="ENTITY">主体</option>
                      <option value="TOPIC">主题</option>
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
      {coverViewerIndex != null && coverUrls[coverViewerIndex] && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="image-viewer-card">
            <div className="image-viewer-header">
              <span>封面预览</span>
              <button type="button" className="btn btn-ghost" onClick={() => setCoverViewerIndex(null)}>关闭</button>
            </div>
            <img className="image-viewer-image" src={coverUrls[coverViewerIndex]} alt={`封面${coverViewerIndex + 1}`} />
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
