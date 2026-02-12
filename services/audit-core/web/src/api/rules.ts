import { apiGet } from './client'

export type RuleSelectorView = {
  ruleId: string
  ruleType: string
  selectorType: string
  selector?: any
  matchMode?: string
  distance?: number | null
  distanceUnit?: string | null
  action?: string
  dimension?: string | null
  coveredElementCount?: number
  coversTarget?: boolean | null
}

export async function getRuleSelectors(params?: { elementId?: string | number; elementType?: string }) {
  const search = new URLSearchParams()
  if (params?.elementId != null) search.set('elementId', String(params.elementId))
  if (params?.elementType) search.set('elementType', params.elementType)
  const query = search.toString()
  return apiGet<{ ok: true; bundleId: string | null; bundleVersion: number | null; selectors: RuleSelectorView[] }>(`/api/rules/selectors${query ? `?${query}` : ''}`)
}
