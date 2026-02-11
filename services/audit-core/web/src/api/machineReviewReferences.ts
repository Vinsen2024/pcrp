import { apiGet } from './client'

export type ElementRuleReference = {
  ruleId: string
  ruleType: string
  ruleTrack: string
  summary: string
  ruleStatus: string
  isInActiveRuleset: boolean
  hasUnpublishedChanges: boolean
  relationHint?: string | null
}

export type RuleElementReference = {
  elementId: string
  elementKind: string
  canonical?: string | null
  language?: string | null
  role: string
  aliasesCount?: number | null
}

export async function getElementRuleReferences(elementId: string, page = 1, pageSize = 10): Promise<{ items: ElementRuleReference[]; total: number }> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  const resp = await apiGet<{ items: ElementRuleReference[]; total: number }>(`/api/machine-review/elements/${encodeURIComponent(elementId)}/references?${query.toString()}`)
  return { items: Array.isArray(resp.items) ? resp.items : [], total: Number(resp.total || 0) }
}

export async function getRuleElementReferences(ruleId: string, page = 1, pageSize = 50): Promise<{ items: RuleElementReference[]; total: number }> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  const resp = await apiGet<{ items: RuleElementReference[]; total: number }>(`/api/machine-review/rules/${encodeURIComponent(ruleId)}/references?${query.toString()}`)
  return { items: Array.isArray(resp.items) ? resp.items : [], total: Number(resp.total || 0) }
}

