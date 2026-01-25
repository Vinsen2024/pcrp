import React, { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { isDevLikeEnv } from '../../../utils/assessmentFlag'

export function AssessmentDisabledPage() {
  const nav = useNavigate()
  const devLike = useMemo(() => isDevLikeEnv(), [])
  const envMode = useMemo(() => {
    if (typeof import.meta === 'undefined') return '-'
    return String(import.meta.env?.MODE ?? '-')
  }, [])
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
          <div className="page-title">风险评估不可用</div>
          <div className="small muted">当前环境未开启 assessment 功能，请先启用后再进入审读详情页。</div>
        </div>
        <button className="btn btn-ghost" onClick={() => nav('/app/order')}>
          返回任务列表
        </button>
      </div>

      <div className="alert alert-warning" style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>assessment 功能已关闭</div>
        <div className="small">
          env 判定：devLike = <strong>{String(devLike)}</strong>，MODE = <strong>{envMode}</strong>。
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div className="sectionTitle">当前开关状态</div>
        </div>
        <div className="card-body" style={{ display: 'grid', gap: 8 }}>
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
          <div className="sectionTitle">开启方式</div>
        </div>
        <div className="card-body" style={{ display: 'grid', gap: 10 }}>
          <div className="small">
            本地临时开启：在控制台执行
            <code style={{ marginLeft: 6 }}>localStorage.setItem('ENABLE_ASSESSMENT','1')</code>
          </div>
          <div className="small">
            持久开启：设置 <code>VITE_ENABLE_ASSESSMENT=1</code> 并重新构建/部署。
          </div>
        </div>
      </div>
    </div>
  )
}

export default AssessmentDisabledPage
