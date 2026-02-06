import React, { useMemo } from 'react'
import type { MachineReviewScanHit } from '../../../../../types/dto'
import { HighlightedText, type HighlightRange } from './HighlightedText'

type RuleInfo = {
  ruleId?: string
  ruleVersion?: string
  ruleStatus?: string
}

type HitEvidencePanelProps = {
  hit: MachineReviewScanHit
  locationText: string
  fieldText: string
  ruleInfo?: RuleInfo
  className?: string
}

type ContextResult = {
  text: string
  canHighlight: boolean
  reason?: string
}

function dispatchToast(message: string, variant: 'success' | 'error' | 'info' = 'info') {
  window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant } }))
}

function truncateText(text: string, limit = 1000) {
  if (text.length <= limit) return text
  return `${text.slice(0, limit)}…`
}

function getHitDimension(hit: MachineReviewScanHit) {
  const raw = hit.explain?.evidence?.dimension
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return hit.category || ''
}

function getHitReasonCode(hit: MachineReviewScanHit) {
  const raw = hit.explain?.evidence?.reasonCode
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return ''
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
  return { text: '', canHighlight: false }
}

function formatHighlightRanges(ranges: HighlightRange[]) {
  if (ranges.length === 0) return '—'
  return ranges.map((range) => `${range.start}-${range.end}`).join(', ')
}

function buildEvidenceCopyText(options: {
  term: string
  dimension: string
  reasonCode: string
  field: string
  locationText: string
  context: string
  highlights: HighlightRange[]
  ruleId: string
  ruleVersion: string
  ruleStatus: string
}) {
  const lines = [
    `命中词：${options.term}`,
    `维度：${options.dimension}`,
    `命中原因：${options.reasonCode}`,
    `字段：${options.field}`,
    `位置：${options.locationText}`,
    `坐标：${formatHighlightRanges(options.highlights)}`,
    `规则：${options.ruleId}`,
    `规则版本：${options.ruleVersion}`,
    `规则状态：${options.ruleStatus}`,
    '上下文：',
    options.context,
  ]
  return lines.join('\n')
}

export function HitEvidencePanel({ hit, locationText, fieldText, ruleInfo, className }: HitEvidencePanelProps) {
  const hitReasonCode = useMemo(() => getHitReasonCode(hit), [hit])
  const hitDimension = useMemo(() => getHitDimension(hit), [hit])
  const highlightRanges = useMemo(() => extractHighlightRanges(hit), [hit])
  const context = useMemo(() => resolveContextText(hit), [hit])
  const showHighlight = context.text && highlightRanges.length > 0 && context.canHighlight
  const ruleId = ruleInfo?.ruleId || '—'
  const ruleVersion = ruleInfo?.ruleVersion || '—'
  const ruleStatus = ruleInfo?.ruleStatus || '—'

  const handleCopyEvidence = async () => {
    try {
      const payload = buildEvidenceCopyText({
        term: hit.termMain || hit.term || '—',
        dimension: hitDimension || '—',
        reasonCode: hitReasonCode || '—',
        field: fieldText || '—',
        locationText,
        context: truncateText(context.text || '—'),
        highlights: highlightRanges,
        ruleId,
        ruleVersion,
        ruleStatus,
      })
      await navigator.clipboard.writeText(payload)
      dispatchToast('证据已复制到剪贴板', 'success')
    } catch {
      dispatchToast('复制失败，请手动复制', 'error')
      window.alert('复制失败，请手动复制')
    }
  }

  return (
    <div className={className}>
      <div className="softPanel" style={{ marginTop: 8, maxHeight: 140, overflow: 'auto' }}>
        <div className="small" style={{ whiteSpace: 'pre-wrap' }}>
          {context.text ? (
            showHighlight ? <HighlightedText text={context.text} highlights={highlightRanges} /> : context.text
          ) : '暂无上下文'}
        </div>
      </div>
      {!showHighlight && context.text && (
        <div className="small muted" style={{ marginTop: 6 }}>
          {context.reason || '坐标基准未知，已降级纯文本'}
        </div>
      )}
      <details style={{ marginTop: 8 }}>
        <summary className="small muted">证据</summary>
        <div className="small" style={{ marginTop: 6, display: 'grid', gap: 4 }}>
          <div>命中词：{hit.termMain || hit.term || '—'}</div>
          <div>维度：{hitDimension || '—'}</div>
          <div>命中原因：{hitReasonCode || '—'}</div>
          <div>字段：{fieldText || '—'}</div>
          <div>位置：{locationText}</div>
          <div>坐标：{formatHighlightRanges(highlightRanges)}</div>
          <div>规则：{ruleId}</div>
          <div>规则版本：{ruleVersion}</div>
          <div>规则状态：{ruleStatus}</div>
        </div>
      </details>
      <div className="row" style={{ marginTop: 8, gap: 8 }}>
        <button type="button" onClick={handleCopyEvidence}>复制证据</button>
      </div>
    </div>
  )
}
