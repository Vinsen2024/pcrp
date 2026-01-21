import React, { useMemo, useState } from 'react'
import type { MachineReviewFinding, RiskSignal, TenantEntitlement } from '../../../types/dto'
import { parsePlatformContext, parsePlatformEvidence, resolveFindingHighlights } from './utils'

type PlatformMachineReviewPanelProps = {
  entitlement?: TenantEntitlement
  entitlementLoading: boolean
  running: boolean
  canRun: boolean
  runErr: string
  onRun: () => void
  onReuse?: () => void
  signals: RiskSignal[]
  signalsErr: string
  findings: MachineReviewFinding[]
  findingsErr: string
  findingsLoading: boolean
  signalsLoading: boolean
  segmentText: string
  triggeredBy?: string | null
  runAt?: string | null
  ruleVersion?: string | null
}

function formatSignal(signal: RiskSignal) {
  const evidence = parsePlatformEvidence(signal.evidence) || {}
  const category = typeof evidence.category === 'string' ? evidence.category : ''
  const ruleName = typeof evidence.ruleName === 'string' ? evidence.ruleName : ''
  const term = typeof evidence.term === 'string' ? evidence.term : ''
  const contextTerm = typeof evidence.contextTerm === 'string' ? evidence.contextTerm : ''
  const summary = [category || ruleName, term, contextTerm].filter(Boolean).join(' / ')
  return summary || signal.dimension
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

export function PlatformMachineReviewPanel({
  entitlement,
  entitlementLoading,
  running,
  canRun,
  runErr,
  onRun,
  onReuse,
  signals,
  signalsErr,
  findings,
  findingsErr,
  findingsLoading,
  signalsLoading,
  segmentText,
  triggeredBy,
  runAt,
  ruleVersion,
}: PlatformMachineReviewPanelProps) {
  const enabled = entitlement?.enabled === true
  const quota = entitlement?.quota ?? 0
  const usedCount = entitlement?.usedCount ?? 0
  const [selectedSignal, setSelectedSignal] = useState<string | null>(null)
  const [selectedFinding, setSelectedFinding] = useState<MachineReviewFinding | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  const platformSignals = useMemo(
    () => signals.filter((signal) => Boolean(parsePlatformEvidence(signal.evidence))),
    [signals]
  )
  const platformFindings = useMemo(
    () => findings.filter((finding) => Boolean(parsePlatformContext(finding.context))),
    [findings]
  )
  const hasRun = platformSignals.length > 0 || platformFindings.length > 0
  const remainingQuota = quota > 0 ? Math.max(0, quota - usedCount) : null
  const filteredFindings = useMemo(() => {
    if (!selectedSignal) return platformFindings
    return platformFindings.filter((finding) => finding.category === selectedSignal)
  }, [platformFindings, selectedSignal])
  const findingRows = useMemo(() => (
    filteredFindings.map((finding) => {
      const context = parsePlatformContext(finding.context)
      const ruleName = context?.ruleName || finding.category
      return {
        id: finding.id,
        ruleName,
        term: finding.term,
        variant: finding.variant,
        source: finding.source,
      }
    })
  ), [filteredFindings])
  const selectedContext = selectedFinding ? parsePlatformContext(selectedFinding.context) : null
  const highlightResult = useMemo(
    () => resolveFindingHighlights(selectedFinding, selectedContext),
    [selectedFinding, selectedContext]
  )
  const runTimeLabel = runAt ? new Date(runAt).toLocaleString() : ''
  const exportPayload = useMemo(
    () => ({
      generatedAt: new Date().toISOString(),
      runAt: runAt || null,
      ruleVersion: ruleVersion || null,
      signals: platformSignals,
      findings: platformFindings,
    }),
    [platformSignals, platformFindings, runAt, ruleVersion]
  )
  const exportText = useMemo(() => JSON.stringify(exportPayload, null, 2), [exportPayload])
  const handleCopy = async () => {
    setCopyStatus('')
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(exportText)
        setCopyStatus('已复制到剪贴板')
        return
      }
      setCopyStatus('无法复制，请手动选择文本')
    } catch {
      setCopyStatus('复制失败，请手动选择文本')
    }
  }

  return (
    <div className="card">
      <div className="sectionTitle">平台机审信息</div>
      {entitlementLoading && (
        <div className="small" style={{ marginTop: 8 }}>加载权限中…</div>
      )}
      {!entitlementLoading && !enabled && (
        <div className="softPanel" style={{ marginTop: 8 }}>
          <div className="small">未开通平台机审增值服务。</div>
        </div>
      )}
      {!entitlementLoading && enabled && !hasRun && (
        <div className="softPanel" style={{ marginTop: 8 }}>
          <div className="small">当前任务尚未执行平台机审。</div>
          {quota > 0 && (
            <div className="small" style={{ marginTop: 4 }}>
              剩余额度：{remainingQuota} / {quota}
            </div>
          )}
          {runErr && <div className="small" style={{ marginTop: 6, color: '#c00' }}>{runErr}</div>}
          <div style={{ marginTop: 8 }}>
            <button className="primary" disabled={!canRun || running} onClick={onRun}>
              {running ? '执行中…' : '运行平台机审'}
            </button>
            {!canRun && quota > 0 && (
              <div className="small" style={{ marginTop: 6, color: '#c00' }}>平台机审额度已用完</div>
            )}
          </div>
        </div>
      )}
      {!entitlementLoading && enabled && hasRun && (
        <>
          <div className="small" style={{ marginTop: 8 }}>
            平台机审信号：{platformSignals.length} 条 / 命中：{platformFindings.length} 条
          </div>
          {(triggeredBy || runTimeLabel) && (
            <div className="small" style={{ marginTop: 4 }}>
              最近触发：{triggeredBy || '-'} / {runTimeLabel || '-'}
            </div>
          )}
          {runErr && <div className="small" style={{ marginTop: 6, color: '#c00' }}>{runErr}</div>}
          <div style={{ marginTop: 8 }}>
            <button className="ghostButton" onClick={onReuse} disabled={!onReuse}>复用为人工结果（可编辑）</button>
            <button className="ghostButton" onClick={() => setExportOpen((prev) => !prev)} style={{ marginLeft: 8 }}>
              {exportOpen ? '收起证据摘要' : '导出证据摘要'}
            </button>
          </div>
          {exportOpen && (
            <div className="card" style={{ marginTop: 12, background: '#F7F8FA' }}>
              <div className="subTitle">证据摘要（JSON）</div>
              <textarea
                value={exportText}
                readOnly
                rows={10}
                style={{ width: '100%', marginTop: 8, fontFamily: 'monospace' }}
              />
              <div className="row" style={{ marginTop: 8, gap: 8, alignItems: 'center' }}>
                <button onClick={handleCopy}>复制</button>
                {copyStatus && <span className="small">{copyStatus}</span>}
              </div>
            </div>
          )}
          <div style={{ marginTop: 8 }}>
            <div className="subTitle">Signals</div>
            {signalsLoading && <div className="small">加载中…</div>}
            {!signalsLoading && signalsErr && <div className="small" style={{ color: '#c00' }}>{signalsErr}</div>}
            {!signalsLoading && !signalsErr && platformSignals.length === 0 && <div className="small">暂无平台机审信号</div>}
            {!signalsLoading && !signalsErr && platformSignals.length > 0 && (
              <div style={{ display: 'grid', gap: 6 }}>
                {platformSignals.map((signal) => {
                  const evidence = parsePlatformEvidence(signal.evidence)
                  const category = typeof evidence?.category === 'string' ? evidence.category : signal.dimension
                  const isSelected = selectedSignal === category
                  return (
                    <button
                      key={signal.id}
                      className={isSelected ? 'primary' : ''}
                      onClick={() => setSelectedSignal((prev) => (prev === category ? null : category))}
                      style={{ textAlign: 'left' }}
                    >
                      {formatSignal(signal)}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <div style={{ marginTop: 8 }}>
            <div className="subTitle">Findings</div>
            {findingsLoading && <div className="small">加载中…</div>}
            {!findingsLoading && findingsErr && <div className="small" style={{ color: '#c00' }}>{findingsErr}</div>}
            {!findingsLoading && !findingsErr && findingRows.length === 0 && (
              <div className="small">{selectedSignal ? '暂无匹配的平台机审命中' : '暂无平台机审命中'}</div>
            )}
            {!findingsLoading && !findingsErr && findingRows.length > 0 && (
              <div style={{ display: 'grid', gap: 6 }}>
                {findingRows.map((item) => {
                  const finding = filteredFindings.find((entry) => entry.id === item.id) || null
                  const isActive = selectedFinding?.id === item.id
                  return (
                    <button
                      key={item.id}
                      className={isActive ? 'primary' : ''}
                      onClick={() => setSelectedFinding(isActive ? null : finding)}
                      style={{ textAlign: 'left' }}
                    >
                      {item.ruleName} · {item.term}{item.variant ? ` / ${item.variant}` : ''} · {item.source}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          {selectedFinding && (
            <div className="card" style={{ marginTop: 12, background: '#F7F8FA' }}>
              <div className="subTitle">命中详情</div>
              <div className="small" style={{ marginTop: 6 }}>
                {selectedContext?.ruleName || selectedFinding.category}
                {selectedContext?.ruleId ? ` · 规则ID ${selectedContext.ruleId}` : ''}
                {selectedContext?.slop !== undefined ? ` · slop ${selectedContext.slop}` : ''}
              </div>
              <div className="small" style={{ marginTop: 6 }}>
                {renderHighlightedText(segmentText, highlightResult.highlights)}
              </div>
              {highlightResult.missingCoordinates && (
                <div className="small" style={{ color: '#8C8C8C', marginTop: 4 }}>
                  缺少定位坐标，已降级为纯文本展示。
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
