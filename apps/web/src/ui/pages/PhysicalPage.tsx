import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getStoredUser } from '../../utils/auth'
import { apiDownload, apiGet, apiPost, apiUpload } from '../../api/client'
import type { Paged, RecordItem, TaskItem } from '../../types/dto'
import { ReviewModal } from '../review/ReviewModal'
import { EditRecordModal } from '../review/EditRecordModal'

type Tab = 'OPS' | 'RECORDS'

export function PhysicalPage() {
  const me = getStoredUser()

  const [sp, setSp] = useSearchParams()
  const tab = (sp.get('tab') as Tab) || 'OPS'
  const scope = sp.get('scope') || ''
  const mine = sp.get('mine') || ''

  const fileRef = useRef<HTMLInputElement | null>(null)

  const [code, setCode] = useState('')
  const [opsResult, setOpsResult] = useState<any>(null)
  const [reviewTask, setReviewTask] = useState<TaskItem | null>(null)
  const [editRecord, setEditRecord] = useState<RecordItem | null>(null)

  // records
  const [isbn, setIsbn] = useState('')
  const [page, setPage] = useState(1)
  const [records, setRecords] = useState<Paged<RecordItem> | null>(null)
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({})

  useEffect(() => {
    setPage(1)
    setSelectedIds({})
  }, [tab])

  const query = useMemo(() => {
    const q = new URLSearchParams()
    q.set('taskType', 'PHYSICAL')
    if (scope === 'month') {
      const now = new Date()
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
      q.set('timeFrom', start.toISOString())
      q.set('timeTo', now.toISOString())
    }
    if (mine === '1' && me?.username) {
      q.set('reviewer', me.username)
    }
    q.set('isbn', isbn)
    q.set('page', String(page))
    q.set('pageSize', '20')
    if (scope === 'month') {
      const now = new Date()
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
      q.set('timeFrom', start.toISOString())
      q.set('timeTo', now.toISOString())
    }
    if (mine === '1' && me?.username) {
      q.set('reviewer', me.username)
    }
    return q
  }, [isbn, page, scope, mine, me?.username])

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

  async function searchOps() {
    const resp = await apiPost<any>('/api/physical/search', { code })
    setOpsResult(resp)

    // convert to TaskItem for modal
    if (resp?.openTask?.taskId) {
      setReviewTask({
        id: resp.openTask.taskId,
        taskType: 'PHYSICAL',
        source: 'PHYSICAL',
        status: resp.openTask.status,
        isbn: code,
        book: resp.book,
        machineResult: null,
        lockedBy: null,
        lockedAt: null,
        createdAt: new Date().toISOString(),
      })
    }
  }

  async function loadRecords() {
    const resp = await apiGet<Paged<RecordItem>>(`/api/records?${query.toString()}`)
    setRecords(resp)
  }

  useEffect(() => {
    if (tab === 'RECORDS') loadRecords()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, query.toString()])

  async function downloadTemplate() {
    await apiDownload('/api/import/template?taskType=PHYSICAL&source=PHYSICAL', '实物-导入模板.xlsx')
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const form = new FormData()
    form.append('file', f)
    const resp = await apiUpload<any>('/api/import/tasks?taskType=PHYSICAL&source=PHYSICAL', form)
    alert(`导入完成：新增 ${resp.created}，跳过 ${resp.skipped}，错误 ${resp.errorCount}`)
  }

  async function exportRecords() {
    const q = new URLSearchParams()
    q.set('taskType', 'PHYSICAL')
    q.set('isbn', isbn)
    if (scope === 'month') {
      const now = new Date()
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
      q.set('timeFrom', start.toISOString())
      q.set('timeTo', now.toISOString())
    }
    if (mine === '1' && me?.username) {
      q.set('reviewer', me.username)
    }
    const ids = Object.keys(selectedIds).filter((k) => selectedIds[k]).join(',')
    if (ids) q.set('ids', ids)
    const name = `实物审读结果_${new Date().toISOString().slice(0, 10)}.xlsx`
    await apiDownload(`/api/records/export?${q.toString()}`, name)
  }

  return (
    <div>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>实物图书审读</div>
            <div className="small">实物审读操作 / 实物审读记录</div>
          </div>
          <div className="row">
            {me?.role === 'ADMIN' ? (
              <>
                <button onClick={downloadTemplate}>下载导入模板</button>
                <button className="primary" onClick={() => fileRef.current?.click()}>导入实物审读任务</button>
                <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={onPickFile} />
              </>
            ) : null}
            {tab === 'RECORDS' ? (
              <button className="primary" onClick={exportRecords}>
                导出实物审读结果{selectedCount() ? `（已选 ${selectedCount()} 条）` : ``}
              </button>
            ) : null}
            <button onClick={() => (tab === 'OPS' ? searchOps() : loadRecords())}>刷新</button>
          </div>
        </div>

        <div className="tabs" style={{ marginTop: 12 }}>
          <button className={`tab ${tab === 'OPS' ? 'active' : ''}`} onClick={() => setSp({ tab: 'OPS' })}>
            实物审读操作
          </button>
          <button className={`tab ${tab === 'RECORDS' ? 'active' : ''}`} onClick={() => setSp({ tab: 'RECORDS' })}>
            实物审读记录
          </button>
        </div>

        {tab === 'RECORDS' ? (
          <div className="row" style={{ marginTop: 8 }}>
            <button className={`tab ${scope === 'month' ? 'active' : ''}`} onClick={() => setSp({ tab: 'RECORDS', scope: 'month', mine })}>本月</button>
            <button className={`tab ${scope !== 'month' ? 'active' : ''}`} onClick={() => setSp({ tab: 'RECORDS', mine })}>全部</button>
            <button className={`tab ${mine === '1' ? 'active' : ''}`} onClick={() => setSp({ tab: 'RECORDS', scope, mine: mine === '1' ? '' : '1' })}>只看我</button>
          </div>
        ) : null}
      </div>

      {tab === 'OPS' && (
        <div className="card">
          <div className="row">
            <input style={{ width: 320 }} placeholder="请输入要实物审读的书号(ISBN)" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="primary" onClick={searchOps}>搜索</button>
          </div>

          {opsResult && (
            <div style={{ marginTop: 12 }}>
              <div className="small">书目：{opsResult.book?.title || '-'} / {opsResult.book?.author || '-'} / {opsResult.book?.publisher || '-'}</div>
              <div style={{ marginTop: 10, fontWeight: 700 }}>最近7天记录</div>
              <table>
                <thead>
                  <tr>
                    <th>人审结果</th>
                    <th>通过方式</th>
                    <th>审读员</th>
                    <th>时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {(opsResult.latestRecords || []).map((r: any) => (
                    <tr key={r.id}>
                      <td><span className="badge">{r.humanResult}</span></td>
                      <td><span className="badge">{r.passType}</span></td>
                      <td>{r.reviewer}</td>
                      <td>{new Date(r.createdAt).toLocaleString()}</td>
                      <td><button onClick={() => setEditRecord(r)}>修改</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'RECORDS' && (
        <div className="card">
          <div className="row">
            <input placeholder="ISBN" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
            <button className="primary" onClick={() => { setPage(1); loadRecords() }}>搜索</button>
          </div>
          {records && (
            <>
              <table style={{ marginTop: 10 }}>
                <thead>
                  <tr>
                    <th style={{ width: 36 }}>
                      <input
                        type="checkbox"
                        checked={records.items.length > 0 && records.items.every((r) => isSelected(r.id))}
                        onChange={(e) => toggleAllOnPage(records.items.map((r) => r.id), e.target.checked)}
                      />
                    </th>
                    <th>ISBN</th>
                    <th>书名</th>
                    <th>人审结果</th>
                    <th>通过方式</th>
                    <th>审读员</th>
                    <th>时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {records.items.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <input type="checkbox" checked={isSelected(r.id)} onChange={(e) => toggleOne(r.id, e.target.checked)} />
                      </td>
                      <td>{r.isbn}</td>
                      <td>{r.book?.title || '-'}</td>
                      <td><span className="badge">{r.humanResult}</span></td>
                      <td><span className="badge">{r.passType}</span></td>
                      <td>{r.reviewer}</td>
                      <td>{new Date(r.createdAt).toLocaleString()}</td>
                      <td><button onClick={() => setEditRecord(r)}>修改</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 10 }}>
                <div className="small">共 {records.total} 条</div>
                <div className="row">
                  <button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
                  <div className="small">{page} / {Math.max(1, Math.ceil(records.total / records.pageSize))}</div>
                  <button disabled={page >= Math.ceil(records.total / records.pageSize)} onClick={() => setPage(page + 1)}>下一页</button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {reviewTask ? (
        <ReviewModal
          task={reviewTask}
          onClose={() => setReviewTask(null)}
          onSubmitted={() => {
            setReviewTask(null)
            searchOps()
          }}
        />
      ) : null}

      {editRecord ? (
        <EditRecordModal
          record={editRecord}
          onClose={() => setEditRecord(null)}
          onSaved={() => {
            setEditRecord(null)
            if (tab === 'OPS') searchOps()
            else loadRecords()
          }}
        />
      ) : null}
    </div>
  )
}
