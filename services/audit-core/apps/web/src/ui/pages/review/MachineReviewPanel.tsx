import React, { useEffect, useMemo, useState } from 'react'
import type { MachineReviewFinding, MachineReviewJob, RiskSignal, TaskItem } from '../../../types/dto'
import { parseMachineContext } from './utils'

type MachineReviewPanelProps = {
  task: TaskItem | null
  machineJobs: MachineReviewJob[]
  machineRunning: boolean
  canRunMachineReview: boolean
  machineRunErr: string
  onRunMachineReview: () => void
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

export function MachineReviewPanel(props: MachineReviewPanelProps) {
  const buildTag = '2026-01-20-1720'
  console.warn(`BUILD_TAG=${buildTag}`)
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [selectedFinding, setSelectedFinding] = useState<MachineReviewFinding | null>(null)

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
  const safeFindings = useMemo(() => (props.findings ?? []).filter(Boolean), [props.findings])
  const findings = useMemo(
    () => safeFindings.filter((finding) => {
      if (!selectedTag) return true
      return finding.category === selectedTag
    }),
    [safeFindings, selectedTag]
  )

  const activeFindingContext = selectedFinding ? parseMachineContext(selectedFinding.context) : null
  const highlights = (activeFindingContext?.highlights || [])
    .filter(Boolean)
    .length
    ? activeFindingContext?.highlights || []
    : (selectedFinding?.offsetStart !== null && selectedFinding?.offsetEnd !== null
      ? [{ term: selectedFinding?.term ?? '-', start: selectedFinding.offsetStart ?? 0, end: selectedFinding.offsetEnd ?? 0 }]
      : [])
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
      term: string
      finding: Record<string, unknown>
      contextKeys: string[]
      highlights: Array<{ term?: string; start?: number; end?: number }>
      contextSnippet: string
    }> = []
    ;(props.findings ?? []).forEach((finding, index) => {
      if (!finding) {
        issues.push({
          id: `null-${index}`,
          issue: 'finding is null',
          term: '-',
          highlights: [],
          contextSnippet: '',
        })
        return
      }
      const context = parseMachineContext(finding.context)
      const rawHighlights = context?.highlights
      const badHighlights = Array.isArray(rawHighlights) ? rawHighlights.filter((item) => !item) : []
      const hasEmptyTerm = typeof finding?.term !== 'string' || !finding?.term
      if (badHighlights.length > 0 || hasEmptyTerm) {
        issues.push({
          id: finding.id ?? `idx-${index}`,
          issue: hasEmptyTerm ? 'empty term' : 'null highlight',
          term: typeof finding?.term === 'string' ? finding.term.slice(0, 200) : '-',
          finding: {
            id: finding.id,
            category: finding.category,
            term: typeof finding?.term === 'string' ? finding.term.slice(0, 200) : finding.term,
            source: finding.source,
            variant: finding.variant,
          },
          contextKeys: context ? Object.keys(context) : [],
          highlights: Array.isArray(rawHighlights)
            ? rawHighlights
              .filter(Boolean)
              .map((hit) => ({
                term: typeof hit?.term === 'string' ? hit.term.slice(0, 200) : undefined,
                start: hit.start,
                end: hit.end,
              }))
              .slice(0, 5)
            : [],
          contextSnippet: typeof finding.context === 'string' ? finding.context.slice(0, 200) : '',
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
        issue: issue.issue,
        finding: issue.finding,
        contextKeys: issue.contextKeys,
        highlights: issue.highlights,
        contextSnippet: issue.contextSnippet,
      })
    })
  }, [diagnostics, props.task?.id])


  return (
    <div className="card">
      <div className="sectionTitle">机审结果 <span className="badge">BUILD_TAG={buildTag}</span></div>
      {props.machineRunErr && (
        <div className="small" style={{ color: '#BF2600' }}>{props.machineRunErr}</div>
      )}
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div className="small">
          状态：{machineStatus === 'NOT_RUN' ? '尚未运行' : machineStatus}
          {latestJob ? ` · 触发人 ${latestJob.triggeredBy}` : ''}
        </div>
        {machineStatus === 'NOT_RUN' && (
          <button onClick={props.onRunMachineReview} disabled={!props.canRunMachineReview || props.machineRunning}>
            运行机审
          </button>
        )}
      </div>
      {props.patternSnapshotErr && (
        <div className="small" style={{ color: '#BF2600', marginBottom: 8 }}>{props.patternSnapshotErr}</div>
      )}
      {props.patternSnapshotStatus === 'failed' && (
        <div
          className="small"
          style={{
            color: '#7A4B00',
            background: '#FFF4E5',
            border: '1px solid #FFB020',
            borderRadius: 8,
            padding: '8px 10px',
            marginBottom: 8,
          }}
        >
          规则快照加载失败，已进入降级模式（不影响本次机审结果）
        </div>
      )}
      {diagnostics.length > 0 && (
        <details
          className="softPanel"
          style={{ background: '#FFF3F0', border: '1px solid #FFBDAD', marginBottom: 12 }}
        >
          <summary className="small" style={{ color: '#BF2600', fontWeight: 600 }}>
            检测到异常 finding/highlight，已自动跳过 {diagnostics.length} 条（点开查看）
          </summary>
          <div style={{ marginTop: 8, display: 'grid', gap: 6 }}>
            {diagnostics.map((issue) => (
              <div key={`${issue.id}`} className="small" style={{ color: '#5E6C84' }}>
                id: {issue.id} · {issue.issue} · term: {issue.term || '-'}
              </div>
            ))}
          </div>
        </details>
      )}
      {isSnapshotStale && (
        <div
          className="row"
          style={{
            background: '#FFF4E5',
            border: '1px solid #FFB020',
            borderRadius: 8,
            padding: '10px 12px',
            marginBottom: 12,
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div className="small" style={{ color: '#B54708', fontWeight: 600 }}>
            ⚠️ 规则已更新，结果可能过期
          </div>
          <button
            className="primary"
            onClick={props.onRunMachineReview}
            disabled={!props.canRunMachineReview || props.machineRunning}
          >
            按最新规则重跑
          </button>
        </div>
      )}

      {props.signalsLoading && <div className="small muted">正在加载 Signals...</div>}
      {props.signalsErr && <div className="small" style={{ color: '#BF2600' }}>{props.signalsErr}</div>}
      {!props.signalsLoading && !props.signalsErr && sortedSignals.length === 0 && (
        <div className="small muted">暂无 Tenant Pattern 信号。</div>
      )}
      {sortedSignals.length > 0 && (
        <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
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

      <div className="subTitle">Findings</div>
      {props.findingsLoading && <div className="small muted">正在加载 Findings...</div>}
      {props.findingsErr && <div className="small" style={{ color: '#BF2600' }}>{props.findingsErr}</div>}
      {allowRenderFindings && !props.findingsErr && findings.length === 0 && (
        <div className="small muted">暂无匹配的机审命中。</div>
      )}
      {!allowRenderFindings && (
        <div className="small muted">Findings 加载中...</div>
      )}
      {allowRenderFindings && findings.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          {findings.map((finding) => {
            const context = parseMachineContext(finding.context)
            const score = context?.score ?? '-'
            const patternName = context?.patternName ?? finding.variant ?? '-'
            return (
              <button
                key={finding?.id ?? `finding-${finding?.term ?? 'unknown'}`}
                className={`tab ${selectedFinding?.id === finding.id ? 'active' : ''}`}
                onClick={() => setSelectedFinding(finding)}
                style={{ textAlign: 'left' }}
              >
                <div style={{ fontWeight: 600 }}>{finding.category}</div>
                <div className="small muted">Pattern：{patternName}</div>
                <div className="small muted">
                  Term：{finding?.term ?? '-'} · Score：{score}
                  {context?.suppressed ? (
                    <span
                      style={{
                        marginLeft: 8,
                        padding: '2px 6px',
                        borderRadius: 999,
                        background: '#EBECF0',
                        color: '#5E6C84',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      已排除
                    </span>
                  ) : null}
                </div>
                {context?.suppressed && context?.suppressedReason ? (
                  <details style={{ marginTop: 6 }}>
                    <summary className="small muted">查看排除原因</summary>
                    <div className="small" style={{ marginTop: 4, color: '#5E6C84' }}>
                      {context.suppressedReason}
                    </div>
                  </details>
                ) : null}
              </button>
            )
          })}
        </div>
      )}

      {selectedFinding && (
        <div className="card" style={{ background: '#F7F8FA', marginTop: 12 }}>
          <div className="subTitle">本次机审文本</div>
                <div className="small" style={{ lineHeight: 1.6 }}>
                  {renderHighlightedText(props.segmentText || '', highlights.filter(Boolean))}
                </div>
          {activeFindingContext?.suppressed ? (
            <div className="small" style={{ marginTop: 8, color: '#5E6C84' }}>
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
              {activeFindingContext.highlights.map((hit, index) => (
                <div key={`${hit?.term ?? 'unknown'}-${index}`} className="small">
                  {hit?.term ?? '-'} · {hit?.start ?? 0}-{hit?.end ?? 0}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
