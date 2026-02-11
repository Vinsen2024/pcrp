import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost, apiPut } from '../../../api/client'
import type { Paged, SensitiveLibraryReleaseItem, SensitiveListGroupItem, SensitiveListItem } from '../../../types/dto'

type ItemsResponse = Paged<SensitiveListItem> & { ok: true }
type GroupsResponse = Paged<SensitiveListGroupItem> & { ok: true }

const emptyForm = {
  groupId: '',
  matchValue: '',
  reason: '',
  enabled: true,
}


function parseBatchIsbns(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  return Array.from(new Set(lines))
}

export function SensitiveListItemsPage() {
  const [groups, setGroups] = useState<SensitiveListGroupItem[]>([])
  const [itemsData, setItemsData] = useState<ItemsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [activeRelease, setActiveRelease] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [activeLoading, setActiveLoading] = useState(false)

  const [page, setPage] = useState(1)
  const [groupFilter, setGroupFilter] = useState('')
  const [enabledFilter, setEnabledFilter] = useState('')
  const [publishedFilter, setPublishedFilter] = useState('')
  const [matchValueFilter, setMatchValueFilter] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [matchValuesText, setMatchValuesText] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const groupMap = useMemo(() => {
    const map = new Map<number, SensitiveListGroupItem>()
    groups.forEach((group) => map.set(group.id, group))
    return map
  }, [groups])

  const totalPages = useMemo(() => (itemsData ? Math.max(1, Math.ceil(itemsData.total / itemsData.pageSize)) : 1), [itemsData])
  const activeItemIds = useMemo(
    () => new Set((activeRelease?.lists?.items || []).map((item) => item.id)),
    [activeRelease],
  )

  async function loadGroups() {
    try {
      const params = new URLSearchParams()
      params.set('page', '1')
      params.set('pageSize', '100')
      const resp = await apiGet<GroupsResponse>(`/api/admin/sensitive/lists/groups?${params.toString()}`)
      setGroups(resp.items)
      if (!form.groupId && resp.items.length > 0) {
        setForm((prev) => ({ ...prev, groupId: String(resp.items[0].id) }))
      }
    } catch (error: any) {
      setErr(error?.message || '分组加载失败')
    }
  }

  async function loadItems(targetPage = page) {
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      params.set('page', String(targetPage))
      params.set('pageSize', '20')
      if (groupFilter) params.set('groupId', groupFilter)
      if (enabledFilter) params.set('enabled', enabledFilter)
      if (publishedFilter) params.set('published', publishedFilter)
      if (matchValueFilter.trim()) params.set('matchValue', matchValueFilter.trim())
      const resp = await apiGet<ItemsResponse>(`/api/admin/sensitive/lists/items?${params.toString()}`)
      setItemsData(resp)
      setPage(resp.page)
    } catch (error: any) {
      setErr(error?.message || '条目加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadGroups()
    loadItems(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  function startEdit(item: SensitiveListItem) {
    setEditingId(item.id)
    setForm({
      groupId: String(item.groupId),
      matchValue: item.matchValue,
      reason: item.reason || '',
      enabled: item.enabled,
    })
    setMatchValuesText('')
    setOk('')
    setErr('')
  }

  function resetForm() {
    setEditingId(null)
    setForm((prev) => ({ ...emptyForm, groupId: prev.groupId || (groups[0] ? String(groups[0].id) : '') }))
    setMatchValuesText('')
  }

  async function saveSingle() {
    const payload = {
      groupId: Number(form.groupId),
      matchType: 'ISBN',
      matchValue: form.matchValue.trim(),
      reason: form.reason.trim() || null,
      enabled: form.enabled,
    }
    if (!Number.isFinite(payload.groupId) || !payload.matchValue) {
      setErr('请选择分组并填写 ISBN')
      return
    }
    setSaving(true)
    setErr('')
    setOk('')
    try {
      if (editingId) {
        await apiPut(`/api/admin/sensitive/lists/items/${editingId}`, payload)
        setOk('条目已更新')
      } else {
        await apiPost('/api/admin/sensitive/lists/items', payload)
        setOk('条目已新增')
      }
      resetForm()
      await loadItems(page)
    } catch (error: any) {
      setErr(error?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function saveBatch() {
    const groupId = Number(form.groupId)
    const batchIsbns = parseBatchIsbns(matchValuesText)
    if (!Number.isFinite(groupId) || batchIsbns.length === 0) {
      setErr('请选择分组并粘贴 ISBN')
      return
    }
    setSaving(true)
    setErr('')
    setOk('')
    try {
      const resp = await apiPost<{ ok: true; count: number }>('/api/admin/sensitive/lists/items/batch', {
        groupId,
        matchType: 'ISBN',
        matchValuesText: batchIsbns.join('\n'),
        reason: form.reason.trim() || null,
        enabled: form.enabled,
      })
      setOk(`批量创建完成：${resp.count} 条`)
      setMatchValuesText('')
      await loadItems(1)
    } catch (error: any) {
      setErr(error?.message || '批量创建失败')
    } finally {
      setSaving(false)
    }
  }

  async function toggleEnabled(item: SensitiveListItem) {
    setErr('')
    setOk('')
    try {
      await apiPatch(`/api/admin/sensitive/lists/items/${item.id}/enabled`, { enabled: !item.enabled })
      setOk(item.enabled ? '已停用条目' : '已启用条目')
      await loadItems(page)
    } catch (error: any) {
      setErr(error?.message || '操作失败')
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">清单管理 · ISBN 条目</div>
          <div className="small">仅支持 ISBN 精确匹配，用于清单元素识别。</div>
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

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="small">
          清单变更在版本快照切换后被机审读取；请按既有流程执行扫描验证。
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
            <option value="">全部分组</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name} · {group.listType}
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
          <input value={matchValueFilter} onChange={(e) => setMatchValueFilter(e.target.value)} placeholder="搜索 ISBN" />
          <button onClick={() => loadItems(1)} disabled={loading}>
            {loading ? '加载中…' : '查询'}
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="section-title">{editingId ? `编辑条目 #${editingId}` : '新增条目 / 批量创建 ISBN'}</div>
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
          <label className="form-field">
            <span>分组</span>
            <select value={form.groupId} onChange={(e) => setForm((prev) => ({ ...prev, groupId: e.target.value }))}>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} · {group.listType}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>ISBN（单条）</span>
            <input value={form.matchValue} onChange={(e) => setForm((prev) => ({ ...prev, matchValue: e.target.value }))} placeholder="例如：9787300000000" />
          </label>
          <label className="form-field">
            <span>原因备注</span>
            <input value={form.reason} onChange={(e) => setForm((prev) => ({ ...prev, reason: e.target.value }))} placeholder="可选" />
          </label>
        </div>
        <label className="form-field" style={{ marginTop: 12 }}>
          <span>批量粘贴（每行一个 ISBN）</span>
          <textarea value={matchValuesText} onChange={(e) => setMatchValuesText(e.target.value)} placeholder="每行一个 ISBN" rows={5} />
        </label>
        <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <button onClick={saveSingle} disabled={saving}>
            {saving ? '提交中…' : editingId ? '更新单条' : '新增单条'}
          </button>
          <button className="ghostButton" onClick={saveBatch} disabled={saving || editingId !== null} title={editingId ? '编辑模式下不可批量创建' : ''}>
            批量创建
          </button>
          {editingId && (
            <button className="ghostButton" onClick={resetForm} disabled={saving}>
              取消编辑
            </button>
          )}
          <label className="row" style={{ gap: 6, marginLeft: 'auto' }}>
            <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))} />
            <span>启用</span>
          </label>
        </div>
        {err && <div className="small page-error" style={{ marginTop: 8 }}>{err}</div>}
        {ok && <div className="small" style={{ marginTop: 8, color: '#0f766e' }}>{ok}</div>}
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <div className="section-title" style={{ margin: 0 }}>条目列表</div>
          <div className="small">共 {itemsData?.total ?? 0} 条</div>
        </div>
        {loading && <div className="small">加载中…</div>}
        <div style={{ overflow: 'auto' }}>
          <table className="table" style={{ minWidth: 980 }}>
            <thead>
              <tr>
                <th style={{ width: 70 }}>ID</th>
                <th style={{ width: 260 }}>分组</th>
                <th>ISBN</th>
                <th style={{ width: 120 }}>已入快照</th>
                <th style={{ width: 180 }}>原因</th>
                <th style={{ width: 100 }}>状态</th>
                <th style={{ width: 220 }}>创建时间</th>
                <th style={{ width: 220 }}>更新时间</th>
                <th style={{ width: 200 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {itemsData?.items.map((item) => {
                const group = groupMap.get(item.groupId)
                return (
                  <tr key={item.id}>
                    <td>{item.id}</td>
                    <td>{group ? `${group.name} · ${group.listType}` : `#${item.groupId}`}</td>
                    <td style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' }}>{item.matchValue}</td>
                    <td>{activeItemIds.has(item.id) ? '已入快照' : '-'}</td>
                    <td>{item.reason || '-'}</td>
                    <td>{item.enabled ? '启用' : '停用'}</td>
                    <td>{new Date(item.createdAt).toLocaleString()}</td>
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
                )
              })}
              {!loading && (itemsData?.items.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={9} className="small">
                    暂无条目数据
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
          <button className="ghostButton" disabled={page <= 1 || loading} onClick={() => loadItems(page - 1)}>
            上一页
          </button>
          <div className="small" style={{ alignSelf: 'center' }}>
            第 {page} / {totalPages} 页
          </div>
          <button className="ghostButton" disabled={page >= totalPages || loading} onClick={() => loadItems(page + 1)}>
            下一页
          </button>
        </div>
      </div>
    </div>
  )
}

export default SensitiveListItemsPage
