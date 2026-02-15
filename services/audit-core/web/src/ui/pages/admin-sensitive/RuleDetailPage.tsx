import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getActiveBundle } from '../../../api/bundles'
import {
  disableRule,
  deleteRule,
  getRuleCoverage,
  getRuleDetail,
  markRuleReady,
  type RuleView,
  updateRule,
} from '../../../api/machineReviewRules'
import { getRuleElementReferences, type RuleElementReference } from '../../../api/machineReviewReferences'
import { RULE_SCOPE_FIELD_LABELS, type RuleScopeFieldKey } from '../review-new/modules/ruleScopeFields'

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function parseMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string') return error
  return fallback
}

function formatScopeLabels(scope?: RuleScopeFieldKey[]) {
  if (!Array.isArray(scope) || scope.length === 0) return '—'
  return scope.map((key) => RULE_SCOPE_FIELD_LABELS[key] || key).join('、')
}

function getRuleStatusLabel(item: RuleView | null, activeBundleVersion: string) {
  const status = String(item?.ruleStatus || 'ACTIVE').toUpperCase()
  if (status === 'DRAFT') return '草稿'
  if (item?.isInActiveRuleset) return `已在生效规则包（${activeBundleVersion}）`
  if (status === 'READY') return '待发布'
  if (status === 'DISABLED') return '已停用（待发布）'
  return '未生效'
}

function getMatchModeLabel(mode: string) {
  const upper = String(mode || '').toUpperCase()
  if (upper === 'WORD') return '词匹配'
  if (upper === 'PHRASE') return '短语匹配'
  if (upper === 'ORDERED_DISTANCE') return '有序邻近'
  if (upper === 'UNORDERED_DISTANCE') return '无序邻近'
  return upper || '—'
}

function getOrderLabel(order: string) {
  return String(order || '').toUpperCase() === 'ORDERED' ? '有序' : '无序'
}

function getElementKindLabel(kind: string) {
  const upper = String(kind || '').toUpperCase()
  if (upper === 'TERM') return '术语'
  if (upper === 'ENTITY') return '实体'
  if (upper === 'THEME') return '主题'
  if (upper === 'COOCCURRENCE') return '共现'
  return upper || '—'
}

function getRoleLabel(role?: string | null) {
  const upper = String(role || '').toUpperCase()
  if (upper === 'ANCHOR') return '锚点'
  if (upper === 'CONTEXT') return '上下文'
  if (upper === 'PRIMARY') return '主元素'
  return upper || '—'
}

function extractSelector(ruleEvidence?: Record<string, unknown> | null) {
  const evidence = asRecord(ruleEvidence)
  const selector = asRecord(evidence?.selector)
  const type = String(selector?.type || selector?.selectorType || 'TERM_QUERY')
  const ids = asArray(selector?.ids || selector?.elementIds || selector?.tagIds || selector?.groupIds).map((id) => String(id))
  const query = asRecord(selector?.query) || {}
  return { type, ids, query }
}

function extractDraftSelector(args: { ruleType?: string; termCanonical: string; anchorsText: string; contextsText: string }) {
  const ids: string[] = []
  const query: Record<string, unknown> = {}
  if (args.ruleType === 'TERM') {
    if (args.termCanonical.trim()) query.canonical = args.termCanonical.trim()
    return { type: 'TERM_QUERY', ids, query }
  }
  if (args.ruleType === 'MATRIX') {
    const anchors = args.anchorsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    const contexts = args.contextsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    query.anchors = anchors
    query.contexts = contexts
    return { type: 'MATRIX_QUERY', ids, query }
  }
  return { type: 'TERM_QUERY', ids, query }
}

function extractMatrix(ruleEvidence?: Record<string, unknown> | null) {
  const evidence = asRecord(ruleEvidence)
  const leftSelector = asRecord(evidence?.leftSelector)
  const rightSelector = asRecord(evidence?.rightSelector)
  const conditions = asRecord(evidence?.conditions)
  return {
    leftSelector,
    rightSelector,
    ordered: String(conditions?.order || conditions?.ordered || evidence?.order || '').toUpperCase() === 'ORDERED',
    slop: Number(conditions?.slop ?? evidence?.slop ?? 30),
  }
}

