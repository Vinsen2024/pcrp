import React, { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { RuleStatusLegend } from './RuleStatusLegend'
import { RulePublishChecklist } from './RulePublishChecklist'
import { RULE_SCOPE_FIELD_OPTIONS, type RuleScopeFieldKey } from '../review-new/modules/ruleScopeFields'
import {
  createRule,
  disableRule,
  deleteRule,
  ensureTermElement,
  fastPublishRule,
  getRules,
  markRuleReady,
  publishRuleset,
  suggestTermElements,
  updateRule,
  getActiveRuleset,
  type TermElementCandidate,
  type RuleView,
} from '../../../api/machineReviewRules'
import { DIMENSION_OPTIONS, getReasonOptions, GENERAL_REASON_CODE } from './riskDimensions'

const RULE_TRACK_OPTIONS = ['', 'ELEMENT_BASED', 'AUTHORITATIVE_METADATA'] as const
const RULE_TYPE_OPTIONS = ['', 'TERM', 'ENTITY', 'THEME', 'MATRIX', 'LIST'] as const
const LIST_TYPE_OPTIONS = ['', 'BLACKLIST', 'WHITELIST'] as const
const CREATE_LIST_TYPE_OPTIONS = ['BLOCKLIST', 'ALLOWLIST'] as const

function statusTagStyle(status: string) {
  if (status === 'ACTIVE') return { background: '#dcfce7', color: '#166534' }
  if (status === 'READY') return { background: '#fef3c7', color: '#92400e' }
  if (status === 'DISABLED') return { background: '#fee2e2', color: '#991b1b' }
  return { background: '#e5e7eb', color: '#374151' }
}

function dispatchToast(message: string, variant: 'success' | 'error' | 'info' = 'info') {
  window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant } }))
}

function canEdit(rule: RuleView) {
  const status = String(rule.ruleStatus || 'ACTIVE').toUpperCase()
  return ['DRAFT', 'READY'].includes(status) && ['TERM', 'MATRIX'].includes(rule.ruleType)
}

function canDisable(rule: RuleView) {
  return ['TERM', 'MATRIX'].includes(rule.ruleType) && String(rule.ruleStatus || 'ACTIVE').toUpperCase() !== 'DISABLED'
}

function hasPendingChange(rule: RuleView) {
  const status = String(rule.ruleStatus || 'ACTIVE').toUpperCase()
  return Boolean(rule.hasUnpublishedChanges) || status === 'READY' || (status === 'DISABLED' && rule.isInActiveRuleset === true)
}

function buildDraftCopyId(rule: RuleView) {
  return `${rule.ruleId}:draft-copy:${Date.now()}`
}

