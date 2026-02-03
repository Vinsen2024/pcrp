import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getStoredUser } from '../../../utils/auth'
import { isAssessmentEnabled, isDevLikeEnv } from '../../../utils/assessmentFlag'

export function EntrypointsPage() {
  const navigate = useNavigate()
  const me = getStoredUser()
  const [taskId, setTaskId] = useState('')
  const assessmentEnabled = useMemo(() => isAssessmentEnabled(), [])
  const devLike = useMemo(() => isDevLikeEnv(), [])
  const envFlag = useMemo(() => {
    if (typeof import.meta === 'undefined') return '-'
    return String(import.meta.env?.VITE_ENABLE_ASSESSMENT ?? '-')
  }, [])
  const storageFlag = useMemo(() => {
    if (typeof window === 'undefined') return '-'
    return window.localStorage.getItem('ENABLE_ASSESSMENT') ?? '-'
  }, [])

  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <div className="page-header">
        <div>
          <div className="page-title">Entrypoint Self-Check</div>
          <div className="small muted">仅 dev/test 环境可访问，用于检查关键入口是否可见。</div>
        </div>
        <button className="btn btn-ghost" onClick={() => navigate('/app/order/pending')}>
          返回任务列表
        </button>
      </div>

      {!devLike && <div className="alert alert-error">当前环境不是 dev/test，入口应不可见。</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div className="sectionTitle">当前用户</div>
        </div>
        <div className="card-body" style={{ display: 'grid', gap: 8 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small muted">Role</span>
            <span>{me?.role || '-'}</span>
          </div>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small muted">Tenant ID</span>
            <span>{me?.tenantId ?? '-'}</span>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div className="sectionTitle">Assessment Flag</div>
        </div>
        <div className="card-body" style={{ display: 'grid', gap: 8 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small muted">Enabled</span>
            <span>{assessmentEnabled ? 'true' : 'false'}</span>
          </div>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small muted">VITE_ENABLE_ASSESSMENT</span>
            <span>{envFlag}</span>
          </div>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small muted">localStorage ENABLE_ASSESSMENT</span>
            <span>{storageFlag}</span>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="sectionTitle">关键入口</div>
          <div className="small muted">点击链接跳转验证入口可访问</div>
        </div>
        <div className="card-body" style={{ display: 'grid', gap: 12 }}>
          <Link to="/app/admin/sensitive/terms">敏感词：/app/admin/sensitive/terms</Link>
          <Link to="/app/admin/sensitive/lists">清单：/app/admin/sensitive/lists</Link>
          <Link to="/app/admin/sensitive/releases">版本发布：/app/admin/sensitive/releases</Link>
          <Link to="/app/admin/sensitive/tester">机审测试器：/app/admin/sensitive/tester</Link>
          <Link to="/app/review/assessment-playground">assessment 示例：/app/review/assessment-playground</Link>
          <div className="review-section" style={{ gap: 10 }}>
            <label className="asset-upload-field" style={{ width: '100%', justifyContent: 'space-between' }}>
              <span>taskId</span>
              <input
                style={{ flex: 1, marginLeft: 8 }}
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                placeholder="输入任务 ID 直达 assessment"
              />
            </label>
            <button
              className="btn btn-secondary"
              disabled={!taskId.trim()}
              onClick={() => navigate(`/app/review/tasks/${taskId.trim()}/assessment`)}
            >
              跳转 assessment
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default EntrypointsPage
