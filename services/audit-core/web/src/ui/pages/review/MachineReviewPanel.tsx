import React, { useEffect, useMemo, useState } from 'react'
import type { MachineReviewFinding, MachineReviewJob, RiskSignal, TaskItem } from '../../../types/dto'
import { parseMachineContext, resolveFindingHighlights } from './utils'

type MachineReviewPanelProps = {
  task: TaskItem | null
  machineJobs: MachineReviewJob[]
  machineRunning: boolean
  canRunMachineReview: boolean
  machineRunErr: string
  onRunMachineReview: () => void
  onReuseMachineReview: () => void
  patternSnapshot: string | null
  patternSnapshotErr: string
  patternSnapshotStatus: 'idle' | 'loading' | 'ready' | 'failed'
  signals: RiskSignal[]
  signalsLoading: boolean
  signalsErr: string
  findings: MachineReviewFinding[]
  findingsLoading: boolean
  findingsErr: string
  segmentText: string
}

type TagSummary = {
  tag: string
  scoreTotal: number
  count: number
}

function parseSignalTag(signal: RiskSignal): TagSummary | null {
  if (signal.dimension !== 'TENANT_PATTERN') return null
  const evidence = typeof signal.evidence === 'object' && signal.evidence ? signal.evidence as Record<string, unknown> : {}
  const tag = typeof evidence.tag === 'string' ? evidence.tag : '未分类'
  const scoreTotal = Number(evidence.scoreTotal || 0)
  const count = Number(evidence.count || 0)
  return { tag, scoreTotal, count }
}

function renderHighlightedText(text: string, highlights: Array<{ term: string; start: number; end: number }>) {
  if (!highlights.length) return <span>{text}</span>
  const sorted = [...highlights].sort((a, b) => a.start - b.start)
  const parts: Array<{ text: string; highlight: boolean }> = []
  let cursor = 0
  sorted.forEach((hit) => {
    if (hit.start > cursor) {
      parts.push({ text: text.slice(cursor, hit.start), highlight: false })
    }
    parts.push({ text: text.slice(hit.start, hit.end), highlight: true })
    cursor = Math.max(cursor, hit.end)
  })
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), highlight: false })
  }
  return (
    <span>
      {parts.map((part, index) => (
        part.highlight ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>
      ))}
    </span>
  )
}

function parseJobSummary(summary: unknown) {
  if (!summary) return null
  if (typeof summary === 'string') {
    try {
      return JSON.parse(summary) as Record<string, unknown>
    } catch {
      return null
    }
  }
  if (typeof summary === 'object') return summary as Record<string, unknown>
  return null
}

function resolveFindingSourceLabel(source?: string) {
  const normalized = String(source || '').toUpperCase()
  if (normalized.includes('PLATFORM') || normalized.includes('SYSTEM') || normalized.includes('ENHANCE')) {
    return '系统增强'
  }
  return '用户规则'
}

