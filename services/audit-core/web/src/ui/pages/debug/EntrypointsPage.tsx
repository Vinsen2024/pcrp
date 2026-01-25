import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getStoredUser } from '../../../utils/auth'
import { isAssessmentEnabled, isDevLikeEnv } from '../../../utils/assessmentFlag'

export function EntrypointsPage() {
  const nav = useNavigate()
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
  const envMode = useMemo(() => {
    if (typeof import.meta === 'undefined') return '-'
    return String(import.meta.env?.MODE ?? '-')
  }, [])

  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <div className="page-header">
        <div>
          <div className="page-title">Entrypoint Self-Check</div>
          <div className="small muted">仅 dev/test 环境可访问，用于检查关键入口是否可见。</div>
        </div>
        <button className="btn btn-ghost" onClick={() => nav('/app/order')}>
          返回任务列表
        </button>
      </div>

      {!devLike && (
        <div className="alert alert-error">
          <div style={{ fontWeight: 600, marginBottom: 6 }}>入口不可用（当前环境非 dev/test）</div>
          <div className="small">
            env 判定：devLike = <strong>false</strong>，MODE = <strong>{envMode}</strong>。
          </div>
          <div className="small" style={{ marginTop: 6 }}>
            该页面仅用于开发/测试自检，请在 dev/test 环境启动或构建后再访问。
          </div>
          <div className="small" style={{ marginTop: 6 }}>
            如需临时打开 assessment，可在控制台执行：<code>localStorage.setItem('ENABLE_ASSESSMENT','1')</code>，
            或配置 <code>VITE_ENABLE_ASSESSMENT=1</code> 并重新构建。
          </div>
          <div className="small" style={{ marginTop: 6 }}>
            入口自检页本身无法在生产环境强制开启，请联系管理员切换运行环境。
          </div>
        </div>
      )}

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
          <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
            <button
              className="btn btn-secondary"
              onClick={() => {
                if (typeof window === 'undefined') return
                window.localStorage.setItem('ENABLE_ASSESSMENT', '1')
                window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '已写入 ENABLE_ASSESSMENT=1', variant: 'success' } }))
              }}
            >
              一键开启 localStorage
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                if (typeof window === 'undefined') return
                window.localStorage.removeItem('ENABLE_ASSESSMENT')
                window.dispatchEvent(new CustomEvent('app:toast', { detail: { message: '已清除 ENABLE_ASSESSMENT', variant: 'info' } }))
              }}
            >
              清除 localStorage
            </button>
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
              onClick={() => nav(`/app/review/tasks/${taskId.trim()}/assessment`)}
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
