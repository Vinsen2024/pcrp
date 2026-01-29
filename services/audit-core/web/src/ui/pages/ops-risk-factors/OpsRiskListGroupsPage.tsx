import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost, apiPut } from '../../../api/client'
import type { Paged, SensitiveLibraryReleaseItem, SensitiveListGroupItem, SensitiveListType } from '../../../types/dto'
import { OpsRiskListItemsPage } from './OpsRiskListItemsPage'

const LIST_TYPE_OPTIONS: SensitiveListType[] = ['WHITE', 'BLACK']

const emptyForm = {
  name: '',
  listType: 'WHITE' as SensitiveListType,
  enabled: true,
}

type GroupsResponse = Paged<SensitiveListGroupItem> & { ok: true }

const LIST_TABS = [
  { key: 'groups', label: '分组' },
  { key: 'items', label: '书目' },
] as const

type ListTabKey = (typeof LIST_TABS)[number]['key']

function ListGroupsPanel() {
  const [data, setData] = useState<GroupsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [activeRelease, setActiveRelease] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [activeLoading, setActiveLoading] = useState(false)

  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [listTypeFilter, setListTypeFilter] = useState('')
  const [enabledFilter, setEnabledFilter] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])
  const activeGroupIds = useMemo(
    () => new Set((activeRelease?.lists?.groups || []).map((group) => group.id)),
    [activeRelease],
  )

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
      const resp = await apiGet<GroupsResponse>(`/api/ops/risk-factors/lists/groups?${params.toString()}`)
      setData(resp)
      setPage(resp.page)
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

  useEffect(() => {
    const loadActive = async () => {
      setActiveLoading(true)
      try {
        const resp = await apiGet<{ ok: true; item: SensitiveLibraryReleaseItem | null }>('/api/ops/risk-factors/releases/active')
        setActiveRelease(resp.item)
      } catch {
        setActiveRelease(null)
      } finally {
        setActiveLoading(false)
      }
    }
    loadActive()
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
        await apiPut(`/api/ops/risk-factors/lists/groups/${editingId}`, payload)
        setOk('分组已更新')
      } else {
        await apiPost('/api/ops/risk-factors/lists/groups', payload)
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
      await apiPatch(`/api/ops/risk-factors/lists/groups/${item.id}/enabled`, { enabled: !item.enabled })
      setOk(item.enabled ? '已停用分组' : '已启用分组')
      await load(page)
    } catch (error: any) {
      setErr(error?.message || '操作失败')
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">清单管理 · 分组</div>
          <div className="small">维护 BLACK / WHITE 分组，供发布版本快照使用。</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="sectionTitle">当前生效版本</div>
        <div className="small" style={{ marginTop: 6 }}>
          {activeLoading ? '加载中…' : `configVersion：${activeRelease?.configVersion || '未发布'}`}
        </div>
        <div className="small muted" style={{ marginTop: 4 }}>
          编辑/停用仅更新草稿，需发布新版本后生效。
        </div>
      </div>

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
                <th style={{ width: 120 }}>已发布</th>
                <th style={{ width: 120 }}>状态</th>
                <th style={{ width: 220 }}>更新时间</th>
                <th style={{ width: 200 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.id}</td>
                  <td>{item.name}</td>
                  <td>{item.listType}</td>
                  <td>{activeGroupIds.has(item.id) ? '已发布' : '-'}</td>
                  <td>{item.enabled ? '启用' : '停用'}</td>
                  <td>{new Date(item.updatedAt).toLocaleString()}</td>
                  <td>
                    <div className="row" style={{ gap: 8 }}>
                      <button className="ghostButton" onClick={() => startEdit(item)}>编辑</button>
                      <button className="ghostButton" onClick={() => toggleEnabled(item)}>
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

export function OpsRiskListGroupsPage() {
  const [activeTab, setActiveTab] = useState<ListTabKey>('groups')

  return (
    <div>
      <div className="tabs">
        {LIST_TABS.map((tab) => (
          <button
            key={tab.key}
            className={`tab ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {activeTab === 'groups' ? <ListGroupsPanel /> : <OpsRiskListItemsPage />}
    </div>
  )
}

export default OpsRiskListGroupsPage
