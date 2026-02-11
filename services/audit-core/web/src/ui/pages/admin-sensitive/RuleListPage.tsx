import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getRules, type RuleView } from '../../../api/machineReviewRules'

const RULE_TRACK_OPTIONS = ['', 'ELEMENT_BASED', 'AUTHORITATIVE_METADATA'] as const
const RULE_TYPE_OPTIONS = ['', 'TERM', 'ENTITY', 'THEME', 'MATRIX', 'LIST'] as const
const LIST_TYPE_OPTIONS = ['', 'BLACKLIST', 'WHITELIST'] as const

export function RuleListPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<RuleView[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [ruleTrack, setRuleTrack] = useState('')
  const [ruleType, setRuleType] = useState('')
  const [listType, setListType] = useState('')
  const [q, setQ] = useState('')

  const showListType = useMemo(
    () => ruleType === 'LIST' || ruleTrack === 'AUTHORITATIVE_METADATA',
    [ruleType, ruleTrack],
  )

  async function load() {
    setLoading(true)
    setError('')
    try {
      const data = await getRules({
        ruleTrack: ruleTrack || undefined,
        ruleType: ruleType || undefined,
        listType: showListType ? (listType || undefined) : undefined,
        q: q.trim() || undefined,
      })
      setItems(data)
    } catch (err: any) {
      setError(err?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">过滤规则库</div>
          <div className="small">只读展示过滤规则（判定逻辑），用于解释在何种条件下给出机审结论。</div>
        </div>
        <button onClick={load}>刷新</button>
      </div>

      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}

      <div className="card">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select value={ruleTrack} onChange={(e) => setRuleTrack(e.target.value)}>
            {RULE_TRACK_OPTIONS.map((value) => (
              <option key={value || 'ALL'} value={value}>{value || 'All Track'}</option>
            ))}
          </select>

          <select value={ruleType} onChange={(e) => setRuleType(e.target.value)}>
            {RULE_TYPE_OPTIONS.map((value) => (
              <option key={value || 'ALL'} value={value}>{value || 'All Type'}</option>
            ))}
          </select>

          {showListType && (
            <select value={listType} onChange={(e) => setListType(e.target.value)}>
              {LIST_TYPE_OPTIONS.map((value) => (
                <option key={value || 'ALL'} value={value}>{value || 'All ListType'}</option>
              ))}
            </select>
          )}

          <input
            placeholder="搜索 ruleId / summary"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ minWidth: 260 }}
          />

          <button className="primary" onClick={load}>筛选</button>
          <button
            onClick={() => {
              setRuleTrack('')
              setRuleType('')
              setListType('')
              setQ('')
            }}
          >
            重置
          </button>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">规则列表</div>
        {loading ? (
          <div className="small muted" style={{ marginTop: 12 }}>加载中…</div>
        ) : (
          <table className="table" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th>规则层 / 类型</th>
                <th>Rule ID</th>
                <th>判定逻辑摘要</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.ruleId} onClick={() => navigate(`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`)} style={{ cursor: 'pointer' }}>
                  <td>
                    <span className="tag" style={{ marginRight: 6 }}>过滤规则</span>
                    <span className="tag" style={{ marginRight: 6 }}>{item.ruleType}</span>
                    <span className="tag muted">{item.ruleTrack}</span>
                  </td>
                  <td>
                    <Link to={`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`} onClick={(event) => event.stopPropagation()}>
                      {item.ruleId}
                    </Link>
                  </td>
                  <td>{item.summary}</td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={3} className="small muted">暂无规则</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export default RuleListPage
