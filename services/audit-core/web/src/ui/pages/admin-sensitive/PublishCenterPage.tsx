import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../../../api/client'
import { getActiveRuleset, getRules, getRulesetHistory, type RulesetHistoryItem } from '../../../api/machineReviewRules'
import type { SensitiveLibraryReleaseItem } from '../../../types/dto'

export function PublishCenterPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [elementActive, setElementActive] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [ruleExecutionHash, setRuleExecutionHash] = useState<string | null>(null)
  const [ruleEffectiveAt, setRuleEffectiveAt] = useState<string | null>(null)
  const [pendingRuleCount, setPendingRuleCount] = useState(0)
  const [releaseHistory, setReleaseHistory] = useState<RulesetHistoryItem[]>([])
  const [selectedRelease, setSelectedRelease] = useState<RulesetHistoryItem | null>(null)

  const releaseWithInvalidAt = useMemo(() => {
    return releaseHistory.map((item, index) => ({
      ...item,
      invalidAt: item.isActive ? null : (releaseHistory[index - 1]?.publishedAt || null),
    }))
  }, [releaseHistory])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const [releaseResp, activeRuleset, rules, rulesetHistory] = await Promise.all([
          apiGet<{ ok: true; item: SensitiveLibraryReleaseItem | null }>('/api/admin/sensitive/releases/active'),
          getActiveRuleset(),
          getRules({}),
          getRulesetHistory(30),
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
        setReleaseHistory(Array.isArray(rulesetHistory.items) ? rulesetHistory.items : [])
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

  function formatTime(value?: string | null) {
    if (!value) return '—'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    return date.toLocaleString()
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">过滤版本管理</div>
          <div className="small">将“元素快照版本（识别输入）”与“规则执行版本（判定逻辑）”放在同一页面观察，减少发布认知成本。</div>
        </div>
      </div>

      {loading && <div className="card">加载中…</div>}
      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}

      <div className="card" style={{ borderColor: '#dbeafe', background: '#f8fbff' }}>
        <div className="sectionTitle">当前生效版本</div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <div>
            <div className="small">元素快照版本（识别输入）</div>
            <div style={{ fontWeight: 700 }}>{elementStatus}</div>
            <div className="small muted">publishedAt: {elementActive?.publishedAt || '—'}</div>
            <div style={{ marginTop: 8 }}>
              <Link to="/app/admin/sensitive/releases">查看元素快照发布历史</Link>
            </div>
          </div>
          <div>
            <div className="small">过滤版本号</div>
            <div style={{ fontWeight: 700 }}>{ruleExecutionHash || '—'}</div>
            <div className="small">发布时间：{formatTime(ruleEffectiveAt)}</div>
            <div className="small muted">发布人：系统</div>
            <div style={{ marginTop: 8 }}>
              <Link to="/app/admin/sensitive/rules">进入过滤规则管理</Link>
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

      <div className="card">
        <div className="sectionTitle">发布历史列表</div>
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 220 }}>版本号</th>
              <th style={{ width: 100 }}>规则数</th>
              <th style={{ width: 180 }}>发布时间</th>
              <th style={{ width: 180 }}>失效时间</th>
              <th style={{ width: 160 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {releaseWithInvalidAt.map((item) => (
              <tr key={item.rulesetHash}>
                <td>{item.rulesetHash}</td>
                <td>{item.ruleCount}</td>
                <td>{formatTime(item.publishedAt)}</td>
                <td>{item.isActive ? '当前生效' : formatTime(item.invalidAt)}</td>
                <td>
                  <button className="ghostButton" onClick={() => setSelectedRelease(item)}>查看版本详情</button>
                </td>
              </tr>
            ))}
            {releaseHistory.length === 0 && (
              <tr>
                <td colSpan={5} className="small muted">近半年暂无发布记录。</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selectedRelease && (
        <div className="card" style={{ borderColor: '#bfdbfe', background: '#eff6ff' }}>
          <div className="sectionTitle">版本详情：{selectedRelease.rulesetHash}</div>
          <div className="small" style={{ marginTop: 8 }}>规则数：{selectedRelease.ruleCount}</div>
          <div className="small" style={{ marginTop: 8 }}>发布时间：{formatTime(selectedRelease.publishedAt)}</div>
          <div className="small">失效时间：{selectedRelease.isActive ? '当前生效' : formatTime(releaseWithInvalidAt.find((it) => it.rulesetHash === selectedRelease.rulesetHash)?.invalidAt || null)}</div>
          <div className="small">发布操作人：系统</div>
          <div className="small">失效操作人：系统</div>
          <div className="small" style={{ marginTop: 8 }}>规则列表（{selectedRelease.ruleCount}）</div>
          <table style={{ marginTop: 8 }}>
            <thead>
              <tr>
                <th>规则名</th>
                <th>规则类型</th>
                <th>匹配方式</th>
                <th>元素(数量)</th>
              </tr>
            </thead>
            <tbody>
              {selectedRelease.rules.map((rule) => (
                <tr key={rule.ruleId}>
                  <td>{rule.ruleName || '—'}</td>
                  <td>{rule.ruleType}</td>
                  <td>{rule.matchMode || '—'}</td>
                  <td>{rule.elementCount == null ? '—' : rule.elementCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 10 }}>
            <button onClick={() => setSelectedRelease(null)}>关闭详情</button>
          </div>
        </div>
      )}
    </div>
  )
}

export default PublishCenterPage
