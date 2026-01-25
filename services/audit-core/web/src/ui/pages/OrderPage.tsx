import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getStoredUser } from '../../utils/auth'
import { apiDownload, apiGet, apiPost, apiUpload } from '../../api/client'
import type { Paged, TaskItem, RecordItem } from '../../types/dto'
import { EditRecordModal } from '../review/EditRecordModal'
import { isAssessmentEnabled, isDevLikeEnv } from '../../utils/assessmentFlag'

type Tab = 'PENDING' | 'DONE'

const STATUS_DETAIL_LABEL: Record<string, string> = {
  PENDING_DECISION: '待裁决',
  DRAFT: '暂存',
  SUBMITTED: '已裁决',
  AUTO_APPROVED: '免审通过',
}

function detailPathFor(taskId: number) {
  return `/app/review/tasks/${taskId}/assessment`
}

function renderStatusDetail(task: TaskItem) {
  if (task.statusDetail && STATUS_DETAIL_LABEL[task.statusDetail]) {
    return STATUS_DETAIL_LABEL[task.statusDetail]
  }
  if (task.status === 'AUTO_APPROVED') return STATUS_DETAIL_LABEL.AUTO_APPROVED
  if (task.status === 'DONE') return STATUS_DETAIL_LABEL.SUBMITTED
  return STATUS_DETAIL_LABEL.PENDING_DECISION
}

