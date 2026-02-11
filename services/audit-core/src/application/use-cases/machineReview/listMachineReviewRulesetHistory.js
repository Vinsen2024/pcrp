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
