import React, { useMemo } from 'react'
import {
  computeReasonCodeOptions,
  computeRiskProfileRows,
  filterHitsByDimensionReasonStatus,
  type MachineReviewStatusFilter,
  type RiskProfileHit,
} from './riskProfile'

type Props = {
  hits: RiskProfileHit[]
  statusMap: Record<string, 'CONFIRMED' | 'FALSE_POSITIVE'>
  dimensions: readonly string[]
  selectedDimension: string | null
  setSelectedDimension: (value: string | null) => void
  selectedReasonCode: string | null
  setSelectedReasonCode: (value: string | null) => void
  statusFilter: MachineReviewStatusFilter
  setStatusFilter: (value: MachineReviewStatusFilter) => void
}

export function RiskProfileModule({
  hits,
  statusMap,
  dimensions,
  selectedDimension,
  setSelectedDimension,
  selectedReasonCode,
  setSelectedReasonCode,
  statusFilter,
  setStatusFilter,
}: Props) {
  const riskProfileRows = useMemo(() => computeRiskProfileRows(hits, statusMap, dimensions), [dimensions, hits, statusMap])

  const reasonCodeBaseHits = useMemo(
    () => filterHitsByDimensionReasonStatus(hits, statusMap, selectedDimension, null, statusFilter),
    [hits, selectedDimension, statusFilter, statusMap],
  )

  const reasonCodeOptions = useMemo(() => computeReasonCodeOptions(reasonCodeBaseHits), [reasonCodeBaseHits])

  const riskProfileSummary = useMemo(
    () =>
      riskProfileRows.reduce(
        (acc, row) => ({
          total: acc.total + row.total,
          unhandled: acc.unhandled + row.unhandled,
          confirmed: acc.confirmed + row.confirmed,
          falsePositive: acc.falsePositive + row.falsePositive,
        }),
        { total: 0, unhandled: 0, confirmed: 0, falsePositive: 0 },
      ),
    [riskProfileRows],
  )

  return (
    <section className="review-section">
      <div className="section-title">风险画像分布（正文命中）</div>
      <div className="small muted" style={{ marginBottom: 8 }}>
        未处理 {riskProfileSummary.unhandled} / 总数 {riskProfileSummary.total} · 已确认 {riskProfileSummary.confirmed} · 误报{' '}
        {riskProfileSummary.falsePositive}
      </div>
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        <div className="small">状态筛选</div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as MachineReviewStatusFilter)}>
          <option value="UNHANDLED">仅未处理</option>
          <option value="ALL">全部</option>
          <option value="CONFIRMED">已确认</option>
          <option value="FALSE_POSITIVE">误报</option>
        </select>
        {selectedDimension && (
          <>
            <div className="small">
              命中原因
              <span
                title="命中原因：规则/模型给出的原因标签（代码）。"
                style={{ marginLeft: 4, cursor: 'help', color: '#6b7280' }}
                aria-label="reason-code-tip"
              >
                ℹ️
              </span>
            </div>
            <select value={selectedReasonCode || ''} onChange={(e) => setSelectedReasonCode(e.target.value || null)}>
              <option value="">全部命中原因</option>
              {reasonCodeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.value} ({option.count})
                </option>
              ))}
            </select>
          </>
        )}
        {selectedDimension && <button onClick={() => setSelectedDimension(null)}>清除维度筛选</button>}
      </div>
      <div className="profile-list">
        {riskProfileRows.map((row) => {
          const active = selectedDimension === row.dimension
          return (
            <button
              key={row.dimension}
              className="profile-item"
              style={{ textAlign: 'left', borderColor: active ? '#2563eb' : undefined, background: active ? '#eff6ff' : undefined }}
              onClick={() => setSelectedDimension(active ? null : row.dimension)}
            >
              <div className="profile-item-title">{row.dimension}</div>
              <div className="small">
                {row.unhandled}/{row.total}
                {row.unhandled > 0 ? ' · 需人工' : ''}
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default RiskProfileModule