export function OrderPage() {
  const me = getStoredUser()
  const navigate = useNavigate()
  const canImport = me?.role === 'ADMIN' || me?.role === 'TENANT_ADMIN'
  const assessmentEnabled = isAssessmentEnabled()

  const [sp, setSp] = useSearchParams()
  const tab = (sp.get('tab') as Tab) || 'PENDING'
  const rawSourceParam = sp.get('source') || ''
  const sourceParam = rawSourceParam === 'PHYSICAL' ? '' : rawSourceParam
  const taskTypeParam = sp.get('taskType') || (rawSourceParam === 'PHYSICAL' ? 'PHYSICAL' : '')
  const statusDetailParam = (sp.get('statusDetail') || 'ALL').toUpperCase()
  const scope = sp.get('scope') || ''
  const mine = sp.get('mine') || ''

  const [isbn, setIsbn] = useState('')
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [publisher, setPublisher] = useState('')
  const [source, setSource] = useState(sourceParam)
  const [taskType, setTaskType] = useState(taskTypeParam)
  const [statusDetail, setStatusDetail] = useState(statusDetailParam)

  const [page, setPage] = useState(1)
  const [data, setData] = useState<Paged<TaskItem> | null>(null)
  const [done, setDone] = useState<Paged<RecordItem> | null>(null)
  const [loading, setLoading] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({})

  const [editRecord, setEditRecord] = useState<RecordItem | null>(null)

  const fileRef = useRef<HTMLInputElement | null>(null)
  const toast = (message: string, variant: 'success' | 'error' | 'info' = 'info') => {
    window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant } }))
  }

  const assertReviewNavigation = (nextPath: string) => {
    if (!isDevLikeEnv()) return
    let beforeUnloadFired = false
    const onBeforeUnload = () => {
      beforeUnloadFired = true
    }
    window.addEventListener('beforeunload', onBeforeUnload, { once: true })
    window.setTimeout(() => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      const currentPath = window.location.pathname
      console.assert(currentPath === nextPath, `[OrderPage] Expected pathname to change to ${nextPath}, got ${currentPath}`)
      console.assert(!beforeUnloadFired, '[OrderPage] Review navigation should not trigger beforeunload')
    }, 0)
  }

  useEffect(() => {
    setPage(1)
    setSelectedIds({})
  }, [tab])

  useEffect(() => {
    setSource(sourceParam)
  }, [sourceParam])

  useEffect(() => {
    setTaskType(taskTypeParam)
  }, [taskTypeParam])

  useEffect(() => {
    setStatusDetail(statusDetailParam)
  }, [statusDetailParam])

  function resolveTaskType(selectedSource: string) {
    if (selectedSource === 'PHYSICAL') return 'PHYSICAL'
    if (selectedSource === 'RBS' || selectedSource === 'ERP') return 'ORDER'
    return ''
  }

  const query = useMemo(() => {
    const q = new URLSearchParams()
    q.set('isbn', isbn)
    q.set('title', title)
    q.set('author', author)
    q.set('publisher', publisher)
    q.set('page', String(page))
    q.set('pageSize', '20')
    if (source) q.set('source', source)
    const resolvedTaskType = taskType || resolveTaskType(source)
    if (resolvedTaskType) q.set('taskType', resolvedTaskType)
    q.set('statusDetail', statusDetail || 'ALL')
    return q
  }, [isbn, title, author, publisher, page, source, statusDetail, taskType])

  function applyScopeMine(q: URLSearchParams) {
    if (scope === 'month') {
      const now = new Date()
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
      q.set('timeFrom', start.toISOString())
      q.set('timeTo', now.toISOString())
    }
    if (mine === '1' && me?.username) {
      q.set('reviewer', me.username)
    }
  }

  function toggleOne(id: number, checked: boolean) {
    setSelectedIds((prev) => ({ ...prev, [String(id)]: checked }))
  }

  function isSelected(id: number) {
    return !!selectedIds[String(id)]
  }

  function selectedCount() {
    return Object.values(selectedIds).filter(Boolean).length
  }

  function toggleAllOnPage(ids: number[], checked: boolean) {
    setSelectedIds((prev) => {
      const next = { ...prev }
      for (const id of ids) next[String(id)] = checked
      return next
    })
  }

  async function load() {
    setLoading(true)
    try {
      if (tab === 'DONE') {
        const q = new URLSearchParams(query)
        applyScopeMine(q)
        const resp = await apiGet<Paged<RecordItem>>(`/api/records?${q.toString()}`)
        setDone(resp)
        setData(null)
      } else {
        const q = new URLSearchParams(query)
        const resp = await apiGet<Paged<TaskItem>>(`/api/review-tasks?${q.toString()}`)
        setData(resp)
        setDone(null)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, query.toString(), scope, mine])

  async function downloadTemplate() {
    if (!source) {
      toast('请先选择任务来源', 'error')
      return
    }
    const taskType = resolveTaskType(source)
    const name = source === 'PHYSICAL' ? '实物-导入模板.xlsx' : `订单-${source}-导入模板.xlsx`
    await apiDownload(`/api/import/template?taskType=${taskType}&source=${source}`, name)
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!source) {
      toast('请先选择任务来源', 'error')
      return
    }
    const taskType = resolveTaskType(source)
    const form = new FormData()
    form.append('file', f)
    const resp = await apiUpload<any>(`/api/import/tasks?taskType=${taskType}&source=${source}`, form)
    toast(`导入完成：新增 ${resp.created}，跳过 ${resp.skipped}，错误 ${resp.errorCount}`, 'success')
    await load()
  }

  async function exportDone() {
    const q = new URLSearchParams()
    q.set('isbn', isbn)
    q.set('title', title)
    q.set('author', author)
    q.set('publisher', publisher)
    if (source) {
      q.set('source', source)
    }
    const resolvedTaskType = taskType || resolveTaskType(source)
    if (resolvedTaskType) q.set('taskType', resolvedTaskType)
    applyScopeMine(q)
    const ids = Object.keys(selectedIds).filter((k) => selectedIds[k]).join(',')
    if (ids) q.set('ids', ids)
    const name = `审读结果_${new Date().toISOString().slice(0, 10)}.xlsx`
    await apiDownload(`/api/records/export?${q.toString()}`, name)
    toast('审读结果已导出', 'success')
  }

  async function reviewAgain(task: TaskItem) {
    if (task.status !== 'DONE' && task.status !== 'AUTO_APPROVED') {
      toast('仅已裁决或免审通过的任务可重新审读', 'error')
      return
    }
    const resp = await apiPost<{ taskId: number }>(`/api/review-tasks/${task.id}/review-again`, {})
    toast('已创建复审任务', 'success')
    await load()
    navigate(detailPathFor(resp.taskId))
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title">待审任务</div>
          <div className="small muted">待审读 / 已审读</div>
        </div>
        <div className="page-actions">
          {canImport && tab !== 'DONE' ? (
            <>
              <button className="btn btn-secondary" onClick={downloadTemplate} disabled={loading}>下载导入模板</button>
              <button className={`btn btn-primary ${loading ? 'is-loading' : ''}`} onClick={() => fileRef.current?.click()} disabled={loading}>导入审读任务（支持csv/excel格式）</button>
              <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={onPickFile} />
            </>
          ) : null}
          <button className="btn btn-ghost" onClick={() => navigate('/app/physical?tab=OPS')}>实物审读</button>
          {tab === 'DONE' ? (
            <button className={`btn btn-primary ${loading ? 'is-loading' : ''}`} onClick={exportDone} disabled={loading}>导出审读结果{selectedCount() ? `（已选 ${selectedCount()} 条）` : ``}</button>
          ) : null}
          <button className={`btn btn-ghost ${loading ? 'is-loading' : ''}`} onClick={load} disabled={loading}>刷新</button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="tabs" style={{ marginBottom: 0 }}>
            <button className={`tab ${tab === 'PENDING' ? 'active' : ''}`} onClick={() => setSp({ tab: 'PENDING', source, taskType, statusDetail })}>
              待审读
            </button>
            <button className={`tab ${tab === 'DONE' ? 'active' : ''}`} onClick={() => setSp({ tab: 'DONE', source, taskType, statusDetail })}>
              已审读
            </button>
          </div>
          <div className="small muted">支持 ISBN/书名/作者/出版社筛选</div>
        </div>

        <div className="card-body">
          <div className="table-filter-bar">
            <input className="input" placeholder="ISBN" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
            <input className="input" placeholder="书名" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input className="input" placeholder="作者" value={author} onChange={(e) => setAuthor(e.target.value)} />
            <input className="input" placeholder="出版社" value={publisher} onChange={(e) => setPublisher(e.target.value)} />
            <select
              className="select"
              value={taskType}
              onChange={(e) => {
                const next = e.target.value
                const nextSource = next === 'PHYSICAL' ? '' : source
                if (next === 'PHYSICAL') setSource('')
                setTaskType(next)
                setSp({ tab, scope, mine, source: nextSource, taskType: next, statusDetail })
              }}
            >
              <option value="">全部类型</option>
              <option value="ORDER">订单</option>
              <option value="PHYSICAL">实物</option>
            </select>
            <select
              className="select"
              value={source}
              onChange={(e) => {
                const next = e.target.value
                const nextTaskType = next ? 'ORDER' : taskType
                setSource(next)
                if (nextTaskType !== taskType) setTaskType(nextTaskType)
                setSp({ tab, scope, mine, source: next, taskType: nextTaskType, statusDetail })
              }}
            >
              <option value="">全部来源</option>
              <option value="RBS">RBS</option>
              <option value="ERP">ERP</option>
            </select>
            <select
              className="select"
              value={statusDetail}
              onChange={(e) => {
                const next = e.target.value || 'ALL'
                setStatusDetail(next)
                setSp({ tab, scope, mine, source, taskType, statusDetail: next })
              }}
            >
              <option value="ALL">全部状态</option>
              <option value="PENDING_DECISION">待裁决</option>
              <option value="DRAFT">暂存</option>
              <option value="SUBMITTED">已裁决</option>
              <option value="AUTO_APPROVED">免审通过</option>
            </select>
            <button className={`btn btn-primary ${loading ? 'is-loading' : ''}`} onClick={() => { setPage(1); load() }} disabled={loading}>搜索</button>
            <button className="btn btn-ghost" onClick={() => {
              setIsbn('')
              setTitle('')
              setAuthor('')
              setPublisher('')
              setSource('')
              setTaskType('')
              setStatusDetail('ALL')
              setPage(1)
              setSp({ tab, scope, mine, source: '', taskType: '', statusDetail: 'ALL' })
            }}
            >
              重置
            </button>
          </div>

          {tab === 'DONE' ? (
            <div className="row">
              <button className={`tab ${scope === 'month' ? 'active' : ''}`} onClick={() => setSp({ tab: 'DONE', scope: 'month', mine, source, taskType, statusDetail })}>本月</button>
              <button className={`tab ${scope !== 'month' ? 'active' : ''}`} onClick={() => setSp({ tab: 'DONE', mine, source, taskType, statusDetail })}>全部</button>
              <button className={`tab ${mine === '1' ? 'active' : ''}`} onClick={() => setSp({ tab: 'DONE', scope, mine: mine === '1' ? '' : '1', source, taskType, statusDetail })}>只看我</button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="sectionTitle">任务列表</div>
          <div className="small muted">{loading ? '加载中…' : '按时间排序显示最新任务'}</div>
        </div>

        {tab !== 'DONE' && data && (
          <>
            <table className="table table-row-hover">
              <thead>
                <tr>
                  <th>任务类型</th>
                  <th>任务来源</th>
                  <th>状态</th>
                  <th>风险计数</th>
                  <th>ISBN</th>
                  <th>书名</th>
                  <th>作者</th>
                  <th>出版社</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((t) => (
                  <tr key={t.id}>
                    <td><span className="badge">{t.taskType === 'PHYSICAL' ? '实物' : '订单'}</span></td>
                    <td><span className="badge">{t.source}</span></td>
                    <td><span className="badge status">{renderStatusDetail(t)}</span></td>
                    <td><span className="badge risk">{t.machineResult ? '1' : '0'}</span></td>
                    <td>{t.isbn}</td>
                    <td>{t.book?.title || '-'}</td>
                    <td>{t.book?.author || '-'}</td>
                    <td>{t.book?.publisher || '-'}</td>
                      <td>
                          {/* 旧审读 */}
                          <button
                              className="btn btn-primary"
                              type="button"
                              onClick={(e) => {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  navigate(`/app/review/${t.id}`)
                              }}
                          >
                              去审读
                          </button>

                          {/* 新审读（Review） */}
                          <button
                              className="btn btn-ghost"
                              style={{ marginLeft: 8 }}
                              type="button"
                              onClick={(e) => {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  navigate(`/app/review/tasks/${t.id}/assessment`)
                              }}
                          >
                              Review
                          </button>

                          {/* 已完成任务可重新审读 */}
                          {(t.status === 'DONE' || t.status === 'AUTO_APPROVED') && (
                              <button
                                  className="btn btn-ghost"
                                  style={{ marginLeft: 8 }}
                                  type="button"
                                  onClick={(e) => {
                                      e.preventDefault()
                                      e.stopPropagation()
                                      reviewAgain(t)
                                  }}
                              >
                                  重新审读
                              </button>
                          )}
                      </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        )}

        {tab === 'DONE' && done && (
          <>
            <table className="table table-row-hover">
              <thead>
                <tr>
                  <th style={{ width: 36 }}>
                    <input
                      type="checkbox"
                      checked={done.items.length > 0 && done.items.every((r) => isSelected(r.id))}
                      onChange={(e) => toggleAllOnPage(done.items.map((r) => r.id), e.target.checked)}
                    />
                  </th>
                  <th>ISBN</th>
                  <th>书名</th>
                  <th>任务类型</th>
                  <th>任务来源</th>
                  <th>风险等级</th>
                  <th>审读结果</th>
                  <th>通过方式</th>
                  <th>审读员</th>
                  <th>时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {done.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <input type="checkbox" checked={isSelected(r.id)} onChange={(e) => toggleOne(r.id, e.target.checked)} />
                    </td>
                    <td>{r.isbn}</td>
                    <td>{r.book?.title || '-'}</td>
                    <td><span className="badge">{r.taskType === 'PHYSICAL' ? '实物' : '订单'}</span></td>
                    <td><span className="badge">{r.source}</span></td>
                    <td><span className="badge risk">{r.humanResult}</span></td>
                    <td><span className="badge">{r.decision || '-'}</span></td>
                    <td><span className="badge">{r.passType}</span></td>
                    <td>{r.reviewer}</td>
                    <td>{new Date(r.createdAt).toLocaleString()}</td>
                    <td><button className="btn btn-ghost" onClick={() => setEditRecord(r)}>修改</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={done.page} pageSize={done.pageSize} total={done.total} onPage={setPage} />
          </>
        )}

        {!loading && tab !== 'DONE' && data && data.items.length === 0 && (
          <div className="table-empty">暂无待审任务</div>
        )}
        {!loading && tab === 'DONE' && done && done.items.length === 0 && (
          <div className="table-empty">暂无已审读记录</div>
        )}
        {loading && (
          <div style={{ display: 'grid', gap: 10 }}>
            <div className="skeleton-line" />
            <div className="skeleton-line" />
            <div className="skeleton-block" />
          </div>
        )}
      </div>

      {editRecord ? (
        <EditRecordModal
          record={editRecord}
          onClose={() => setEditRecord(null)}
          onSaved={() => {
            setEditRecord(null)
            load()
          }}
        />
      ) : null}
    </div>
  )
}

function Pager(props: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const maxPage = Math.max(1, Math.ceil(props.total / props.pageSize))
  return (
    <div className="row" style={{ justifyContent: 'space-between', marginTop: 10 }}>
      <div className="small">共 {props.total} 条</div>
      <div className="row">
        <button className="btn btn-ghost" disabled={props.page <= 1} onClick={() => props.onPage(props.page - 1)}>上一页</button>
        <div className="small">{props.page} / {maxPage}</div>
        <button className="btn btn-ghost" disabled={props.page >= maxPage} onClick={() => props.onPage(props.page + 1)}>下一页</button>
      </div>
    </div>
  )
}
