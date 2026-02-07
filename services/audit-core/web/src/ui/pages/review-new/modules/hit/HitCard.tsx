import React, { useMemo } from 'react'
import type { MachineReviewScanHit } from '../../../../../types/dto'
import { HighlightedText, type HighlightRange } from './HighlightedText'

export type HitCardLockConfig = {
  showCopyEvidence: boolean
  showRuleParams: boolean
  showCoordinatesDetail: boolean
  showRuleMetaExtra: boolean
  showDebugInfo: boolean
}

type HitCardProps = {
  hit: MachineReviewScanHit
  ruleMetaStatus?: string | null
  ruleMetaDeprecatedAt?: string | null
  status: 'UNHANDLED' | 'CONFIRMED' | 'FALSE_POSITIVE'
  pending: boolean
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW'
  evidenceAdded?: boolean
  evidencePending?: boolean
  onAddEvidence?: () => void
  isSelected: boolean
  className?: string
  onSelect: () => void
  onConfirm: () => void
  onFalsePositive: () => void
  lockedUi: HitCardLockConfig
}

type ContextResult = {
  text: string
  canHighlight: boolean
  reason?: string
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

function extractHighlightRanges(hit: MachineReviewScanHit): HighlightRange[] {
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

function resolveContextText(hit: MachineReviewScanHit): ContextResult {
  const fullText = hit.segmentText
  if (typeof fullText === 'string' && fullText.trim()) {
    return { text: fullText, canHighlight: true }
  }
  if (hit.snippet) {
    return { text: hit.snippet, canHighlight: false, reason: '缺少段落上下文，已降级为纯文本' }
  }
  return { text: '', canHighlight: false, reason: '暂无上下文' }
}

function getHitReasonCode(hit: MachineReviewScanHit) {
  const raw = hit.explain?.evidence?.reasonCode
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return '—'
}

function getHitDimension(hit: MachineReviewScanHit) {
  const raw = hit.explain?.evidence?.dimension
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return hit.category || '—'
}

function getHitField(hit: MachineReviewScanHit) {
  return hit.field || hit.location?.field || '—'
}

function getHitCategoryType(hit: MachineReviewScanHit) {
  if (hit.type === 'ENTITY') return '主体'
  if (hit.type === 'THEME') return '主题'
  return '敏感词'
}

function getHitTerm(hit: MachineReviewScanHit) {
  if (hit.termMain) return hit.termMain
  if (hit.term) return hit.term
  const companion = Array.isArray(hit.termCompanions) && hit.termCompanions.length > 0 ? hit.termCompanions[0] : ''
  return companion || '命中项'
}

function renderRiskLabel(level: 'HIGH' | 'MEDIUM' | 'LOW') {
  if (level === 'HIGH') return '高'
  if (level === 'MEDIUM') return '中'
  return '低'
}

export const HitCard = React.forwardRef<HTMLDivElement, HitCardProps>(({
  hit,
  ruleMetaStatus,
  ruleMetaDeprecatedAt,
  status,
  pending,
  riskLevel,
  evidenceAdded = false,
  evidencePending = false,
  onAddEvidence,
  isSelected,
  className,
  onSelect,
  onConfirm,
  onFalsePositive,
  lockedUi,
}, ref) => {
  const context = useMemo(() => resolveContextText(hit), [hit])
  const highlightRanges = useMemo(() => extractHighlightRanges(hit), [hit])
  const showHighlight = context.text && highlightRanges.length > 0 && context.canHighlight
  const hitReasonCode = useMemo(() => getHitReasonCode(hit), [hit])
  const hitDimension = useMemo(() => getHitDimension(hit), [hit])
  const fieldText = useMemo(() => getHitField(hit), [hit])
  const categoryType = useMemo(() => getHitCategoryType(hit), [hit])
  const termText = useMemo(() => getHitTerm(hit), [hit])
  const isDeprecated = ruleMetaStatus === 'DEPRECATED'
  const deprecatedAtText = ruleMetaDeprecatedAt ? formatDate(ruleMetaDeprecatedAt) : '—'

  return (
    <div
      ref={ref}
      className={`hit-card risk-${riskLevel.toLowerCase()} ${status === 'FALSE_POSITIVE' ? 'status-fp' : ''} ${isSelected ? 'is-selected' : ''} ${className || ''}`}
      onClick={onSelect}
    >
      <div className="hit-card-term">
        <span className="hit-card-term-label">命中项</span>
        <span className="hit-card-term-value">{termText}</span>
        {isDeprecated && (
          <span className="hit-card-deprecated">
            {ruleMetaDeprecatedAt ? `⚠️ 该敏感元素已于 ${deprecatedAtText} 停用` : '⚠️ 该敏感元素已停用'}
          </span>
        )}
      </div>

      <div className="hit-card-context">
        <div className="hit-card-label">上下文</div>
        <div className="hit-card-context-text">
          {context.text ? (
            showHighlight ? <HighlightedText text={context.text} highlights={highlightRanges} /> : context.text
          ) : '暂无上下文'}
        </div>
        {!showHighlight && context.text && (
          <div className="small muted">{context.reason || '坐标不足，已降级纯文本'}</div>
        )}
      </div>

      <div className="hit-card-row">
        <div className="hit-card-label">敏感等级</div>
        <div className="hit-card-value">
          <span className={`hit-card-level level-${riskLevel.toLowerCase()}`}>{renderRiskLabel(riskLevel)}</span>
        </div>
      </div>

      <div className="hit-card-row">
        <div className="hit-card-label">敏感维度 / 命中原因</div>
        <div className="hit-card-value">{hitDimension} / {hitReasonCode}</div>
      </div>

      <div className="hit-card-row">
        <div className="hit-card-label">命中所属字段</div>
        <div className="hit-card-value">{fieldText}</div>
      </div>

      <div className="hit-card-row">
        <div className="hit-card-label">敏感元素类别</div>
        <div className="hit-card-value">{categoryType}</div>
      </div>

      <div className="hit-card-actions" onClick={(event) => event.stopPropagation()}>
        <button
          disabled={pending || status === 'CONFIRMED'}
          onClick={onConfirm}
        >{pending ? '提交中…' : status === 'FALSE_POSITIVE' ? '改回确认' : '确认'}</button>
        <button
          disabled={pending || status === 'FALSE_POSITIVE'}
          onClick={onFalsePositive}
        >{pending ? '提交中…' : status === 'CONFIRMED' ? '改回误报' : '误报'}</button>
      </div>
      <div className="small muted">
        确认仅标记机审结论；需要作为裁决依据请加入证据池
      </div>
      {(onAddEvidence || evidenceAdded) && (
        <div className="hit-card-evidence" onClick={(event) => event.stopPropagation()}>
          {evidenceAdded && <span className="hit-card-evidence-tag">✅ 已入证据</span>}
          {evidenceAdded && (
            <div className="small muted">已纳入证据池，可用于最终裁决依据</div>
          )}
          <button
            disabled={evidenceAdded || evidencePending}
            onClick={onAddEvidence}
          >
            {evidencePending ? '加入中…' : evidenceAdded ? '已加入' : '加入证据'}
          </button>
        </div>
      )}

      {/* LOCKED: ruleMetaExtra 暂不展示，待 UI 成熟后统一清理 */}
      {lockedUi.showRuleMetaExtra && (
        <div className="hit-card-locked">规则元信息预留</div>
      )}

      {/* LOCKED: debugInfo 暂不展示，待 UI 成熟后统一清理 */}
      {lockedUi.showDebugInfo && (
        <div className="hit-card-locked">调试信息预留</div>
      )}

      {/* LOCKED: coordinatesDetail 暂不展示，待 UI 成熟后统一清理 */}
      {lockedUi.showCoordinatesDetail && (
        <div className="hit-card-locked">坐标明细预留</div>
      )}

      {/* LOCKED: copyEvidence 暂不展示，待 UI 成熟后统一清理 */}
      {lockedUi.showCopyEvidence && (
        <div className="hit-card-locked">复制证据按钮预留</div>
      )}

      {/* LOCKED: ruleParams 暂不展示，待 UI 成熟后统一清理 */}
      {lockedUi.showRuleParams && (
        <div className="hit-card-locked">规则参数预留</div>
      )}
    </div>
  )
})

HitCard.displayName = 'HitCard'
