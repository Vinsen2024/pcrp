import React from 'react'
import { Link } from 'react-router-dom'

export function ElementCapabilityBanner() {
  return (
    <div className="card" style={{ marginBottom: 12, borderColor: '#dbeafe', background: '#f8fbff' }}>
      <div className="sectionTitle">识别能力（敏感元素）</div>
      <div className="small" style={{ marginTop: 6 }}>
        <div>这里维护的是“系统能识别什么”（词/实体/主题/名单项）。</div>
        <div>修改不会立即影响机审结果。</div>
        <div>机审使用的是“已发布的规则集”，需在规则库中发布后生效。</div>
      </div>
      <div style={{ marginTop: 10 }}>
        <Link to="/app/admin/sensitive/rules">
          <button type="button">去过滤规则库</button>
        </Link>
      </div>
    </div>
  )
}

export default ElementCapabilityBanner
