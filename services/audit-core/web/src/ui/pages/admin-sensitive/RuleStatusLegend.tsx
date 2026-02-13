import React from 'react'

export function RuleStatusLegend() {
  return (
    <div className="card" style={{ marginBottom: 12, borderColor: '#e5e7eb', background: '#fafafa' }}>
      <div className="sectionTitle">状态说明</div>
      <div className="small" style={{ marginTop: 6 }}>
        <div>规则状态：草稿 / 待发布 / 运行中 / 已停用（待发布后线上移除）</div>
        <div>线上生效：是（当前线上版本正在使用该规则）/ 否（仅草稿或待发布）</div>
        <div>未发布变更：是（需要发布规则包后才会影响线上）</div>
      </div>
      <div className="small muted" style={{ marginTop: 6 }}>只有发布规则包后，机审结果才会变化。</div>
    </div>
  )
}

export default RuleStatusLegend
