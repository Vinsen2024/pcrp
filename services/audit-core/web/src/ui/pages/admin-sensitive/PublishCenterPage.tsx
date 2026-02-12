import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { activateBundle, getActiveBundle, listBundles, publishBundle } from '../../../api/bundles'
import type { RuleBundleSummary } from '../../../types/dto'

export function PublishCenterPage() {
  const [loading, setLoading] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [activeBundle, setActiveBundle] = useState<RuleBundleSummary | null>(null)
  const [bundleHistory, setBundleHistory] = useState<RuleBundleSummary[]>([])
  const [lastPublishReport, setLastPublishReport] = useState<any>(null)
  const [allowNoOp, setAllowNoOp] = useState(true)

  const inactiveHistory = useMemo(
    () => bundleHistory.filter((item) => !item.isActive),
    [bundleHistory],
  )

  const impactGroups = useMemo(() => {
    const rows = (lastPublishReport?.impactReport?.rulesImpacted || []) as Array<{ impactType?: string }>
    return rows.reduce((acc: Record<string, number>, item) => {
      const key = item.impactType || 'UNKNOWN'
      acc[key] = (acc[key] || 0) + 1
      return acc
    }, {})
  }, [lastPublishReport])

  async function reload() {
    setLoading(true)
    setError('')
    try {
      const [active, listed] = await Promise.all([
        getActiveBundle(),
        listBundles(1, 30),
      ])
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

  function formatTime(value?: string | null) {
    if (!value) return '—'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    return date.toLocaleString()
  }

  async function handlePublish() {
    setPublishing(true)
    setError('')
    setMessage('')
    try {
      const created = await publishBundle(undefined, true, allowNoOp)
      setLastPublishReport({ publishReport: (created as any).publishReport || null, impactReport: (created as any).impactReport || null, impactDigestText: (created as any).impactDigestText || '' })
      setMessage(`规则包发布成功：v${created.version} / ${created.bundleId}`)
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
      setMessage(`已激活规则包 v${item.version}`)
      await reload()
    } catch (err: any) {
      setError(err?.message || '激活失败')
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">统一规则包发布中心</div>
          <div className="small">Deprecated：元素快照发布 + rulesetHash 双链路。现在仅发布 RuleBundle（唯一运行配置）。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <label className="small" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input type="checkbox" checked={allowNoOp} onChange={(e) => setAllowNoOp(e.target.checked)} />
            允许 no-op 发布
          </label>
          <button className="primary" disabled={publishing} onClick={handlePublish}>{publishing ? '发布中…' : '发布新规则包'}</button>
          <button onClick={reload}>刷新</button>
        </div>
      </div>

      {loading && <div className="card">加载中…</div>}
      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}
      {message && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{message}</div>}

      <div className="card" style={{ borderColor: '#dbeafe', background: '#f8fbff' }}>
        <div className="sectionTitle">当前生效 RuleBundle</div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <div>
            <div className="small">Bundle</div>
            <div style={{ fontWeight: 700 }}>{activeBundle ? `v${activeBundle.version}` : '未发布'}</div>
            <div className="small muted">bundleId: {activeBundle?.id || '—'}</div>
            <div className="small muted">publishedAt: {formatTime(activeBundle?.publishedAt || null)}</div>
          </div>
          <div>
            <div className="small">Fingerprint</div>
            <div style={{ fontWeight: 700, wordBreak: 'break-all' }}>{activeBundle?.fingerprint || '—'}</div>
            <div className="small muted">counts: {activeBundle?.counts ? JSON.stringify(activeBundle.counts) : '—'}</div>
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <Link to="/app/admin/sensitive/rules">继续维护草稿（规则）</Link>
          <span className="small muted" style={{ margin: '0 8px' }}>/</span>
          <Link to="/app/admin/sensitive/terms">继续维护草稿（元素）</Link>
        </div>
      </div>

      {lastPublishReport && (
        <div className="card" style={{ borderColor: '#bfdbfe', background: '#eff6ff' }}>
          <div className="sectionTitle">最近一次发布报告</div>
          <div className="small" style={{ marginTop: 8 }}>includedCounts: {JSON.stringify(lastPublishReport.publishReport?.includedCounts || {})}</div>
          <div className="small" style={{ marginTop: 4 }}>validation.missingRefs: {JSON.stringify(lastPublishReport.publishReport?.validation?.missingRefs || [])}</div>
          <div className="small" style={{ marginTop: 4 }}>validation.invalidRules: {JSON.stringify(lastPublishReport.publishReport?.validation?.invalidRules || [])}</div>
          <div className="small" style={{ marginTop: 4 }}>validation.disabledTargets: {JSON.stringify(lastPublishReport.publishReport?.validation?.disabledTargets || [])}</div>
          <div className="small" style={{ marginTop: 4, color: '#92400e' }}>{lastPublishReport.publishReport?.noOp ? 'noOp=true：本次发布不会改变机审结果。' : 'noOp=false：本次发布将影响机审输入。'}</div>
          <div className="small" style={{ marginTop: 4 }}>impactSummary: {JSON.stringify(lastPublishReport.publishReport?.impactSummary || {})}</div>
          <div className="small" style={{ marginTop: 4 }}>rulesImpacted(按类型分组): {JSON.stringify(impactGroups || {})}</div>
          {lastPublishReport.impactDigestText && <pre className="small" style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{lastPublishReport.impactDigestText}</pre>}
          <div className="row" style={{ marginTop: 8, gap: 8 }}>
            <button onClick={() => navigator.clipboard?.writeText(lastPublishReport.impactDigestText || '')}>复制摘要</button>
            <button onClick={() => { const blob = new Blob([JSON.stringify(lastPublishReport.impactReport || {}, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'impact-report.json'; a.click(); URL.revokeObjectURL(url); }}>下载JSON</button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="sectionTitle">历史 RuleBundle（可回滚）</div>
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th>Version</th>
              <th>Bundle ID</th>
              <th>Fingerprint</th>
              <th>发布时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {inactiveHistory.map((item) => (
              <tr key={item.id}>
                <td>v{item.version}</td>
                <td>{item.id}</td>
                <td style={{ maxWidth: 260, wordBreak: 'break-all' }}>{item.fingerprint}</td>
                <td>{formatTime(item.publishedAt)}</td>
                <td>
                  <button onClick={() => handleActivate(item)}>设为 active</button>
                </td>
              </tr>
            ))}
            {inactiveHistory.length === 0 && (
              <tr>
                <td colSpan={5} className="small muted">暂无可回滚历史。</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default PublishCenterPage
