import React from 'react'

export function ElementCapabilityBanner() {
  return (
    <div className="card" style={{ marginBottom: 12, borderColor: '#dbeafe', background: '#f8fbff' }}>
      <div className="sectionTitle">识别能力（敏感元素）</div>
      <div className="small" style={{ marginTop: 6 }}>
        <div>这里维护的是“系统能识别什么”（词/实体/主题/名单项）。</div>
        <div>修改不会立即影响机审结果。</div>
        <div>此处仅维护元素识别能力，规则生效路径请在规则库查看（本页不提供发布/停用操作）。</div>
      </div>
    </div>
  )
}

export default ElementCapabilityBanner
