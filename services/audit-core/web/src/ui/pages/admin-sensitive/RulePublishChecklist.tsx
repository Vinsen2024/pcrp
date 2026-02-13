import React from 'react'

type ChecklistMode = 'list' | 'detail'

type Props = {
  mode: ChecklistMode
  visible: boolean
  hasPendingChanges?: boolean
  readyCount?: number
  disabledOnlineCount?: number
  status?: string
  isInActiveRuleset?: boolean
  hasUnpublishedChanges?: boolean
  showManagementOnlyHint?: boolean
}

function stepDoneStep2(mode: ChecklistMode, status?: string) {
  if (mode === 'detail') {
    const current = String(status || '').toUpperCase()
    return current === 'READY' || current === 'DISABLED'
  }
  return false
}

export function RulePublishChecklist({
  mode,
  visible,
  hasPendingChanges = false,
  readyCount = 0,
  disabledOnlineCount = 0,
  status,
  isInActiveRuleset = false,
  hasUnpublishedChanges = false,
  showManagementOnlyHint = false,
}: Props) {
  if (!visible) return null

  const detailStatus = String(status || '').toUpperCase()
  const step2Done = stepDoneStep2(mode, detailStatus)

  const goPublishButton = () => {
    const node = document.getElementById('publish-ruleset-btn')
    if (!node) return
    node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (node instanceof HTMLButtonElement) node.focus()
  }

  const goOperationArea = () => {
    const node = document.getElementById('rule-operation-area')
    if (!node) return
    node.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div className="card" style={{ marginBottom: 12, borderColor: '#bfdbfe', background: '#eff6ff' }}>
      <div className="sectionTitle" style={{ color: '#1e3a8a' }}>发布流程（影响机审的步骤）</div>
      {mode === 'list' && (
        <div className="small" style={{ marginTop: 6, color: '#1e3a8a' }}>
          当前待发布变更：待发布 {readyCount} 条，停用待移除 {disabledOnlineCount} 条。
        </div>
      )}
      {mode === 'detail' && detailStatus === 'DISABLED' && isInActiveRuleset && (
        <div className="small" style={{ marginTop: 6, color: '#b91c1c' }}>
          当前规则已停用但仍在线上生效，发布规则集后才会移除。
        </div>
      )}
      {mode === 'detail' && hasUnpublishedChanges && (
        <div className="small" style={{ marginTop: 6, color: '#1e3a8a' }}>
          当前规则存在未发布影响，请完成下方步骤将变更同步到线上执行版本。
        </div>
      )}

      <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
        <div className="small" style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <span>✅ 第一步：创建/修改规则草稿</span>
          <span className="muted">完成后可继续编辑内容</span>
        </div>

        <div className="small" style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <span>{step2Done ? '✅' : '⬜'} 第二步：设为待发布或停用</span>
          {mode === 'detail' ? (
            detailStatus === 'DRAFT'
              ? <button className="ghostButton" onClick={goOperationArea}>前往操作区</button>
              : <span className="muted">当前状态：{detailStatus === 'DRAFT' ? '草稿' : detailStatus === 'READY' ? '待发布' : detailStatus === 'DISABLED' ? '已停用' : detailStatus === 'ACTIVE' ? '运行中' : '—'}</span>
          ) : (
            <span className="muted">请在规则行点击“去发布/停用”</span>
          )}
        </div>

        <div className="small" style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <span>{hasPendingChanges ? '⬜' : '✅'} 第三步：发布规则包 → 生效到线上版本</span>
          {mode === 'list' ? (
            <button className="ghostButton" onClick={goPublishButton} disabled={!hasPendingChanges}>
              {hasPendingChanges ? '前往发布按钮' : '暂无待发布变更'}
            </button>
          ) : (
            <span className="muted">可在本页快速发布，或返回列表批量发布</span>
          )}
        </div>
      </div>

      {showManagementOnlyHint && (
        <div className="small" style={{ marginTop: 10, color: '#92400e' }}>
          部分管理动作可能不影响机审结果，请以执行版本为准。
        </div>
      )}
    </div>
  )
}

export default RulePublishChecklist
