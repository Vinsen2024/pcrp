import React, { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { RuleStatusLegend } from './RuleStatusLegend'
import { RulePublishChecklist } from './RulePublishChecklist'
import { RULE_SCOPE_FIELD_LABELS, type RuleScopeFieldKey } from '../review-new/modules/ruleScopeFields'
import {
  createRule,
  deleteRule,
  disableRule,
  getRuleDetail,
  markRuleReady,
  type RuleView,
  updateRule,
} from '../../../api/machineReviewRules'
import { getRuleElementReferences, type RuleElementReference } from '../../../api/machineReviewReferences'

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

function dispatchToast(message: string, variant: 'success' | 'error' | 'info' = 'info') {
  window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant } }))
}

function statusTagStyle(status: string) {
  if (status === 'ACTIVE') return { background: '#dcfce7', color: '#166534' }
  if (status === 'READY') return { background: '#fef3c7', color: '#92400e' }
  if (status === 'DISABLED') return { background: '#fee2e2', color: '#991b1b' }
  return { background: '#e5e7eb', color: '#374151' }
}

function canEdit(item: RuleView | null) {
  if (!item) return false
  const status = String(item.ruleStatus || 'ACTIVE').toUpperCase()
  return ['DRAFT', 'READY'].includes(status) && ['TERM', 'MATRIX'].includes(item.ruleType)
}

function canDisable(item: RuleView | null) {
  if (!item) return false
  const status = String(item.ruleStatus || 'ACTIVE').toUpperCase()
  return ['TERM', 'MATRIX'].includes(item.ruleType) && status !== 'DISABLED'
}

function copyDraftId(ruleId: string) {
  return `${ruleId}:draft-copy:${Date.now()}`
}

function displayStatus(status: string) {
  if (status === 'READY') return '待发布'
  if (status === 'DISABLED') return '已暂停'
  return '已发布'
}

function canDeleteRule(item: RuleView | null) {
  if (!item) return false
  const status = String(item.ruleStatus || 'ACTIVE').toUpperCase()
  return ['DRAFT', 'READY'].includes(status) && !item.isInActiveRuleset && !item.lastPublishedAt
}

function displayScope(scope?: RuleScopeFieldKey[]) {
  if (!Array.isArray(scope) || scope.length === 0) return '—'
  return scope.map((key) => RULE_SCOPE_FIELD_LABELS[key] || key).join('、')
}

