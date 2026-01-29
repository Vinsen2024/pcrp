import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPost } from '../../../api/client'
import type { Paged, SensitiveLibraryPreview, SensitiveLibraryReleaseItem } from '../../../types/dto'

type ReleasesResponse = Paged<SensitiveLibraryReleaseItem> & { ok: true }
type ActiveResponse = { ok: true; item: SensitiveLibraryReleaseItem | null }
type DraftResponse = { ok: true; item: SensitiveLibraryReleaseItem }
type PreviewResponse = SensitiveLibraryPreview & { ok: true }

function formatTime(value?: string | null) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

function statusText(status?: string) {
  const raw = String(status || '').toUpperCase()
  if (raw === 'DRAFT') return 'DRAFT'
  if (raw === 'PUBLISHED') return 'PUBLISHED'
  return status || '-'
}

export function OpsRiskReleasesPage() {
  const [data, setData] = useState<ReleasesResponse | null>(null)
  const [active, setActive] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [draft, setDraft] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [preview, setPreview] = useState<SensitiveLibraryPreview | null>(null)
  const [loading, setLoading] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [activatingId, setActivatingId] = useState<number | null>(null)

  const [page, setPage] = useState(1)

  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])

  async function load(targetPage = page) {
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      params.set('page', String(targetPage))
      params.set('pageSize', '10')
      const [releasesResp, activeResp] = await Promise.all([
        apiGet<ReleasesResponse>(`/api/ops/risk-factors/releases?${params.toString()}`),
        apiGet<ActiveResponse>('/api/ops/risk-factors/releases/active'),
      ])
      setData(releasesResp)
      setPage(releasesResp.page)
      setActive(activeResp.item)
      const latestDraft = releasesResp.items.find((item) => String(item.status).toUpperCase() === 'DRAFT') || null
      setDraft(latestDraft)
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

  async function ensureDraft() {
    if (draft) return draft
    const resp = await apiPost<DraftResponse>('/api/ops/risk-factors/releases/draft', {})
    setDraft(resp.item)
    await load(1)
    return resp.item
  }

  async function loadPreview() {
    setPreviewing(true)
    setErr('')
    try {
      const resp = await apiGet<PreviewResponse>('/api/ops/risk-factors/releases/preview')
      setPreview(resp)
    } catch (error: any) {
      setErr(error?.message || '预览失败')
    } finally {
      setPreviewing(false)
    }
  }

  async function publishDraft() {
    const currentDraft = await ensureDraft()
    if (!currentDraft?.id) {
      setErr('无法创建草稿')
      return
    }
    if (!confirm(`确认发布草稿 #${currentDraft.id}？发布后 scan 将立即使用新版本。`)) return
    setPublishing(true)
    setErr('')
    setOk('')
    try {
      const resp = await apiPost<{ ok: true; item: SensitiveLibraryReleaseItem }>(`/api/ops/risk-factors/releases/${currentDraft.id}/publish`, {})
      setOk(`发布成功，configVersion=${resp.item.configVersion}。需重新 scan 才生效。`)
      setPreview(null)
      await load(1)
    } catch (error: any) {
      setErr(error?.message || '发布失败')
    } finally {
      setPublishing(false)
    }
  }

  async function activateRelease(item: SensitiveLibraryReleaseItem) {
    if (!item.id || String(item.status).toUpperCase() !== 'PUBLISHED') return
    if (!confirm(`确认将版本 #${item.id}（${item.configVersion || '-'}）设为 active？`)) return
    setActivatingId(item.id)
    setErr('')
    setOk('')
    try {
      const resp = await apiPost<{ ok: true; item: SensitiveLibraryReleaseItem }>(`/api/ops/risk-factors/releases/${item.id}/activate`, {})
      setOk(`已切换 active 至 configVersion=${resp.item.configVersion}。需重新 scan 才生效。`)
      await load(1)
    } catch (error: any) {
      setErr(error?.message || '回滚失败')
    } finally {
      setActivatingId(null)
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">风险要素中心 · 发布版本</div>
          <div className="small">发布改为显式 active 语义，并提供发布预览与回滚能力。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={() => load(page)}>刷新</button>
          <button onClick={loadPreview} disabled={previewing}>{previewing ? '预览中…' : '发布预览'}</button>
          <button className="primary" disabled={publishing} onClick={publishDraft}>
            {publishing ? '发布中…' : draft ? `发布草稿 #${draft.id}` : '创建草稿并发布'}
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
            <div className="small">active releaseId</div>
            <div>#{active?.id || '-'}</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">发布预览（相对当前 active）</div>
        {!preview && <div className="small" style={{ marginTop: 8 }}>点击“发布预览”查看 diff summary。</div>}
        {preview && (
          <div className="grid2" style={{ marginTop: 10 }}>
            <div>
              <div className="small">nextConfigVersion</div>
              <div style={{ fontWeight: 700 }}>{preview.nextConfigVersion}</div>
            </div>
            <div>
              <div className="small">enabled counts</div>
              <div>
                terms: {preview.counts.termsEnabled} · co-occurrence: {preview.counts.cooccurrencesEnabled}
                <br />
                entities: {preview.counts.entitiesEnabled} · themes: {preview.counts.themesEnabled}
              </div>
            </div>
            <div>
              <div className="small">terms diff</div>
              <div>added {preview.diffSummary.terms.added} · removed {preview.diffSummary.terms.removed}</div>
            </div>
            <div>
              <div className="small">co-occurrence diff</div>
              <div>added {preview.diffSummary.cooccurrences.added} · removed {preview.diffSummary.cooccurrences.removed}</div>
            </div>
            <div>
              <div className="small">entities diff</div>
              <div>added {preview.diffSummary.entities.added} · removed {preview.diffSummary.entities.removed}</div>
            </div>
            <div>
              <div className="small">themes diff</div>
              <div>added {preview.diffSummary.themes.added} · removed {preview.diffSummary.themes.removed}</div>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="sectionTitle">发布历史</div>
        {loading && <div className="small" style={{ marginTop: 8 }}>加载中…</div>}
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 80 }}>ID</th>
              <th style={{ width: 140 }}>状态</th>
              <th style={{ width: 120 }}>Active</th>
              <th style={{ width: 180 }}>configVersion</th>
              <th style={{ width: 220 }}>publishedAt</th>
              <th style={{ width: 180 }}>publishedBy</th>
              <th>快照规模</th>
              <th style={{ width: 160 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((item) => (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td><span className="badge">{statusText(item.status)}</span></td>
                <td><span className="badge">{item.isActive ? 'ACTIVE' : '-'}</span></td>
                <td style={{ fontWeight: 700 }}>{item.configVersion || '-'}</td>
                <td>{formatTime(item.publishedAt)}</td>
                <td>{item.publishedByName || '-'}</td>
                <td>
                  <div className="small">
                    terms: {item.terms?.length ?? 0} · cooccurrence: {item.cooccurrences?.length ?? 0}
                    <br />
                    entities: {item.entities?.length ?? 0} · themes: {item.themes?.length ?? 0}
                  </div>
                </td>
                <td>
                  {String(item.status).toUpperCase() === 'PUBLISHED' && !item.isActive && (
                    <button disabled={activatingId === item.id} onClick={() => activateRelease(item)}>
                      {activatingId === item.id ? '切换中…' : '设为 active'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!loading && data && data.items.length === 0 && (
              <tr>
                <td colSpan={8} style={{ padding: 16 }}>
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

export default OpsRiskReleasesPage
