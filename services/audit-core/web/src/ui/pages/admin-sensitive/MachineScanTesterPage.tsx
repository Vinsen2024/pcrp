import React, { useEffect, useMemo, useRef, useState } from 'react'
import { apiGet, apiPost } from '../../../api/client'
import { getRules, type RuleView } from '../../../api/machineReviewRules'
import type {
  MachineReviewDecision,
  MachineReviewScanHit,
  MachineReviewScanResponse,
  RuleMetaItem,
  RuleMetaResponse,
  SensitiveLibraryReleaseItem,
} from '../../../types/dto'
import { buildSegmentKey, normalizeIsbn, normalizeTextForKey } from '../../../utils/normalizeScanInput'
import { splitMultiValue } from '../../../utils/splitMultiValue'

type Segment = {
  field: string
  source: 'TEXT'
  text: string
}

type DetectorToggle = {
  list: boolean
  entity: boolean
  theme: boolean
  text: boolean
}

const MAX_TEXT_LENGTH = 2000

function buildSegments({
  isbn,
  contributors,
  publisher,
  themes,
  content,
  toggles,
}: {
  isbn: string
  contributors: string
  publisher: string
  themes: string
  content: string
  toggles: DetectorToggle
}): Segment[] {
  const segments: Segment[] = []
  const dedupe = new Set<string>()

  const pushSegment = (field: string, text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const key = buildSegmentKey(field, trimmed)
    if (dedupe.has(key)) return
    dedupe.add(key)
    const normalizedText = field === 'isbn' ? normalizeIsbn(trimmed) : normalizeTextForKey(trimmed)
    if (!normalizedText) return
    const payloadText = field === 'isbn' ? normalizedText : trimmed
    segments.push({ field, source: 'TEXT', text: payloadText })
  }

  if (toggles.list && isbn.trim()) {
    pushSegment('isbn', isbn)
  }

  if (toggles.entity) {
    splitMultiValue(contributors).forEach((name) => pushSegment('author', name))
    if (publisher.trim()) pushSegment('publisher', publisher)
  }

  if (toggles.theme) {
    splitMultiValue(themes).forEach((theme) => pushSegment('theme', theme))
  }

  if (toggles.text && content.trim()) {
    pushSegment('content', content)
  }

  return segments
}

function buildMetaQuery(ruleIds: string[], configVersions: string[]) {
  const params = new URLSearchParams()
  ruleIds.forEach((ruleId) => params.append('ruleIds', ruleId))
  configVersions.forEach((version) => params.append('configVersions', version))
  const query = params.toString()
  return query ? `/api/sensitive/rules/meta?${query}` : '/api/sensitive/rules/meta'
}

function isListSignal(hit: MachineReviewScanHit) {
  return hit.type === 'LIST_SIGNAL'
}

function isEntityHit(hit: MachineReviewScanHit) {
  return hit.type === 'ENTITY'
}

function isThemeHit(hit: MachineReviewScanHit) {
  return hit.type === 'THEME'
}

function isTextHit(hit: MachineReviewScanHit) {
  return !isListSignal(hit) && !isEntityHit(hit) && !isThemeHit(hit)
}

function extractRuleKeysForMeta(hits: MachineReviewScanHit[]) {
  const ruleIds = new Set<string>()
  let skipped = 0
  hits.forEach((hit) => {
    const explain = hit.explain
    const directRuleId = explain?.ruleId || explain?.id || (hit as MachineReviewScanHit & { ruleId?: string }).ruleId
    if (directRuleId) {
      ruleIds.add(String(directRuleId))
      return
    }
    if (isListSignal(hit) && explain?.groupId) {
      ruleIds.add(`LIST_GROUP_${explain.groupId}`)
      return
    }
    if (isEntityHit(hit) && explain?.entityId) {
      ruleIds.add(`ENTITY_${explain.entityId}`)
      return
    }
    if (isThemeHit(hit) && explain?.themeId) {
      ruleIds.add(`THEME_${explain.themeId}`)
      return
    }
    skipped += 1
  })
  return { ruleIds: Array.from(ruleIds), skipped }
}

