import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  createRule,
  disableRule,
  fastPublishRule,
  getRules,
  markRuleReady,
  publishRuleset,
  type RuleView,
} from '../../../api/machineReviewRules'

const RULE_TRACK_OPTIONS = ['', 'ELEMENT_BASED', 'AUTHORITATIVE_METADATA'] as const
const RULE_TYPE_OPTIONS = ['', 'TERM', 'ENTITY', 'THEME', 'MATRIX', 'LIST'] as const
const LIST_TYPE_OPTIONS = ['', 'BLACKLIST', 'WHITELIST'] as const

export function RuleListPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<RuleView[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const [ruleTrack, setRuleTrack] = useState('')
  const [ruleType, setRuleType] = useState('')
  const [listType, setListType] = useState('')
  const [q, setQ] = useState('')

  const [showCreate, setShowCreate] = useState(false)
  const [createStep, setCreateStep] = useState<1 | 2>(1)
  const [newType, setNewType] = useState<'TERM' | 'MATRIX'>('TERM')
  const [newRuleId, setNewRuleId] = useState('')
  const [newCanonical, setNewCanonical] = useState('')
  const [newLanguage, setNewLanguage] = useState('ZH')
  const [newSummary, setNewSummary] = useState('')
  const [newAnchors, setNewAnchors] = useState('')
  const [newContexts, setNewContexts] = useState('')
  const [newSlop, setNewSlop] = useState('30')

  const showListType = useMemo(() => ruleType === 'LIST' || ruleTrack === 'AUTHORITATIVE_METADATA', [ruleType, ruleTrack])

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

  function normalizeLines(text: string) {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((canonical) => ({ canonical }))
  }

  async function handleCreate() {
    try {
      setError('')
      setMessage('')
      if (newType === 'TERM') {
        await createRule({
          ruleId: newRuleId.trim() || undefined,
          ruleType: 'TERM',
          canonical: newCanonical.trim(),
          language: newLanguage,
          summary: newSummary.trim() || undefined,
        })
      } else {
        await createRule({
          ruleId: newRuleId.trim() || undefined,
          ruleType: 'MATRIX',
          anchors: normalizeLines(newAnchors),
          contexts: normalizeLines(newContexts),
          slop: Number.isFinite(Number(newSlop)) ? Number(newSlop) : null,
          summary: newSummary.trim() || undefined,
        })
      }
      setMessage('规则草稿已创建。提示：创建后仍需发布 ruleset 才会影响机审。')
      setShowCreate(false)
      setCreateStep(1)
      setNewRuleId('')
      setNewCanonical('')
      setNewAnchors('')
      setNewContexts('')
      setNewSummary('')
      await load()
    } catch (err: any) {
      setError(err?.message || '创建失败')
    }
  }

  async function handleAction(action: 'ready' | 'disable' | 'fastPublish', rule: RuleView) {
    try {
      setError('')
      setMessage('')
      if (action === 'ready') {
        await markRuleReady(rule.ruleId)
        setMessage(`已将 ${rule.ruleId} 设为待发布（READY）。`)
      }
      if (action === 'disable') {
        await disableRule(rule.ruleId)
        setMessage(`已停用 ${rule.ruleId}（DISABLED，需下次发布才移出生效规则集）。`)
      }
      if (action === 'fastPublish') {
        const result = await fastPublishRule(rule.ruleId)
        setMessage(`快速发布完成：rulesetHash=${result.rulesetHash}，effectiveAt=${result.effectiveAt}`)
      }
      await load()
    } catch (err: any) {
      setError(err?.message || '操作失败')
    }
  }

  async function handlePublishRuleset() {
    try {
      setError('')
      const result = await publishRuleset({})
      setMessage(`规则集发布完成：rulesetHash=${result.rulesetHash}，effectiveAt=${result.effectiveAt}`)
      await load()
    } catch (err: any) {
      setError(err?.message || '发布失败')
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">过滤规则库</div>
          <div className="small">可管理过滤规则（判定逻辑）。规则改动不会立刻影响机审，需发布 ruleset 后才进入生效集。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={load}>刷新</button>
          <button onClick={handlePublishRuleset}>发布规则集</button>
          <button className="primary" onClick={() => setShowCreate((prev) => !prev)}>新增规则</button>
        </div>
      </div>

      {message && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{message}</div>}
      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}

      {showCreate && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="sectionTitle">规则创建向导（两步）</div>
          {createStep === 1 && (
            <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
              <select value={newType} onChange={(e) => setNewType(e.target.value as 'TERM' | 'MATRIX')}>
                <option value="TERM">TERM</option>
                <option value="MATRIX">MATRIX</option>
              </select>
              <button className="primary" onClick={() => setCreateStep(2)}>下一步</button>
            </div>
          )}
          {createStep === 2 && (
            <div style={{ marginTop: 10 }}>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <input placeholder="ruleId（可选）" value={newRuleId} onChange={(e) => setNewRuleId(e.target.value)} style={{ minWidth: 220 }} />
                <input placeholder="summary（可选）" value={newSummary} onChange={(e) => setNewSummary(e.target.value)} style={{ minWidth: 280 }} />
              </div>
              {newType === 'TERM' ? (
                <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
                  <input placeholder="canonical" value={newCanonical} onChange={(e) => setNewCanonical(e.target.value)} style={{ minWidth: 220 }} />
                  <select value={newLanguage} onChange={(e) => setNewLanguage(e.target.value)}>
                    <option value="ZH">ZH</option>
                    <option value="EN">EN</option>
                  </select>
                </div>
              ) : (
                <div style={{ marginTop: 8 }}>
                  <textarea rows={3} placeholder="anchors，每行一个" value={newAnchors} onChange={(e) => setNewAnchors(e.target.value)} style={{ width: '100%' }} />
                  <textarea rows={3} placeholder="contexts，每行一个" value={newContexts} onChange={(e) => setNewContexts(e.target.value)} style={{ width: '100%', marginTop: 8 }} />
                  <input placeholder="slop" value={newSlop} onChange={(e) => setNewSlop(e.target.value)} style={{ marginTop: 8 }} />
                </div>
              )}
              <div className="row" style={{ marginTop: 8, gap: 8 }}>
                <button onClick={() => setCreateStep(1)}>上一步</button>
                <button className="primary" onClick={handleCreate}>创建草稿</button>
              </div>
            </div>
          )}
        </div>
      )}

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

          <input placeholder="搜索 ruleId / summary" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />

          <button className="primary" onClick={load}>筛选</button>
          <button onClick={() => { setRuleTrack(''); setRuleType(''); setListType(''); setQ('') }}>重置</button>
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
                <th>状态</th>
                <th>生效集</th>
                <th>判定逻辑摘要</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.ruleId}>
                  <td>
                    <span className="tag" style={{ marginRight: 6 }}>过滤规则</span>
                    <span className="tag" style={{ marginRight: 6 }}>{item.ruleType}</span>
                    <span className="tag muted">{item.ruleTrack}</span>
                  </td>
                  <td>
                    <Link to={`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`}>{item.ruleId}</Link>
                  </td>
                  <td>
                    <span className="tag" style={{ marginRight: 6 }}>{item.ruleStatus || 'ACTIVE'}</span>
                    {item.hasUnpublishedChanges ? <span className="tag" style={{ background: '#fff7ed', color: '#b45309' }}>未发布</span> : <span className="tag muted">已发布</span>}
                  </td>
                  <td>{item.isInActiveRuleset ? '在生效集' : '未在生效集'}</td>
                  <td>{item.summary}</td>
                  <td>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <button className="ghostButton" onClick={() => navigate(`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`)}>编辑</button>
                      {(item.ruleType === 'TERM' || item.ruleType === 'MATRIX') && (
                        <>
                          <button className="ghostButton" onClick={() => handleAction('ready', item)}>设为待发布</button>
                          <button className="ghostButton" onClick={() => handleAction('fastPublish', item)}>快速发布</button>
                          <button className="ghostButton" onClick={() => handleAction('disable', item)}>停用</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={6} className="small muted">暂无规则</td>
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
