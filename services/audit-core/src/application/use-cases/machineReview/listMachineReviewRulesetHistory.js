import { listMachineReviewRules } from './listMachineReviewRules.js'

function toIso(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

function deriveRuleName(draft) {
  const payload = draft?.payloadJson || {}
  if (payload?.summary && String(payload.summary).trim()) return String(payload.summary).trim()
  if (payload?.canonical && String(payload.canonical).trim()) return String(payload.canonical).trim()
  return String(draft?.id || '')
}

function deriveMatchMode(draft) {
  const payload = draft?.payloadJson || {}
  const ruleType = String(draft?.ruleType || '').toUpperCase()
  const mode = String(payload?.matchMode || '').toUpperCase()
  if (ruleType === 'TERM') {
    if (mode === 'PHRASE') return '短语匹配'
    if (mode === 'ORDERED_DISTANCE') return '有序匹配+距离'
    if (mode === 'UNORDERED_DISTANCE') return '无序匹配+距离'
    return '单词匹配'
  }
  if (ruleType === 'MATRIX') {
    if (mode === 'ORDERED_DISTANCE') return '有序匹配+距离'
    return '无序匹配+距离'
  }
  if (ruleType === 'LIST') return '字段完全匹配'
  return '规则匹配'
}

function deriveElementCount(draft) {
  const payload = draft?.payloadJson || {}
  const ruleType = String(draft?.ruleType || '').toUpperCase()
  if (ruleType === 'TERM') return payload?.canonical ? 1 : 0
  if (ruleType === 'MATRIX') {
    const anchors = Array.isArray(payload?.anchors) ? payload.anchors.length : 0
    const contexts = Array.isArray(payload?.contexts) ? payload.contexts.length : 0
    return anchors + contexts
  }
  if (ruleType === 'LIST') return payload?.matchKey ? 1 : 0
  return 0
}

export async function listMachineReviewRulesetHistory({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0)
  if (!tenantId) return { status: 400, error: 'tenantId is required' }

  const limitRaw = Number.parseInt(String(req?.query?.limit || '20'), 10)
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 100) : 20

  const halfYearAgoTs = Date.now() - 180 * 24 * 60 * 60 * 1000

  const [rulesPayload, drafts] = await Promise.all([
    listMachineReviewRules({ deps, req, query: {} }),
    deps?.machineReviewRuleDraftRepo?.listByTenant
      ? deps.machineReviewRuleDraftRepo.listByTenant({ tenantId })
      : [],
  ])

  const activeHash = String(rulesPayload?.activeRuleset?.executionRulesetHash || '') || null
  const groups = new Map()

  for (const draft of Array.isArray(drafts) ? drafts : []) {
    const rulesetHash = String(draft?.publishedRulesetHash || '').trim()
    if (!rulesetHash) continue
    const publishedAtIso = toIso(draft?.lastPublishedAt)
    if (!publishedAtIso || new Date(publishedAtIso).getTime() < halfYearAgoTs) continue
    if (!groups.has(rulesetHash)) {
      groups.set(rulesetHash, {
        rulesetHash,
        publishedAt: publishedAtIso,
        isActive: activeHash === rulesetHash,
        ruleCount: 0,
        rules: [],
      })
    }
    const group = groups.get(rulesetHash)
    group.ruleCount += 1
    if (publishedAtIso && (!group.publishedAt || publishedAtIso > group.publishedAt)) {
      group.publishedAt = publishedAtIso
    }
    group.rules.push({
      ruleId: String(draft?.id || ''),
      ruleType: String(draft?.ruleType || '').toUpperCase(),
      ruleTrack: String(draft?.ruleTrack || '').toUpperCase(),
      ruleName: deriveRuleName(draft),
      matchMode: deriveMatchMode(draft),
      elementCount: deriveElementCount(draft),
      publishedAt: publishedAtIso,
    })
  }

  const items = Array.from(groups.values())
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
    .slice(0, limit)

  return {
    items,
    activeRulesetHash: activeHash,
  }
}

export default listMachineReviewRulesetHistory