export function RuleListPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [items, setItems] = useState<RuleView[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const [ruleTrack, setRuleTrack] = useState('')
  const [ruleType, setRuleType] = useState('')
  const [listType, setListType] = useState('')
  const [q, setQ] = useState('')
  const [activeTab, setActiveTab] = useState<'all' | 'running' | 'pending' | 'disabled'>('all')

  const [showCreate, setShowCreate] = useState(false)
  const [createStep, setCreateStep] = useState<1 | 2>(1)
  const [newType, setNewType] = useState<'TERM' | 'MATRIX' | 'LIST'>('TERM')
  const [newRuleId, setNewRuleId] = useState('')
  const [newCanonical, setNewCanonical] = useState('')
  const [newLanguage, setNewLanguage] = useState('ZH')
  const [newDimension, setNewDimension] = useState('政治')
  const [newReasonCode, setNewReasonCode] = useState(GENERAL_REASON_CODE)
  const [newLevel, setNewLevel] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('MEDIUM')
  const [termCandidates, setTermCandidates] = useState<TermElementCandidate[]>([])
  const [termSuggestLoading, setTermSuggestLoading] = useState(false)
  const [termCreatedHint, setTermCreatedHint] = useState('')
  const [newSummary, setNewSummary] = useState('')
  const [newAnchors, setNewAnchors] = useState('')
  const [newContexts, setNewContexts] = useState('')
  const [newSlop, setNewSlop] = useState('30')

  const [newListType, setNewListType] = useState<'BLOCKLIST' | 'ALLOWLIST'>('BLOCKLIST')
  const [newMatchKey, setNewMatchKey] = useState('')
  const [newScope, setNewScope] = useState<RuleScopeFieldKey[]>(['title'])
  const [activeExecutionHash, setActiveExecutionHash] = useState<string | null>(null)
  const [activeEffectiveAt, setActiveEffectiveAt] = useState<string | null>(null)

  const showListType = useMemo(() => ruleType === 'LIST' || ruleTrack === 'AUTHORITATIVE_METADATA', [ruleType, ruleTrack])
  const hasPendingChanges = useMemo(() => items.some((item) => hasPendingChange(item)), [items])
  const readyCount = useMemo(() => items.filter((item) => String(item.ruleStatus || '').toUpperCase() === 'READY').length, [items])
  const disabledOnlineCount = useMemo(
    () => items.filter((item) => String(item.ruleStatus || '').toUpperCase() === 'DISABLED' && item.isInActiveRuleset === true).length,
    [items],
  )
  const showManagementOnlyHint = message.includes('MANAGEMENT_ONLY')
  const tabbedItems = useMemo(() => {
    const normalized = (items || []).map((item) => {
      const status = String(item.ruleStatus || 'ACTIVE').toUpperCase()
      const pending = Boolean(item.hasUnpublishedChanges) || status === 'READY' || (status === 'DISABLED' && item.isInActiveRuleset)
      return { item, status, pending }
    })
    if (activeTab === 'running') return normalized.filter(({ status }) => status === 'ACTIVE').map(({ item }) => item)
    if (activeTab === 'pending') return normalized.filter(({ pending }) => pending).map(({ item }) => item)
    if (activeTab === 'disabled') return normalized.filter(({ status }) => status === 'DISABLED').map(({ item }) => item)
    return normalized.map(({ item }) => item)
  }, [activeTab, items])

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [data, active] = await Promise.all([getRules({
        ruleTrack: ruleTrack || undefined,
        ruleType: ruleType || undefined,
        listType: showListType ? (listType || undefined) : undefined,
        q: q.trim() || undefined,
      }), getActiveRuleset()])
      setItems(data)
      setActiveExecutionHash(active.executionRulesetHash)
      setActiveEffectiveAt(active.effectiveAt)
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

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('create') !== '1') return

    const prefillType = params.get('prefillType')
    const prefillCanonical = params.get('prefillCanonical') || ''
    const prefillLanguage = params.get('prefillLanguage') || 'ZH'

    setShowCreate(true)
    setCreateStep(2)
    if (prefillType === 'TERM' || prefillType === 'MATRIX') {
      setNewType(prefillType)
    }
    if (prefillCanonical) {
      setNewCanonical(prefillCanonical)
      setQ(prefillCanonical)
      setMessage(`已为你预填创建 TERM 规则草稿：${prefillCanonical}`)
    }
    if (prefillLanguage) {
      setNewLanguage(prefillLanguage)
    }
  }, [location.search])

  useEffect(() => {
    let cancelled = false
    const keyword = newCanonical.trim()
    if (newType !== 'TERM' || !keyword) {
      setTermCandidates([])
      setTermSuggestLoading(false)
      return
    }
    const timer = window.setTimeout(async () => {
      setTermSuggestLoading(true)
      try {
        const items = await suggestTermElements(keyword, 8)
        if (!cancelled) setTermCandidates(items)
      } catch {
        if (!cancelled) setTermCandidates([])
      } finally {
        if (!cancelled) setTermSuggestLoading(false)
      }
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [newCanonical, newType])



  function toggleScope(key: RuleScopeFieldKey) {
    setNewScope((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]))
  }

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
      if (newScope.length === 0) {
        setError('请至少选择一个过滤范围（scope）')
        return
      }
      if (newType === 'TERM') {
        const ensured = await ensureTermElement({
          term: newCanonical.trim(),
          language: newLanguage,
          dimension: newDimension,
          reasonCode: newReasonCode || null,
          level: newLevel,
        })
        await createRule({
          ruleId: newRuleId.trim() || undefined,
          ruleType: 'TERM',
          canonical: newCanonical.trim(),
          elementId: ensured.item.elementId,
          language: newLanguage,
          summary: newSummary.trim() || undefined,
          scope: newScope,
        })
        if (ensured.created) {
          setTermCreatedHint(`元素库已新增：${ensured.item.term}（${ensured.item.elementId}）`)
        } else {
          setTermCreatedHint(`已复用元素库词条：${ensured.item.term}（${ensured.item.elementId}）`)
        }
      } else if (newType === 'MATRIX') {
        await createRule({
          ruleId: newRuleId.trim() || undefined,
          ruleType: 'MATRIX',
          anchors: normalizeLines(newAnchors),
          contexts: normalizeLines(newContexts),
          slop: Number.isFinite(Number(newSlop)) ? Number(newSlop) : null,
          summary: newSummary.trim() || undefined,
          scope: newScope,
        })
      } else {
        await createRule({
          ruleId: newRuleId.trim() || undefined,
          ruleType: 'LIST',
          listType: newListType,
          matchKey: newMatchKey.trim(),
          summary: newSummary.trim() || undefined,
          scope: newScope,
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
      setTermCandidates([])
      await load()
    } catch (err: any) {
      setError(err?.message || '创建失败')
    }
  }

  async function handleAction(action: 'ready' | 'disable' | 'fastPublish' | 'copyDraft' | 'restoreDraft' | 'deleteDraft', rule: RuleView) {
    try {
      setError('')
      setMessage('')
      if (action === 'ready') {
        await markRuleReady(rule.ruleId)
        setMessage(`已将 ${rule.ruleId} 设为待发布（READY）。`)
      }
      if (action === 'disable') {
        await disableRule(rule.ruleId)
        setMessage(`已停用 ${rule.ruleId}（DISABLED，需发布规则集后才会从线上移除）。`)
      }
      if (action === 'fastPublish') {
        const result = await fastPublishRule(rule.ruleId)
        const managementHash = String(result.managementRulesetHash || result.rulesetHash || '').slice(0, 8)
        const executionHash = String(result.executionRulesetHash || '').slice(0, 8)
        const effect = result.publishEffect || 'NO_OP'
        const tip = `快速发布成功：管理版本 ${managementHash || '—'} / 执行版本 ${executionHash || '—'} · ${effect} · ${result.effectiveAt}`
        setMessage(tip)
        dispatchToast(tip, 'success')
      }
      if (action === 'copyDraft') {
        if (rule.ruleType === 'TERM') {
          const elements = Array.isArray((rule.ruleEvidence as any)?.elements) ? (rule.ruleEvidence as any).elements : []
          const first = elements[0] || {}
          await createRule({
            ruleId: buildDraftCopyId(rule),
            ruleType: 'TERM',
            canonical: String(first.canonical || rule.summary || '').trim(),
            language: String(first.language || 'ZH'),
            summary: `${rule.summary}（草稿副本）`,
          })
        }
        if (rule.ruleType === 'MATRIX') {
          const elements = ((rule.ruleEvidence as any)?.elements || {}) as any
          const anchors = Array.isArray(elements.anchors) ? elements.anchors : []
          const contexts = Array.isArray(elements.contexts) ? elements.contexts : []
          const conditions = ((rule.ruleEvidence as any)?.conditions || {}) as any
          await createRule({
            ruleId: buildDraftCopyId(rule),
            ruleType: 'MATRIX',
            anchors,
            contexts,
            slop: Number.isFinite(Number(conditions.slop)) ? Number(conditions.slop) : null,
            summary: `${rule.summary}（草稿副本）`,
          })
        }
        setMessage(`已复制 ${rule.ruleId} 为新草稿。`)
      }
      if (action === 'restoreDraft') {
        try {
          await updateRule(rule.ruleId, { status: 'DRAFT' })
          setMessage(`已将 ${rule.ruleId} 恢复为 DRAFT。`)
        } catch {
          setMessage(`当前后端不支持直接恢复同 ID 草稿，已建议使用“复制为草稿”。`)
        }
      }
      if (action === 'deleteDraft') {
        await deleteRule(rule.ruleId)
        setMessage(`已删除草稿 ${rule.ruleId}。`)
      }
      await load()
    } catch (err: any) {
      setError(err?.message || '操作失败')
      dispatchToast(action === 'disable' ? '停用失败，请确认规则存在于当前执行版本或先创建草稿。' : (err?.message || '操作失败'), 'error')
    }
  }

  async function handlePublishRuleset() {
    if (!hasPendingChanges) return
    try {
      setError('')
      const result = await publishRuleset({})
      const managementHash = String(result.managementRulesetHash || result.rulesetHash || '').slice(0, 8)
      const executionHash = String(result.executionRulesetHash || '').slice(0, 8)
      const effect = result.publishEffect || 'NO_OP'
      const tip = `规则集发布完成：管理版本 ${managementHash || '—'} / 执行版本 ${executionHash || '—'} · ${effect} · ${result.effectiveAt}`
      setMessage(tip)
      dispatchToast(tip, 'success')
      if (effect === 'MANAGEMENT_ONLY') {
        dispatchToast('本次发布仅更新规则管理态，不会影响机审结果（执行规则未变）。', 'info')
      }
      await load()
    } catch (err: any) {
      setError(err?.message || '发布失败')
      dispatchToast(err?.message || '发布失败', 'error')
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">过滤规则管理</div>
          <div className="small">本页负责规则草稿管理与发布入口。规则变更需走统一规则集发布后才生效。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={load}>刷新</button>
          <button id="publish-ruleset-btn" onClick={handlePublishRuleset} disabled={!hasPendingChanges} title={hasPendingChanges ? '发布待发布变更' : '暂无待发布变更'}>
            发布规则集
          </button>
          <button className="primary" onClick={() => setShowCreate((prev) => !prev)}>{showCreate ? "收起新增规则" : "新增规则"}</button>
        </div>
      </div>

      <RuleStatusLegend />

      <div className="card" style={{ marginBottom: 12, borderColor: '#dbeafe', background: '#f0f9ff' }}>
        <div className="sectionTitle">规则执行版本（判定逻辑）</div>
        <div className="small" style={{ marginTop: 6 }}>机审按此版本运行：{activeExecutionHash || '—'}</div>
        <div className="small muted">effectiveAt: {activeEffectiveAt || '—'}</div>
        <div className="small" style={{ marginTop: 6 }}>
          元素输入版本请在 <Link to="/app/admin/sensitive/releases">元素快照发布</Link> 查看/切换。
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className={activeTab === 'all' ? 'primary' : ''} onClick={() => setActiveTab('all')}>全部规则</button>
          <button className={activeTab === 'running' ? 'primary' : ''} onClick={() => setActiveTab('running')}>运行中规则</button>
          <button className={activeTab === 'pending' ? 'primary' : ''} onClick={() => setActiveTab('pending')}>待发布规则</button>
          <button className={activeTab === 'disabled' ? 'primary' : ''} onClick={() => setActiveTab('disabled')}>已停用规则</button>
        </div>
      </div>

      <RulePublishChecklist
        mode="list"
        visible={hasPendingChanges}
        hasPendingChanges={hasPendingChanges}
        readyCount={readyCount}
        disabledOnlineCount={disabledOnlineCount}
        showManagementOnlyHint={showManagementOnlyHint}
      />

      {!hasPendingChanges && <div className="small muted" style={{ marginBottom: 8 }}>暂无待发布变更</div>}

      {message && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{message}</div>}
      {termCreatedHint && <div className="card" style={{ borderColor: '#bfdbfe', color: '#1d4ed8' }}>{termCreatedHint}</div>}
      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}

      {showCreate && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="sectionTitle">草稿入口：规则创建向导（两步）</div>
          {createStep === 1 && (
            <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
              <select value={newType} onChange={(e) => setNewType(e.target.value as 'TERM' | 'MATRIX')}>
                <option value="TERM">TERM</option>
                <option value="MATRIX">MATRIX</option>
                <option value="LIST">LIST</option>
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
              {newType === 'TERM' && (
                <div style={{ marginTop: 8 }}>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <input placeholder="canonical（元素）" value={newCanonical} onChange={(e) => setNewCanonical(e.target.value)} style={{ minWidth: 220 }} />
                    <select value={newDimension} onChange={(e) => { setNewDimension(e.target.value); setNewReasonCode(GENERAL_REASON_CODE) }}>
                      {DIMENSION_OPTIONS.map((dimension) => (
                        <option key={dimension} value={dimension}>{dimension}</option>
                      ))}
                    </select>
                    <select value={newReasonCode} onChange={(e) => setNewReasonCode(e.target.value)}>
                      {getReasonOptions(newDimension).map((reason) => (
                        <option key={reason} value={reason}>{reason}</option>
                      ))}
                    </select>
                    <select value={newLevel} onChange={(e) => setNewLevel(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')}>
                      <option value="HIGH">HIGH</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="LOW">LOW</option>
                    </select>
                  </div>
                  <select value={newLanguage} onChange={(e) => setNewLanguage(e.target.value)}>
                    <option value="ZH">ZH</option>
                    <option value="EN">EN</option>
                  </select>
                  <div className="small muted" style={{ marginTop: 6 }}>输入即快速检索元素库；创建规则时会先确保元素存在（不存在则自动新增并写入元素库）。</div>
                  {termSuggestLoading && <div className="small muted" style={{ marginTop: 6 }}>元素检索中…</div>}
                  {!termSuggestLoading && newCanonical.trim() && termCandidates.length > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <div className="small" style={{ marginBottom: 6 }}>元素库候选：</div>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        {termCandidates.map((candidate) => (
                          <button
                            key={candidate.elementId}
                            type="button"
                            className="ghostButton"
                            onClick={() => {
                              setNewCanonical(candidate.term)
                              setNewLanguage(candidate.language || 'ZH')
                              if (candidate.dimension) setNewDimension(candidate.dimension)
                              setNewReasonCode(candidate.reasonCode || GENERAL_REASON_CODE)
                              setNewLevel(candidate.level || 'MEDIUM')
                            }}
                          >
                            {candidate.term} · {candidate.elementId}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {!termSuggestLoading && newCanonical.trim() && termCandidates.length === 0 && (
                    <div className="small muted" style={{ marginTop: 6 }}>元素库未找到同名词条，创建规则时将自动新增元素并绑定。</div>
                  )}
                </div>
              )}
              {newType === 'MATRIX' && (
                <div style={{ marginTop: 8 }}>
                  <textarea rows={3} placeholder="anchors，每行一个（元素）" value={newAnchors} onChange={(e) => setNewAnchors(e.target.value)} style={{ width: '100%' }} />
                  <textarea rows={3} placeholder="contexts，每行一个（元素）" value={newContexts} onChange={(e) => setNewContexts(e.target.value)} style={{ width: '100%', marginTop: 8 }} />
                  <input placeholder="slop" value={newSlop} onChange={(e) => setNewSlop(e.target.value)} style={{ marginTop: 8 }} />
                </div>
              )}
              {newType === 'LIST' && (
                <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
                  <select value={newListType} onChange={(e) => setNewListType(e.target.value as 'BLOCKLIST' | 'ALLOWLIST')}>
                    {CREATE_LIST_TYPE_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                  <input placeholder="matchKey（元素/关键词）" value={newMatchKey} onChange={(e) => setNewMatchKey(e.target.value)} style={{ minWidth: 260 }} />
                </div>
              )}
              <div style={{ marginTop: 8 }}>
                <div className="small muted" style={{ marginBottom: 6 }}>过滤范围（scope，至少一项）</div>
                <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
                  {RULE_SCOPE_FIELD_OPTIONS.map((item) => (
                    <label key={item.key} className="small" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input type="checkbox" checked={newScope.includes(item.key)} onChange={() => toggleScope(item.key)} />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="row" style={{ marginTop: 8, gap: 8 }}>
                <button onClick={() => setCreateStep(1)}>上一步</button>
                <button onClick={() => navigate('/app/admin/sensitive/tester')}>快捷测试器</button>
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
                <th>规则名</th>
                <th>规则ID / 类型</th>
                <th>匹配方式</th>
                <th>元素(数量)</th>
                <th>双状态</th>
                <th>创建信息</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {tabbedItems.map((item) => {
                const status = String(item.ruleStatus || 'ACTIVE').toUpperCase()
                return (
                  <tr key={item.ruleId}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{item.ruleName || item.summary || item.ruleId}</div>
                      <div className="small muted">{item.summary}</div>
                    </td>
                    <td>
                      <span className="tag" style={{ marginRight: 6 }}>{item.ruleType}</span>
                      <span className="tag muted">{item.ruleTrack}</span>
                      <div style={{ marginTop: 4 }}>
                      <Link to={`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`}>{item.ruleId}</Link>
                      </div>
                    </td>
                    <td>{item.matchMode || '—'}</td>
                    <td>{item.elementCount == null ? '—' : item.elementCount}</td>
                    <td>
                      <div className="small">
                        草稿状态：<span className="tag" style={{ ...statusTagStyle(status), marginRight: 6 }}>{status}</span>
                      </div>
                      <div className="small">线上生效：{item.isInActiveRuleset ? '是' : '否'}</div>
                      <div className="small">未发布变更：{item.hasUnpublishedChanges ? '是' : '否'}</div>
                      {status === 'DISABLED' && item.isInActiveRuleset && (
                        <div className="small" style={{ color: '#b91c1c' }}>已停用（待发布），当前线上仍生效，发布规则集后才会移除</div>
                      )}
                      {status === 'READY' && (
                        <div className="small" style={{ color: '#92400e' }}>已加入待发布变更，发布后生效</div>
                      )}
                    </td>
                    <td>
                      <div className="small">创建时间：{item.createdAt || '—'}</div>
                      <div className="small muted">创建人：{item.createdByName || (item.createdBy == null ? '—' : `user#${item.createdBy}`)}</div>
                    </td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <button className="ghostButton" onClick={() => navigate(`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`)}>
                          {canEdit(item) ? '编辑' : '查看'}
                        </button>

                        {canEdit(item) && <button className="ghostButton" onClick={() => handleAction('ready', item)}>设为待发布</button>}

                        {(item.ruleType === 'TERM' || item.ruleType === 'MATRIX') && status === 'ACTIVE' && (
                          <button className="ghostButton" onClick={() => handleAction('copyDraft', item)}>复制为草稿</button>
                        )}

                        {(item.ruleType === 'TERM' || item.ruleType === 'MATRIX') && status === 'DISABLED' && (
                          <>
                            <button className="ghostButton" onClick={() => handleAction('restoreDraft', item)}>恢复为 DRAFT</button>
                            <button className="ghostButton" onClick={() => handleAction('copyDraft', item)}>复制为草稿</button>
                          </>
                        )}

                        {(item.ruleType === 'TERM' || item.ruleType === 'MATRIX') && ['DRAFT', 'READY'].includes(status) && (
                          <button className="ghostButton" onClick={() => handleAction('fastPublish', item)}>快速发布</button>
                        )}

                        {canDisable(item) && <button className="ghostButton" onClick={() => handleAction('disable', item)}>停用</button>}
                        {status === 'DRAFT' && !item.isInActiveRuleset && (
                          <button className="ghostButton" onClick={() => handleAction('deleteDraft', item)}>删除</button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {tabbedItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="small muted">暂无规则</td>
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
