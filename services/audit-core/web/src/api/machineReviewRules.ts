import { apiGet } from './client'

export type RuleTrack = 'ELEMENT_BASED' | 'AUTHORITATIVE_METADATA'
export type RuleType = 'TERM' | 'ENTITY' | 'THEME' | 'MATRIX' | 'LIST'
export type ListType = 'BLACKLIST' | 'WHITELIST'

export type RuleView = {
  ruleId: string
  ruleType: RuleType
  ruleTrack: RuleTrack
  summary: string
  ruleEvidence: Record<string, unknown>
  effectiveAt?: string | null
  rulesetHash?: string | null
  updatedAt?: string | null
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
