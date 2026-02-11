import React, { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getRuleDetail, type RuleView } from '../../../api/machineReviewRules'

function pretty(value: unknown) {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export function RuleDetailPage() {
  const { ruleId } = useParams()
  const decodedRuleId = decodeURIComponent(ruleId || '')
  const [item, setItem] = useState<RuleView | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!decodedRuleId) return
    const run = async () => {
      setLoading(true)
      setError('')
      try {
        const data = await getRuleDetail(decodedRuleId)
        setItem(data)
      } catch (err: any) {
        setError(err?.message || '加载失败')
      } finally {
        setLoading(false)
      }
    }
    run()
  }, [decodedRuleId])

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">过滤规则详情</div>
          <div className="small">只读展示 ruleEvidence 结构，不提供编辑能力。</div>
        </div>
        <Link to="/app/admin/sensitive/rules">
          <button>返回列表</button>
        </Link>
      </div>

      {loading && <div className="card">加载中…</div>}
      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}

      {item && (
        <>
          <div className="card">
            <div className="sectionTitle">基础信息</div>
            <div className="small" style={{ marginTop: 8 }}>ruleId: {item.ruleId}</div>
            <div className="small">ruleType: {item.ruleType}</div>
            <div className="small">ruleTrack: {item.ruleTrack}</div>
            <div className="small">effectiveAt: {item.effectiveAt || '—'}</div>
            <div className="small">rulesetHash: {item.rulesetHash || '—'}</div>
          </div>

          <div className="card">
            <div className="sectionTitle">ruleEvidence</div>
            <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{pretty(item.ruleEvidence)}</pre>
          </div>
        </>
      )}
    </div>
  )
}

export default RuleDetailPage