export function MachineReviewPanel(props: MachineReviewPanelProps) {
  const buildTag = '2026-01-20-1720'
  console.warn(`BUILD_TAG=${buildTag}`)
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [selectedFinding, setSelectedFinding] = useState<MachineReviewFinding | null>(null)
  const toast = (message: string, variant: 'success' | 'error' | 'info' = 'info') => {
    window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant } }))
  }
  const isRunning = props.machineRunning

  const latestJob = props.machineJobs[0] || null
  const machineStatus = latestJob ? latestJob.status : props.machineRunning ? 'RUNNING' : 'NOT_RUN'
  const latestSummary = useMemo(() => parseJobSummary(latestJob?.summary), [latestJob])
  const latestPatternSnapshot = useMemo(() => {
    const context = latestSummary?.context as Record<string, unknown> | undefined
    return typeof context?.patternSnapshot === 'string' ? context.patternSnapshot : null
  }, [latestSummary])
  const isSnapshotStale = Boolean(
    props.patternSnapshot
    && latestPatternSnapshot
    && props.patternSnapshot !== latestPatternSnapshot
  )
  const tenantSignals = useMemo(
    () => props.signals
      .map(parseSignalTag)
      .filter(Boolean) as TagSummary[],
    [props.signals]
  )
  const sortedSignals = useMemo(
    () => tenantSignals.sort((a, b) => b.scoreTotal - a.scoreTotal),
    [tenantSignals]
  )
  const safeFindings = useMemo(() => (
    (props.findings ?? [])
      .filter(Boolean)
      .filter((finding) => typeof finding === 'object')
      .map((finding) => ({
        ...finding,
        term: String((finding as MachineReviewFinding).term ?? ''),
      }))
  ), [props.findings])
  const findings = useMemo(
    () => safeFindings.filter((finding) => {
      if (!selectedTag) return true
      return finding.dimension === selectedTag
    }),
    [safeFindings, selectedTag]
  )

  const activeFindingContext = selectedFinding ? parseMachineContext(selectedFinding.context) : null
  const highlightResult = useMemo(
    () => resolveFindingHighlights(selectedFinding, activeFindingContext),
    [selectedFinding, activeFindingContext]
  )
  const parameterRows = useMemo(() => {
    if (!activeFindingContext) return []
    const rows: Array<{ label: string; value: string }> = []
    if (activeFindingContext.patternType === 'near') {
      if (activeFindingContext.distance !== undefined && activeFindingContext.distance !== null) {
        rows.push({ label: 'distance', value: String(activeFindingContext.distance) })
      }
      if (activeFindingContext.scope) {
        rows.push({ label: 'scope', value: activeFindingContext.scope })
      }
      if (activeFindingContext.anchorGroupId !== undefined && activeFindingContext.anchorGroupId !== null) {
        rows.push({ label: 'anchorGroupId', value: String(activeFindingContext.anchorGroupId) })
      }
      if (activeFindingContext.contextGroupId !== undefined && activeFindingContext.contextGroupId !== null) {
        rows.push({ label: 'contextGroupId', value: String(activeFindingContext.contextGroupId) })
      }
      if (activeFindingContext.excludeGroupId !== undefined && activeFindingContext.excludeGroupId !== null) {
        rows.push({ label: 'excludeGroupId', value: String(activeFindingContext.excludeGroupId) })
      }
      if (activeFindingContext.excludeDistance !== undefined && activeFindingContext.excludeDistance !== null) {
        rows.push({ label: 'excludeDistance', value: String(activeFindingContext.excludeDistance) })
      }
    }
    if (activeFindingContext.patternType === 'simple_hit') {
      if (activeFindingContext.termGroupId !== undefined && activeFindingContext.termGroupId !== null) {
        rows.push({ label: 'termGroupId', value: String(activeFindingContext.termGroupId) })
      }
    }
    return rows
  }, [activeFindingContext])
  const copyEvidence = async () => {
    if (!selectedFinding) return
    const term = selectedFinding.term || '-'
    const sourceLabel = resolveFindingSourceLabel(selectedFinding.source)
    const contextText = props.segmentText || ''
    const payload = `命中词：${term}\n来源：${sourceLabel}\n上下文：${contextText}`
    try {
      await navigator.clipboard.writeText(payload)
      toast('证据已复制到剪贴板', 'success')
    } catch {
      toast('复制失败，请手动复制', 'error')
    }
  }

  useEffect(() => {
    if (!import.meta?.env?.DEV) return
    const nullFindingCount = (props.findings ?? []).filter((item) => !item).length
    const highlightIssues = (props.findings ?? [])
      .filter(Boolean)
      .map((finding) => {
        const context = parseMachineContext(finding.context)
        const rawHighlights = context?.highlights
        const badHighlights = Array.isArray(rawHighlights)
          ? rawHighlights.filter((item) => !item).length
          : 0
        return badHighlights > 0 ? { id: finding.id, badHighlights } : null
      })
      .filter(Boolean)
    console.debug('[MachineReviewPanel] debug', {
      taskId: props.task?.id ?? null,
      nullFindingCount,
      highlightIssues,
      selectedFindingId: selectedFinding?.id ?? null,
    })
  }, [props.findings, props.task?.id, selectedFinding])

  const findingsLoaded = !props.findingsLoading
  const patternSnapshotLoaded = props.patternSnapshotStatus !== 'loading'
  const allowRenderFindings = findingsLoaded && patternSnapshotLoaded

  const diagnostics = useMemo(() => {
    if (!allowRenderFindings) return []
    const issues: Array<{
      id: number | string
      issue: string
      contextKeys: string[]
    }> = []
    ;(props.findings ?? []).forEach((finding, index) => {
      if (!finding) {
        issues.push({
          id: `null-${index}`,
          issue: 'finding is null',
          contextKeys: [],
        })
        return
      }
      const context = parseMachineContext(finding.context)
      const rawHighlights = context?.highlights
      const badHighlights = Array.isArray(rawHighlights)
        ? rawHighlights.filter((item) => !item || typeof item.term !== 'string')
        : []
      const hasEmptyTerm = typeof finding?.term !== 'string' || !finding?.term
      if (badHighlights.length > 0 || hasEmptyTerm) {
        issues.push({
          id: finding.id ?? `idx-${index}`,
          issue: hasEmptyTerm ? 'empty term' : 'null highlight',
          contextKeys: context ? Object.keys(context) : [],
        })
      }
    })
    return issues
  }, [props.findings, allowRenderFindings])

  useEffect(() => {
    if (diagnostics.length === 0) return
    diagnostics.forEach((issue) => {
      console.error('[MachineReviewPanel] data issue', {
        taskId: props.task?.id ?? null,
        findingId: issue.id,
        contextKeys: issue.contextKeys,
      })
    })
  }, [diagnostics, props.task?.id])


  return (
    <div className="card">
      <div className="card-header">
        <div className="sectionTitle">机审结果 <span className="badge">BUILD_TAG={buildTag}</span></div>
        <button className="btn btn-ghost" onClick={props.onReuseMachineReview}>复用为人工结果（可编辑）</button>
      </div>

      {props.machineRunErr && (
        <div className="alert alert-error">{props.machineRunErr}</div>
      )}
      {props.patternSnapshotErr && (
        <div className="alert alert-warning">{props.patternSnapshotErr}</div>
      )}
      {props.patternSnapshotStatus === 'failed' && (
        <div className="alert alert-warning">规则快照加载失败，已进入降级模式（不影响本次机审结果）</div>
      )}
      {diagnostics.length > 0 && (
        <details className="softPanel" style={{ marginBottom: 12 }}>
          <summary className="small" style={{ fontWeight: 600 }}>
            检测到异常 finding/highlight，已自动跳过 {diagnostics.length} 条（点开查看）
          </summary>
          <div style={{ marginTop: 8, display: 'grid', gap: 6 }}>
            {diagnostics.map((issue) => (
              <div key={`${issue.id}`} className="small muted">
                id: {issue.id} · {issue.issue}
              </div>
            ))}
          </div>
        </details>
      )}
      {isSnapshotStale && (
        <div className="alert alert-warning" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>⚠️ 规则已更新，结果可能过期</span>
          <button
            className={`btn btn-primary ${isRunning ? 'is-loading' : ''}`}
            onClick={props.onRunMachineReview}
            disabled={!props.canRunMachineReview || isRunning}
          >
            按最新规则重跑
          </button>
        </div>
      )}

      <div className="machine-review-layout">
        <aside className="machine-review-panel">
          <div>
            <div className="small muted">任务状态</div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="small">
                {machineStatus === 'NOT_RUN' ? '尚未运行' : machineStatus}
                {latestJob ? ` · 触发人 ${latestJob.triggeredBy}` : ''}
              </div>
              {machineStatus === 'NOT_RUN' && (
                <button className={`btn btn-secondary ${isRunning ? 'is-loading' : ''}`} onClick={props.onRunMachineReview} disabled={!props.canRunMachineReview || isRunning}>
                  运行机审
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="subTitle">筛选标签</div>
            {props.signalsLoading && <div className="small muted">正在加载信号...</div>}
            {props.signalsErr && <div className="alert alert-error">{props.signalsErr}</div>}
            {!props.signalsLoading && !props.signalsErr && sortedSignals.length === 0 && (
              <div className="small muted">暂无信号</div>
            )}
            {sortedSignals.length > 0 && (
              <div style={{ display: 'grid', gap: 8 }}>
                {sortedSignals.map((signal) => (
                  <button
                    key={signal.tag}
                    className={`tab ${selectedTag === signal.tag ? 'active' : ''}`}
                    onClick={() => setSelectedTag((prev) => (prev === signal.tag ? null : signal.tag))}
                    style={{ textAlign: 'left' }}
                  >
                    <div style={{ fontWeight: 600 }}>{signal.tag}</div>
                    <div className="small muted">累计分数 {signal.scoreTotal} · 命中 {signal.count}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        <div style={{ display: 'grid', gap: 12 }}>
          <div>
            <div className="subTitle">命中列表</div>
            {props.findingsLoading && <div className="small muted">正在加载命中...</div>}
            {props.findingsErr && <div className="alert alert-error">{props.findingsErr}</div>}
            {allowRenderFindings && !props.findingsErr && findings.length === 0 && (
              <div className="empty-state">暂无匹配的机审命中</div>
            )}
            {!allowRenderFindings && (
              <div className="small muted">命中加载中...</div>
            )}
            {allowRenderFindings && findings.length > 0 && (
              <div style={{ display: 'grid', gap: 8 }}>
                {findings.map((finding) => {
                  const context = parseMachineContext(finding.context)
                  const score = context?.score ?? '-'
                  const patternName = context?.patternName ?? finding.variant ?? '-'
                  const sourceLabel = resolveFindingSourceLabel(finding.source)
                  return (
                    <button
                      key={finding?.id ?? `finding-${finding?.term ?? 'unknown'}`}
                      className={`finding-card ${selectedFinding?.id === finding.id ? 'is-active' : ''}`}
                      onClick={() => setSelectedFinding(finding)}
                    >
                      <div style={{ fontWeight: 600 }}>{finding.dimension}</div>
                      <div className="finding-meta">
                        <span>来源：{sourceLabel}</span>
                        <span>Pattern：{patternName}</span>
                        <span>Score：{score}</span>
                      </div>
                      <div className="small muted">
                        命中词：{finding?.term ?? '-'}
                        {context?.suppressed ? <span className="badge">已排除</span> : null}
                      </div>
                      {context?.suppressed && context?.suppressedReason ? (
                        <details>
                          <summary className="small muted">查看排除原因</summary>
                          <div className="small muted">{context.suppressedReason}</div>
                        </details>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="card" style={{ background: '#F8FAFC' }}>
            <div className="subTitle">命中详情</div>
            {!selectedFinding && (
              <div className="small muted">请选择一条命中查看详情。</div>
            )}
            {selectedFinding && (
              <>
                <div className="small" style={{ lineHeight: 1.6 }}>
                  {renderHighlightedText(
                    props.segmentText || '',
                    highlightResult.highlights
                  )}
                </div>
                <div className="row" style={{ marginTop: 8, justifyContent: 'space-between' }}>
                  <div className="small muted">来源：{resolveFindingSourceLabel(selectedFinding.source)}</div>
                  <button className="btn btn-ghost" onClick={copyEvidence}>复制证据</button>
                </div>
                <details style={{ marginTop: 8 }}>
                  <summary className="small muted">展开上下文</summary>
                  <div className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>
                    {props.segmentText || '暂无上下文'}
                  </div>
                </details>
                {highlightResult.missingCoordinates && (
                  <div className="small muted" style={{ marginTop: 8 }}>
                    缺少定位坐标，已降级为纯文本展示。
                  </div>
                )}
                {activeFindingContext?.suppressed ? (
                  <div className="small muted" style={{ marginTop: 8 }}>
                    已排除：{activeFindingContext.suppressedReason || '未提供原因'}
                  </div>
                ) : null}
                {parameterRows.length > 0 ? (
                  <div style={{ marginTop: 8 }}>
                    <div className="small muted">规则参数</div>
                    {parameterRows.map((row) => (
                      <div key={row.label} className="small">
                        {row.label}：{row.value}
                      </div>
                    ))}
                  </div>
                ) : null}
                {activeFindingContext?.highlights?.length ? (
                  <div style={{ marginTop: 8 }}>
                    <div className="small muted">高亮详情</div>
                    {activeFindingContext.highlights
                      .filter((hit) => hit && typeof hit.term === 'string')
                      .map((hit, index) => {
                        const start = typeof hit?.start === 'number' ? hit.start : '-'
                        const end = typeof hit?.end === 'number' ? hit.end : '-'
                        return (
                          <div key={`${hit?.term ?? 'unknown'}-${index}`} className="small">
                            {hit?.term ?? '-'} · {start}-{end}
                          </div>
                        )
                      })}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
