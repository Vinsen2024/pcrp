import React, { useMemo } from 'react'
import type { MachineReviewFinding } from '../../../types/dto'
import { isMatrixLikeFindingContext } from './utils'

const DIMENSIONS = ['领导人', '主权', '政治', '历史', '宗教', '暴恐', '色情', '低俗', '性别'] as const

type StatusFilter = 'ALL' | 'UNHANDLED' | 'CONFIRMED' | 'FALSE_POSITIVE'

type RowStats = {
  dimension: string
  totalCount: number
  unhandledCount: number
  confirmedCount: number
  falsePositiveCount: number
}

type RiskProfilePanelProps = {
  findings: MachineReviewFinding[]
  selectedDimension?: string | null
  onSelectDimension?: (dimension: string | null) => void
  statusFilter?: StatusFilter
  onStatusFilterChange?: (status: StatusFilter) => void
}

function getFindingStatus(finding: MachineReviewFinding): Exclude<StatusFilter, 'ALL'> {
  if (!finding.feedback) return 'UNHANDLED'
  if (finding.feedback.status === 'CONFIRMED') return 'CONFIRMED'
  return 'FALSE_POSITIVE'
}

export function RiskProfilePanel({ findings, selectedDimension = null, onSelectDimension, statusFilter = 'UNHANDLED', onStatusFilterChange }: RiskProfilePanelProps) {
  const rows = useMemo<RowStats[]>(() => {
    const base = DIMENSIONS.map((dimension) => ({ dimension, totalCount: 0, unhandledCount: 0, confirmedCount: 0, falsePositiveCount: 0 }))
    const map = new Map(base.map((item) => [item.dimension, item]))

    findings.forEach((finding) => {
      if (isMatrixLikeFindingContext(finding.context)) return
      const row = map.get(String(finding.dimension || '') as (typeof DIMENSIONS)[number])
      if (!row) return
      row.totalCount += 1
      const status = getFindingStatus(finding)
      if (status === 'UNHANDLED') row.unhandledCount += 1
      if (status === 'CONFIRMED') row.confirmedCount += 1
      if (status === 'FALSE_POSITIVE') row.falsePositiveCount += 1
    })

    return base
  }, [findings])

  const summary = useMemo(() => rows.reduce((acc, row) => ({
    total: acc.total + row.totalCount,
    unhandled: acc.unhandled + row.unhandledCount,
    confirmed: acc.confirmed + row.confirmedCount,
    falsePositive: acc.falsePositive + row.falsePositiveCount,
  }), { total: 0, unhandled: 0, confirmed: 0, falsePositive: 0 }), [rows])

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div className="sectionTitle">风险画像分布（非 Matrix）</div>
      <div className="small" style={{ marginTop: 6 }}>
        未处理 {summary.unhandled} / 总计 {summary.total} · 已确认 {summary.confirmed} · 误报 {summary.falsePositive}
      </div>
      <div className="row" style={{ marginTop: 8, gap: 8, alignItems: 'center' }}>
        <div className="small">状态筛选</div>
        <select value={statusFilter} onChange={(e) => onStatusFilterChange?.(e.target.value as StatusFilter)}>
          <option value="UNHANDLED">仅未处理</option>
          <option value="ALL">全部</option>
          <option value="CONFIRMED">已确认</option>
          <option value="FALSE_POSITIVE">误报</option>
        </select>
        {selectedDimension && (
          <button onClick={() => onSelectDimension?.(null)}>清除维度筛选</button>
        )}
      </div>
      <div style={{ marginTop: 10 }}>
        {rows.map((row) => {
          const active = selectedDimension === row.dimension
          return (
            <button
              key={row.dimension}
              className="row"
              style={{
                width: '100%',
                justifyContent: 'space-between',
                padding: '6px 8px',
                marginBottom: 4,
                border: active ? '1px solid #2b6cb0' : '1px solid #e5e7eb',
                borderRadius: 8,
                background: active ? '#ebf8ff' : '#fff',
                cursor: 'pointer',
              }}
              onClick={() => onSelectDimension?.(active ? null : row.dimension)}
            >
              <span>{row.dimension}</span>
              <span className="small">
                {row.unhandledCount}/{row.totalCount}
                {row.unhandledCount > 0 ? ' · 需人工' : ''}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
