import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

function isAssessmentEnabled() {
  const envEnabled = typeof process !== 'undefined' && process.env?.ENABLE_ASSESSMENT === '1'
  const storageEnabled =
    typeof window !== 'undefined' && window.localStorage.getItem('ENABLE_ASSESSMENT') === '1'
  return Boolean(envEnabled || storageEnabled)
}

function isDevLikeEnv() {
  if (typeof import.meta === 'undefined') return false
  return Boolean(import.meta.env?.DEV) || ['development', 'test'].includes(String(import.meta.env?.MODE || ''))
}

export function AssessmentPlaygroundPage() {
  const nav = useNavigate()
  const [taskId, setTaskId] = useState('')
  const enabled = useMemo(() => isAssessmentEnabled(), [])
  const devLike = useMemo(() => isDevLikeEnv(), [])

  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <div className="page-header">
        <div>
          <div className="page-title">Assessment Playground</div>
          <div className="small muted">仅 dev/test 环境可见，用于快速进入新审读页。</div>
        </div>
      </div>

      {!enabled && (
        <div className="alert alert-warning">
          当前 feature flag 关闭。可在控制台执行：
          <code style={{ marginLeft: 6 }}>localStorage.setItem('ENABLE_ASSESSMENT','1')</code>
        </div>
      )}

      {!devLike && <div className="alert alert-error">当前环境不是 dev/test，入口应不可见。</div>}

      <div className="review-section" style={{ gap: 12 }}>
        <label className="asset-upload-field" style={{ width: '100%', justifyContent: 'space-between' }}>
          <span>taskId</span>
          <input
            style={{ flex: 1, marginLeft: 8 }}
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            placeholder="输入任务 ID，例如 1001"
          />
        </label>
        <div className="row" style={{ gap: 8 }}>
          <button
            className="btn btn-primary"
            disabled={!taskId.trim()}
            onClick={() => nav(`/app/review/tasks/${taskId.trim()}/assessment`)}
          >
            进入风险评估（新）
          </button>
          <button className="btn btn-ghost" onClick={() => nav('/app/order')}>
            返回任务列表
          </button>
        </div>
      </div>
    </div>
  )
}

export default AssessmentPlaygroundPage