function isTaskIdRequiredError(error: unknown) {
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: string }).code
    if (code === 'TASK_REQUIRED' || code === 'TASK_NOT_FOUND') return true
  }
  if (error instanceof Error) {
    const message = error.message.toLowerCase()
    return message.includes('task') && message.includes('required')
  }
  if (typeof error === 'string') {
    const message = error.toLowerCase()
    return message.includes('task') && message.includes('required')
  }
  return false
}

export function MachineScanTesterPage() {
  const taskIdRef = useRef<HTMLInputElement | null>(null)
  const [isbn, setIsbn] = useState('')
  const [title, setTitle] = useState('')
  const [contributors, setContributors] = useState('')
  const [publisher, setPublisher] = useState('')
  const [themes, setThemes] = useState('')
  const [content, setContent] = useState('')
  const [taskId, setTaskId] = useState('')
  const [runMode, setRunMode] = useState<'ACTIVE' | 'RULE' | 'RELEASE'>('ACTIVE')
  const [selectedRuleId, setSelectedRuleId] = useState('')
  const [selectedReleaseVersion, setSelectedReleaseVersion] = useState('')
  const [ruleOptions, setRuleOptions] = useState<RuleView[]>([])
  const [releaseOptions, setReleaseOptions] = useState<SensitiveLibraryReleaseItem[]>([])
  const [taskContextOpen, setTaskContextOpen] = useState(false)
  const [taskIdWarning, setTaskIdWarning] = useState(false)
  const [toggles, setToggles] = useState<DetectorToggle>({
    list: true,
    entity: true,
    theme: true,
    text: true,
  })

  const [scanLoading, setScanLoading] = useState(false)
  const [scanError, setScanError] = useState<string | null>(null)
  const [metaError, setMetaError] = useState<string | null>(null)
  const [metaHint, setMetaHint] = useState<string | null>(null)
  const [scanHits, setScanHits] = useState<MachineReviewScanHit[]>([])
  const [decision, setDecision] = useState<MachineReviewDecision | null>(null)
  const [configVersion, setConfigVersion] = useState<string | null>(null)
  const [ruleMetaMap, setRuleMetaMap] = useState<Map<string, RuleMetaItem>>(new Map())
  const [metaLoading, setMetaLoading] = useState(false)
  const [hasRun, setHasRun] = useState(false)
  const [requiresTaskId, setRequiresTaskId] = useState(false)

  const { ruleIds, skipped: skippedRuleIds } = useMemo(() => extractRuleKeysForMeta(scanHits), [scanHits])
  const textLength = content.length
  const textTooLong = textLength > MAX_TEXT_LENGTH

  const segments = useMemo(
    () =>
      buildSegments({
        isbn,
        contributors,
        publisher,
        themes,
        content,
        toggles,
      }),
    [isbn, contributors, publisher, themes, content, toggles],
  )

  const disableReason = useMemo(() => {
    if (textTooLong) return '文本超过 2000 字限制'
    if (segments.length === 0) return '请填写任意输入'
    if (requiresTaskId && !taskId.trim()) return '需要 taskId 才能运行'
    if (runMode === 'RULE' && !selectedRuleId) return '请选择规则后运行'
    if (runMode === 'RELEASE' && !selectedReleaseVersion) return '请选择发布版本后运行'
    return null
  }, [requiresTaskId, runMode, segments.length, selectedReleaseVersion, selectedRuleId, taskId, textTooLong])

  const summary = useMemo(() => {
    const summaryCounts = {
      total: scanHits.length,
      LIST_SIGNAL: 0,
      ENTITY: 0,
      THEME: 0,
      TERM: 0,
      COMPOSITE: 0,
      TEXT: 0,
    }
    scanHits.forEach((hit) => {
      const type = hit.type || 'TEXT'
      if (type === 'LIST_SIGNAL') summaryCounts.LIST_SIGNAL += 1
      else if (type === 'ENTITY') summaryCounts.ENTITY += 1
      else if (type === 'THEME') summaryCounts.THEME += 1
      else if (type === 'TERM') summaryCounts.TERM += 1
      else if (type === 'COMPOSITE') summaryCounts.COMPOSITE += 1
      else summaryCounts.TEXT += 1
    })
    return summaryCounts
  }, [scanHits])

  const listHits = useMemo(() => scanHits.filter((hit) => isListSignal(hit)), [scanHits])
  const entityHits = useMemo(() => scanHits.filter((hit) => isEntityHit(hit)), [scanHits])
  const themeHits = useMemo(() => scanHits.filter((hit) => isThemeHit(hit)), [scanHits])
  const textHits = useMemo(() => scanHits.filter((hit) => isTextHit(hit)), [scanHits])

  const decisionGroups = useMemo(() => {
    if (decision?.list?.groupsSummary?.length) return decision.list.groupsSummary
    const groups = listHits.flatMap((hit) => hit.explain?.matchedGroups ?? [])
    const unique = new Map<number, { groupId: number; groupName: string }>()
    groups.forEach((group) => {
      if (!unique.has(group.groupId)) {
        unique.set(group.groupId, { groupId: group.groupId, groupName: group.groupName })
      }
    })
    return Array.from(unique.values())
  }, [decision?.list?.groupsSummary, listHits])

  useEffect(() => {
    if (!configVersion || scanHits.length === 0) {
      setRuleMetaMap(new Map())
      setMetaError(null)
      setMetaHint(null)
      setMetaLoading(false)
      return
    }
    if (ruleIds.length === 0) {
      setRuleMetaMap(new Map())
      setMetaError(null)
      setMetaHint('无可查询的 ruleId（命中未携带 ruleId），停用提示可能不可用。')
      setMetaLoading(false)
      return
    }
    let cancelled = false
    const run = async () => {
      setMetaLoading(true)
      try {
        const resp = await apiGet<RuleMetaResponse>(buildMetaQuery(ruleIds, [configVersion]))
        if (cancelled) return
        const next = new Map<string, RuleMetaItem>()
        resp.items.forEach((item) => {
          next.set(item.ruleId, item)
        })
        setRuleMetaMap(next)
        setMetaError(null)
        setMetaHint(null)
      } catch (error) {
        if (cancelled) return
        setRuleMetaMap(new Map())
        setMetaError('规则元信息不可用（meta unavailable）。请确认已发布并激活敏感元素版本（Active release），且 /api/sensitive/rules/meta 可访问。')
      } finally {
        if (!cancelled) setMetaLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [configVersion, ruleIds, scanHits.length])

  useEffect(() => {
    let cancelled = false
    const loadOptions = async () => {
      try {
        const [rules, releasesResp] = await Promise.all([
          getRules({}),
          apiGet<{ ok: true; items: SensitiveLibraryReleaseItem[] }>('/api/admin/sensitive/releases?page=1&pageSize=20'),
        ])
        if (cancelled) return
        setRuleOptions(rules)
        setReleaseOptions(Array.isArray(releasesResp?.items) ? releasesResp.items : [])
      } catch {
        if (cancelled) return
        setRuleOptions([])
        setReleaseOptions([])
      }
    }
    loadOptions()
    return () => {
      cancelled = true
    }
  }, [])

  const runScan = async () => {
    if (disableReason) return
    setScanLoading(true)
    setScanError(null)
    setMetaError(null)
    setMetaLoading(false)
    setTaskIdWarning(false)
    setHasRun(true)
    try {
      const normalizedTaskId = taskId.trim()
      const parsedTaskId = normalizedTaskId ? Number(normalizedTaskId) : null
      const taskIdPayload = normalizedTaskId ? (Number.isNaN(parsedTaskId) ? normalizedTaskId : parsedTaskId) : null
      const resp = await apiPost<MachineReviewScanResponse>(`/api/machine-review/scan?dryRun=true&includeDecision=1`, {
        taskId: taskIdPayload,
        segments,
        selectedRuleId: runMode === 'RULE' ? selectedRuleId || null : null,
        ruleVersion: runMode === 'RELEASE' ? selectedReleaseVersion || null : null,
        triggeredBy: 'ADMIN_TESTER',
      })
      setScanHits(resp.scanResult.hits || [])
      setDecision(resp.decision ?? null)
      setConfigVersion(resp.configVersion ?? resp.scanResult.configVersion ?? null)
      setRequiresTaskId(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : '机审测试失败'
      setScanHits([])
      setDecision(null)
      setConfigVersion(null)
      if (isTaskIdRequiredError(error)) {
        setRequiresTaskId(true)
        setTaskIdWarning(true)
        setTaskContextOpen(true)
        requestAnimationFrame(() => {
          taskIdRef.current?.focus()
        })
      }
      setScanError(message)
    } finally {
      setScanLoading(false)
    }
  }

  const clearAll = () => {
    setIsbn('')
    setTitle('')
    setContributors('')
    setPublisher('')
    setThemes('')
    setContent('')
    setTaskId('')
    setScanHits([])
    setDecision(null)
    setConfigVersion(null)
    setScanError(null)
    setMetaError(null)
    setMetaHint(null)
    setRuleMetaMap(new Map())
    setHasRun(false)
    setRequiresTaskId(false)
    setTaskIdWarning(false)
    setTaskContextOpen(false)
  }

  const decisionTone =
    decision?.action === 'AUTO_PASS'
      ? { border: '#34d399', background: '#ecfdf5', color: '#065f46' }
      : decision?.action === 'AUTO_BLOCK'
        ? { border: '#f87171', background: '#fef2f2', color: '#991b1b' }
        : { border: '#cbd5f5', background: '#f8fafc', color: '#475569' }

  const metaUnavailable = metaError || (!metaLoading && scanHits.length > 0 && ruleMetaMap.size === 0)

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">机审测试器</div>
          <div className="small">基于敏感元素库配置进行即时扫描，不落库、不产生运行事件。</div>
        </div>
      </div>
      {taskIdWarning && (
        <div className="card" style={{ borderColor: '#fcd34d', color: '#92400e', marginBottom: 12 }}>
          当前环境 scan 需要 taskId。请填写 taskId 后重试。
        </div>
      )}

      <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
        <div className="card" style={{ flex: 1, minWidth: 320 }}>
          <div className="sectionTitle">输入区</div>
          <div className="small" style={{ marginTop: 6 }}>元数据字段会映射成 segments.field，用于 metadata detectors。</div>
          <div className="card" style={{ marginTop: 10, background: '#f8fafc' }}>
            <div className="small" style={{ marginBottom: 6 }}>试跑范围</div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <select value={runMode} onChange={(e) => setRunMode(e.target.value as 'ACTIVE' | 'RULE' | 'RELEASE')}>
                <option value="ACTIVE">当前生效版本（默认）</option>
                <option value="RULE">指定规则</option>
                <option value="RELEASE">指定发布版本</option>
              </select>
              {runMode === 'RULE' && (
                <select value={selectedRuleId} onChange={(e) => setSelectedRuleId(e.target.value)} style={{ minWidth: 260 }}>
                  <option value="">请选择规则</option>
                  {ruleOptions.map((rule) => (
                    <option key={rule.ruleId} value={rule.ruleId}>{rule.ruleId} · {rule.ruleType}</option>
                  ))}
                </select>
              )}
              {runMode === 'RELEASE' && (
                <select value={selectedReleaseVersion} onChange={(e) => setSelectedReleaseVersion(e.target.value)} style={{ minWidth: 260 }}>
                  <option value="">请选择发布版本</option>
                  {releaseOptions.map((release) => (
                    <option key={release.id} value={release.configVersion || ''}>
                      {release.configVersion || `release#${release.id}`} · {release.status}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="small muted" style={{ marginTop: 6 }}>
              指定规则时仅返回该规则命中；指定发布版本时按该版本号试跑。
            </div>
          </div>
          <details open={taskContextOpen} onToggle={(e) => setTaskContextOpen((e.target as HTMLDetailsElement).open)} style={{ marginTop: 10 }}>
            <summary>任务上下文（可选）</summary>
            <input
              ref={taskIdRef}
              placeholder="TaskId"
              value={taskId}
              onChange={(e) => setTaskId(e.target.value)}
              style={{ marginTop: 8 }}
            />
            <div className="small muted" style={{ marginTop: 6 }}>
              如果后端要求 taskId，填写后可运行。一般情况下可不填。
            </div>
          </details>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            <input style={{ minWidth: 160 }} placeholder="ISBN" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
            <input style={{ minWidth: 200 }} placeholder="书名（仅展示）" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input style={{ minWidth: 180 }} placeholder="出版社" value={publisher} onChange={(e) => setPublisher(e.target.value)} />
          </div>
          <div style={{ marginTop: 12 }}>
            <div className="small">作者/贡献者（逗号或换行分隔）</div>
            <textarea
              rows={3}
              placeholder="作者1, 作者2"
              value={contributors}
              onChange={(e) => setContributors(e.target.value)}
              style={{ marginTop: 6 }}
            />
          </div>
          <div style={{ marginTop: 12 }}>
            <div className="small">主题/分类（逗号或换行分隔）</div>
            <textarea
              rows={3}
              placeholder="主题或分类"
              value={themes}
              onChange={(e) => setThemes(e.target.value)}
              style={{ marginTop: 6 }}
            />
          </div>
          <details open style={{ marginTop: 12 }}>
            <summary>文本片段（用于敏感词/组合词）</summary>
            <textarea
              rows={8}
              placeholder="粘贴待检测文本"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              style={{ marginTop: 6 }}
            />
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
              <span className={`small ${textTooLong ? 'page-error' : 'muted'}`}>字数：{textLength}/{MAX_TEXT_LENGTH}</span>
              {textTooLong && <span className="small page-error">文本已超出最大长度</span>}
            </div>
          </details>
          {title.trim() && (
            <div className="small muted" style={{ marginTop: 10 }}>
              当前书名：{title.trim()}
            </div>
          )}
        </div>

        <div className="card" style={{ flex: 1, minWidth: 260 }}>
          <div className="sectionTitle">检测配置</div>
          <div className="small" style={{ marginTop: 6 }}>默认全选，可单独关闭某类 detector。</div>
          <div style={{ marginTop: 10 }}>
            <label className="row" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={toggles.list}
                onChange={(e) => setToggles((prev) => ({ ...prev, list: e.target.checked }))}
              />
              <span>清单（LIST）</span>
            </label>
            <label className="row" style={{ gap: 6, marginTop: 6 }}>
              <input
                type="checkbox"
                checked={toggles.entity}
                onChange={(e) => setToggles((prev) => ({ ...prev, entity: e.target.checked }))}
              />
              <span>敏感主体（ENTITY）</span>
            </label>
            <label className="row" style={{ gap: 6, marginTop: 6 }}>
              <input
                type="checkbox"
                checked={toggles.theme}
                onChange={(e) => setToggles((prev) => ({ ...prev, theme: e.target.checked }))}
              />
              <span>敏感主题（THEME）</span>
            </label>
            <label className="row" style={{ gap: 6, marginTop: 6 }}>
              <input
                type="checkbox"
                checked={toggles.text}
                onChange={(e) => setToggles((prev) => ({ ...prev, text: e.target.checked }))}
              />
              <span>敏感词/组合词（TEXT）</span>
            </label>
          </div>
          <div className="row" style={{ gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
            <button className="primary" disabled={scanLoading || Boolean(disableReason)} onClick={runScan}>
              {scanLoading ? '运行中…' : '运行机审测试'}
            </button>
            <button onClick={clearAll} disabled={scanLoading}>清空输入</button>
          </div>
          {disableReason && <div className="small page-error" style={{ marginTop: 8 }}>{disableReason}</div>}
          <div className="small muted" style={{ marginTop: 12 }}>segments 数量：{segments.length}</div>
          <div className="small muted">请求：/api/machine-review/scan?dryRun=true&includeDecision=1</div>
        </div>

        <div className="card" style={{ flex: 1.3, minWidth: 360 }}>
          <div className="sectionTitle">结果区</div>
          {scanLoading && (
            <div className="small" style={{ marginTop: 10 }}>加载中…</div>
          )}
          {!scanLoading && scanError && (
            <div className="small page-error" style={{ marginTop: 10 }}>{scanError}</div>
          )}

          {!scanLoading && (
            <>
              <div className="card" style={{ marginTop: 12, borderColor: decisionTone.border, background: decisionTone.background, color: decisionTone.color }}>
                <div className="sectionTitle">决策卡</div>
                {decision ? (
                  <>
                    <div className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
                      <strong>{decision.action}</strong>
                      <span className="small">来源：{decision.source || 'NONE'}</span>
                    </div>
                    <div className="small" style={{ marginTop: 6 }}>configVersion：{decision.configVersion || configVersion || '—'}</div>
                    {(decision.action === 'AUTO_PASS' || decision.action === 'AUTO_BLOCK') && (
                      <div className="small" style={{ marginTop: 6 }}>
                        matchedGroups：{decisionGroups.length > 0 ? decisionGroups.map((group) => group.groupName).join(' / ') : '—'}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="small">未返回决策（includeDecision=1 未生效）</div>
                )}
              </div>
              {!configVersion && hasRun && (
                <div className="card" style={{ marginTop: 8, borderColor: '#fcd34d', color: '#92400e' }}>
                  当前没有 Active 的已发布版本（configVersion 为空）。请先在“发布版本”页发布并设为 Active，否则主体/主题/词库可能不会命中。
                </div>
              )}

              <div className="card" style={{ marginTop: 12 }}>
                <div className="sectionTitle">命中统计</div>
                {configVersion ? (
                  <div className="small muted" style={{ marginTop: 6 }}>configVersion：{configVersion}</div>
                ) : (
                  hasRun && <div className="small page-error" style={{ marginTop: 6 }}>未发现 active configVersion，请确认已发布并激活规则版本。</div>
                )}
                <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 8 }}>
                  <div className="small">总命中数：{summary.total}</div>
                  <div className="small">LIST_SIGNAL：{summary.LIST_SIGNAL}</div>
                  <div className="small">ENTITY：{summary.ENTITY}</div>
                  <div className="small">THEME：{summary.THEME}</div>
                  <div className="small">TERM：{summary.TERM}</div>
                  <div className="small">COMPOSITE：{summary.COMPOSITE}</div>
                  <div className="small">TEXT：{summary.TEXT}</div>
                </div>
              </div>

              <div className="card" style={{ marginTop: 12 }}>
                <div className="sectionTitle">命中明细</div>
                {metaLoading && <div className="small" style={{ marginTop: 6 }}>规则元信息加载中…</div>}
                {metaUnavailable && metaError && <div className="small page-error" style={{ marginTop: 6 }}>{metaError}</div>}
                {!metaLoading && metaHint && <div className="small" style={{ marginTop: 6 }}>{metaHint}</div>}
                {skippedRuleIds > 0 && !metaHint && (
                  <div className="small muted" style={{ marginTop: 6 }}>有 {skippedRuleIds} 条命中未携带 ruleId。</div>
                )}

                {scanHits.length === 0 && hasRun && (
                  <div className="small" style={{ marginTop: 8 }}>
                    未命中任何敏感要素。请检查是否已发布并激活规则版本（active release）。
                  </div>
                )}

                {scanHits.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <div className="sectionTitle">清单（LIST_SIGNAL）</div>
                    {listHits.length === 0 && <div className="small muted">无清单命中。</div>}
                    {listHits.map((hit, index) => {
                      const ruleId = extractRuleKeysForMeta([hit]).ruleIds[0] || null
                      const ruleMeta = ruleId ? ruleMetaMap.get(ruleId) : null
                      return (
                        <div key={`list-${ruleId || index}`} className="card" style={{ marginTop: 8 }}>
                          <div className="row" style={{ justifyContent: 'space-between' }}>
                            <strong>{hit.termMain || hit.term || '命中项'}</strong>
                            <span className="small">{hit.level || '—'}</span>
                          </div>
                          <div className="small muted">field：{hit.field || 'unknown'}</div>
                          <details style={{ marginTop: 6 }}>
                            <summary>详情</summary>
                            <div className="small" style={{ marginTop: 6 }}>
                              meta：{ruleMeta ? ruleMeta.status : metaUnavailable ? 'meta unavailable' : '—'}
                            </div>
                            {hit.explain && <pre className="decision-history-json">{JSON.stringify(hit.explain, null, 2)}</pre>}
                          </details>
                        </div>
                      )
                    })}

                    <div className="sectionTitle" style={{ marginTop: 12 }}>敏感主体（ENTITY）</div>
                    {entityHits.length === 0 && <div className="small muted">无敏感主体命中。</div>}
                    {entityHits.map((hit, index) => {
                      const ruleId = extractRuleKeysForMeta([hit]).ruleIds[0] || null
                      const ruleMeta = ruleId ? ruleMetaMap.get(ruleId) : null
                      return (
                        <div key={`entity-${ruleId || index}`} className="card" style={{ marginTop: 8 }}>
                          <div className="row" style={{ justifyContent: 'space-between' }}>
                            <strong>{hit.termMain || hit.term || '命中项'}</strong>
                            <span className="small">{hit.level || '—'}</span>
                          </div>
                          <div className="small muted">field：{hit.field || 'unknown'}</div>
                          <details style={{ marginTop: 6 }}>
                            <summary>详情</summary>
                            <div className="small" style={{ marginTop: 6 }}>
                              meta：{ruleMeta ? ruleMeta.status : metaUnavailable ? 'meta unavailable' : '—'}
                            </div>
                            {hit.explain && <pre className="decision-history-json">{JSON.stringify(hit.explain, null, 2)}</pre>}
                          </details>
                        </div>
                      )
                    })}

                    <div className="sectionTitle" style={{ marginTop: 12 }}>敏感主题（THEME）</div>
                    {themeHits.length === 0 && <div className="small muted">无敏感主题命中。</div>}
                    {themeHits.map((hit, index) => {
                      const ruleId = extractRuleKeysForMeta([hit]).ruleIds[0] || null
                      const ruleMeta = ruleId ? ruleMetaMap.get(ruleId) : null
                      return (
                        <div key={`theme-${ruleId || index}`} className="card" style={{ marginTop: 8 }}>
                          <div className="row" style={{ justifyContent: 'space-between' }}>
                            <strong>{hit.termMain || hit.term || '命中项'}</strong>
                            <span className="small">{hit.level || '—'}</span>
                          </div>
                          <div className="small muted">field：{hit.field || 'unknown'}</div>
                          <details style={{ marginTop: 6 }}>
                            <summary>详情</summary>
                            <div className="small" style={{ marginTop: 6 }}>
                              meta：{ruleMeta ? ruleMeta.status : metaUnavailable ? 'meta unavailable' : '—'}
                            </div>
                            {hit.explain && <pre className="decision-history-json">{JSON.stringify(hit.explain, null, 2)}</pre>}
                          </details>
                        </div>
                      )
                    })}

                    <div className="sectionTitle" style={{ marginTop: 12 }}>文本命中（TERM/COMPOSITE/TEXT）</div>
                    {textHits.length === 0 && <div className="small muted">无文本命中。</div>}
                    {textHits.map((hit, index) => {
                      const ruleId = extractRuleKeysForMeta([hit]).ruleIds[0] || null
                      const ruleMeta = ruleId ? ruleMetaMap.get(ruleId) : null
                      return (
                        <div key={`text-${ruleId || index}`} className="card" style={{ marginTop: 8 }}>
                          <div className="row" style={{ justifyContent: 'space-between' }}>
                            <strong>{hit.termMain || hit.term || '命中项'}</strong>
                            <span className="small">{hit.level || '—'}</span>
                          </div>
                          <div className="small muted">field：{hit.field || 'unknown'}</div>
                          <details style={{ marginTop: 6 }}>
                            <summary>详情</summary>
                            <div className="small" style={{ marginTop: 6 }}>
                              meta：{ruleMeta ? ruleMeta.status : metaUnavailable ? 'meta unavailable' : '—'}
                            </div>
                            {hit.explain && <pre className="decision-history-json">{JSON.stringify(hit.explain, null, 2)}</pre>}
                          </details>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
