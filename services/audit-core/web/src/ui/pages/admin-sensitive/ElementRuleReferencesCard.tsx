import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getElementRuleReferences, type ElementRuleReference } from '../../../api/machineReviewReferences'

function tagStyle(status: string) {
  if (status === 'ACTIVE') return { background: '#dcfce7', color: '#166534' }
  if (status === 'READY') return { background: '#fef3c7', color: '#92400e' }
  if (status === 'DISABLED') return { background: '#fee2e2', color: '#991b1b' }
  return { background: '#e5e7eb', color: '#374151' }
}

export function ElementRuleReferencesCard({ elementId }: { elementId: string | null }) {
  const [items, setItems] = useState<ElementRuleReference[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      if (!elementId) return
      setLoading(true)
      setError('')
      try {
        const resp = await getElementRuleReferences(elementId, 1, 10)
        setItems(resp.items)
        setTotal(resp.total)
      } catch (e: any) {
        setError(e?.message || '加载引用关系失败')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [elementId])

  if (!elementId) return null

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <details>
        <summary className="sectionTitle">被引用的规则（只读）</summary>
        {loading && <div className="small" style={{ marginTop: 8 }}>加载中…</div>}
        {error && <div className="small" style={{ marginTop: 8, color: '#a40000' }}>{error}</div>}
        {!loading && !error && items.length === 0 && (
          <div className="small" style={{ marginTop: 8 }}>
            暂无规则引用该元素。仅加入元素不会影响机审，请到规则库创建规则并发布后生效。
          </div>
        )}
        {!loading && !error && items.length > 0 && (
          <>
            <table style={{ marginTop: 10 }}>
              <thead>
                <tr>
                  <th>ruleId</th>
                  <th style={{ width: 130 }}>type/track</th>
                  <th style={{ width: 260 }}>状态</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={`${item.ruleId}-${item.relationHint || 'none'}`}>
                    <td>
                      <Link to={`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`}>{item.ruleId}</Link>
                      {item.relationHint && <span className="small muted" style={{ marginLeft: 6 }}>({item.relationHint})</span>}
                    </td>
                    <td>
                      <span className="badge">{item.ruleType}</span>
                      <span className="badge" style={{ marginLeft: 6 }}>{item.ruleTrack}</span>
                    </td>
                    <td>
                      <span className="tag" style={tagStyle(String(item.ruleStatus || '').toUpperCase())}>{item.ruleStatus}</span>
                      <span className="badge" style={{ marginLeft: 6 }}>{item.isInActiveRuleset ? '线上生效' : '未上线'}</span>
                      <span className="badge" style={{ marginLeft: 6 }}>{item.hasUnpublishedChanges ? '有未发布变更' : '无未发布变更'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {total > items.length && (
              <div className="small muted" style={{ marginTop: 8 }}>仅展示前 {items.length} 条，共 {total} 条。</div>
            )}
          </>
        )}
      </details>
    </div>
  )
}

export default ElementRuleReferencesCard
