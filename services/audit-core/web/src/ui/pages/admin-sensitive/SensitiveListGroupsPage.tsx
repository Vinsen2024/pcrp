import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost, apiPut } from '../../../api/client'
import type { Paged, SensitiveLibraryReleaseItem, SensitiveListGroupItem, SensitiveListItem, SensitiveListType } from '../../../types/dto'

const LIST_TYPE_OPTIONS: SensitiveListType[] = ['WHITE', 'BLACK']

const emptyForm = {
  name: '',
  listType: 'WHITE' as SensitiveListType,
  enabled: true,
}

type GroupsResponse = Paged<SensitiveListGroupItem> & { ok: true }

type ItemsResponse = Paged<SensitiveListItem> & { ok: true }

type ListGroupsPanelProps = {
  selectedGroupId: number | null
  onSelectGroup: (group: SensitiveListGroupItem) => void
  publishedGroupIds: Set<number>
}

function ListGroupsPanel({ selectedGroupId, onSelectGroup, publishedGroupIds }: ListGroupsPanelProps) {
  const [data, setData] = useState<GroupsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [listTypeFilter, setListTypeFilter] = useState('')
  const [enabledFilter, setEnabledFilter] = useState('')
  const [publishedFilter, setPublishedFilter] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])

  async function load(targetPage = page) {
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      params.set('page', String(targetPage))
      params.set('pageSize', '20')
      if (query.trim()) params.set('query', query.trim())
      if (listTypeFilter) params.set('listType', listTypeFilter)
      if (enabledFilter) params.set('enabled', enabledFilter)
      if (publishedFilter) params.set('published', publishedFilter)
      const resp = await apiGet<GroupsResponse>(`/api/admin/sensitive/lists/groups?${params.toString()}`)
      setData(resp)
      setPage(resp.page)
      if (!selectedGroupId && resp.items.length > 0) {
        onSelectGroup(resp.items[0])
      }
    } catch (error: any) {
      setErr(error?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function startEdit(item: SensitiveListGroupItem) {
    setEditingId(item.id)
    setForm({
      name: item.name,
      listType: item.listType,
      enabled: item.enabled,
    })
    setOk('')
    setErr('')
  }

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function save() {
    const payload = {
      name: form.name.trim(),
      listType: form.listType,
      enabled: form.enabled,
    }
    if (!payload.name) {
      setErr('请填写分组名称')
      return
    }
    setSaving(true)
    setErr('')
    setOk('')
    try {
      if (editingId) {
        await apiPut(`/api/admin/sensitive/lists/groups/${editingId}`, payload)
        setOk('分组已更新')
      } else {
        await apiPost('/api/admin/sensitive/lists/groups', payload)
        setOk('分组已新增')
      }
      resetForm()
      await load(page)
    } catch (error: any) {
      setErr(error?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function toggleEnabled(item: SensitiveListGroupItem) {
    setErr('')
    setOk('')
    try {
      await apiPatch(`/api/admin/sensitive/lists/groups/${item.id}/enabled`, { enabled: !item.enabled })
      setOk(item.enabled ? '已停用分组' : '已启用分组')
      await load(page)
    } catch (error: any) {
      setErr(error?.message || '操作失败')
    }
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索分组名称" />
          <select value={listTypeFilter} onChange={(e) => setListTypeFilter(e.target.value)}>
            <option value="">全部类型</option>
            {LIST_TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <select value={enabledFilter} onChange={(e) => setEnabledFilter(e.target.value)}>
            <option value="">全部状态</option>
            <option value="true">仅启用</option>
            <option value="false">仅停用</option>
          </select>
          <select value={publishedFilter} onChange={(e) => setPublishedFilter(e.target.value)}>
            <option value="">是否入快照</option>
            <option value="true">已入快照</option>
            <option value="false">未入快照</option>
          </select>
          <button onClick={() => load(1)} disabled={loading}>
            {loading ? '加载中…' : '查询'}
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="section-title">{editingId ? `编辑分组 #${editingId}` : '新增分组'}</div>
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
          <label className="form-field">
            <span>分组名称</span>
            <input value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="例如：高校教材组" />
          </label>
          <label className="form-field">
            <span>类型</span>
            <select value={form.listType} onChange={(e) => setForm((prev) => ({ ...prev, listType: e.target.value as SensitiveListType }))}>
              {LIST_TYPE_OPTIONS.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field" style={{ justifyContent: 'flex-end' }}>
            <span style={{ visibility: 'hidden' }}>启用</span>
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))} />
              <span>启用</span>
            </label>
          </label>
        </div>
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <button onClick={save} disabled={saving}>{saving ? '保存中…' : editingId ? '更新分组' : '新增分组'}</button>
          {editingId && (
            <button className="ghostButton" onClick={resetForm} disabled={saving}>
              取消编辑
            </button>
          )}
        </div>
        {err && <div className="small page-error" style={{ marginTop: 8 }}>{err}</div>}
        {ok && <div className="small" style={{ marginTop: 8, color: '#0f766e' }}>{ok}</div>}
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <div className="section-title" style={{ margin: 0 }}>分组列表</div>
          <div className="small">共 {data?.total ?? 0} 条</div>
        </div>
        {loading && <div className="small">加载中…</div>}
        <div style={{ overflow: 'auto' }}>
          <table className="table" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th style={{ width: 80 }}>ID</th>
                <th>名称</th>
                <th style={{ width: 120 }}>类型</th>
                <th style={{ width: 120 }}>已入快照</th>
                <th style={{ width: 120 }}>状态</th>
                <th style={{ width: 220 }}>更新时间</th>
                <th style={{ width: 200 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => onSelectGroup(item)}
                  style={{
                    background: selectedGroupId === item.id ? 'rgba(59, 130, 246, 0.08)' : undefined,
                    cursor: 'pointer',
                  }}
                >
                  <td>{item.id}</td>
                  <td>{item.name}</td>
                  <td>{item.listType}</td>
                  <td>{publishedGroupIds.has(item.id) ? '已入快照' : '-'}</td>
                  <td>{item.enabled ? '启用' : '停用'}</td>
                  <td>{new Date(item.updatedAt).toLocaleString()}</td>
                  <td>
                    <div className="row" style={{ gap: 8 }}>
                      <button
                        className="ghostButton"
                        onClick={(event) => {
                          event.stopPropagation()
                          startEdit(item)
                        }}
                      >
                        编辑
                      </button>
                      <button
                        className="ghostButton"
                        onClick={(event) => {
                          event.stopPropagation()
                          toggleEnabled(item)
                        }}
                      >
                        {item.enabled ? '停用' : '启用'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && (data?.items.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={7} className="small">
                    暂无分组数据
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
          <button className="ghostButton" disabled={page <= 1 || loading} onClick={() => load(page - 1)}>
            上一页
          </button>
          <div className="small" style={{ alignSelf: 'center' }}>
            第 {page} / {totalPages} 页
          </div>
          <button className="ghostButton" disabled={page >= totalPages || loading} onClick={() => load(page + 1)}>
            下一页
          </button>
        </div>
      </div>
    </div>
  )
}

type ListItemsPanelProps = {
  group: SensitiveListGroupItem | null
  publishedItemIds: Set<number>
}

function parseBatchIsbns(text: string) {
  const values = text
    .split(/[\s,，]+/)
    .map((value) => value.trim())
    .filter(Boolean)
  return Array.from(new Set(values))
}

type ImportResult = {
  importedCount: number
  skippedDuplicatesCount: number
  invalidCount: number
  conflictCount: number
  conflictSamples?: Array<{ matchKey: string; conflictListId: number; conflictListType: string }>
}

function ListItemsPanel({ group, publishedItemIds }: ListItemsPanelProps) {
  const [data, setData] = useState<ItemsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [page, setPage] = useState(1)
  const [isbnQuery, setIsbnQuery] = useState('')
  const [reason, setReason] = useState('')
  const [batchValuesText, setBatchValuesText] = useState('')
  const [publishedFilter, setPublishedFilter] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [saving, setSaving] = useState(false)
  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])

  async function load(targetPage = page) {
    if (!group) return
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      params.set('page', String(targetPage))
      params.set('pageSize', '20')
      params.set('groupId', String(group.id))
      if (isbnQuery.trim()) params.set('matchValue', isbnQuery.trim())
      if (publishedFilter) params.set('published', publishedFilter)
      const resp = await apiGet<ItemsResponse>(`/api/admin/sensitive/lists/items?${params.toString()}`)
      setData(resp)
      setPage(resp.page)
    } catch (error: any) {
      setErr(error?.message || '条目加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setPage(1)
    if (group) {
      load(1)
    } else {
      setData(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group?.id])

  useEffect(() => {
    if (!group) return
    load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isbnQuery])

  async function saveItems() {
    if (!group) return
    const values = parseBatchIsbns(batchValuesText)
    if (values.length === 0) {
      setErr('请粘贴 ISBN 列表')
      return
    }
    setSaving(true)
    setErr('')
    setOk('')
    setImportResult(null)
    try {
      const resp = await apiPost<{ ok: true } & ImportResult>(`/api/machine-review/lists/${group.id}/items/import`, {
        matchValuesText: values.join('\n'),
        reason: reason.trim() || null,
        enabled,
      })
      setImportResult({
        importedCount: resp.importedCount,
        skippedDuplicatesCount: resp.skippedDuplicatesCount,
        invalidCount: resp.invalidCount,
        conflictCount: resp.conflictCount,
        conflictSamples: resp.conflictSamples || [],
      })
      setOk(values.length === 1 ? '导入完成' : `导入完成：${resp.importedCount} 条`)
      setBatchValuesText('')
      await load(1)
    } catch (error: any) {
      setErr(error?.message || '批量创建失败')
    } finally {
      setSaving(false)
    }
  }

  if (!group) {
    return (
      <div className="card">
        <div className="section-title">书目明细</div>
        <div className="small">请选择左侧清单分组后查看书目明细。</div>
      </div>
    )
  }

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div className="section-title" style={{ margin: 0 }}>书目明细 · {group.name}</div>
        <div className="small">共 {data?.total ?? 0} 条</div>
      </div>
      <div className="row" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <input
          value={isbnQuery}
          onChange={(e) => setIsbnQuery(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') load(1)
          }}
          placeholder="搜索 ISBN"
        />
        <select value={publishedFilter} onChange={(e) => setPublishedFilter(e.target.value)}>
          <option value="">是否入快照</option>
          <option value="true">已入快照</option>
          <option value="false">未入快照</option>
        </select>
        <button className="ghostButton" onClick={() => load(1)} disabled={loading}>
          {loading ? '加载中…' : '查询'}
        </button>
        <button
          className="ghostButton"
          onClick={() => {
            setIsbnQuery('')
            setPublishedFilter('')
            load(1)
          }}
        >
          重置
        </button>
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="sectionTitle">添加书目</div>
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          <label className="form-field" style={{ gridColumn: '1 / span 2' }}>
            <span>ISBN（支持单条或多条；每行一个，或用空格/逗号分隔）</span>
            <textarea value={batchValuesText} onChange={(e) => setBatchValuesText(e.target.value)} rows={4} />
          </label>
          <label className="form-field">
            <span>原因备注</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="可选" />
          </label>
        </div>
        <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <button onClick={saveItems} disabled={saving}>
            {saving ? '提交中…' : '新增'}
          </button>
          <label className="row" style={{ gap: 6, marginLeft: 'auto' }}>
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <span>启用</span>
          </label>
        </div>
        {err && <div className="small page-error" style={{ marginTop: 8 }}>{err}</div>}
        {ok && <div className="small" style={{ marginTop: 8, color: '#0f766e' }}>{ok}</div>}
        {importResult && (
          <div className="card" style={{ marginTop: 12, borderColor: importResult.conflictCount > 0 ? '#f59e0b' : '#e5e7eb' }}>
            <div className="sectionTitle">导入结果</div>
            <div className="small" style={{ marginTop: 6 }}>成功导入数量：{importResult.importedCount}</div>
            <div className="small">重复数量：{importResult.skippedDuplicatesCount}</div>
            <div className="small">非法 ISBN 数量：{importResult.invalidCount}</div>
            <div className="small" style={{ color: importResult.conflictCount > 0 ? '#b45309' : '#374151' }}>冲突数量：{importResult.conflictCount}</div>
            {importResult.conflictCount > 0 && (
              <div style={{ overflow: 'auto', marginTop: 8 }}>
                <table className="table" style={{ minWidth: 420 }}>
                  <thead>
                    <tr>
                      <th>ISBN</th>
                      <th>冲突清单类型</th>
                      <th>冲突清单ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(importResult.conflictSamples || []).slice(0, 50).map((sample, idx) => (
                      <tr key={`${sample.matchKey}-${sample.conflictListId}-${idx}`}>
                        <td>{sample.matchKey}</td>
                        <td>{sample.conflictListType}</td>
                        <td>{sample.conflictListId}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
      {err && <div className="small page-error" style={{ marginBottom: 8 }}>{err}</div>}
      {loading && <div className="small">加载中…</div>}
      <div style={{ overflow: 'auto' }}>
        <table className="table" style={{ minWidth: 640 }}>
          <thead>
            <tr>
              <th style={{ width: 80 }}>ID</th>
              <th>ISBN</th>
              <th style={{ width: 120 }}>已入快照</th>
              <th style={{ width: 140 }}>状态</th>
              <th style={{ width: 220 }}>更新时间</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((item) => (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td>{item.matchValue}</td>
                <td>{publishedItemIds.has(item.id) ? '已入快照' : '-'}</td>
                <td>{item.enabled ? '启用' : '停用'}</td>
                <td>{new Date(item.updatedAt).toLocaleString()}</td>
              </tr>
            ))}
            {!loading && (data?.items.length ?? 0) === 0 && (
              <tr>
                <td colSpan={5} className="small">
                  暂无书目
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
        <button className="ghostButton" disabled={page <= 1 || loading} onClick={() => load(page - 1)}>
          上一页
        </button>
        <div className="small" style={{ alignSelf: 'center' }}>
          第 {page} / {totalPages} 页
        </div>
        <button className="ghostButton" disabled={page >= totalPages || loading} onClick={() => load(page + 1)}>
          下一页
        </button>
      </div>
    </div>
  )
}

export function SensitiveListGroupsPage() {
  const [selectedGroup, setSelectedGroup] = useState<SensitiveListGroupItem | null>(null)
  const [activeRelease, setActiveRelease] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [activeLoading, setActiveLoading] = useState(false)
  const publishedGroupIds = useMemo(
    () => new Set((activeRelease?.lists?.groups || []).map((group) => group.id)),
    [activeRelease],
  )
  const publishedItemIds = useMemo(
    () => new Set((activeRelease?.lists?.items || []).map((item) => item.id)),
    [activeRelease],
  )

  useEffect(() => {
    const loadActive = async () => {
      setActiveLoading(true)
      try {
        const resp = await apiGet<{ ok: true; item: SensitiveLibraryReleaseItem | null }>('/api/admin/sensitive/releases/active')
        setActiveRelease(resp.item)
      } catch {
        setActiveRelease(null)
      } finally {
        setActiveLoading(false)
      }
    }
    loadActive()
  }, [])

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">清单管理</div>
          <div className="small">左侧维护清单分组与条目，右侧展示分组下书目明细。</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12, borderColor: '#dbeafe', background: '#f8fbff' }}>
        <div className="sectionTitle">元素层说明</div>
        <div className="small" style={{ marginTop: 6 }}>
          此处管理的是【可识别的敏感元素】。元素的新增或修改不会直接改变机审判定，
          需由过滤规则引用并在版本快照切换后才会被机审读取。
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="sectionTitle">当前元素快照版本</div>
        <div className="small" style={{ marginTop: 6 }}>
          {activeLoading ? '加载中…' : `configVersion：${activeRelease?.configVersion || '未入快照'}`}
        </div>
        <div className="small muted" style={{ marginTop: 4 }}>
          变更仅更新草稿，需在版本快照切换后被机审读取。
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: 16 }}>
        <div>
          <ListGroupsPanel
            selectedGroupId={selectedGroup?.id ?? null}
            onSelectGroup={(group) => setSelectedGroup(group)}
            publishedGroupIds={publishedGroupIds}
          />
        </div>
        <div>
          <ListItemsPanel group={selectedGroup} publishedItemIds={publishedItemIds} />
        </div>
      </div>
    </div>
  )
}

export default SensitiveListGroupsPage
