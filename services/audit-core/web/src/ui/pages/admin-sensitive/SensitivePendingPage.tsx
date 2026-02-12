import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiGet, apiPost } from '../../../api/client'
import type { SensitivePendingElementItem } from '../../../types/dto'

type PendingResponse = { ok: true; items: SensitivePendingElementItem[] }

const STATUS_TABS = [
  { key: 'PENDING', label: '待确认' },
  { key: 'APPROVED', label: '已通过' },
  { key: 'REJECTED', label: '已拒绝' },
] as const

const ELEMENT_TYPE_LABELS: Record<SensitivePendingElementItem['elementType'], string> = {
  TERM: '单一词',
  COOCCURRENCE: '组合词',
  ENTITY: '主体',
  THEME: '主题',
}

function formatTime(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN')
}

function buildSummary(item: SensitivePendingElementItem) {
  const payload = item.payload || {}
  if (item.elementType === 'TERM') return payload.term || '—'
  if (item.elementType === 'COOCCURRENCE') {
    const companions = Array.isArray(payload.companions) ? payload.companions.join(' / ') : ''
    return `${payload.anchor || '—'}${companions ? ` + ${companions}` : ''}`
  }
  if (item.elementType === 'ENTITY') return payload.name || '—'
  if (item.elementType === 'THEME') return `${payload.code || '—'} · ${payload.name || '—'}`
  return '—'
}

export function SensitivePendingPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<(typeof STATUS_TABS)[number]['key']>('PENDING')
  const [items, setItems] = useState<SensitivePendingElementItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    setMessage('')
    try {
      const resp = await apiGet<PendingResponse>(`/api/admin/sensitive/pending-elements?status=${status}`)
      setItems(resp.items || [])
    } catch (err: any) {
      setError(err?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  const hasItems = items.length > 0
  const statusTabs = useMemo(() => STATUS_TABS.map((tab) => (
    <button
      key={tab.key}
      className={`pill ${status === tab.key ? 'active' : ''}`}
      onClick={() => setStatus(tab.key)}
    >
      {tab.label}
    </button>
  )), [status])

  async function handleApprove(item: SensitivePendingElementItem) {
    const ok = window.confirm('确认通过该待确认元素吗？')
    if (!ok) return
    setError('')
    setMessage('')
    try {
      await apiPost(`/api/admin/sensitive/pending-elements/${item.id}/approve`)
      setMessage('已通过并写入元素库')
      await load()
    } catch (err: any) {
      setError(err?.message || '操作失败')
    }
  }

  async function handleReject(item: SensitivePendingElementItem) {
    const note = window.prompt('拒绝原因（可选）', '') || ''
    setError('')
    setMessage('')
    try {
      await apiPost(`/api/admin/sensitive/pending-elements/${item.id}/reject`, { note: note.trim() || null })
      setMessage('已拒绝')
      await load()
    } catch (err: any) {
      setError(err?.message || '操作失败')
    }
  }

  function handleJump(item: SensitivePendingElementItem) {
    const binding = item.binding || {}
    if (!binding.taskId || !binding.riskFactId) return
    navigate(`/app/review/tasks/${binding.taskId}/assessment?focusRiskFact=${binding.riskFactId}`)
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">敏感元素待确认</div>
          <div className="small">集中审核来自评估页选词的待入库元素。</div>
        </div>
        <div className="row">
          <button onClick={load} disabled={loading}>{loading ? '刷新中…' : '刷新'}</button>
        </div>
      </div>

      <div className="card" style={{ borderColor: '#f6d9a8', background: '#fff8eb', marginBottom: 12 }}>
        <div className="small" style={{ color: '#8a5a00' }}>
          历史遗留/人工导入工具：该页面不参与规则保存、RuleBundle 发布与机审主链路。
        </div>
      </div>

      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}
      {message && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{message}</div>}

      <div className="pill-list" style={{ marginBottom: 12 }}>
        {statusTabs}
      </div>

      <div className="card">
        {!hasItems && !loading && <div className="small muted">暂无记录。</div>}
        {loading && <div className="small muted">加载中…</div>}
        {hasItems && (
          <div className="history-list">
            {items.map((item) => {
              const binding = item.binding || {}
              const payload = item.payload || {}
              return (
                <div key={item.id} className="history-item">
                  <div className="history-item-title">
                    {ELEMENT_TYPE_LABELS[item.elementType]} · {buildSummary(item)}
                  </div>
                  <div className="small muted">
                    维度：{payload.dimension || '—'} · 提交人：{item.createdByName || item.createdBy || '—'} · 提交时间：{formatTime(item.createdAt)}
                  </div>
                  <div className="small">
                    来源：taskId {binding.taskId || '—'} · riskFactId {binding.riskFactId || '—'} · 字段 {binding.field || '—'}
                  </div>
                  {binding.selectionText && (
                    <div className="small">选词：{binding.selectionText}</div>
                  )}
                  {item.reviewNote && (
                    <div className="small muted">审核备注：{item.reviewNote}</div>
                  )}
                  {(item.reviewedAt || item.reviewedByName || item.reviewedBy) && (
                    <div className="small muted">
                      审核人：{item.reviewedByName || item.reviewedBy || '—'} · 时间：{formatTime(item.reviewedAt)}
                    </div>
                  )}
                  <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      disabled={!binding.taskId || !binding.riskFactId}
                      onClick={() => handleJump(item)}
                    >
                      查看来源证据
                    </button>
                    {status === 'PENDING' && (
                      <>
                        <button className="btn btn-secondary" type="button" onClick={() => handleReject(item)}>拒绝</button>
                        <button className="btn btn-primary" type="button" onClick={() => handleApprove(item)}>通过</button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default SensitivePendingPage
