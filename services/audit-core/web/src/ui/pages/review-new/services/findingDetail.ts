import { apiGet } from '../../../../api/client'
import type { MachineReviewFinding } from '../../../../types/dto'

const findingDetailCache = new Map<number, MachineReviewFinding>()

function extractFinding(payload: unknown): MachineReviewFinding {
  const data = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null
  const item = (data?.item && typeof data.item === 'object' ? data.item : data) as MachineReviewFinding | null
  if (!item || typeof item.id !== 'number') {
    throw new Error('finding detail payload invalid')
  }
  return item
}

export async function getFindingDetail(findingId: number): Promise<MachineReviewFinding> {
  const cached = findingDetailCache.get(findingId)
  if (cached) return cached

  const payload = await apiGet<unknown>(`/api/machine-review/findings/${findingId}`)
  const item = extractFinding(payload)
  findingDetailCache.set(findingId, item)
  return item
}

export function clearFindingDetailCache() {
  findingDetailCache.clear()
}
