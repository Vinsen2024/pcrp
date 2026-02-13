import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { RuleStatusLegend } from './RuleStatusLegend'
import { RulePublishChecklist } from './RulePublishChecklist'
import { RULE_SCOPE_FIELD_OPTIONS, type RuleScopeFieldKey } from '../review-new/modules/ruleScopeFields'
import {
  createRule,
  disableRule,
  deleteRule,
  getRules,
  markRuleReady,
  selectorSearch,
  getActiveRuleset,
  getRuleCoverage,
  type SelectorSearchItem,
  type RuleView,
} from '../../../api/machineReviewRules'
import { DIMENSION_OPTIONS, getReasonOptions } from './riskDimensions'

const RULE_TRACK_OPTIONS = ['', 'ELEMENT_BASED', 'AUTHORITATIVE_METADATA'] as const
const RULE_TYPE_OPTIONS = ['', 'TERM', 'ENTITY', 'THEME', 'MATRIX', 'LIST'] as const
const LIST_TYPE_OPTIONS = ['', 'BLACKLIST', 'WHITELIST'] as const
const CREATE_LIST_TYPE_OPTIONS = ['BLOCKLIST', 'ALLOWLIST'] as const
const TEXT_MATCH_MODE_OPTIONS = [
  { value: 'WORD', label: '单词匹配' },
  { value: 'PHRASE', label: '短语匹配' },
  { value: 'UNORDERED_DISTANCE', label: '无序匹配+距离' },
  { value: 'ORDERED_DISTANCE', label: '有序匹配+距离' },
] as const


const RULE_TRACK_LABELS: Record<string, string> = {
  ELEMENT_BASED: '元素规则',
  AUTHORITATIVE_METADATA: '字段规则',
}

const RULE_TYPE_LABELS: Record<string, string> = {
  TERM: '单词规则',
  ENTITY: '主体规则',
  THEME: '主题规则',
  MATRIX: '组合规则',
  LIST: '清单规则',
}

const LIST_TYPE_LABELS: Record<string, string> = {
  BLACKLIST: '黑名单',
  WHITELIST: '白名单',
  BLOCKLIST: '拦截名单',
  ALLOWLIST: '放行名单',
}

const MATCH_MODE_LABELS: Record<string, string> = {
  WORD: '单词匹配',
  PHRASE: '短语匹配',
  UNORDERED_DISTANCE: '无序距离匹配',
  ORDERED_DISTANCE: '有序距离匹配',
  EXACT: '完全匹配',
}

function enumLabel(map: Record<string, string>, value?: string | null, fallback = '—') {
  if (!value) return fallback
  return map[value] || value
}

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

function displayRuleStatus(rule: RuleView) {
  const status = String(rule.ruleStatus || 'ACTIVE').toUpperCase()
  if (status === 'DRAFT') return '草稿'
  if (status === 'READY') return '待发布'
  if (status === 'DISABLED') return '已暂停'
  return '运行中'
}

type CreateSelectorTarget = {
  id: string
  kind: 'ELEMENT' | 'TAG' | 'GROUP'
  label: string
  canonical: string
  elementId?: string
}

