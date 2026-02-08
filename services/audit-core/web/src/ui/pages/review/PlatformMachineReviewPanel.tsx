import React, { useMemo, useState } from 'react'
import type { MachineReviewFinding, RiskSignal, TenantEntitlement } from '../../../types/dto'
import { parseMachineContext } from './utils'

type PlatformActiveVersion = {
  ruleVersion: string | null
  version?: string | null
  publishedAt?: string | null
  distributedAt?: string | null
}

type PlatformMachineReviewPanelProps = {
  entitlement?: TenantEntitlement
  entitlementLoading: boolean
  running: boolean
  canRun: boolean
  runErr: string
  onRun: () => void
  onReuseMachineReview: () => void
  signals: RiskSignal[]
  findings: MachineReviewFinding[]
  findingsLoading: boolean
  signalsLoading: boolean
  reviewAt?: string | null
  ruleVersion?: string | null
  activeVersion?: PlatformActiveVersion | null
  chargeMsg?: string
}

function formatSignal(signal: RiskSignal) {
  const evidence = typeof signal.evidence === 'object' && signal.evidence ? signal.evidence as Record<string, unknown> : {}
  const dimension = typeof evidence.dimension === 'string' ? evidence.dimension : ''
  const term = typeof evidence.term === 'string' ? evidence.term : ''
  const contextTerm = typeof evidence.contextTerm === 'string' ? evidence.contextTerm : ''
  const summary = [dimension, term, contextTerm].filter(Boolean).join(' / ')
  return summary || signal.dimension
}

export function PlatformMachineReviewPanel({
  entitlement,
  entitlementLoading,
  running,
  canRun,
  runErr,
  onRun,
  onReuseMachineReview,
  signals,
  findings,
  findingsLoading,
  signalsLoading,
  reviewAt,
  ruleVersion,
  activeVersion,
  chargeMsg,
}: PlatformMachineReviewPanelProps) {
  const enabled = entitlement?.enabled === true
  const quota = entitlement?.quota ?? 0
  const usedCount = entitlement?.usedCount ?? 0
  const hasRun = signals.length > 0 || findings.length > 0
  const remainingQuota = quota > 0 ? Math.max(0, quota - usedCount) : null
  const isStale = Boolean(activeVersion?.ruleVersion && ruleVersion && activeVersion.ruleVersion !== ruleVersion)
  const [exportOpen, setExportOpen] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const findingRows = useMemo(() => (
    findings.map((finding) => {
      const context = parseMachineContext(finding.context)
      const ruleName = context?.ruleName || finding.dimension
      return {
        id: finding.id,
        ruleName,
        term: finding.term,
        variant: finding.variant,
        source: finding.source,
      }
    })
  ), [findings])
  const filteredSignals = useMemo(
    () => signals.filter((signal) => signal.dimension === 'SENSITIVE_MATRIX'),
    [signals]
  )
  const filteredFindings = useMemo(
    () => findings.filter((finding) => {
      const context = parseMachineContext(finding.context)
      return typeof context?.origin === 'string' && context.origin.toUpperCase() === 'PLATFORM'
    }),
    [findings]
  )
  const exportPayload = useMemo(() => ({
    runAt: reviewAt || null,
    ruleVersion: ruleVersion || null,
    signals: filteredSignals,
    findings: filteredFindings,
  }), [filteredFindings, filteredSignals, reviewAt, ruleVersion])
  const exportJson = useMemo(() => JSON.stringify(exportPayload, null, 2), [exportPayload])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportJson)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  return (
    <div className="card">
      {exportOpen && (
        <div className="modalMask" onMouseDown={() => setExportOpen(false)}>
          <div className="modal" style={{ width: 'min(820px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
            <div className="modalHeader">
              <div className="sectionTitle">平台机审证据摘要</div>
              <button type="button" onClick={() => setExportOpen(false)}>关闭</button>
            </div>
            <div className="small" style={{ marginTop: 6 }}>包含平台 SENSITIVE_MATRIX 信号与平台命中摘要。</div>
            <textarea
              readOnly
              value={exportJson}
              style={{ width: '100%', minHeight: 240, marginTop: 12, fontFamily: 'monospace' }}
            />
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12, gap: 8 }}>
              {copyStatus === 'copied' && <div className="small" style={{ color: '#1e6630' }}>已复制</div>}
              {copyStatus === 'failed' && <div className="small" style={{ color: '#c00' }}>复制失败</div>}
              <button className="primary" type="button" onClick={handleCopy}>复制 JSON</button>
            </div>
          </div>
        </div>
      )}
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="sectionTitle">平台机审信息</div>
        {hasRun && (
          <div className="row" style={{ gap: 8 }}>
            <button className="ghostButton" onClick={() => {
              setCopyStatus('idle')
              setExportOpen(true)
            }}>
              导出证据摘要
            </button>
            <button className="ghostButton" onClick={onReuseMachineReview}>
              复用为人工结果（可编辑）
            </button>
          </div>
        )}
      </div>
      {entitlementLoading && (
        <div className="small" style={{ marginTop: 8 }}>加载权限中…</div>
      )}
      {!entitlementLoading && !enabled && (
        <div className="softPanel" style={{ marginTop: 8 }}>
          <div className="small">平台机审未开通，请联系运营开通。</div>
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
          {chargeMsg && <div className="small" style={{ marginTop: 6, color: '#1e6630' }}>{chargeMsg}</div>}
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
          {isStale && (
            <div className="card" style={{ marginTop: 8, background: '#FFF4E5', borderColor: '#FFD591' }}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="small" style={{ color: '#8C3F00' }}>
                  平台规则已更新，当前结果可能过期。
                </div>
                <button
                  className="primary"
                  type="button"
                  disabled={!canRun || running}
                  onClick={onRun}
                >
                  一键重跑
                </button>
              </div>
            </div>
          )}
          <div className="small" style={{ marginTop: 8 }}>
            平台机审信号：{signals.length} 条 / 命中：{findings.length} 条
            {reviewAt && <span> · 运行时间：{new Date(reviewAt).toLocaleString()}</span>}
            {ruleVersion && <span> · 规则版本：{ruleVersion}</span>}
          </div>
          {chargeMsg && <div className="small" style={{ marginTop: 6, color: '#1e6630' }}>{chargeMsg}</div>}
          {runErr && <div className="small" style={{ marginTop: 6, color: '#c00' }}>{runErr}</div>}
          <div style={{ marginTop: 8 }}>
            <div className="subTitle">Signals</div>
            {signalsLoading && <div className="small">加载中…</div>}
            {!signalsLoading && signals.length === 0 && <div className="small">暂无平台机审信号</div>}
            {!signalsLoading && signals.length > 0 && (
              <div style={{ display: 'grid', gap: 6 }}>
                {signals.map((signal) => (
                  <div key={signal.id} className="small">{formatSignal(signal)}</div>
                ))}
              </div>
            )}
          </div>
          <div style={{ marginTop: 8 }}>
            <div className="subTitle">Findings</div>
            {findingsLoading && <div className="small">加载中…</div>}
            {!findingsLoading && findingRows.length === 0 && <div className="small">暂无平台机审命中</div>}
            {!findingsLoading && findingRows.length > 0 && (
              <div style={{ display: 'grid', gap: 6 }}>
                {findingRows.map((item) => (
                  <div key={item.id} className="small">
                    {item.ruleName} · {item.term}{item.variant ? ` / ${item.variant}` : ''} · {item.source}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
