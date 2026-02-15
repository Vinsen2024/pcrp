import { apiGet, apiPost } from './client'
import type { RuleBundleSummary } from '../types/dto'

export async function getActiveBundle(): Promise<RuleBundleSummary | null> {
  const resp = await apiGet<{ ok: true; item: { bundleId: string; version: number; fingerprint: string; counts?: Record<string, number>; publishedAt?: string; createdAt?: string } | null }>('/api/bundles/active')
  if (!resp.item) return null
  return {
    id: resp.item.bundleId,
    tenantId: 0,
    version: resp.item.version,
    status: 'PUBLISHED',
    isActive: true,
    fingerprint: resp.item.fingerprint,
    counts: resp.item.counts || null,
    createdAt: resp.item.createdAt || resp.item.publishedAt || new Date().toISOString(),
    publishedAt: resp.item.publishedAt || null,
  }
}

export async function listBundles(page = 1, pageSize = 20): Promise<{ items: RuleBundleSummary[]; total: number; page: number; pageSize: number }> {
  const resp = await apiGet<{ ok: true; items: RuleBundleSummary[]; total: number; page: number; pageSize: number }>(`/api/bundles?page=${page}&pageSize=${pageSize}`)
  return {
    items: Array.isArray(resp.items) ? resp.items : [],
    total: resp.total || 0,
    page: resp.page || page,
    pageSize: resp.pageSize || pageSize,
  }
}

export async function publishBundle(note?: string, includeImpact = false, allowNoOp = true): Promise<{ bundleId: string; version: number; fingerprint: string; counts?: Record<string, number>; publishReport?: any; impactReport?: any; impactDigestText?: string }> {
  return apiPost(`/api/bundles/publish${includeImpact ? '?includeImpact=1' : ''}`, { note: note || null, includeImpact, allowNoOp })
}

export async function previewBundle(note?: string, includeImpact = true, allowNoOp = true): Promise<{ preview: true; fingerprint: string; counts?: Record<string, number>; publishReport?: any; impactReport?: any; impactDigestText?: string }> {
  const params = new URLSearchParams()
  if (includeImpact) params.set('includeImpact', '1')
  params.set('preview', '1')
  return apiPost(`/api/bundles/publish?${params.toString()}`, { note: note || null, includeImpact, allowNoOp, preview: true })
}

export async function activateBundle(id: string): Promise<{ ok: true; activeBundleId: string }> {
  return apiPost(`/api/bundles/${encodeURIComponent(id)}/activate`, {})
}

export async function getBundleImpact(id: string) {
  return apiGet<{ ok: true; bundleId: string; version: number; previousBundleId?: string | null; impactReport: any }>(`/api/bundles/${encodeURIComponent(id)}/impact`)
}
