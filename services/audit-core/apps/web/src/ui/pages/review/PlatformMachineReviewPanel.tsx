import React, { useMemo } from 'react'
import type { MachineReviewFinding, RiskSignal, TenantEntitlement } from '../../../types/dto'
import { parseMachineContext } from './utils'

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
}

function formatSignal(signal: RiskSignal) {
  const evidence = typeof signal.evidence === 'object' && signal.evidence ? signal.evidence as Record<string, unknown> : {}
  const category = typeof evidence.category === 'string' ? evidence.category : ''
  const term = typeof evidence.term === 'string' ? evidence.term : ''
  const contextTerm = typeof evidence.contextTerm === 'string' ? evidence.contextTerm : ''
  const summary = [category, term, contextTerm].filter(Boolean).join(' / ')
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
}: PlatformMachineReviewPanelProps) {
  const enabled = entitlement?.enabled === true
  const quota = entitlement?.quota ?? 0
  const usedCount = entitlement?.usedCount ?? 0
  const hasRun = signals.length > 0 || findings.length > 0
  const remainingQuota = quota > 0 ? Math.max(0, quota - usedCount) : null
  const findingRows = useMemo(() => (
    findings.map((finding) => {
      const context = parseMachineContext(finding.context)
      const ruleName = context?.ruleName || finding.category
      return {
        id: finding.id,
        ruleName,
        term: finding.term,
        variant: finding.variant,
        source: finding.source,
      }
    })
  ), [findings])

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="sectionTitle">平台机审信息</div>
        {hasRun && (
          <button className="ghostButton" onClick={onReuseMachineReview}>
            复用为人工结果（可编辑）
          </button>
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
            平台机审信号：{signals.length} 条 / 命中：{findings.length} 条
          </div>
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
