import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPost, apiPut } from '../../api/client'
import type { Paged, SensitiveTermItem } from '../../types/dto'

const emptyForm = {
  term: '',
  dimension: '',
  version: '',
  enabled: true,
}

export function AdminSensitiveTermsPage() {
  const [data, setData] = useState<Paged<SensitiveTermItem> | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [dimension, setCategory] = useState('')
  const [enabled, setEnabled] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<number | null>(null)

  const [importCategory, setImportCategory] = useState('')
  const [importVersion, setImportVersion] = useState('')
  const [importText, setImportText] = useState('')
  const [importing, setImporting] = useState(false)
  const [saving, setSaving] = useState(false)

  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])

  async function load() {
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('pageSize', '20')
      if (query) params.set('query', query)
      if (dimension) params.set('dimension', dimension)
      if (enabled) params.set('enabled', enabled)
      const resp = await apiGet<Paged<SensitiveTermItem>>(`/api/sensitive-terms?${params.toString()}`)
      setData(resp)
    } catch (e: any) {
      setErr(e?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  function startEdit(item: SensitiveTermItem) {
    setEditingId(item.id)
    setForm({
      term: item?.term ?? '',
      dimension: item?.dimension ?? '',
      version: item?.version || '',
      enabled: item?.enabled ?? true,
    })
  }

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function save() {
    if (!form.term.trim() || !form.dimension.trim()) {
      setErr('请填写敏感词与类别')
      return
    }
    setSaving(true)
    setErr('')
    setOk('')
    try {
      if (editingId) {
        await apiPut(`/api/sensitive-terms/${editingId}`, {
          term: form.term,
          dimension: form.dimension,
          version: form.version || null,
          enabled: form.enabled,
        })
        setOk('敏感词已更新')
      } else {
        await apiPost('/api/sensitive-terms', {
          term: form.term,
          dimension: form.dimension,
          version: form.version || null,
          enabled: form.enabled,
        })
        setOk('敏感词已新增')
      }
      resetForm()
      await load()
    } catch (e: any) {
      setErr(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function remove(item: SensitiveTermItem) {
    if (!confirm(`确认删除敏感词：${item?.term ?? '-'}？`)) return
    setErr('')
    setOk('')
    try {
      await fetch(`/api/sensitive-terms/${item.id}`, { method: 'DELETE' })
      setOk('敏感词已删除')
      await load()
    } catch (e: any) {
      setErr(e?.message || '删除失败')
    }
  }

  async function importTerms() {
    if (!importCategory.trim()) {
      setErr('请填写导入类别')
      return
    }
    if (!importText.trim()) {
      setErr('请填写或上传敏感词')
      return
    }
    setImporting(true)
    setErr('')
    setOk('')
    try {
      const resp = await apiPost<{ count: number }>('/api/sensitive-terms/import', {
        dimension: importCategory,
        version: importVersion || null,
        text: importText,
      })
      setOk(`已导入 ${resp.count} 条敏感词`)
      setImportText('')
      await load()
    } catch (e: any) {
      setErr(e?.message || '导入失败')
    } finally {
      setImporting(false)
    }
  }

  function handleFile(file: File | null) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      setImportText(text)
    }
    reader.readAsText(file)
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">平台敏感词/模式库管理</div>
          <div className="small">维护平台基线规则资产，仅在开通平台增强机审后参与检测并标注来源。</div>
          <div className="small" style={{ marginTop: 6 }}>
            矩阵化敏感要素请前往「敏感元素库」中的矩阵规则（V2）入口。
          </div>
        </div>
        <div className="row">
          <button onClick={() => load()}>刷新</button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}

      <div className="card">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <input placeholder="搜索敏感词" value={query} onChange={(e) => setQuery(e.target.value)} />
          <input placeholder="类别" value={dimension} onChange={(e) => setCategory(e.target.value)} />
          <select value={enabled} onChange={(e) => setEnabled(e.target.value)}>
            <option value="">全部状态</option>
            <option value="true">启用</option>
            <option value="false">停用</option>
          </select>
          <button className="primary" onClick={() => { setPage(1); load() }}>筛选</button>
          <button onClick={() => { setQuery(''); setCategory(''); setEnabled(''); setPage(1); load() }}>重置</button>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">新增 / 编辑敏感词</div>
        <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
          <input
            style={{ width: 200 }}
            placeholder="敏感词"
            value={form.term}
            onChange={(e) => setForm((prev) => ({ ...prev, term: e.target.value }))}
          />
          <input
            style={{ width: 140 }}
            placeholder="类别"
            value={form.dimension}
            onChange={(e) => setForm((prev) => ({ ...prev, dimension: e.target.value }))}
          />
          <input
            style={{ width: 140 }}
            placeholder="版本号"
            value={form.version}
            onChange={(e) => setForm((prev) => ({ ...prev, version: e.target.value }))}
          />
          <label className="row" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
            />
            <span>启用</span>
          </label>
          <button className="primary" disabled={saving} onClick={save}>{saving ? '保存中…' : editingId ? '更新' : '新增'}</button>
          {editingId && <button onClick={resetForm}>取消编辑</button>}
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">批量导入</div>
        <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
          <input
            style={{ width: 160 }}
            placeholder="类别"
            value={importCategory}
            onChange={(e) => setImportCategory(e.target.value)}
          />
          <input
            style={{ width: 160 }}
            placeholder="版本号"
            value={importVersion}
            onChange={(e) => setImportVersion(e.target.value)}
          />
          <input type="file" accept=".txt,.csv" onChange={(e) => handleFile(e.target.files?.[0] || null)} />
          <button className="primary" disabled={importing} onClick={importTerms}>{importing ? '导入中…' : '导入敏感词'}</button>
        </div>
        <textarea
          rows={4}
          placeholder="每行一个敏感词，或用逗号/分号分隔"
          style={{ width: '100%', marginTop: 8 }}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
        />
      </div>

      <div className="card">
        <div className="sectionTitle">敏感词列表</div>
        {loading && <div className="small">加载中…</div>}
        {!loading && data && data.items.length === 0 && <div className="small">暂无数据</div>}
        {!loading && data && data.items.length > 0 && (
          <div style={{ marginTop: 8, border: '1px solid #eee', borderRadius: 12, overflow: 'hidden' }}>
            <table className="table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th style={{ width: 120 }}>类别</th>
                  <th>敏感词</th>
                  <th style={{ width: 120 }}>版本号</th>
                  <th style={{ width: 80 }}>状态</th>
                  <th style={{ width: 160 }}>更新时间</th>
                  <th style={{ width: 160 }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.dimension}</td>
                    <td>{item?.term ?? '-'}</td>
                    <td>{item.version || '-'}</td>
                    <td>{item.enabled ? '启用' : '停用'}</td>
                    <td className="small">{String(item.updatedAt).slice(0, 19).replace('T', ' ')}</td>
                    <td className="row">
                      <button onClick={() => startEdit(item)}>编辑</button>
                      <button onClick={() => remove(item)}>删除</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && totalPages > 1 && (
          <div className="row" style={{ marginTop: 10 }}>
            <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>上一页</button>
            <div className="small">第 {page} / {totalPages} 页</div>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>下一页</button>
          </div>
        )}
      </div>
    </div>
  )
}