function extractAction(ruleEvidence?: Record<string, unknown> | null, item?: RuleView | null) {
  const evidence = asRecord(ruleEvidence)
  return {
    actionType: String(evidence?.actionType || evidence?.action || item?.matchMode || 'BLOCK'),
    level: String(evidence?.level || evidence?.severity || '—'),
    dimension: String(evidence?.dimension1 || evidence?.dimension || '—'),
  }
}

function canEdit(item: RuleView | null) {
  if (!item) return false
  const status = String(item.ruleStatus || 'ACTIVE').toUpperCase()
  return ['DRAFT', 'READY'].includes(status) && ['TERM', 'MATRIX'].includes(item.ruleType)
}

function canDeleteRuleItem(item: RuleView | null) {
  if (!item) return false
  const status = String(item.ruleStatus || 'ACTIVE').toUpperCase()
  return ['DRAFT', 'READY'].includes(status) && !item.isInActiveRuleset && !item.lastPublishedAt
}

function canDisableRule(item: RuleView | null) {
  if (!item) return false
  const status = String(item.ruleStatus || 'ACTIVE').toUpperCase()
  return ['TERM', 'MATRIX'].includes(item.ruleType) && status !== 'DISABLED'
}

export function RuleDetailPage() {
  const navigate = useNavigate()
  const { ruleId } = useParams()
  const decodedRuleId = decodeURIComponent(ruleId || '')

  const [item, setItem] = useState<RuleView | null>(null)
  const [references, setReferences] = useState<RuleElementReference[]>([])
  const [activeBundleVersion, setActiveBundleVersion] = useState<string>('—')
  const [coverage, setCoverage] = useState<{ coveredCount: number; sampleElements: Array<{ elementId: string; type: string }> } | null>(null)

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [selectorErrorRefs, setSelectorErrorRefs] = useState<string[]>([])
  const [showAllPreviewIds, setShowAllPreviewIds] = useState(false)

  const [summary, setSummary] = useState('')
  const [termCanonical, setTermCanonical] = useState('')
  const [termLanguage, setTermLanguage] = useState('ZH')
  const [anchorsText, setAnchorsText] = useState('')
  const [contextsText, setContextsText] = useState('')
  const [matchMode, setMatchMode] = useState<'WORD' | 'PHRASE' | 'ORDERED_DISTANCE' | 'UNORDERED_DISTANCE'>('WORD')
  const [distance, setDistance] = useState('30')
  const [order, setOrder] = useState<'ORDERED' | 'UNORDERED'>('UNORDERED')

  async function loadDetail() {
    if (!decodedRuleId) return
    setLoading(true)
    setError('')
    try {
      const [detail, refs, activeBundle] = await Promise.all([
        getRuleDetail(decodedRuleId),
        getRuleElementReferences(decodedRuleId, 1, 50),
        getActiveBundle().catch(() => null),
      ])
      setItem(detail)
      setReferences(refs.items || [])
      setSummary(detail.summary || '')
      setActiveBundleVersion(activeBundle?.version ? `v${activeBundle.version}` : '未发布')

      const evidence = asRecord(detail.ruleEvidence)
      const selectorElements = asArray(asRecord(evidence?.elements)?.elements || evidence?.elements)
      if (detail.ruleType === 'TERM') {
        const firstElement = asRecord(selectorElements[0])
        setTermCanonical(String(firstElement?.canonical || ''))
        setTermLanguage(String(firstElement?.language || 'ZH'))
      }
      if (detail.ruleType === 'MATRIX') {
        const elements = asRecord(evidence?.elements)
        const anchors = asArray(elements?.anchors).map((row) => String(asRecord(row)?.canonical || asRecord(row)?.elementId || '')).filter(Boolean)
        const contexts = asArray(elements?.contexts).map((row) => String(asRecord(row)?.canonical || asRecord(row)?.elementId || '')).filter(Boolean)
        const conditions = asRecord(evidence?.conditions)
        const mode = String(evidence?.matchMode || detail.matchMode || 'UNORDERED_DISTANCE').toUpperCase()
        setAnchorsText(anchors.join('\n'))
        setContextsText(contexts.join('\n'))
        setDistance(String(conditions?.slop ?? evidence?.slop ?? 30))
        setMatchMode(mode.includes('ORDERED') ? 'ORDERED_DISTANCE' : mode.includes('PHRASE') ? 'PHRASE' : mode.includes('WORD') ? 'WORD' : 'UNORDERED_DISTANCE')
        setOrder(String(conditions?.order || evidence?.order || '').toUpperCase() === 'ORDERED' ? 'ORDERED' : 'UNORDERED')
      } else {
        const mode = String(detail.matchMode || evidence?.matchMode || 'WORD').toUpperCase()
        setMatchMode(mode.includes('ORDERED') ? 'ORDERED_DISTANCE' : mode.includes('PHRASE') ? 'PHRASE' : mode.includes('UNORDERED') ? 'UNORDERED_DISTANCE' : 'WORD')
      }
    } catch (err) {
      setError(parseMessage(err, '加载失败'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDetail()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decodedRuleId])

  const draftSelectorInfo = useMemo(
    () => extractDraftSelector({
      ruleType: item?.ruleType,
      termCanonical,
      anchorsText,
      contextsText,
    }),
    [item?.ruleType, termCanonical, anchorsText, contextsText],
  )
  const previewSelectorInfo = useMemo(() => extractSelector(item?.ruleEvidence), [item?.ruleEvidence])
  const matrixInfo = useMemo(() => extractMatrix(item?.ruleEvidence), [item?.ruleEvidence])
  const actionInfo = useMemo(() => extractAction(item?.ruleEvidence, item), [item?.ruleEvidence, item])

  const statusText = useMemo(() => getRuleStatusLabel(item, activeBundleVersion), [item, activeBundleVersion])

  function normalizeLines(text: string) {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((canonical) => ({ canonical }))
  }

  function parseSelectorRefErrors(raw: string) {
    if (!raw.includes('INVALID_SELECTOR_REF')) return []
    return Array.from(new Set((raw.match(/[A-Za-z0-9_:-]{4,}/g) || []).filter((token) => token.includes(':') || token.startsWith('tag_') || token.startsWith('group_'))))
  }

  async function handleSaveDraft() {
    if (!item || !canEdit(item)) return
    setSaving(true)
    setError('')
    setMessage('')
    setSelectorErrorRefs([])
    try {
      if (item.ruleType === 'TERM') {
        await updateRule(item.ruleId, {
          canonical: termCanonical.trim(),
          language: termLanguage,
          summary: summary.trim() || null,
          matchMode,
          slop: matchMode.includes('DISTANCE') ? Number(distance) : null,
          order: matchMode === 'ORDERED_DISTANCE' ? 'ORDERED' : matchMode === 'UNORDERED_DISTANCE' ? 'UNORDERED' : null,
        })
      }
      if (item.ruleType === 'MATRIX') {
        await updateRule(item.ruleId, {
          anchors: normalizeLines(anchorsText),
          contexts: normalizeLines(contextsText),
          slop: Number.isFinite(Number(distance)) ? Number(distance) : null,
          summary: summary.trim() || null,
          matchMode,
          order,
        })
      }
      setMessage('草稿已保存。')
      await loadDetail()
    } catch (err) {
      const raw = parseMessage(err, '保存失败')
      const refs = parseSelectorRefErrors(raw)
      setSelectorErrorRefs(refs)
      setError(raw)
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
      setMessage('已设为 READY，请前往发布中心。')
      await loadDetail()
    } catch (err) {
      setError(parseMessage(err, '操作失败'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!item || !canDeleteRuleItem(item)) return
    setSaving(true)
    setError('')
    try {
      await deleteRule(item.ruleId)
      navigate('/app/admin/sensitive/rules')
    } catch (err) {
      setError(parseMessage(err, '删除失败'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDisable() {
    if (!item || !canDisableRule(item)) return
    setSaving(true)
    setError('')
    try {
      await disableRule(item.ruleId)
      setMessage('已停用该规则，请前往发布中心完成发布。')
      await loadDetail()
    } catch (err) {
      setError(parseMessage(err, '停用失败'))
    } finally {
      setSaving(false)
    }
  }

  async function runCoverage() {
    if (!item) return
    try {
      const resp = await getRuleCoverage(item.ruleId, 8)
      setCoverage({
        coveredCount: resp.coveredCount,
        sampleElements: (resp.sampleElements || []).map((sample) => ({ elementId: sample.elementId, type: sample.type })),
      })
    } catch (err) {
      setError(parseMessage(err, '覆盖分析失败'))
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">{item?.ruleName || item?.summary || decodedRuleId || '规则详情'}</div>
          <div className="small">状态：{statusText}</div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button onClick={runCoverage}>覆盖分析</button>
          <Link to="/app/admin/sensitive/publish-center"><button>去发布中心</button></Link>
          {canEdit(item) && <button className="primary" onClick={handleSaveDraft} disabled={saving}>保存草稿</button>}
          {canDisableRule(item) && <button onClick={handleDisable} disabled={saving}>停用规则</button>}
          {canDeleteRuleItem(item) && <button onClick={handleDelete} disabled={saving}>删除草稿</button>}
          <Link to="/app/admin/sensitive/rules"><button>返回列表</button></Link>
        </div>
      </div>

      {loading && <div className="small muted" style={{ marginBottom: 8 }}>加载中…</div>}
      {error && <div className="small" style={{ marginBottom: 8, color: '#a40000' }}>{error}</div>}
      {message && <div className="small" style={{ marginBottom: 8, color: '#1e6630' }}>{message}</div>}

      {item && (
        <>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="grid2" style={{ gap: 12 }}>
              <div>
                <div className="sectionTitle">规则编辑区</div>
                <details open style={{ marginTop: 8 }}>
                  <summary className="small" style={{ cursor: 'pointer', fontWeight: 700 }}>A）选择条件</summary>
                  <div className="small" style={{ marginTop: 6 }}>选择器类型：{draftSelectorInfo.type}</div>
                  <div className="small">选择器引用数量：{draftSelectorInfo.ids.length}</div>
                  {selectorErrorRefs.length > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <div className="small" style={{ color: '#a40000' }}>存在无效选择器引用（点击展开详情）</div>
                      <details style={{ marginTop: 4 }}>
                        <summary className="small" style={{ cursor: 'pointer' }}>查看缺失引用</summary>
                        <div className="small" style={{ color: '#a40000' }}>{selectorErrorRefs.join('、')}</div>
                      </details>
                      <div className="row" style={{ gap: 8 }}>
                        <a href="/app/admin/sensitive/terms">去元素库</a>
                        <a href="/app/admin/sensitive/taxonomy">去 Taxonomy</a>
                      </div>
                    </div>
                  )}
                </details>

                <details open style={{ marginTop: 10 }}>
                  <summary className="small" style={{ cursor: 'pointer', fontWeight: 700 }}>B）匹配规则</summary>
                  <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                    <select value={matchMode} onChange={(e) => setMatchMode(e.target.value as typeof matchMode)} disabled={!canEdit(item)}>
                      <option value="WORD">词匹配</option>
                      <option value="PHRASE">短语匹配</option>
                      <option value="ORDERED_DISTANCE">有序邻近</option>
                      <option value="UNORDERED_DISTANCE">无序邻近</option>
                    </select>
                    <input value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="邻近距离（slop）" disabled={!canEdit(item)} />
                    <select value={order} onChange={(e) => setOrder(e.target.value as typeof order)} disabled={!canEdit(item)}>
                      <option value="UNORDERED">无序</option>
                      <option value="ORDERED">有序</option>
                    </select>
                  </div>
                  {item.ruleType === 'MATRIX' && (
                    <div className="small" style={{ marginTop: 6 }}>
                      左侧选择器：{matrixInfo.leftSelector ? '已配置' : '未配置'} / 右侧选择器：{matrixInfo.rightSelector ? '已配置' : '未配置'}
                    </div>
                  )}
                </details>

                <details open style={{ marginTop: 10 }}>
                  <summary className="small" style={{ cursor: 'pointer', fontWeight: 700 }}>C）处理动作</summary>
                  <div className="small" style={{ marginTop: 6 }}>动作类型：{actionInfo.actionType}</div>
                  <div className="small">生效范围：{formatScopeLabels(item.scope)}</div>
                </details>

                <div style={{ marginTop: 10 }}>
                  <input value={summary} onChange={(e) => setSummary(e.target.value)} disabled={!canEdit(item)} placeholder="规则名 / 摘要" style={{ width: '100%' }} />
                  {item.ruleType === 'TERM' && (
                    <div className="row" style={{ gap: 8, marginTop: 8 }}>
                      <input value={termCanonical} onChange={(e) => setTermCanonical(e.target.value)} disabled={!canEdit(item)} placeholder="术语（标准写法）" />
                      <select value={termLanguage} onChange={(e) => setTermLanguage(e.target.value)} disabled={!canEdit(item)}>
                        <option value="ZH">中文</option>
                        <option value="EN">英文</option>
                      </select>
                    </div>
                  )}
                  {item.ruleType === 'MATRIX' && (
                    <div style={{ marginTop: 8 }}>
                      <textarea rows={3} value={anchorsText} onChange={(e) => setAnchorsText(e.target.value)} disabled={!canEdit(item)} placeholder="锚点术语（每行一个）" style={{ width: '100%' }} />
                      <textarea rows={3} value={contextsText} onChange={(e) => setContextsText(e.target.value)} disabled={!canEdit(item)} placeholder="上下文术语（每行一个）" style={{ width: '100%', marginTop: 8 }} />
                    </div>
                  )}
                </div>

                <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                  {canEdit(item) && <button onClick={handleReady} disabled={saving}>加入待发布</button>}
                </div>
              </div>

              <div>
                <div className="sectionTitle">即时预览 / 解释</div>
                <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, marginTop: 8 }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>选择器预览</div>
                  <div className="small">选择器类型：{previewSelectorInfo.type}</div>
                  <div className="small">引用元素数量：{previewSelectorInfo.ids.length}</div>
                  <div className="small">匹配模式：{getMatchModeLabel(matchMode)}（{matchMode.includes('DISTANCE') ? `${getOrderLabel(order)} · 距离 ${distance || '—'}` : '无需距离参数'}）</div>
                  <div className="small muted">线上解释（保存后更新）</div>
                  <details style={{ marginTop: 6 }}>
                    <summary className="small">查看引用元素 ID（默认前 10）</summary>
                    <div className="small" style={{ marginTop: 4 }}>
                      {(showAllPreviewIds ? previewSelectorInfo.ids : previewSelectorInfo.ids.slice(0, 10)).join('、') || '—'}
                    </div>
                    {previewSelectorInfo.ids.length > 10 && (
                      <button className="ghostButton" style={{ marginTop: 6 }} onClick={() => setShowAllPreviewIds((v) => !v)}>
                        {showAllPreviewIds ? '收起' : '展开全部'}
                      </button>
                    )}
                  </details>
                </div>
                <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, marginTop: 10 }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>生效提示</div>
                  <div className="small">当前生效规则包：{activeBundleVersion}</div>
                  <div className="small">线上生效：{item.isInActiveRuleset ? '是' : '否（发布后生效）'}</div>
                  <div className="small">说明：规则修改仅保存草稿，需在发布中心统一发布。</div>
                </div>
              </div>
            </div>
          </div>

          <details className="card" style={{ marginBottom: 12 }}>
            <summary className="sectionTitle" style={{ cursor: 'pointer' }}>引用元素 · {references.length}</summary>
            {references.length === 0 ? (
              <div className="small muted" style={{ marginTop: 8 }}>暂无引用元素</div>
            ) : (
              <table className="table" style={{ marginTop: 10 }}>
                <thead>
                  <tr>
                    <th>元素名</th>
                    <th>类型</th>
                    <th>角色</th>
                    <th>跳转</th>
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
                          : '/app/admin/sensitive/cooccurrence'
                    return (
                      <tr key={`${ref.elementId}-${ref.role}`}>
                        <td>{ref.canonical || ref.elementId}</td>
                        <td>{getElementKindLabel(kind)}</td>
                        <td>{getRoleLabel(ref.role)}</td>
                        <td><a href={target}>查看</a></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </details>

          <details className="card">
            <summary className="sectionTitle" style={{ cursor: 'pointer' }}>影响范围摘要</summary>
            <div className="small" style={{ marginTop: 8 }}>覆盖元素数：{coverage?.coveredCount ?? '未计算'}</div>
            <div className="small">样例元素：{coverage?.sampleElements?.slice(0, 3).map((it) => `${it.elementId}（${getElementKindLabel(it.type)}）`).join('、') || '—'}</div>
            <details style={{ marginTop: 8 }}>
              <summary className="small">查看覆盖详情（JSON）</summary>
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{JSON.stringify(coverage || {}, null, 2)}</pre>
            </details>
          </details>

          {(actionInfo.level !== '—' || actionInfo.dimension !== '—') && (
            <details style={{ marginTop: 12 }}>
              <summary className="sectionTitle" style={{ cursor: 'pointer' }}>审计信息</summary>
              {actionInfo.level !== '—' && <div className="small" style={{ marginTop: 8 }}>风险等级：{actionInfo.level}</div>}
              {actionInfo.dimension !== '—' && <div className="small">风险维度：{actionInfo.dimension}</div>}
            </details>
          )}
        </>
      )}
    </div>
  )
}

export default RuleDetailPage