export function RuleDetailPage() {
  const { ruleId } = useParams()
  const decodedRuleId = decodeURIComponent(ruleId || '')
  const [item, setItem] = useState<RuleView | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [references, setReferences] = useState<RuleElementReference[]>([])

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
      const refs = await getRuleElementReferences(decodedRuleId, 1, 50)
      setReferences(refs.items)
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

  function normalizeLines(text: string) {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((canonical) => ({ canonical }))
  }

  async function handleSaveDraft() {
    if (!item || !canEdit(item)) return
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
      dispatchToast(err?.message || '保存失败', 'error')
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
      setMessage('已设为 READY，等待发布规则集后生效。')
      await loadDetail()
    } catch (err: any) {
      setError(err?.message || '操作失败')
      dispatchToast(err?.message || '操作失败', 'error')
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
      setMessage('已停用规则（DISABLED），当前线上是否生效请以“线上生效”字段为准。')
      await loadDetail()
    } catch (err: any) {
      setError(err?.message || '停用失败')
      dispatchToast('停用失败，请确认规则存在于当前执行版本或先创建草稿。', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleCopyDraft() {
    if (!item || !['TERM', 'MATRIX'].includes(item.ruleType)) return
    setSaving(true)
    setError('')
    try {
      if (item.ruleType === 'TERM') {
        await createRule({
          ruleId: copyDraftId(item.ruleId),
          ruleType: 'TERM',
          canonical: termCanonical || item.summary,
          language: termLanguage || 'ZH',
          summary: `${item.summary}（草稿副本）`,
        })
      }
      if (item.ruleType === 'MATRIX') {
        await createRule({
          ruleId: copyDraftId(item.ruleId),
          ruleType: 'MATRIX',
          anchors: normalizeLines(anchorsText),
          contexts: normalizeLines(contextsText),
          slop: Number.isFinite(Number(slop)) ? Number(slop) : null,
          summary: `${item.summary}（草稿副本）`,
        })
      }
      setMessage('已复制为新草稿，请在列表中继续编辑。')
      dispatchToast('已复制为草稿', 'success')
    } catch (err: any) {
      setError(err?.message || '复制失败')
      dispatchToast(err?.message || '复制失败', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleRestoreDraft() {
    if (!item) return
    setSaving(true)
    setError('')
    try {
      await updateRule(item.ruleId, { status: 'DRAFT' })
      setMessage('已恢复为 DRAFT。')
      await loadDetail()
    } catch {
      setMessage('当前后端不支持直接恢复同 ID 草稿，请使用“复制为草稿”撤销停用意图。')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!item || !canDeleteRule(item)) return
    setSaving(true)
    setError('')
    try {
      await deleteRule(item.ruleId)
      setMessage(`已删除规则 ${item.ruleId}。`)
      dispatchToast('规则已删除', 'success')
    } catch (err: any) {
      setError(err?.message || '删除失败')
      dispatchToast(err?.message || '删除失败', 'error')
    } finally {
      setSaving(false)
    }
  }

  const status = String(item?.ruleStatus || 'ACTIVE').toUpperCase()

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">过滤规则详情</div>
          <div className="small">发布中的规则，修改/暂停/删除需发布新版本后才会影响机审。</div>
        </div>
        <Link to="/app/admin/sensitive/rules">
          <button>返回列表</button>
        </Link>
      </div>

      <RuleStatusLegend />

      <RulePublishChecklist
        mode="detail"
        visible={Boolean(item && (['DRAFT', 'READY', 'DISABLED'].includes(String(item.ruleStatus || '').toUpperCase()) || item.hasUnpublishedChanges))}
        hasPendingChanges={Boolean(item?.hasUnpublishedChanges) || ['READY', 'DISABLED'].includes(String(item?.ruleStatus || '').toUpperCase())}
        status={item?.ruleStatus}
        isInActiveRuleset={Boolean(item?.isInActiveRuleset)}
        hasUnpublishedChanges={Boolean(item?.hasUnpublishedChanges)}
        showManagementOnlyHint={message.includes('MANAGEMENT_ONLY')}
      />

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
            <div className="small" style={{ marginTop: 8 }}>规则名：{item.ruleName || item.summary || item.ruleId}</div>
            <div className="small">规则类型：{item.ruleType}</div>
            <div className="small">匹配方式：{item.matchMode || '—'}</div>
            <div className="small">过滤范围：{displayScope(item.scope)}</div>
            <div className="small">状态：<span className="tag" style={statusTagStyle(status)}>{displayStatus(status)}</span></div>
            <div className="small muted">ruleId: {item.ruleId}</div>
            <div className="small muted">ruleTrack: {item.ruleTrack}</div>
            <div className="small">线上生效: {item.isInActiveRuleset ? '是' : '否'}</div>
            <div className="small">未发布变更: {item.hasUnpublishedChanges ? '是' : '否'}</div>
            {status === 'DISABLED' && item.isInActiveRuleset && (
              <div className="small" style={{ color: '#b91c1c', marginTop: 6 }}>已停用（待发布），当前线上仍生效，发布规则集后才会移除</div>
            )}
            {status === 'READY' && (
              <div className="small" style={{ color: '#92400e', marginTop: 6 }}>已加入待发布变更，发布后生效</div>
            )}
            <div className="small">lastPublishedAt: {item.lastPublishedAt || '—'}</div>
            <div className="small">effectiveAt: {item.effectiveAt || '—'}</div>
            <div className="small">rulesetHash: {item.rulesetHash || '—'}</div>
            {item.ruleType === 'LIST' && (
              <div style={{ marginTop: 10 }}>
                <Link to="/app/admin/sensitive/lists/groups">进入清单管理（只读入口）</Link>
              </div>
            )}
          </div>

          <div className="card" id="references">
            <div className="sectionTitle">引用的元素（只读）</div>
            {item.ruleType === 'LIST' && <div className="small" style={{ marginTop: 8 }}>LIST 不走元素引用，请使用上方“清单管理入口”。</div>}
            {item.ruleType !== 'LIST' && references.length === 0 && <div className="small" style={{ marginTop: 8 }}>该规则当前未引用元素。</div>}
            {item.ruleType !== 'LIST' && references.length > 0 && (
              <table style={{ marginTop: 10 }}>
                <thead>
                  <tr>
                    <th>element</th>
                    <th style={{ width: 150 }}>kind/role</th>
                    <th style={{ width: 220 }}>属性</th>
                    <th style={{ width: 180 }}>跳转</th>
                  </tr>
                </thead>
                <tbody>
                  {references.map((ref) => {
                    const kind = String(ref.elementKind || '').toUpperCase()
                    const target = kind === 'TERM'
                      ? '/app/admin/sensitive/terms?tab=terms'
                      : kind === 'ENTITY'
                        ? '/app/admin/sensitive/entities'
                        : kind === 'THEME'
                          ? '/app/admin/sensitive/themes'
                          : '/app/admin/sensitive/terms?tab=cooccurrence'
                    return (
                      <tr key={`${ref.elementId}-${ref.role}`}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{ref.canonical || ref.elementId}</div>
                          <div className="small muted">{ref.elementId}</div>
                        </td>
                        <td>
                          <span className="badge">{kind || 'UNKNOWN'}</span>
                          <span className="badge" style={{ marginLeft: 6 }}>{ref.role}</span>
                        </td>
                        <td>
                          <div className="small">language: {ref.language || '—'}</div>
                          <div className="small">aliases: {ref.aliasesCount == null ? '—' : String(ref.aliasesCount)}</div>
                        </td>
                        <td><Link to={target}>查看元素库</Link></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>

          {(item.ruleType === 'TERM' || item.ruleType === 'MATRIX') && (
            <div className="card" id="rule-operation-area">
              <div className="sectionTitle">规则定义（结构化编辑）</div>
              <div className="small muted" style={{ marginTop: 6 }}>编辑仅保存为草稿，不影响线上；需点击“去发布”并统一发布规则集后生效。</div>
              <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                <input placeholder="summary" value={summary} onChange={(e) => setSummary(e.target.value)} style={{ minWidth: 320 }} disabled={!canEdit(item)} />
              </div>

              {item.ruleType === 'TERM' && (
                <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
                  <input placeholder="canonical" value={termCanonical} onChange={(e) => setTermCanonical(e.target.value)} style={{ minWidth: 260 }} disabled={!canEdit(item)} />
                  <select value={termLanguage} onChange={(e) => setTermLanguage(e.target.value)} disabled={!canEdit(item)}>
                    <option value="ZH">ZH</option>
                    <option value="EN">EN</option>
                  </select>
                </div>
              )}

              {item.ruleType === 'MATRIX' && (
                <div style={{ marginTop: 8 }}>
                  <textarea rows={3} placeholder="anchors，每行一个" value={anchorsText} onChange={(e) => setAnchorsText(e.target.value)} style={{ width: '100%' }} disabled={!canEdit(item)} />
                  <textarea rows={3} placeholder="contexts，每行一个" value={contextsText} onChange={(e) => setContextsText(e.target.value)} style={{ width: '100%', marginTop: 8 }} disabled={!canEdit(item)} />
                  <input placeholder="slop" value={slop} onChange={(e) => setSlop(e.target.value)} style={{ marginTop: 8 }} disabled={!canEdit(item)} />
                </div>
              )}

              <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                {canEdit(item) && (
                  <>
                    <button onClick={handleSaveDraft} disabled={saving}>保存草稿</button>
                    <button onClick={handleReady} disabled={saving}>去发布</button>
                  </>
                )}
                {status === 'ACTIVE' && (
                  <>
                    <button onClick={handleCopyDraft} disabled={saving}>复制为草稿</button>
                    <button onClick={handleDisable} disabled={saving || !canDisable(item)}>停用</button>
                  </>
                )}
                {status === 'DISABLED' && (
                  <>
                    <button onClick={handleRestoreDraft} disabled={saving}>恢复为 DRAFT</button>
                    <button onClick={handleCopyDraft} disabled={saving}>复制为草稿</button>
                  </>
                )}
                {canDeleteRule(item) && (
                  <button onClick={handleDelete} disabled={saving}>删除</button>
                )}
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
