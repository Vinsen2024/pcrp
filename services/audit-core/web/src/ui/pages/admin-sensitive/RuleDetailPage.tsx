import React, { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getRuleDetail, type RuleView } from '../../../api/machineReviewRules'

function pretty(value: unknown) {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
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

  const listEvidence = useMemo(() => {
    const evidence = asRecord(item?.ruleEvidence)
    if (!item || !evidence) return null
    const isListRule = item.ruleType === 'LIST' || String(evidence.ruleTrack || '').toUpperCase() === 'AUTHORITATIVE_METADATA'
    if (!isListRule) return null
    return {
      listType: String(evidence.listType || '—'),
      decisionSemantic: String(evidence.decisionSemantic || evidence.semantics || '—'),
      matchKey: String(evidence.matchKey || '—'),
      source: String(evidence.source || '—'),
      listId: evidence.listId == null ? '—' : String(evidence.listId),
    }
  }, [item])

  const matrixEvidence = useMemo(() => {
    const evidence = asRecord(item?.ruleEvidence)
    if (!item || !evidence || item.ruleType !== 'MATRIX') return null
    return {
      relation: String(evidence.relation || 'CO_OCCURRENCE'),
      elements: evidence.elements ?? null,
      conditions: evidence.conditions ?? null,
    }
  }, [item])

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">过滤规则详情</div>
          <div className="small">只读展示规则判定逻辑，不提供元素编辑或规则写入能力。</div>
        </div>
        <Link to="/app/admin/sensitive/rules">
          <button>返回列表</button>
        </Link>
      </div>

      <div className="card" style={{ marginBottom: 12, borderColor: '#fde68a', background: '#fffbeb' }}>
        <div className="sectionTitle">规则职责说明</div>
        <div className="small" style={{ marginTop: 6 }}>
          过滤规则定义了在什么条件下判定内容违规或免审。规则的生效受版本快照切换控制，规则本身只描述判定逻辑。
        </div>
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
            {item.ruleType === 'LIST' && (
              <div style={{ marginTop: 10 }}>
                <Link to="/app/admin/sensitive/lists/groups">进入清单管理</Link>
              </div>
            )}
          </div>

          {listEvidence && (
            <div className="card">
              <div className="sectionTitle">LIST 结构化证据（权威清单规则）</div>
              <div className="small" style={{ marginTop: 8 }}>listType: {listEvidence.listType}</div>
              <div className="small">decisionSemantic: {listEvidence.decisionSemantic}</div>
              <div className="small">matchKey: {listEvidence.matchKey}</div>
              <div className="small">source: {listEvidence.source}</div>
              <div className="small">listId: {listEvidence.listId}</div>
            </div>
          )}

          {matrixEvidence && (
            <div className="card">
              <div className="sectionTitle">MATRIX 结构化证据（判定逻辑说明）</div>
              <div className="small" style={{ marginTop: 8 }}>relation: {matrixEvidence.relation}</div>
              <div className="small">elements:</div>
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{pretty(matrixEvidence.elements)}</pre>
              <div className="small" style={{ marginTop: 8 }}>conditions:</div>
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{pretty(matrixEvidence.conditions)}</pre>
            </div>
          )}

          <div className="card">
            <div className="sectionTitle">ruleEvidence（判定逻辑原始数据）</div>
            <details style={{ marginTop: 8 }}>
              <summary className="small">展开 JSON</summary>
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{pretty(item.ruleEvidence)}</pre>
            </details>
          </div>
        </>
      )}
    </div>
  )
}

export default RuleDetailPage
