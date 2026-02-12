import { apiGet, apiPatch, apiPost } from './client'
import type { RuleScopeFieldKey } from '../ui/pages/review-new/modules/ruleScopeFields'

export type RuleTrack = 'ELEMENT_BASED' | 'AUTHORITATIVE_METADATA'
export type RuleType = 'TERM' | 'ENTITY' | 'THEME' | 'MATRIX' | 'LIST'
export type ListType = 'BLACKLIST' | 'WHITELIST' | 'BLOCKLIST' | 'ALLOWLIST'
export type RuleStatus = 'DRAFT' | 'READY' | 'ACTIVE' | 'DISABLED'

export type RuleView = {
  ruleId: string
  ruleName?: string
  ruleType: RuleType
  ruleTrack: RuleTrack
  matchMode?: string
  elementCount?: number
  summary: string
  ruleEvidence: Record<string, unknown>
  scope?: RuleScopeFieldKey[]
  effectiveAt?: string | null
  rulesetHash?: string | null
  updatedAt?: string | null
  createdAt?: string | null
  createdBy?: number | null
  createdByName?: string | null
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
  ruleType: 'TERM' | 'MATRIX' | 'LIST'
  ruleTrack?: RuleTrack
  canonical?: string
  elementId?: string
  language?: string
  summary?: string
  matchMode?: 'WORD' | 'PHRASE' | 'UNORDERED_DISTANCE' | 'ORDERED_DISTANCE' | 'EXACT'
  dimension1?: string
  dimension2?: string
  level?: 'HIGH' | 'MEDIUM' | 'LOW'
  anchors?: Array<Record<string, unknown>>
  contexts?: Array<Record<string, unknown>>
  slop?: number | null
  order?: string
  window?: string

  listType?: 'BLOCKLIST' | 'ALLOWLIST'
  matchKey?: string
  scope?: RuleScopeFieldKey[]
}): Promise<RuleView> {
  const resp = await apiPost<{ item: RuleView }>('/api/machine-review/rules', payload)
  return resp.item
}

export async function updateRule(ruleId: string, payload: Record<string, unknown>): Promise<RuleView> {
  const resp = await apiPatch<{ item: RuleView }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}`, payload)
  return resp.item
}

export async function deleteRule(ruleId: string): Promise<void> {
  const resp = await fetch(`/api/machine-review/rules/${encodeURIComponent(ruleId)}`, { method: 'DELETE' })
  const payload = await resp.json().catch(() => ({}))
  if (!resp.ok || payload?.error) {
    throw new Error(payload?.error || `delete failed: ${resp.status}`)
  }
}

export async function markRuleReady(ruleId: string): Promise<RuleView> {
  const resp = await apiPost<{ item: RuleView }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}/ready`, {})
  return resp.item
}

export async function disableRule(ruleId: string): Promise<RuleView> {
  const resp = await apiPost<{ item: RuleView }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}/disable`, {})
  return resp.item
}

export async function fastPublishRule(ruleId: string): Promise<{
  rulesetHash: string
  executionRulesetHash?: string | null
  managementRulesetHash?: string | null
  publishEffect?: 'EXECUTION_CHANGED' | 'MANAGEMENT_ONLY' | 'NO_OP'
  effectiveAt: string
}> {
  const resp = await apiPost<{
    rulesetHash: string
    executionRulesetHash?: string | null
    managementRulesetHash?: string | null
    publishEffect?: 'EXECUTION_CHANGED' | 'MANAGEMENT_ONLY' | 'NO_OP'
    effectiveAt: string
  }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}/publish-fast`, {})
  return {
    rulesetHash: resp.rulesetHash,
    executionRulesetHash: resp.executionRulesetHash ?? null,
    managementRulesetHash: resp.managementRulesetHash ?? null,
    publishEffect: resp.publishEffect,
    effectiveAt: resp.effectiveAt,
  }
}

