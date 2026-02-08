import React, { useMemo } from 'react'
import type { MachineReviewConfig, MachineReviewFinding, RiskSignal, TaskItem, TenantEntitlement } from '../../../types/dto'
import type { MachineRiskLevel } from './types'
import { formatSignalText, getSensitiveImages, isMatrixLikeFindingContext, resolveAssetUrl } from './utils'

type StatusFilter = 'ALL' | 'UNHANDLED' | 'CONFIRMED' | 'FALSE_POSITIVE'

type MachineReviewCardProps = {
  task: TaskItem | null
  machineRisk: MachineRiskLevel
  machineFindings: MachineReviewFinding[]
  machineFindingsErr: string
  hasMachineReview: boolean
  machineConfig: MachineReviewConfig | null
  remainingQuota: number
  machineRunErr: string
  canRunMachineReview: boolean
  machineRunning: boolean
  runMachineReview: () => void
  signalsErr: string
  aiErr: string
  aiSummary: string
  aiSignals: RiskSignal[]
  sensitiveEntitySignals: RiskSignal[]
  sensitiveTopicSignals: RiskSignal[]
  sensitiveImageSignals: RiskSignal[]
  machineReviewAt: string
  onPreviewImage: (url: string) => void
  aiEntitlement?: TenantEntitlement
  selectedDimension?: string | null
  statusFilter?: StatusFilter
  onStatusFilterChange?: (next: StatusFilter) => void
  onSubmitFindingFeedback?: (findingId: number, status: Exclude<StatusFilter, 'ALL' | 'UNHANDLED'>) => Promise<void>
}

function getFindingStatus(finding: MachineReviewFinding): Exclude<StatusFilter, 'ALL'> {
  if (!finding.feedback) return 'UNHANDLED'
  if (finding.feedback.status === 'CONFIRMED') return 'CONFIRMED'
  return 'FALSE_POSITIVE'
}

