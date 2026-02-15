import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { activateBundle, getActiveBundle, listBundles, previewBundle, publishBundle } from '../../../api/bundles'
import type { RuleBundleSummary } from '../../../types/dto'

function formatTime(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

function toCountPairs(counts: unknown): Array<{ key: string; value: number }> {
  if (!counts || typeof counts !== 'object') return []
  return Object.entries(counts as Record<string, unknown>)
    .map(([key, value]) => ({ key, value: Number(value) || 0 }))
}

function countTotal(counts: unknown): number {
  return toCountPairs(counts).reduce((sum, item) => sum + item.value, 0)
}

export function PublishCenterPage() {
  const [loading, setLoading] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [activeBundle, setActiveBundle] = useState<RuleBundleSummary | null>(null)
  const [bundleHistory, setBundleHistory] = useState<RuleBundleSummary[]>([])
  const [lastPublishReport, setLastPublishReport] = useState<any>(null)
  const [previewReport, setPreviewReport] = useState<any>(null)
  const [allowNoOp, setAllowNoOp] = useState(true)

  const inactiveHistory = useMemo(() => bundleHistory.filter((item) => !item.isActive), [bundleHistory])

  const impactGroups = useMemo(() => {
    const rows = (lastPublishReport?.impactReport?.rulesImpacted || []) as Array<{ impactType?: string }>
    return rows.reduce((acc: Record<string, number>, item) => {
      const key = item.impactType || 'UNKNOWN'
      acc[key] = (acc[key] || 0) + 1
      return acc
    }, {})
  }, [lastPublishReport])

  const includedCounts = useMemo(() => toCountPairs(lastPublishReport?.publishReport?.includedCounts), [lastPublishReport])
  const impactSummaryPairs = useMemo(() => toCountPairs(lastPublishReport?.publishReport?.impactSummary), [lastPublishReport])
  const previewIncludedCounts = useMemo(() => toCountPairs(previewReport?.publishReport?.includedCounts), [previewReport])
  const previewImpactSummaryPairs = useMemo(() => toCountPairs(previewReport?.publishReport?.impactSummary), [previewReport])
  const previewImpactedRules = useMemo(() => (previewReport?.impactReport?.rulesImpacted || []) as Array<{ ruleId?: string; impactType?: string; reason?: string }>, [previewReport])

  async function reload() {
    setLoading(true)
    setError('')
    try {
      const [active, listed] = await Promise.all([getActiveBundle(), listBundles(1, 30)])
      setActiveBundle(active)
      setBundleHistory(listed.items || [])
    } catch (err: any) {
      setError(err?.message || '加载规则包失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    reload()
  }, [])

  async function handlePreview() {
    setPublishing(true)
    setError('')
    setMessage('')
    try {
      const preview = await previewBundle(undefined, true, allowNoOp)
      setPreviewReport(preview)
      setMessage('已生成发布预览，请确认影响后再执行发布。')
    } catch (err: any) {
      setError(err?.message || '预览生成失败')
      if (err?.payload) setPreviewReport(err.payload)
    } finally {
      setPublishing(false)
    }
  }

  async function handlePublish() {
    if (!previewReport) {
      setError('请先生成发布预览，再确认发布。')
      return
    }
    setPublishing(true)
    setError('')
    setMessage('')
    try {
      const created = await publishBundle(undefined, true, allowNoOp)
      setLastPublishReport({
        publishReport: (created as any).publishReport || null,
        impactReport: (created as any).impactReport || null,
        impactDigestText: (created as any).impactDigestText || '',
      })
      setMessage(`规则包发布成功：v${created.version}`)
      setPreviewReport(null)
      await reload()
    } catch (err: any) {
      setError(err?.message || '发布失败')
      if (err?.payload) setLastPublishReport(err.payload)
    } finally {
      setPublishing(false)
    }
  }

  async function handleActivate(item: RuleBundleSummary) {
    setError('')
    setMessage('')
    try {
      await activateBundle(item.id)
      setMessage(`已切换生效版本：v${item.version}`)
      await reload()
    } catch (err: any) {
      setError(err?.message || '切换失败')
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">规则包发布中心</div>
          <div className="small">用于发布、查看影响摘要与回滚历史版本。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <label className="small" style={{ display: 'flex', alignItems: 'center', gap: 4 }} title="允许在无规则变化时创建新版本（用于演练或流程确认）">
            <input type="checkbox" checked={allowNoOp} onChange={(e) => setAllowNoOp(e.target.checked)} />
            允许无变化发布
          </label>
          <button disabled={publishing} onClick={handlePreview}>{publishing ? '处理中…' : '1. 生成发布预览'}</button>
          <button className="primary" disabled={publishing || !previewReport} onClick={handlePublish}>{publishing ? '发布中…' : '2. 确认发布'}</button>
          <button onClick={reload}>刷新</button>
        </div>
      </div>

      {loading && <div className="card">加载中…</div>}
      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}
      {message && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{message}</div>}

      <div className="card" style={{ borderColor: '#dbeafe', background: '#f8fbff' }}>
        <div className="sectionTitle">当前生效版本</div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <div>
            <div className="small">版本号</div>
            <div style={{ fontWeight: 700 }}>{activeBundle ? `v${activeBundle.version}` : '未发布'}</div>
            <div className="small muted">生效时间：{formatTime(activeBundle?.publishedAt || null)}</div>
          </div>
          <div>
            <div className="small">规则总数</div>
            <div style={{ fontWeight: 700 }}>{activeBundle?.counts ? countTotal(activeBundle.counts) : '—'}</div>
            <div className="small muted">仅展示总量，详细分项请看发布摘要</div>
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <Link to="/app/admin/sensitive/rules">继续维护规则草稿</Link>
          <span className="small muted" style={{ margin: '0 8px' }}>/</span>
          <Link to="/app/admin/sensitive/terms">继续维护元素库</Link>
        </div>
      </div>

      {previewReport && (
        <div className="card" style={{ borderColor: '#fde68a', background: '#fffbeb' }}>
          <div className="sectionTitle">本次发布预览（发布前确认）</div>
          <div className="small" style={{ marginTop: 8 }}>
            {previewReport.publishReport?.noOp ? '预览结果：本次无变化发布，不会影响机审结果。' : '预览结果：本次会影响机审结果，请核对影响规则后再发布。'}
          </div>

          <div className="grid2" style={{ marginTop: 8 }}>
            <div>
              <div className="small" style={{ fontWeight: 700 }}>纳入发布数量</div>
              {previewIncludedCounts.length > 0 ? (
                <div className="small" style={{ marginTop: 4 }}>
                  {previewIncludedCounts.map((item) => (
                    <div key={item.key}>{item.key}：{item.value}</div>
                  ))}
                </div>
              ) : (
                <div className="small muted" style={{ marginTop: 4 }}>—</div>
              )}
            </div>
            <div>
              <div className="small" style={{ fontWeight: 700 }}>影响摘要</div>
              {previewImpactSummaryPairs.length > 0 ? (
                <div className="small" style={{ marginTop: 4 }}>
                  {previewImpactSummaryPairs.map((item) => (
                    <div key={item.key}>{item.key}：{item.value}</div>
                  ))}
                </div>
              ) : (
                <div className="small muted" style={{ marginTop: 4 }}>—</div>
              )}
            </div>
          </div>

          <div className="small" style={{ marginTop: 8 }}>
            校验问题：缺失引用 {previewReport.publishReport?.validation?.missingRefs?.length || 0} 条，
            无效规则 {previewReport.publishReport?.validation?.invalidRules?.length || 0} 条，
            已停用目标 {previewReport.publishReport?.validation?.disabledTargets?.length || 0} 条。
          </div>

          <details style={{ marginTop: 8 }}>
            <summary className="small" style={{ cursor: 'pointer' }}>查看将受影响的规则（最多展示前 50 条）</summary>
            {previewImpactedRules.length === 0 ? (
              <div className="small muted" style={{ marginTop: 6 }}>暂无影响规则。</div>
            ) : (
              <table style={{ marginTop: 8 }}>
                <thead>
                  <tr>
                    <th>规则ID</th>
                    <th>影响类型</th>
                    <th>说明</th>
                  </tr>
                </thead>
                <tbody>
                  {previewImpactedRules.slice(0, 50).map((row, index) => (
                    <tr key={`${row.ruleId || 'unknown'}-${index}`}>
                      <td>{row.ruleId || '—'}</td>
                      <td>{row.impactType || '—'}</td>
                      <td>{row.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </details>
        </div>
      )}

      {lastPublishReport && (
        <div className="card" style={{ borderColor: '#bfdbfe', background: '#eff6ff' }}>
          <div className="sectionTitle">最近一次发布结果</div>
          <div className="small" style={{ marginTop: 8, color: '#92400e' }}>
            {lastPublishReport.publishReport?.noOp ? '本次为无变化发布，不影响机审结果。' : '本次发布会影响机审输入，请关注重点变更。'}
          </div>

          <div className="grid2" style={{ marginTop: 8 }}>
            <div>
              <div className="small" style={{ fontWeight: 700 }}>纳入发布数量</div>
              {includedCounts.length > 0 ? (
                <div className="small" style={{ marginTop: 4 }}>
                  {includedCounts.map((item) => (
                    <div key={item.key}>{item.key}：{item.value}</div>
                  ))}
                </div>
              ) : (
                <div className="small muted" style={{ marginTop: 4 }}>—</div>
              )}
            </div>
            <div>
              <div className="small" style={{ fontWeight: 700 }}>影响摘要</div>
              {impactSummaryPairs.length > 0 ? (
                <div className="small" style={{ marginTop: 4 }}>
                  {impactSummaryPairs.map((item) => (
                    <div key={item.key}>{item.key}：{item.value}</div>
                  ))}
                </div>
              ) : (
                <div className="small muted" style={{ marginTop: 4 }}>—</div>
              )}
            </div>
          </div>

          <div className="small" style={{ marginTop: 8 }}>
            校验问题：缺失引用 {lastPublishReport.publishReport?.validation?.missingRefs?.length || 0} 条，
            无效规则 {lastPublishReport.publishReport?.validation?.invalidRules?.length || 0} 条，
            已停用目标 {lastPublishReport.publishReport?.validation?.disabledTargets?.length || 0} 条。
          </div>
          <div className="small" style={{ marginTop: 4 }}>
            规则影响分组：{Object.keys(impactGroups).length > 0 ? JSON.stringify(impactGroups) : '—'}
          </div>

          <div className="row" style={{ marginTop: 8, gap: 8 }}>
            <button onClick={() => navigator.clipboard?.writeText(lastPublishReport.impactDigestText || '')}>复制摘要</button>
            <button onClick={() => { const blob = new Blob([JSON.stringify(lastPublishReport.impactReport || {}, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'impact-report.json'; a.click(); URL.revokeObjectURL(url) }}>下载影响明细JSON</button>
          </div>

          {(lastPublishReport.impactDigestText || lastPublishReport.publishReport?.validation) && (
            <details style={{ marginTop: 8 }}>
              <summary className="small" style={{ cursor: 'pointer' }}>展开查看详细信息</summary>
              {lastPublishReport.impactDigestText && <pre className="small" style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{lastPublishReport.impactDigestText}</pre>}
              <pre className="small" style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{JSON.stringify(lastPublishReport.publishReport?.validation || {}, null, 2)}</pre>
            </details>
          )}
        </div>
      )}

      <div className="card">
        <div className="sectionTitle">历史版本（回滚）</div>
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th>版本号</th>
              <th>发布时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {inactiveHistory.map((item) => (
              <tr key={item.id}>
                <td>v{item.version}</td>
                <td>{formatTime(item.publishedAt)}</td>
                <td>
                  <button onClick={() => handleActivate(item)}>切换为生效版本</button>
                </td>
              </tr>
            ))}
            {inactiveHistory.length === 0 && (
              <tr>
                <td colSpan={3} className="small muted">暂无可回滚历史。</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default PublishCenterPage
