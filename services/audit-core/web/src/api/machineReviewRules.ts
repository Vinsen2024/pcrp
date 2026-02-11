import { apiGet, apiPatch, apiPost } from './client'

export type RuleTrack = 'ELEMENT_BASED' | 'AUTHORITATIVE_METADATA'
export type RuleType = 'TERM' | 'ENTITY' | 'THEME' | 'MATRIX' | 'LIST'
export type ListType = 'BLACKLIST' | 'WHITELIST'
export type RuleStatus = 'DRAFT' | 'READY' | 'ACTIVE' | 'DISABLED'

export type RuleView = {
  ruleId: string
  ruleType: RuleType
  ruleTrack: RuleTrack
  summary: string
  ruleEvidence: Record<string, unknown>
  effectiveAt?: string | null
  rulesetHash?: string | null
  updatedAt?: string | null
  ruleStatus?: RuleStatus
  hasUnpublishedChanges?: boolean
  isInActiveRuleset?: boolean
  lastPublishedAt?: string | null
}

export async function getRules(params: {
  ruleTrack?: string
  ruleType?: string
  listType?: string
  q?: string
} = {}): Promise<RuleView[]> {
  const query = new URLSearchParams()
  if (params.ruleTrack) query.set('ruleTrack', params.ruleTrack)
  if (params.ruleType) query.set('ruleType', params.ruleType)
  if (params.listType) query.set('listType', params.listType)
  if (params.q) query.set('q', params.q)
  const suffix = query.toString() ? `?${query.toString()}` : ''
  const resp = await apiGet<{ items: RuleView[] }>(`/api/machine-review/rules${suffix}`)
  return Array.isArray(resp?.items) ? resp.items : []
}

export async function getRuleDetail(ruleId: string): Promise<RuleView> {
  const resp = await apiGet<{ item: RuleView }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}`)
  return resp.item
}

export async function createRule(payload: {
  ruleId?: string
  ruleType: 'TERM' | 'MATRIX'
  ruleTrack?: RuleTrack
  canonical?: string
  elementId?: string
  language?: string
  summary?: string
  anchors?: Array<Record<string, unknown>>
  contexts?: Array<Record<string, unknown>>
  slop?: number | null
  order?: string
  window?: string
}): Promise<RuleView> {
  const resp = await apiPost<{ item: RuleView }>('/api/machine-review/rules', payload)
  return resp.item
}

export async function updateRule(ruleId: string, payload: Record<string, unknown>): Promise<RuleView> {
  const resp = await apiPatch<{ item: RuleView }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}`, payload)
  return resp.item
}

export async function markRuleReady(ruleId: string): Promise<RuleView> {
  const resp = await apiPost<{ item: RuleView }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}/ready`, {})
  return resp.item
}

export async function disableRule(ruleId: string): Promise<RuleView> {
  const resp = await apiPost<{ item: RuleView }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}/disable`, {})
  return resp.item
}

export async function fastPublishRule(ruleId: string): Promise<{ rulesetHash: string; effectiveAt: string }> {
  const resp = await apiPost<{ rulesetHash: string; effectiveAt: string }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}/publish-fast`, {})
  return { rulesetHash: resp.rulesetHash, effectiveAt: resp.effectiveAt }
}

export async function publishRuleset(payload: { effectiveAt?: string; note?: string } = {}): Promise<{ rulesetHash: string; effectiveAt: string }> {
  const resp = await apiPost<{ rulesetHash: string; effectiveAt: string }>('/api/machine-review/ruleset/publish', payload)
  return { rulesetHash: resp.rulesetHash, effectiveAt: resp.effectiveAt }
}
