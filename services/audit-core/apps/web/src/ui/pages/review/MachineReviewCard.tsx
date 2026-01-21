import React from 'react'
import type { MachineReviewConfig, MachineReviewFinding, RiskSignal, TaskItem, TenantEntitlement } from '../../../types/dto'
import type { MachineRiskLevel } from './types'
import { formatSignalText, getSensitiveImages, resolveAssetUrl } from './utils'

type MachineReviewCardProps = {
  task: TaskItem | null
  machineRisk: MachineRiskLevel
  machineCategories: string[]
  machineCategoryFilter: string
  onMachineCategoryFilterChange: (nextValue: string) => void
  machineFindings: MachineReviewFinding[]
  machineFindingsErr: string
  visibleFindings: MachineReviewFinding[]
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
}

export function MachineReviewCard({
  task,
  machineRisk,
  machineCategories,
  machineCategoryFilter,
  onMachineCategoryFilterChange,
  machineFindings,
  machineFindingsErr,
  visibleFindings,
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
}: MachineReviewCardProps) {
  const sensitiveImages = getSensitiveImages(sensitiveImageSignals)
    .map((url) => resolveAssetUrl(url))
    .filter(Boolean)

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
            {!canRunMachineReview && machineConfig && (
              <div className="small" style={{ marginTop: 6, color: '#c00' }}>
                {machineConfig.enabled ? '机审额度已用完' : '机审能力未启用'}
              </div>
            )}
          </div>
        </div>
      )}

      {hasMachineReview && (
        <>
          <div className="row" style={{ marginTop: 6, flexWrap: 'wrap', gap: 8 }}>
            <span className="badge">风险等级：{machineRisk.level}</span>
            <span className="badge">机审结果：{task?.machineResult || '-'}</span>
          </div>
          {machineReviewAt && (
            <div className="small" style={{ marginTop: 6 }}>
              机审时间：{new Date(machineReviewAt).toLocaleString()}
            </div>
          )}

          <div style={{ marginTop: 8 }}>
            <div className="subTitle">命中敏感词</div>
            {machineFindings.length > 0 && (
              <div className="row" style={{ marginTop: 6, alignItems: 'center' }}>
                <div className="small" style={{ width: 80 }}>分类筛选</div>
                <select value={machineCategoryFilter} onChange={(e) => onMachineCategoryFilterChange(e.target.value)}>
                  <option value="">全部</option>
                  {machineCategories.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>
            )}
            {machineFindingsErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{machineFindingsErr}</div>}
            {machineFindings.length === 0 && !machineFindingsErr && <div className="small">暂无机审命中</div>}
            {machineFindings.length > 0 && visibleFindings.length === 0 && !machineFindingsErr && (
              <div className="small" style={{ marginTop: 6 }}>暂无匹配的机审命中</div>
            )}
            {visibleFindings.map((finding) => (
              <div key={finding.id} className="softPanel" style={{ marginTop: 8 }}>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <span className="badge">{finding.category}</span>
                <span className="pill">{finding?.term ?? '-'}</span>
                  {finding.variant && <span className="small">变体：{finding.variant}</span>}
                  <span className="small">来源：{finding.source}</span>
                </div>
                <div className="small" style={{ marginTop: 4 }}>
                  位置：{[
                    finding.chapter && `章节 ${finding.chapter}`,
                    finding.page && `页码 ${finding.page}`,
                    finding.paragraph && `段落 ${finding.paragraph}`,
                  ]
                    .filter(Boolean)
                    .join(' / ') || '未知'}
                </div>
                <div className="small" style={{ marginTop: 4 }}>上下文：{finding.context || '暂无上下文'}</div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="subTitle">命中实体</div>
            <div className="row" style={{ marginTop: 6, flexWrap: 'wrap', gap: 8 }}>
              {sensitiveEntitySignals.length === 0 && <div className="small">暂无命中实体</div>}
              {sensitiveEntitySignals.map((signal) => (
                <span key={signal.id} className="pill">{formatSignalText(signal)}</span>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="subTitle">命中敏感主题</div>
            <div className="row" style={{ marginTop: 6, flexWrap: 'wrap', gap: 8 }}>
              {sensitiveTopicSignals.length === 0 && <div className="small">暂无敏感主题</div>}
              {sensitiveTopicSignals.map((signal) => (
                <span key={signal.id} className="pill">{formatSignalText(signal)}</span>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="subTitle">敏感图片</div>
            <div className="row" style={{ marginTop: 8 }}>
              {sensitiveImages.length === 0 && <div className="small">暂无敏感图片</div>}
              {sensitiveImages.map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => onPreviewImage(url)}
                  style={{ padding: 0, border: 'none', background: 'transparent', cursor: 'zoom-in' }}
                >
                  <img className="thumb" src={url} alt="敏感图片" />
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="subTitle">AI语义分析</div>
            {aiEntitlement && !aiEntitlement.enabled && (
              <div className="small" style={{ marginTop: 6 }}>
                该能力未开通，请联系管理员在“运营管理系统-配置中心”开通
              </div>
            )}
            {aiEntitlement && aiEntitlement.enabled && aiEntitlement.quota > 0 && aiEntitlement.usedCount >= aiEntitlement.quota && (
              <div className="small" style={{ marginTop: 6 }}>
                本月额度已用完，请扩容或下月重置
              </div>
            )}
            {!aiEntitlement || (aiEntitlement.enabled && (aiEntitlement.quota === 0 || aiEntitlement.usedCount < aiEntitlement.quota)) ? (
              <>
                {signalsErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{signalsErr}</div>}
                {aiErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{aiErr}</div>}
                <div className="softPanel" style={{ marginTop: 8 }}>
                  <div className="small" style={{ whiteSpace: 'pre-wrap' }}>
                    {aiSummary || '暂无分析内容'}
                  </div>
                </div>
                {aiSignals.length > 0 && (
                  <div className="small" style={{ marginTop: 8 }}>最近生成：{String(aiSignals[0].createdAt).slice(0, 19).replace('T', ' ')}</div>
                )}
              </>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
}