function canDeleteRule(rule: RuleView) {
  const status = String(rule.ruleStatus || 'ACTIVE').toUpperCase()
  return ['DRAFT', 'READY'].includes(status) && !rule.isInActiveRuleset && !rule.lastPublishedAt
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
  const [activeTab, setActiveTab] = useState<'all' | 'draft' | 'running' | 'pending' | 'disabled'>('all')

  const [showCreate, setShowCreate] = useState(false)
  const [createStep, setCreateStep] = useState<1 | 2>(1)
  const [newRuleKind, setNewRuleKind] = useState<'TEXT' | 'FIELD'>('TEXT')
  const [newTextMatchMode, setNewTextMatchMode] = useState<'WORD' | 'PHRASE' | 'UNORDERED_DISTANCE' | 'ORDERED_DISTANCE'>('WORD')
  const [newRuleId, setNewRuleId] = useState('')
  const [newCanonical, setNewCanonical] = useState('')
    const [newDimension, setNewDimension] = useState('')
  const [newReasonCode, setNewReasonCode] = useState('')
  const [newLevel, setNewLevel] = useState<'' | 'HIGH' | 'MEDIUM' | 'LOW'>('')
  const [selectorResults, setSelectorResults] = useState<{ elements: SelectorSearchItem[]; tags: SelectorSearchItem[]; groups: SelectorSearchItem[]; counts: { elements: number; tags: number; groups: number } }>({ elements: [], tags: [], groups: [], counts: { elements: 0, tags: 0, groups: 0 } })
  const [selectedTargets, setSelectedTargets] = useState<CreateSelectorTarget[]>([])
  const [termSuggestLoading, setTermSuggestLoading] = useState(false)
    const [newSummary, setNewSummary] = useState('')
  const [newContexts, setNewContexts] = useState('')
  const [newSlop, setNewSlop] = useState('30')

  const [newListType, setNewListType] = useState<'BLOCKLIST' | 'ALLOWLIST'>('BLOCKLIST')
  const [newMatchKey, setNewMatchKey] = useState('')
  const [newScope, setNewScope] = useState<RuleScopeFieldKey[]>(['title', 'author', 'publisher', 'category', 'keywords', 'bookSummary', 'authorSummary', 'tocAbstract', 'other'])
  const [activeExecutionHash, setActiveExecutionHash] = useState<string | null>(null)
  const [activeEffectiveAt, setActiveEffectiveAt] = useState<string | null>(null)
  const [showTesterOverlay, setShowTesterOverlay] = useState(false)
  const [selectedPendingRuleIds, setSelectedPendingRuleIds] = useState<string[]>([])

  const showListType = useMemo(() => ruleType === 'LIST' || ruleTrack === 'AUTHORITATIVE_METADATA', [ruleType, ruleTrack])
  const hasPendingChanges = useMemo(() => items.some((item) => hasPendingChange(item)), [items])
  const readyCount = useMemo(() => items.filter((item) => String(item.ruleStatus || '').toUpperCase() === 'READY').length, [items])
  const draftCount = useMemo(() => items.filter((item) => String(item.ruleStatus || '').toUpperCase() === 'DRAFT').length, [items])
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
    if (activeTab === 'draft') return normalized.filter(({ status }) => status === 'DRAFT').map(({ item }) => item)
    if (activeTab === 'running') return normalized.filter(({ status }) => status === 'ACTIVE').map(({ item }) => item)
    if (activeTab === 'pending') return normalized.filter(({ pending }) => pending).map(({ item }) => item)
    if (activeTab === 'disabled') return normalized.filter(({ status }) => status === 'DISABLED').map(({ item }) => item)
    return normalized.map(({ item }) => item)
  }, [activeTab, items])

  useEffect(() => {
    if (activeTab !== 'pending') {
      setSelectedPendingRuleIds([])
      return
    }
    const ids = tabbedItems.map((item) => item.ruleId)
    setSelectedPendingRuleIds((prev) => prev.filter((id) => ids.includes(id)))
  }, [activeTab, tabbedItems])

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

    const prefillCanonical = params.get('prefillCanonical') || ''

    setShowCreate(true)
    setCreateStep(2)
    if (prefillCanonical) {
      setNewCanonical(prefillCanonical)
      setQ(prefillCanonical)
      setMessage(`已为你预填创建单词规则草稿：${prefillCanonical}`)
    }
  }, [location.search])

  useEffect(() => {
    let cancelled = false
    const keyword = newCanonical.trim()
    if (newRuleKind !== 'TEXT' || !keyword) {
      setSelectorResults({ elements: [], tags: [], groups: [], counts: { elements: 0, tags: 0, groups: 0 } })
      setTermSuggestLoading(false)
      return
    }
    const timer = window.setTimeout(async () => {
      setTermSuggestLoading(true)
      try {
        const items = await selectorSearch(keyword, 8)
        if (!cancelled) setSelectorResults(items)
      } catch {
        if (!cancelled) setSelectorResults({ elements: [], tags: [], groups: [], counts: { elements: 0, tags: 0, groups: 0 } })
      } finally {
        if (!cancelled) setTermSuggestLoading(false)
      }
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [newCanonical, newRuleKind])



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

  function addTarget(target: CreateSelectorTarget) {
    setSelectedTargets((prev) => (prev.some((item) => item.kind === target.kind && item.id === target.id) ? prev : [...prev, target]))
  }

  function removeTarget(target: CreateSelectorTarget) {
    setSelectedTargets((prev) => prev.filter((item) => !(item.kind === target.kind && item.id === target.id)))
  }

  function resetCreateForm() {
    setShowCreate(false)
    setCreateStep(1)
    setNewRuleId('')
    setNewCanonical('')
    setNewContexts('')
    setNewSummary('')
    setNewDimension('')
    setNewReasonCode('')
    setNewLevel('')
    setSelectedTargets([])
    setSelectorResults({ elements: [], tags: [], groups: [], counts: { elements: 0, tags: 0, groups: 0 } })
  }

  async function handleCreate() {
    try {
      setError('')
      setMessage('')
      if (newScope.length === 0) {
        setError('请至少选择一个过滤范围')
        return
      }
      if (!newSummary.trim()) {
        setError('请填写规则名')
        return
      }
      if (newRuleKind === 'TEXT') {
        const useMatrix = ['UNORDERED_DISTANCE', 'ORDERED_DISTANCE'].includes(newTextMatchMode)
        if (selectedTargets.length === 0) {
          setError('请先添加至少一个元素/标签/集合')
          return
        }
        if (useMatrix && !newContexts.trim() && selectedTargets.length < 2) {
          setError('距离匹配至少需要 2 条引用（或补充上下文元素）')
          return
        }

        if (!useMatrix) {
          for (let i = 0; i < selectedTargets.length; i += 1) {
            const target = selectedTargets[i]
            await createRule({
              ruleId: selectedTargets.length === 1 ? (newRuleId.trim() || undefined) : undefined,
              ruleType: 'TERM',
              canonical: target.canonical,
              elementId: target.elementId,
              summary: selectedTargets.length === 1 ? (newSummary.trim() || undefined) : `${newSummary.trim()} · ${target.label}`,
              matchMode: newTextMatchMode,
              dimension1: newDimension || undefined,
              dimension2: newReasonCode || undefined,
              level: newLevel || undefined,
              scope: newScope,
            })
          }
        } else {
          const [first, ...rest] = selectedTargets
          const contextFromSelection = rest.map((item) => ({ canonical: item.canonical }))
          await createRule({
            ruleId: newRuleId.trim() || undefined,
            ruleType: 'MATRIX',
            anchors: [{ canonical: first.canonical }],
            contexts: [...contextFromSelection, ...normalizeLines(newContexts)],
            slop: Number.isFinite(Number(newSlop)) ? Number(newSlop) : null,
            order: newTextMatchMode === 'ORDERED_DISTANCE' ? 'ORDERED' : 'ANY',
            summary: newSummary.trim() || undefined,
            matchMode: newTextMatchMode,
            dimension1: newDimension || undefined,
            dimension2: newReasonCode || undefined,
            level: newLevel || undefined,
            scope: newScope,
          })
        }
      } else {
        if (!newMatchKey.trim()) {
          setError('字段匹配规则请填写匹配值')
          return
        }
        await createRule({
          ruleId: newRuleId.trim() || undefined,
          ruleType: 'LIST',
          listType: newListType,
          matchKey: newMatchKey.trim(),
          summary: newSummary.trim() || undefined,
          matchMode: 'EXACT',
          dimension1: newDimension || undefined,
          dimension2: newReasonCode || undefined,
          level: newLevel || undefined,
          scope: newScope,
        })
      }
      setMessage(selectedTargets.length > 1 ? `已创建 ${selectedTargets.length} 条规则草稿。` : '规则草稿已创建。已切换到“草稿规则”标签，发布前可继续编辑。')
      setActiveTab('draft')
      resetCreateForm()
      await load()
    } catch (err: any) {
      setError(err?.message || '创建失败')
    }
  }

  async function handleAction(action: 'ready' | 'disable' | 'deleteDraft', rule: RuleView) {
    try {
      setError('')
      setMessage('')
      if (action === 'ready') {
        await markRuleReady(rule.ruleId)
        setMessage(`已将 ${rule.ruleId} 设为待发布。`)
      }
      if (action === 'disable') {
        await disableRule(rule.ruleId)
        setMessage(`已停用 ${rule.ruleId}（需发布规则包后才会从线上移除）。`)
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

  async function handlePublishSelectedPending() {
    const ids = selectedPendingRuleIds
    if (ids.length === 0) {
      setError('请先选择待发布规则')
      return
    }
    try {
      setError('')
      for (const id of ids) {
        const row = items.find((item) => item.ruleId === id)
        if (!row) continue
        const status = String(row.ruleStatus || '').toUpperCase()
        if (status === 'DRAFT') {
          await markRuleReady(id)
        }
      }
      navigate('/app/admin/sensitive/publish-center')
    } catch (err: any) {
      setError(err?.message || '准备待发布规则失败')
    }
  }

  function togglePendingSelection(ruleId: string, checked: boolean) {
    setSelectedPendingRuleIds((prev) => (checked ? Array.from(new Set([...prev, ruleId])) : prev.filter((id) => id !== ruleId)))
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">过滤规则管理</div>
          <div className="small">当前生效规则包：{activeExecutionHash ? `版本 ${activeExecutionHash.slice(0, 8)}` : '未发布'} {activeEffectiveAt ? `· 生效于 ${activeEffectiveAt}` : ''}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={load}>刷新</button>
          <button id="publish-ruleset-btn" onClick={() => navigate('/app/admin/sensitive/publish-center')}>
            前往发布中心
          </button>
          <button className="primary" onClick={() => setShowCreate((prev) => !prev)}>{showCreate ? "收起新增规则" : "新增规则"}</button>
        </div>
      </div>

      <RuleStatusLegend />

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className={activeTab === 'all' ? 'primary' : ''} onClick={() => setActiveTab('all')}>全部规则</button>
          <button className={activeTab === 'draft' ? 'primary' : ''} onClick={() => setActiveTab('draft')}>草稿规则{draftCount ? `（${draftCount}）` : ''}</button>
          <button className={activeTab === 'running' ? 'primary' : ''} onClick={() => setActiveTab('running')}>运行中规则</button>
          <button className={activeTab === 'pending' ? 'primary' : ''} onClick={() => setActiveTab('pending')}>待发布规则</button>
          <button className={activeTab === 'disabled' ? 'primary' : ''} onClick={() => setActiveTab('disabled')}>已停用规则</button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="small">使用建议：先在“草稿规则”完成创建/修改，再切到“待发布规则”批量送发布，最后到发布中心生效。</div>
      </div>

      <RulePublishChecklist
        mode="list"
        visible={hasPendingChanges}
        hasPendingChanges={hasPendingChanges}
        readyCount={readyCount}
        disabledOnlineCount={disabledOnlineCount}
        showManagementOnlyHint={showManagementOnlyHint}
      />

      {activeTab === 'pending' && (
        <div className="row" style={{ marginBottom: 8, gap: 8 }}>
          <button
            onClick={() => setSelectedPendingRuleIds(tabbedItems.map((item) => item.ruleId))}
            disabled={tabbedItems.length === 0}
          >
            全选
          </button>
          <button onClick={() => setSelectedPendingRuleIds([])} disabled={selectedPendingRuleIds.length === 0}>清空选择</button>
          <button className="primary" onClick={handlePublishSelectedPending} disabled={selectedPendingRuleIds.length === 0}>发布选中（全量）</button>
          <span className="small muted">已选 {selectedPendingRuleIds.length} 条</span>
        </div>
      )}

      {!hasPendingChanges && <div className="small muted" style={{ marginBottom: 8 }}>暂无待发布变更</div>}

      {message && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{message}</div>}
      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}
      {showCreate && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="sectionTitle">草稿入口：规则创建向导（两步）</div>
          {createStep === 1 && (
            <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
              <select value={newRuleKind} onChange={(e) => setNewRuleKind(e.target.value as 'TEXT' | 'FIELD')}>
                <option value="TEXT">元素匹配规则</option>
                <option value="FIELD">字段匹配规则</option>
              </select>
              <button className="primary" onClick={() => setCreateStep(2)}>下一步</button>
            </div>
          )}
          {createStep === 2 && (
            <div style={{ marginTop: 10 }}>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <input placeholder="规则ID（可选）" value={newRuleId} onChange={(e) => setNewRuleId(e.target.value)} style={{ minWidth: 220 }} />
                <input placeholder="规则名（必填）" value={newSummary} onChange={(e) => setNewSummary(e.target.value)} style={{ minWidth: 280 }} />
              </div>
              <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
                <select value={newDimension} onChange={(e) => { setNewDimension(e.target.value); setNewReasonCode('') }}>
                  <option value="">敏感维度一级（选填）</option>
                  {DIMENSION_OPTIONS.map((dimension) => (
                    <option key={dimension} value={dimension}>{dimension}</option>
                  ))}
                </select>
                <select value={newReasonCode} onChange={(e) => setNewReasonCode(e.target.value)}>
                  <option value="">敏感维度二级（选填）</option>
                  {getReasonOptions(newDimension || DIMENSION_OPTIONS[0]).map((reason) => (
                    <option key={reason} value={reason}>{reason}</option>
                  ))}
                </select>
                <select value={newLevel} onChange={(e) => setNewLevel(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')}>
                  <option value="MEDIUM">敏感等级（选填）MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="LOW">LOW</option>
                </select>
              </div>
              <div className="small muted" style={{ marginTop: 6 }}>命中的敏感维度与等级优先取规则配置，未填时回退到敏感元素。</div>
              {newRuleKind === 'TEXT' && (
                <div style={{ marginTop: 8 }}>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <select value={newTextMatchMode} onChange={(e) => setNewTextMatchMode(e.target.value as any)}>
                      {TEXT_MATCH_MODE_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                    <input placeholder="检索元素/标签/集合" value={newCanonical} onChange={(e) => { setNewCanonical(e.target.value) }} style={{ minWidth: 260 }} />
                  </div>
                  <div className="small muted" style={{ marginTop: 6 }}>仅可选择已存在对象（元素/标签/集合）；保存草稿后需发布规则包方可生效。</div>
                  {termSuggestLoading && <div className="small muted" style={{ marginTop: 6 }}>元素检索中…</div>}
                  {!termSuggestLoading && newCanonical.trim() && (
                    <div style={{ marginTop: 8 }}>
                      <div className="small" style={{ marginBottom: 6 }}>检索结果（只可引用已有对象）</div>
                      <div className="small muted" style={{ marginBottom: 6 }}>元素 {selectorResults.counts.elements} · 标签 {selectorResults.counts.tags} · 集合 {selectorResults.counts.groups}</div>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        {selectorResults.elements.map((item) => (
                          <button
                            key={item.elementId || item.id}
                            type="button"
                            className="ghostButton"
                            onClick={() => {
                              const next: CreateSelectorTarget = {
                                id: String(item.elementId || item.id),
                                kind: 'ELEMENT',
                                label: `[元素] ${String(item.term || item.name || item.id)}`,
                                canonical: String(item.term || item.name || ''),
                                elementId: String(item.elementId || ''),
                              }
                              addTarget(next)
                              setNewCanonical('')
                            }}
                          >
                            + [词] {item.term} · {item.elementId}
                          </button>
                        ))}
                        {selectorResults.tags.map((item) => (
                          <button
                            key={`tag-${item.id}`}
                            type="button"
                            className="ghostButton"
                            onClick={() => {
                              addTarget({ id: String(item.id), kind: 'TAG', label: `[标签] ${String(item.name || item.id)}`, canonical: String(item.name || '') })
                              setNewCanonical('')
                            }}
                          >
                            + [标签] {item.name}
                          </button>
                        ))}
                        {selectorResults.groups.map((item) => (
                          <button
                            key={`group-${item.id}`}
                            type="button"
                            className="ghostButton"
                            onClick={() => {
                              addTarget({ id: String(item.id), kind: 'GROUP', label: `[集合] ${String(item.name || item.id)}`, canonical: String(item.name || '') })
                              setNewCanonical('')
                            }}
                          >
                            + [集合] {item.name}
                          </button>
                        ))}
                      </div>
                      <div style={{ marginTop: 8 }}>
                        <div className="small" style={{ marginBottom: 6 }}>已添加引用（创建前可删除）</div>
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          {selectedTargets.length === 0 && <span className="small muted">暂未添加</span>}
                          {selectedTargets.map((target) => (
                            <span key={`${target.kind}-${target.id}`} className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              {target.label}
                              <button type="button" className="ghostButton" style={{ padding: '0 6px' }} onClick={() => removeTarget(target)}>×</button>
                            </span>
                          ))}
                          {selectedTargets.length > 0 && <button type="button" className="ghostButton" onClick={() => setSelectedTargets([])}>清空</button>}
                        </div>
                      </div>
                    </div>
                  )}
                  {!termSuggestLoading && newCanonical.trim() && selectorResults.counts.elements === 0 && selectorResults.counts.tags === 0 && selectorResults.counts.groups === 0 && (
                    <div className="small muted" style={{ marginTop: 6 }}>
                      未找到词/标签/集合，请先创建后再引用。
                      <div style={{ marginTop: 6 }}>
                        <button onClick={() => navigate(`/app/admin/sensitive/terms?prefill=${encodeURIComponent(newCanonical.trim())}`)} style={{ border: "none", background: "none", padding: 0, color: "#2563eb", textDecoration: "underline", cursor: "pointer" }}>去元素库新增词</button>
                        <span style={{ margin: '0 8px' }}>·</span>
                        <button onClick={() => navigate(`/app/admin/sensitive/taxonomy?tab=tags&prefill=${encodeURIComponent(newCanonical.trim())}`)} style={{ border: "none", background: "none", padding: 0, color: "#2563eb", textDecoration: "underline", cursor: "pointer" }}>去标签页新增标签</button>
                        <span style={{ margin: '0 8px' }}>·</span>
                        <button onClick={() => navigate(`/app/admin/sensitive/taxonomy?tab=groups&prefill=${encodeURIComponent(newCanonical.trim())}`)} style={{ border: "none", background: "none", padding: 0, color: "#2563eb", textDecoration: "underline", cursor: "pointer" }}>去集合页新增集合</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {newRuleKind === 'TEXT' && ['UNORDERED_DISTANCE', 'ORDERED_DISTANCE'].includes(newTextMatchMode) && (
                <div style={{ marginTop: 8 }}>
                  <textarea rows={3} placeholder="上下文元素，每行一个（用于距离匹配）" value={newContexts} onChange={(e) => setNewContexts(e.target.value)} style={{ width: '100%', marginTop: 8 }} />
                  <input placeholder="距离（slop）" value={newSlop} onChange={(e) => setNewSlop(e.target.value)} style={{ marginTop: 8 }} />
                </div>
              )}
              {newRuleKind === 'FIELD' && (
                <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
                  <select value={newListType} onChange={(e) => setNewListType(e.target.value as 'BLOCKLIST' | 'ALLOWLIST')}>
                    {CREATE_LIST_TYPE_OPTIONS.map((value) => <option key={value} value={value}>{enumLabel(LIST_TYPE_LABELS, value)}</option>)}
                  </select>
                  <input placeholder="字段值（完全匹配）" value={newMatchKey} onChange={(e) => setNewMatchKey(e.target.value)} style={{ minWidth: 260 }} />
                </div>
              )}
              <div style={{ marginTop: 8 }}>
                <div className="small muted" style={{ marginBottom: 6 }}>过滤范围（至少一项）</div>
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
                <button onClick={() => setShowTesterOverlay(true)}>快捷测试器</button>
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
              <option key={value || 'ALL'} value={value}>{value ? enumLabel(RULE_TRACK_LABELS, value) : '全部轨道'}</option>
            ))}
          </select>

          <select value={ruleType} onChange={(e) => setRuleType(e.target.value)}>
            {RULE_TYPE_OPTIONS.map((value) => (
              <option key={value || 'ALL'} value={value}>{value ? enumLabel(RULE_TYPE_LABELS, value) : '全部类型'}</option>
            ))}
          </select>

          {showListType && (
            <select value={listType} onChange={(e) => setListType(e.target.value)}>
              {LIST_TYPE_OPTIONS.map((value) => (
                <option key={value || 'ALL'} value={value}>{value ? enumLabel(LIST_TYPE_LABELS, value) : '全部清单类型'}</option>
              ))}
            </select>
          )}

          <input placeholder="搜索规则ID / 规则名称" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />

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
                {activeTab === 'pending' && <th style={{ width: 60 }}>选择</th>}
                <th>规则名</th>
                <th>规则类型</th>
                <th>匹配方式</th>
                <th>命中对象数</th>
                <th>状态</th>
                <th>维护信息</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {tabbedItems.map((item) => {
                const status = String(item.ruleStatus || 'ACTIVE').toUpperCase()
                return (
                  <tr key={item.ruleId}>
                    {activeTab === 'pending' && (
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedPendingRuleIds.includes(item.ruleId)}
                          onChange={(e) => togglePendingSelection(item.ruleId, e.target.checked)}
                        />
                      </td>
                    )}
                    <td>
                      <div style={{ fontWeight: 700 }}>{item.ruleName || item.summary || item.ruleId}</div>
                      <div className="small muted">{item.summary}</div>
                    </td>
                    <td>
                      <div><span className="tag" style={{ marginRight: 6 }}>{enumLabel(RULE_TYPE_LABELS, item.ruleType)}</span></div>
                      <div className="small muted">{enumLabel(RULE_TRACK_LABELS, item.ruleTrack)}</div>
                    </td>
                    <td>{enumLabel(MATCH_MODE_LABELS, item.matchMode)}</td>
                    <td>{item.elementCount == null ? '—' : item.elementCount}</td>
                    <td>
                      <div className="small">
                        <span className="tag" style={{ ...statusTagStyle(status), marginRight: 6 }}>{displayRuleStatus(item)}</span>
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
                      <div className="small muted">创建人：{item.createdByName || (item.createdBy == null ? '—' : `用户#${item.createdBy}`)}</div>
                    </td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <button className="ghostButton" onClick={() => navigate(`/app/admin/sensitive/rules/${encodeURIComponent(item.ruleId)}`)}>
                          查看
                        </button>

                        {canEdit(item) && <button className="ghostButton" onClick={() => handleAction('ready', item)}>去发布</button>}
                        <button
                          className="ghostButton"
                          onClick={async () => {
                            if (!item.isInActiveRuleset) {
                              window.alert('该规则当前不在生效版本中，暂时无法做覆盖分析。\n请先发布该规则（或切换生效版本）后再试。')
                              return
                            }
                            try {
                              const coverage = await getRuleCoverage(item.ruleId, 10)
                              window.alert(`覆盖数量：${coverage.coveredCount}\n样例（最多3条）：${JSON.stringify((coverage.sampleElements || []).slice(0, 3))}`)
                            } catch (err: any) {
                              const rawMessage = String(err?.message || '')
                              const lower = rawMessage.toLowerCase()
                              if ((lower.includes('not found') && lower.includes('active') && (lower.includes('bundle') || lower.includes('ruleset'))) || lower.includes('rule not found in active bundle')) {
                                window.alert('当前生效规则包中未包含该规则，暂时无法做覆盖分析。\n请先将该规则发布（或切换到包含该规则的生效版本）后再试。')
                                return
                              }
                              window.alert(`覆盖分析失败：${rawMessage || '请稍后重试'}`)
                            }
                          }}
                        >
                          覆盖分析
                        </button>
                        {activeTab === 'pending' && (
                          <button
                            className="ghostButton"
                            onClick={async () => {
                              setSelectedPendingRuleIds([item.ruleId])
                              await handlePublishSelectedPending()
                            }}
                          >
                            发布此条（全量）
                          </button>
                        )}

                        {canDisable(item) && <button className="ghostButton" onClick={() => handleAction('disable', item)}>停用</button>}
                        {canDeleteRule(item) && (
                          <button className="ghostButton" onClick={() => handleAction('deleteDraft', item)}>删除</button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {tabbedItems.length === 0 && (
                <tr>
                  <td colSpan={activeTab === 'pending' ? 8 : 7} className="small muted">暂无规则</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {showTesterOverlay && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 999,
            padding: 16,
          }}
        >
          <div className="card" style={{ width: 'min(1200px, 100%)', height: 'min(760px, 100%)', margin: 0, display: 'flex', flexDirection: 'column' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <div className="sectionTitle">过滤规则测试器（浮层快捷入口）</div>
              <button onClick={() => setShowTesterOverlay(false)}>关闭</button>
            </div>
            <iframe title="过滤规则测试器" src="/app/admin/sensitive/tester" style={{ border: 0, width: '100%', flex: 1, borderRadius: 8 }} />
          </div>
        </div>
      )}
    </div>
  )
}

export default RuleListPage
