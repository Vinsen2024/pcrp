import React from 'react'

export function RuleStatusLegend() {
  return (
    <div className="card" style={{ marginBottom: 12, borderColor: '#e5e7eb', background: '#fafafa' }}>
      <div className="sectionTitle">状态图例 / 解释</div>
      <div className="small" style={{ marginTop: 6 }}>
        <div>草稿状态：DRAFT（草稿）/ READY（待发布）/ ACTIVE（已发布一致）/ DISABLED（停用待发布）</div>
        <div>线上生效：isInActiveRuleset（是/否）</div>
        <div>未发布变更：hasUnpublishedChanges（是/否）</div>
      </div>
      <div className="small muted" style={{ marginTop: 6 }}>只有发布规则集（或快速发布）才会影响机审。</div>
    </div>
  )
}

export default RuleStatusLegend
