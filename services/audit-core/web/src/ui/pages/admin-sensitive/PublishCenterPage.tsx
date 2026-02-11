import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../../../api/client'
import { getActiveRuleset, getRules } from '../../../api/machineReviewRules'
import type { SensitiveLibraryReleaseItem } from '../../../types/dto'

export function PublishCenterPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [elementActive, setElementActive] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [ruleExecutionHash, setRuleExecutionHash] = useState<string | null>(null)
  const [ruleEffectiveAt, setRuleEffectiveAt] = useState<string | null>(null)
  const [pendingRuleCount, setPendingRuleCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const [releaseResp, activeRuleset, rules] = await Promise.all([
          apiGet<{ ok: true; item: SensitiveLibraryReleaseItem | null }>('/api/admin/sensitive/releases/active'),
          getActiveRuleset(),
          getRules({}),
        ])
        if (cancelled) return
        setElementActive(releaseResp.item)
        setRuleExecutionHash(activeRuleset.executionRulesetHash)
        setRuleEffectiveAt(activeRuleset.effectiveAt)
        const pending = rules.filter((item) => {
          const status = String(item.ruleStatus || '').toUpperCase()
          return Boolean(item.hasUnpublishedChanges) || status === 'READY' || (status === 'DISABLED' && item.isInActiveRuleset)
        }).length
        setPendingRuleCount(pending)
      } catch (err: any) {
        if (cancelled) return
        setError(err?.message || '加载发布中心失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const elementStatus = useMemo(() => {
    if (!elementActive?.configVersion) return '未设置 Active 元素快照'
    return `Active=${elementActive.configVersion}`
  }, [elementActive])

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">发布中心（统一视图）</div>
          <div className="small">将“元素快照版本（识别输入）”与“规则执行版本（判定逻辑）”放在同一页面观察，减少发布认知成本。</div>
        </div>
      </div>

      {loading && <div className="card">加载中…</div>}
      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}

      <div className="card" style={{ borderColor: '#dbeafe', background: '#f8fbff' }}>
        <div className="sectionTitle">当前生效态（双版本）</div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <div>
            <div className="small">元素快照版本（识别输入）</div>
            <div style={{ fontWeight: 700 }}>{elementStatus}</div>
            <div className="small muted">publishedAt: {elementActive?.publishedAt || '—'}</div>
            <div style={{ marginTop: 8 }}>
              <Link to="/app/admin/sensitive/releases">进入元素快照发布</Link>
            </div>
          </div>
          <div>
            <div className="small">规则执行版本（判定逻辑）</div>
            <div style={{ fontWeight: 700 }}>{ruleExecutionHash || '—'}</div>
            <div className="small muted">effectiveAt: {ruleEffectiveAt || '—'}</div>
            <div style={{ marginTop: 8 }}>
              <Link to="/app/admin/sensitive/rules">进入规则定义与发布</Link>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">推荐发布顺序（方案 A）</div>
        <ol className="small" style={{ marginTop: 8, paddingLeft: 20, display: 'grid', gap: 6 }}>
          <li>先在元素库完成变更，并在「元素快照发布」中发布/激活 Active 版本。</li>
          <li>再在「规则定义与发布」中将规则设为 READY / DISABLED。</li>
          <li>最后发布规则集，使规则管理态同步到执行态。</li>
        </ol>
        <div className="small" style={{ marginTop: 8, color: '#1e3a8a' }}>
          当前待发布规则数：{pendingRuleCount}
        </div>
        <div className="row" style={{ marginTop: 10, gap: 8 }}>
          <Link to="/app/admin/sensitive/releases"><button>步骤1：元素快照发布</button></Link>
          <Link to="/app/admin/sensitive/rules"><button className="primary">步骤2/3：规则发布</button></Link>
        </div>
      </div>
    </div>
  )
}

export default PublishCenterPage