export async function publishRuleset(payload: { effectiveAt?: string; note?: string } = {}): Promise<{
  rulesetHash: string
  executionRulesetHash?: string | null
  managementRulesetHash?: string | null
  publishEffect?: 'EXECUTION_CHANGED' | 'MANAGEMENT_ONLY' | 'NO_OP'
  effectiveAt: string
}> {
  const resp = await apiPost<{
    rulesetHash: string
    executionRulesetHash?: string | null
    managementRulesetHash?: string | null
    publishEffect?: 'EXECUTION_CHANGED' | 'MANAGEMENT_ONLY' | 'NO_OP'
    effectiveAt: string
  }>('/api/machine-review/ruleset/publish', payload)
  return {
    rulesetHash: resp.rulesetHash,
    executionRulesetHash: resp.executionRulesetHash ?? null,
    managementRulesetHash: resp.managementRulesetHash ?? null,
    publishEffect: resp.publishEffect,
    effectiveAt: resp.effectiveAt,
  }
}


export async function getActiveRuleset(): Promise<{ executionRulesetHash: string | null; effectiveAt: string | null }> {
  const resp = await apiGet<{ executionRulesetHash?: string | null; effectiveAt?: string | null }>(`/api/machine-review/rulesets/active`)
  return {
    executionRulesetHash: resp.executionRulesetHash ?? null,
    effectiveAt: resp.effectiveAt ?? null,
  }
}

export type TermElementCandidate = {
  id: number
  elementId: string
  term: string
  language: string
  dimension: string
  reasonCode?: string | null
  level: 'HIGH' | 'MEDIUM' | 'LOW'
  enabled: boolean
}

export type SelectorSearchItem = {
  id: string
  elementId?: string
  type?: 'TERM' | 'ENTITY' | 'THEME' | 'COOCCURRENCE'
  term?: string
  name?: string
  category?: string | null
}

export async function selectorSearch(query: string, pageSize = 10): Promise<{ elements: SelectorSearchItem[]; tags: SelectorSearchItem[]; groups: SelectorSearchItem[]; counts: { elements: number; tags: number; groups: number } }> {
  const params = new URLSearchParams()
  if (query.trim()) params.set('query', query.trim())
  params.set('pageSize', String(pageSize))
  return apiGet(`/api/machine-review/selector-search?${params.toString()}`)
}

export async function suggestTermElements(query: string, pageSize = 10): Promise<TermElementCandidate[]> {
  const params = new URLSearchParams()
  if (query.trim()) params.set('query', query.trim())
  params.set('pageSize', String(pageSize))
  const resp = await apiGet<{ ok: true; items: TermElementCandidate[] }>(`/api/machine-review/elements/terms/suggest?${params.toString()}`)
  return Array.isArray(resp?.items) ? resp.items : []
}


export type RulesetHistoryRuleItem = {
  ruleId: string
  ruleType: string
  ruleTrack: string
  ruleName: string
  matchMode?: string
  elementCount?: number
  publishedAt?: string | null
}

export type RulesetHistoryItem = {
  rulesetHash: string
  publishedAt?: string | null
  isActive: boolean
  ruleCount: number
  rules: RulesetHistoryRuleItem[]
}

export async function getRulesetHistory(limit = 20): Promise<{ activeRulesetHash: string | null; items: RulesetHistoryItem[] }> {
  const query = new URLSearchParams()
  query.set('limit', String(limit))
  const resp = await apiGet<{ activeRulesetHash?: string | null; items?: RulesetHistoryItem[] }>(`/api/machine-review/rulesets/history?${query.toString()}`)
  return {
    activeRulesetHash: resp?.activeRulesetHash ?? null,
    items: Array.isArray(resp?.items) ? resp.items : [],
  }
}

export async function getRuleCoverage(ruleId: string, limit = 20): Promise<{ coveredCount: number; sampleElements: Array<{ elementId: string; type: string; term?: string | null; dimension?: string | null; level?: string | null }> }> {
  return apiGet(`/api/rules/${encodeURIComponent(ruleId)}/coverage?limit=${limit}`)
}

export async function generateRecommendedRuleFromTerm(elementId: number): Promise<{ ok: true; ruleId: string; coverageCount: number; message: string }> {
  return apiPost(`/api/admin/sensitive/terms/${elementId}/recommend-rule`, {})
}
