import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPost } from '../../../api/client'
import type { Paged, SensitiveLibraryReleaseItem } from '../../../types/dto'

type ReleasesResponse = Paged<SensitiveLibraryReleaseItem> & { ok: true }
type ActiveResponse = { ok: true; item: SensitiveLibraryReleaseItem | null }

type DraftResponse = { ok: true; item: SensitiveLibraryReleaseItem }

function formatTime(value?: string | null) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

export function SensitiveReleasesPage() {
  const [data, setData] = useState<ReleasesResponse | null>(null)
  const [active, setActive] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [draft, setDraft] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [publishing, setPublishing] = useState(false)

  const [page, setPage] = useState(1)

  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])

  async function load(targetPage = page) {
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      params.set('page', String(targetPage))
      params.set('pageSize', '10')
      const [releasesResp, activeResp, draftResp] = await Promise.all([
        apiGet<ReleasesResponse>(`/api/admin/sensitive/releases?${params.toString()}`),
        apiGet<ActiveResponse>('/api/admin/sensitive/releases/active'),
        apiPost<DraftResponse>('/api/admin/sensitive/releases/draft', {}),
      ])
      setData(releasesResp)
      setPage(releasesResp.page)
      setActive(activeResp.item)
      setDraft(draftResp.item)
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

  async function publish() {
    if (!confirm('确认发布当前启用配置？发布后 scan 将立即使用新版本。')) return
    setPublishing(true)
    setErr('')
    setOk('')
    try {
      const resp = await apiPost<{ ok: true; item: SensitiveLibraryReleaseItem }>('/api/admin/sensitive/releases/publish', {})
      setOk(`发布成功，configVersion=${resp.item.configVersion}`)
      await load(1)
    } catch (error: any) {
      setErr(error?.message || '发布失败')
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">敏感要素库 · 发布版本</div>
          <div className="small">scan 只读取 active published version，并将 configVersion 写入 scanResult。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={() => load(page)}>刷新</button>
          <button className="primary" disabled={publishing} onClick={publish}>
            {publishing ? '发布中…' : '发布当前配置'}
          </button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}

      <div className="card">
        <div className="sectionTitle">当前生效版本</div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <div>
            <div className="small">configVersion</div>
            <div style={{ fontWeight: 800, fontSize: 18 }}>{active?.configVersion || '未发布'}</div>
          </div>
          <div>
            <div className="small">publishedAt</div>
            <div>{formatTime(active?.publishedAt)}</div>
          </div>
          <div>
            <div className="small">publishedBy</div>
            <div>{active?.publishedByName || '-'}</div>
          </div>
          <div>
            <div className="small">draft updatedAt</div>
            <div>{formatTime(draft?.updatedAt)}</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">发布历史</div>
        {loading && <div className="small" style={{ marginTop: 8 }}>加载中…</div>}
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 80 }}>ID</th>
              <th style={{ width: 120 }}>状态</th>
              <th style={{ width: 140 }}>configVersion</th>
              <th style={{ width: 220 }}>publishedAt</th>
              <th style={{ width: 180 }}>publishedBy</th>
              <th>快照规模</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((item) => (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td><span className="badge">{item.status}</span></td>
                <td style={{ fontWeight: 700 }}>{item.configVersion || '-'}</td>
                <td>{formatTime(item.publishedAt)}</td>
                <td>{item.publishedByName || '-'}</td>
                <td>
                  <div className="small">
                    terms: {item.terms?.length ?? 0} · cooccurrence: {item.cooccurrences?.length ?? 0}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && data && data.items.length === 0 && (
              <tr>
                <td colSpan={6} style={{ padding: 16 }}>
                  <div className="small">暂无发布记录。</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end', gap: 8 }}>
          <button disabled={page <= 1} onClick={() => load(page - 1)}>上一页</button>
          <span className="small">第 {page} / {totalPages} 页</span>
          <button disabled={page >= totalPages} onClick={() => load(page + 1)}>下一页</button>
        </div>
      </div>
    </div>
  )
}

export default SensitiveReleasesPage
