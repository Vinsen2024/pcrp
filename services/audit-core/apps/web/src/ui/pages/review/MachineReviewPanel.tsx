import React, { useMemo, useState } from 'react'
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
  const findings = useMemo(
    () => props.findings.filter((finding) => {
      if (!selectedTag) return true
      return finding.category === selectedTag
    }),
    [props.findings, selectedTag]
  )

  const activeFindingContext = selectedFinding ? parseMachineContext(selectedFinding.context) : null
  const highlights = activeFindingContext?.highlights
    || (selectedFinding?.offsetStart !== null && selectedFinding?.offsetEnd !== null
      ? [{ term: selectedFinding.term, start: selectedFinding.offsetStart ?? 0, end: selectedFinding.offsetEnd ?? 0 }]
      : [])

  return (
    <div className="card">
      <div className="sectionTitle">机审结果</div>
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
      {!props.findingsLoading && !props.findingsErr && findings.length === 0 && (
        <div className="small muted">暂无匹配的机审命中。</div>
      )}
      {findings.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          {findings.map((finding) => {
            const context = parseMachineContext(finding.context)
            const score = context?.score ?? '-'
            const patternName = context?.patternName ?? finding.variant ?? '-'
            return (
              <button
                key={finding.id}
                className={`tab ${selectedFinding?.id === finding.id ? 'active' : ''}`}
                onClick={() => setSelectedFinding(finding)}
                style={{ textAlign: 'left' }}
              >
                <div style={{ fontWeight: 600 }}>{finding.category}</div>
                <div className="small muted">Pattern：{patternName}</div>
                <div className="small muted">Term：{finding.term} · Score：{score}</div>
              </button>
            )
          })}
        </div>
      )}

      {selectedFinding && (
        <div className="card" style={{ background: '#F7F8FA', marginTop: 12 }}>
          <div className="subTitle">本次机审文本</div>
          <div className="small" style={{ lineHeight: 1.6 }}>
            {renderHighlightedText(props.segmentText || '', highlights)}
          </div>
          {activeFindingContext?.highlights?.length ? (
            <div style={{ marginTop: 8 }}>
              <div className="small muted">高亮详情</div>
              {activeFindingContext.highlights.map((hit, index) => (
                <div key={`${hit.term}-${index}`} className="small">
                  {hit.term} · {hit.start}-{hit.end}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