export function MachineReviewCard({
  task,
  machineRisk,
  machineFindings,
  machineFindingsErr,
  hasMachineReview,
  machineConfig,
  remainingQuota,
  machineRunErr,
  canRunMachineReview,
  machineRunning,
  runMachineReview,
  signalsErr,
  aiErr,
  aiSummary,
  aiSignals,
  sensitiveEntitySignals,
  sensitiveTopicSignals,
  sensitiveImageSignals,
  machineReviewAt,
  onPreviewImage,
  aiEntitlement,
  selectedDimension = null,
  statusFilter = 'UNHANDLED',
  onStatusFilterChange,
  onSubmitFindingFeedback,
}: MachineReviewCardProps) {
  const sensitiveImages = getSensitiveImages(sensitiveImageSignals)
    .map((url) => resolveAssetUrl(url))
    .filter(Boolean)

  const visibleFindings = useMemo(() => {
    return machineFindings.filter((finding) => {
      if (isMatrixLikeFindingContext(finding.context)) return false
      if (selectedDimension && finding.dimension !== selectedDimension) return false
      if (statusFilter === 'ALL') return true
      const status = getFindingStatus(finding)
      return status === statusFilter
    })
  }, [machineFindings, selectedDimension, statusFilter])

  return (
    <div className="card">
      <div className="sectionTitle">机审信息</div>
      {!hasMachineReview && (
        <div className="softPanel" style={{ marginTop: 8 }}>
          <div className="small">当前任务尚未执行机审。</div>
          {machineConfig && (
            <div className="small" style={{ marginTop: 4 }}>剩余额度：{remainingQuota} / {machineConfig.quota}</div>
          )}
          {machineRunErr && <div className="small" style={{ marginTop: 6, color: '#c00' }}>{machineRunErr}</div>}
          <div style={{ marginTop: 8 }}>
            <button className="primary" disabled={!canRunMachineReview || machineRunning} onClick={runMachineReview}>
              {machineRunning ? '执行中…' : '执行机审'}
            </button>
          </div>
        </div>
      )}

      {hasMachineReview && (
        <>
          <div className="row" style={{ marginTop: 6, flexWrap: 'wrap', gap: 8 }}>
            <span className="badge">风险等级：{machineRisk.level}</span>
            <span className="badge">机审结果：{task?.machineResult || '-'}</span>
          </div>
          {machineReviewAt && <div className="small" style={{ marginTop: 6 }}>机审时间：{new Date(machineReviewAt).toLocaleString()}</div>}

          <div style={{ marginTop: 8 }}>
            <div className="subTitle">命中敏感词（仅非 Matrix）</div>
            <div className="row" style={{ marginTop: 6, gap: 8, alignItems: 'center' }}>
              <div className="small">状态筛选</div>
              <select value={statusFilter} onChange={(e) => onStatusFilterChange?.(e.target.value as StatusFilter)}>
                <option value="UNHANDLED">仅未处理</option>
                <option value="ALL">全部</option>
                <option value="CONFIRMED">已确认</option>
                <option value="FALSE_POSITIVE">误报</option>
              </select>
            </div>
            {machineFindingsErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{machineFindingsErr}</div>}
            {visibleFindings.length === 0 && !machineFindingsErr && <div className="small" style={{ marginTop: 6 }}>暂无匹配的机审命中</div>}
            {visibleFindings.map((finding) => {
              const status = getFindingStatus(finding)
              return (
                <div key={finding.id} className="softPanel" style={{ marginTop: 8 }}>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span className="badge">{finding.dimension}</span>
                    <span className="pill">{finding?.term ?? '-'}</span>
                    {finding.variant && <span className="small">变体：{finding.variant}</span>}
                    <span className="small">状态：{status === 'UNHANDLED' ? '未处理' : status === 'CONFIRMED' ? '已确认' : '误报'}</span>
                  </div>
                  <div className="small" style={{ marginTop: 4 }}>上下文：{finding.context || '暂无上下文'}</div>
                  <div className="row" style={{ marginTop: 6, gap: 8 }}>
                    <button disabled={status === 'CONFIRMED'} onClick={() => onSubmitFindingFeedback?.(finding.id, 'CONFIRMED')}>确认</button>
                    <button disabled={status === 'FALSE_POSITIVE'} onClick={() => onSubmitFindingFeedback?.(finding.id, 'FALSE_POSITIVE')}>误报</button>
                  </div>
                </div>
              )
            })}
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="subTitle">命中实体</div>
            <div className="row" style={{ marginTop: 6, flexWrap: 'wrap', gap: 8 }}>
              {sensitiveEntitySignals.length === 0 && <div className="small">暂无命中实体</div>}
              {sensitiveEntitySignals.map((signal) => <span key={signal.id} className="pill">{formatSignalText(signal)}</span>)}
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="subTitle">命中敏感主题</div>
            <div className="row" style={{ marginTop: 6, flexWrap: 'wrap', gap: 8 }}>
              {sensitiveTopicSignals.length === 0 && <div className="small">暂无敏感主题</div>}
              {sensitiveTopicSignals.map((signal) => <span key={signal.id} className="pill">{formatSignalText(signal)}</span>)}
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="subTitle">敏感图片</div>
            <div className="row" style={{ marginTop: 8 }}>
              {sensitiveImages.length === 0 && <div className="small">暂无敏感图片</div>}
              {sensitiveImages.map((url, idx) => (
                <button key={`${url}-${idx}`} type="button" onClick={() => onPreviewImage(url)} style={{ padding: 0, border: 'none', background: 'transparent', cursor: 'zoom-in' }}>
                  <img className="thumb" src={url} alt="敏感图片" />
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="subTitle">AI语义分析</div>
            {!aiEntitlement || (aiEntitlement.enabled && (aiEntitlement.quota === 0 || aiEntitlement.usedCount < aiEntitlement.quota)) ? (
              <>
                {signalsErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{signalsErr}</div>}
                {aiErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{aiErr}</div>}
                <div className="softPanel" style={{ marginTop: 8 }}><div className="small" style={{ whiteSpace: 'pre-wrap' }}>{aiSummary || '暂无分析内容'}</div></div>
                {aiSignals.length > 0 && <div className="small" style={{ marginTop: 8 }}>最近生成：{String(aiSignals[0].createdAt).slice(0, 19).replace('T', ' ')}</div>}
              </>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
}
