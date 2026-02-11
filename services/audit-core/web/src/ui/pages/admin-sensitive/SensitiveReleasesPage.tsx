import React, { useEffect, useMemo, useState } from 'react'
import { apiDelete, apiGet, apiPost } from '../../../api/client'
import { getToken } from '../../../utils/auth'
import { getActiveRuleset } from '../../../api/machineReviewRules'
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

function getPreviewChangeCount(preview: SensitiveLibraryPreview) {
  return (
    preview.diffSummary.terms.changed
    + preview.diffSummary.cooccurrences.changed
    + preview.diffSummary.listGroups.changed
    + preview.diffSummary.listItems.changed
    + preview.diffSummary.entities.changed
    + preview.diffSummary.themes.changed
  )
}

export function SensitiveReleasesPage() {
  const [data, setData] = useState<ReleasesResponse | null>(null)
  const [active, setActive] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [draft, setDraft] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [preview, setPreview] = useState<SensitiveLibraryPreview | null>(null)
  const [loading, setLoading] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [publishConflicts, setPublishConflicts] = useState<Array<{ matchKey: string; conflictListId: number; conflictListType: string }>>([])
  const [activatingId, setActivatingId] = useState<number | null>(null)
  const [deactivatingId, setDeactivatingId] = useState<number | null>(null)
  const [discardingDraft, setDiscardingDraft] = useState(false)
  const [ruleExecutionHash, setRuleExecutionHash] = useState<string | null>(null)
  const [ruleEffectiveAt, setRuleEffectiveAt] = useState<string | null>(null)

  const [page, setPage] = useState(1)

  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])
  const previewSummary = useMemo(() => {
    if (!preview) return null
    const modules = [
      { key: 'terms', label: '单一词', diff: preview.diffSummary.terms },
      { key: 'cooccurrences', label: '组合词', diff: preview.diffSummary.cooccurrences },
      { key: 'listGroups', label: '清单分组', diff: preview.diffSummary.listGroups },
      { key: 'listItems', label: '清单条目', diff: preview.diffSummary.listItems },
      { key: 'entities', label: '敏感主体', diff: preview.diffSummary.entities },
      { key: 'themes', label: '敏感主题', diff: preview.diffSummary.themes },
    ]
    const totalChanged = modules.reduce((sum, item) => sum + item.diff.changed, 0)
    const changedModules = modules.filter((item) => item.diff.changed > 0).map((item) => item.label)
    return { modules, totalChanged, changedModules }
  }, [preview])
  const historyItems = useMemo(
    () => (data?.items || []).filter((item) => String(item.status).toUpperCase() === 'PUBLISHED'),
    [data],
  )

  async function load(targetPage = page) {
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      params.set('page', String(targetPage))
      params.set('pageSize', '10')
      const [releasesResp, activeResp, activeRuleset] = await Promise.all([
        apiGet<ReleasesResponse>(`/api/admin/sensitive/releases?${params.toString()}`),
        apiGet<ActiveResponse>('/api/admin/sensitive/releases/active'),
        getActiveRuleset(),
      ])
      setData(releasesResp)
      setPage(releasesResp.page)
      setActive(activeResp.item)
      setRuleExecutionHash(activeRuleset.executionRulesetHash)
      setRuleEffectiveAt(activeRuleset.effectiveAt)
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
    const resp = await apiPost<DraftResponse>('/api/admin/sensitive/releases/draft', {})
    setDraft(resp.item)
    await load(1)
    return resp.item
  }

  async function fetchPreview() {
    const resp = await apiGet<PreviewResponse>('/api/admin/sensitive/releases/preview')
    setPreview(resp)
    return resp
  }

  async function loadPreview() {
    setPreviewing(true)
    setErr('')
    try {
      await fetchPreview()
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
    let currentPreview = preview
    if (!currentPreview) {
      try {
        currentPreview = await fetchPreview()
      } catch (error: any) {
        setErr(error?.message || '预览失败，无法发布')
        return
      }
    }
    const changeCount = currentPreview ? getPreviewChangeCount(currentPreview) : null
    if (changeCount === 0) {
      setErr('发布预览显示无变更，已阻止发布。')
      return
    }
    if (!confirm(`确认发布草稿 #${currentDraft.id} 并设为 Active？发布后 scan 将使用新版本。`)) return
    setPublishing(true)
    setErr('')
    setOk('')
    setPublishConflicts([])
    try {
      const token = getToken()
      const resp = await fetch(`/api/admin/sensitive/releases/${currentDraft.id}/publish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({}),
      })
      const payload = await resp.json()
      if (!resp.ok || payload?.ok === false) {
        setPublishConflicts(Array.isArray(payload?.conflictSamples) ? payload.conflictSamples : [])
        throw new Error(payload?.message || '发布失败')
      }

      setOk(`发布成功，Active 已切换至 configVersion=${payload.item.configVersion}。需重新 scan 才生效。`)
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
      const resp = await apiPost<{ ok: true; item: SensitiveLibraryReleaseItem }>(`/api/admin/sensitive/releases/${item.id}/activate`, {})
      setOk(`已切换 active 至 configVersion=${resp.item.configVersion}。需重新 scan 才生效。`)
      await load(1)
    } catch (error: any) {
      setErr(error?.message || '回滚失败')
    } finally {
      setActivatingId(null)
    }
  }

  async function deactivateRelease(item: SensitiveLibraryReleaseItem) {
    if (!item.id || String(item.status).toUpperCase() !== 'PUBLISHED' || !item.isActive) return
    if (!confirm(`确认撤回版本 #${item.id} 的生效状态？撤回后将没有 Active 版本。`)) return
    setDeactivatingId(item.id)
    setErr('')
    setOk('')
    try {
      const resp = await apiPost<{ ok: true; item: SensitiveLibraryReleaseItem }>(`/api/admin/sensitive/releases/${item.id}/deactivate`, {})
      setOk(`已撤回生效版本 #${resp.item.id}。当前无 Active 版本。`)
      await load(1)
    } catch (error: any) {
      setErr(error?.message || '撤回失败')
    } finally {
      setDeactivatingId(null)
    }
  }

  async function discardDraft() {
    if (!draft?.id) return
    if (!confirm(`确认删除草稿 #${draft.id}？`)) return
    setDiscardingDraft(true)
    setErr('')
    setOk('')
    try {
      await apiDelete(`/api/admin/sensitive/releases/${draft.id}`)
      setOk(`草稿 #${draft.id} 已删除。`)
      setDraft(null)
      await load(1)
    } catch (error: any) {
      setErr(error?.message || '删除失败')
    } finally {
      setDiscardingDraft(false)
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">元素快照发布（识别输入）</div>
          <div className="small">本页负责元素快照（terms/entities/themes/lists）发布与激活；规则发布请前往“规则定义与发布”。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={() => load(page)}>刷新</button>
          <button onClick={loadPreview} disabled={previewing}>{previewing ? '预览中…' : '发布预览'}</button>
          <button
            className="primary"
            disabled={publishing || (previewSummary ? previewSummary.totalChanged === 0 : false)}
            onClick={publishDraft}
          >
            {publishing ? '发布中…' : draft ? `发布并设为 Active #${draft.id}` : '创建草稿并设为 Active'}
          </button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}
      {publishConflicts.length > 0 && (
        <div className="card" style={{ borderColor: '#f59e0b' }}>
          <div className="sectionTitle">发布冲突明细</div>
          <div style={{ overflow: 'auto', marginTop: 8 }}>
            <table className="table" style={{ minWidth: 420 }}>
              <thead>
                <tr>
                  <th>ISBN</th>
                  <th>冲突清单ID</th>
                  <th>冲突清单类型</th>
                </tr>
              </thead>
              <tbody>
                {publishConflicts.slice(0, 100).map((sample, idx) => (
                  <tr key={`${sample.matchKey}-${sample.conflictListId}-${idx}`}>
                    <td>{sample.matchKey}</td>
                    <td>{sample.conflictListId}</td>
                    <td>{sample.conflictListType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {draft && (
        <div className="card">
          <div className="sectionTitle">草稿</div>
          <div className="row" style={{ marginTop: 8, justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div className="small">草稿 #{draft.id} · 更新于 {formatTime(draft.updatedAt)}</div>
            <div className="row" style={{ gap: 8 }}>
              <button className="ghostButton" disabled={discardingDraft} onClick={discardDraft}>
                {discardingDraft ? '删除中…' : '取消/删除/废弃草稿'}
              </button>
            </div>
          </div>
          <div className="small muted" style={{ marginTop: 6 }}>
            草稿仅用于发布前确认变更，发布或取消后将从草稿箱移除。
          </div>
        </div>
      )}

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
          <div>
            <div className="small">规则执行版本（判定逻辑）</div>
            <div>{ruleExecutionHash || '—'}</div>
          </div>
          <div>
            <div className="small">规则生效时间</div>
            <div>{ruleEffectiveAt || '—'}</div>
          </div>
        </div>
        <div className="small muted" style={{ marginTop: 8 }}>如规则有 READY/停用待发布，请继续到“规则定义与发布”执行规则集发布。</div>
      </div>

      <div className="card">
        <div className="sectionTitle">发布预览（相对当前 Active）</div>
        {!preview && <div className="small" style={{ marginTop: 8 }}>未生成预览，点击“发布预览”查看变更。</div>}
        {preview && (
          <div className="small" style={{ marginTop: 8 }}>
            变更状态：{previewSummary && previewSummary.totalChanged > 0 ? '有变更' : '无变更'}
            {previewSummary && previewSummary.changedModules.length > 0
              ? ` · 变更模块：${previewSummary.changedModules.join('、')}`
              : ' · 变更模块：无'}
          </div>
        )}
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
                list groups: {preview.counts.listGroupsEnabled} · list items: {preview.counts.listItemsEnabled}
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
              <div className="small">list groups diff</div>
              <div>added {preview.diffSummary.listGroups.added} · removed {preview.diffSummary.listGroups.removed}</div>
            </div>
            <div>
              <div className="small">list items diff</div>
              <div>added {preview.diffSummary.listItems.added} · removed {preview.diffSummary.listItems.removed}</div>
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
              <th style={{ width: 120 }}>Tenant</th>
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
            {historyItems.map((item) => (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td>{item.tenantId ?? '-'}</td>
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
                      {activatingId === item.id ? '切换中…' : '设为 Active'}
                    </button>
                  )}
                  {String(item.status).toUpperCase() === 'PUBLISHED' && item.isActive && (
                    <button disabled={deactivatingId === item.id} onClick={() => deactivateRelease(item)}>
                      {deactivatingId === item.id ? '撤回中…' : '撤回生效'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!loading && data && historyItems.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: 16 }}>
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
