import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getRuleSelectors, type RuleSelectorView } from '../../../api/rules'

export function ElementRuleReferencesCard({ elementId }: { elementId: string | null }) {
  const [items, setItems] = useState<RuleSelectorView[]>([])
  const [bundleVersion, setBundleVersion] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      if (!elementId) return
      setLoading(true)
      setError('')
      try {
        const resp = await getRuleSelectors({ elementId, elementType: 'term' })
        setItems(resp.selectors || [])
        setBundleVersion(resp.bundleVersion || null)
      } catch (e: any) {
        setError(e?.message || '加载覆盖分析失败')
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
        <summary className="sectionTitle">覆盖分析（Coverage）</summary>
        <div className="small muted" style={{ marginTop: 6 }}>基于 active bundle {bundleVersion ? `v${bundleVersion}` : '(未发布)' } 计算。</div>
        {loading && <div className="small" style={{ marginTop: 8 }}>加载中…</div>}
        {error && <div className="small" style={{ marginTop: 8, color: '#a40000' }}>{error}</div>}
        {!loading && !error && items.length === 0 && (
          <div className="small" style={{ marginTop: 8, color: '#92400e' }}>
            当前无规则覆盖该元素，发布不会带来命中变化。
          </div>
        )}
        {!loading && !error && items.length > 0 && (
          <table style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th>ruleId</th>
                <th>selectorType</th>
                <th>matchMode</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.ruleId}>
                  <td><Link to={`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`}>{item.ruleId}</Link></td>
                  <td>{item.selectorType}</td>
                  <td>{item.matchMode || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </div>
  )
}

export default ElementRuleReferencesCard
