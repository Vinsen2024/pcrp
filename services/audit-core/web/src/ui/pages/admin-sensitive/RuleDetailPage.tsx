import React, { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  disableRule,
  fastPublishRule,
  getRuleDetail,
  markRuleReady,
  type RuleView,
  updateRule,
} from '../../../api/machineReviewRules'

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

function asList(value: unknown) {
  return Array.isArray(value) ? value : []
}

export function RuleDetailPage() {
  const { ruleId } = useParams()
  const decodedRuleId = decodeURIComponent(ruleId || '')
  const [item, setItem] = useState<RuleView | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const [termCanonical, setTermCanonical] = useState('')
  const [termLanguage, setTermLanguage] = useState('ZH')
  const [summary, setSummary] = useState('')
  const [anchorsText, setAnchorsText] = useState('')
  const [contextsText, setContextsText] = useState('')
  const [slop, setSlop] = useState('30')

  async function loadDetail() {
    if (!decodedRuleId) return
    setLoading(true)
    setError('')
    try {
      const data = await getRuleDetail(decodedRuleId)
      setItem(data)
      setSummary(data.summary || '')

      const evidence = asRecord(data.ruleEvidence)
      if (data.ruleType === 'TERM') {
        const firstElement = asList(evidence?.elements)[0] as Record<string, unknown> | undefined
        setTermCanonical(String(firstElement?.canonical || ''))
        setTermLanguage(String(firstElement?.language || 'ZH'))
      }
      if (data.ruleType === 'MATRIX') {
        const elements = asRecord(evidence?.elements)
        const anchors = asList(elements?.anchors).map((row: any) => String(row?.canonical || row?.elementId || '')).filter(Boolean)
        const contexts = asList(elements?.contexts).map((row: any) => String(row?.canonical || row?.elementId || '')).filter(Boolean)
        const conditions = asRecord(evidence?.conditions)
        setAnchorsText(anchors.join('\n'))
        setContextsText(contexts.join('\n'))
        setSlop(String(conditions?.slop ?? 30))
      }
    } catch (err: any) {
      setError(err?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDetail()
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const editable = item?.ruleType === 'TERM' || item?.ruleType === 'MATRIX'

  function normalizeLines(text: string) {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((canonical) => ({ canonical }))
  }

  async function handleSaveDraft() {
    if (!item) return
    setSaving(true)
    setError('')
    setMessage('')
    try {
      if (item.ruleType === 'TERM') {
        await updateRule(item.ruleId, {
          canonical: termCanonical.trim(),
          language: termLanguage,
          summary: summary.trim() || null,
        })
      }
      if (item.ruleType === 'MATRIX') {
        await updateRule(item.ruleId, {
          anchors: normalizeLines(anchorsText),
          contexts: normalizeLines(contextsText),
          slop: Number.isFinite(Number(slop)) ? Number(slop) : null,
          summary: summary.trim() || null,
        })
      }
      setMessage('草稿已保存。提示：仍需发布 ruleset 才会影响机审。')
      await loadDetail()
    } catch (err: any) {
      setError(err?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleReady() {
    if (!item) return
    setSaving(true)
    setError('')
    try {
      await markRuleReady(item.ruleId)
      setMessage('已设为 READY，等待 ruleset 发布。')
      await loadDetail()
    } catch (err: any) {
      setError(err?.message || '操作失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleFastPublish() {
    if (!item) return
    setSaving(true)
    setError('')
    try {
      const result = await fastPublishRule(item.ruleId)
      setMessage(`快速发布完成：rulesetHash=${result.rulesetHash}，effectiveAt=${result.effectiveAt}`)
      await loadDetail()
    } catch (err: any) {
      setError(err?.message || '快速发布失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDisable() {
    if (!item) return
    setSaving(true)
    setError('')
    try {
      await disableRule(item.ruleId)
      setMessage('已停用规则（DISABLED），需下次发布 ruleset 才会从生效集移出。')
      await loadDetail()
    } catch (err: any) {
      setError(err?.message || '停用失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">过滤规则详情</div>
          <div className="small">只读展示规则判定逻辑，不提供元素编辑能力。规则修改需发布 ruleset 后才会进入生效集。</div>
        </div>
        <Link to="/app/admin/sensitive/rules">
          <button>返回列表</button>
        </Link>
      </div>

      {message && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{message}</div>}
      <div className="card" style={{ marginBottom: 12, borderColor: '#fde68a', background: '#fffbeb' }}>
        <div className="sectionTitle">规则职责说明</div>
        <div className="small" style={{ marginTop: 6 }}>
          过滤规则定义了在什么条件下判定内容违规或免审。规则的生效受 ruleset publish 控制，规则本身只描述判定逻辑。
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
            <div className="small">状态: {item.ruleStatus || 'ACTIVE'}</div>
            <div className="small">是否在生效集: {item.isInActiveRuleset ? '是' : '否'}</div>
            <div className="small">未发布变更: {item.hasUnpublishedChanges ? '是' : '否'}</div>
            <div className="small">lastPublishedAt: {item.lastPublishedAt || '—'}</div>
            <div className="small">effectiveAt: {item.effectiveAt || '—'}</div>
            <div className="small">rulesetHash: {item.rulesetHash || '—'}</div>
            {item.ruleType === 'LIST' && (
              <div style={{ marginTop: 10 }}>
                <Link to="/app/admin/sensitive/lists/groups">进入清单管理（只读入口）</Link>
              </div>
            )}
          </div>

          {editable && (
            <div className="card">
              <div className="sectionTitle">规则定义（结构化编辑）</div>
              <div className="small muted" style={{ marginTop: 6 }}>提示：保存/停用/设为待发布不会立刻影响机审，需发布 ruleset 后生效。</div>
              <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                <input placeholder="summary" value={summary} onChange={(e) => setSummary(e.target.value)} style={{ minWidth: 320 }} />
              </div>

              {item.ruleType === 'TERM' && (
                <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
                  <input placeholder="canonical" value={termCanonical} onChange={(e) => setTermCanonical(e.target.value)} style={{ minWidth: 260 }} />
                  <select value={termLanguage} onChange={(e) => setTermLanguage(e.target.value)}>
                    <option value="ZH">ZH</option>
                    <option value="EN">EN</option>
                  </select>
                </div>
              )}

              {item.ruleType === 'MATRIX' && (
                <div style={{ marginTop: 8 }}>
                  <textarea rows={3} placeholder="anchors，每行一个" value={anchorsText} onChange={(e) => setAnchorsText(e.target.value)} style={{ width: '100%' }} />
                  <textarea rows={3} placeholder="contexts，每行一个" value={contextsText} onChange={(e) => setContextsText(e.target.value)} style={{ width: '100%', marginTop: 8 }} />
                  <input placeholder="slop" value={slop} onChange={(e) => setSlop(e.target.value)} style={{ marginTop: 8 }} />
                </div>
              )}

              <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                <button onClick={handleSaveDraft} disabled={saving}>保存草稿</button>
                <button onClick={handleReady} disabled={saving}>设为待发布</button>
                <button onClick={handleFastPublish} disabled={saving}>快速发布</button>
                <button onClick={handleDisable} disabled={saving}>停用</button>
              </div>
            </div>
          )}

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
