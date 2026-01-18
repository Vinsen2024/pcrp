import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPut } from '../../api/client'
import type { TenantEntitlement, TenantInfo } from '../../types/dto'

type TenantResp = { items: TenantInfo[] }
type EntitlementResp = { tenant: TenantInfo; entitlements: TenantEntitlement[] }

const FEATURE_LABELS: Record<string, string> = {
  AI: 'AI',
  VECTOR_FILTER: '向量过滤',
  PLATFORM_MASTER_DATA: '平台主数据',
  DASHBOARD: '仪表盘',
  MACHINE_REVIEW: '机审',
}

export function ConfigCenterPage() {
  const [tenants, setTenants] = useState<TenantInfo[]>([])
  const [tenantId, setTenantId] = useState<number | null>(null)
  const [entitlements, setEntitlements] = useState<TenantEntitlement[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  useEffect(() => {
    let cancelled = false
    async function loadTenants() {
      setLoading(true)
      setErr('')
      try {
        const resp = await apiGet<TenantResp>('/api/ops/tenants')
        if (cancelled) return
        setTenants(resp.items || [])
        setTenantId(resp.items?.[0]?.id ?? null)
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载租户失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadTenants()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadEntitlements() {
      if (!tenantId) return
      setLoading(true)
      setErr('')
      try {
        const resp = await apiGet<EntitlementResp>(`/api/ops/tenants/${tenantId}/entitlements`)
        if (!cancelled) {
          setEntitlements(resp.entitlements || [])
        }
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载权限失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadEntitlements()
    return () => {
      cancelled = true
    }
  }, [tenantId])

  const rows = useMemo(() => entitlements, [entitlements])

  function updateEntitlement(feature: string, next: Partial<TenantEntitlement>) {
    setEntitlements((prev) =>
      prev.map((item) => (item.feature === feature ? { ...item, ...next } : item))
    )
  }

  async function saveAll() {
    if (!tenantId) return
    setSaving(true)
    setErr('')
    setOk('')
    try {
      await Promise.all(
        rows.map((row) =>
          apiPut(`/api/ops/tenants/${tenantId}/entitlements/${row.feature}`, {
            enabled: row.enabled,
            quota: row.quota,
          })
        )
      )
      const refreshed = await apiGet<EntitlementResp>(`/api/ops/tenants/${tenantId}/entitlements`)
      setEntitlements(refreshed.entitlements || [])
      setOk('租户配置已保存')
    } catch (e: any) {
      setErr(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">配置中心</div>
          <div className="small">按租户管理扩展能力的开通状态与配额。</div>
        </div>
        <div className="row">
          <button className="primary" disabled={saving || loading || !tenantId} onClick={saveAll}>
            {saving ? '保存中…' : '保存配置'}
          </button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}

      <div className="card">
        <div className="sectionTitle">租户选择</div>
        {loading ? (
          <div className="small" style={{ marginTop: 8 }}>加载中…</div>
        ) : (
          <div className="row" style={{ marginTop: 10 }}>
            <select
              value={tenantId ?? ''}
              onChange={(e) => setTenantId(Number(e.target.value))}
              style={{ minWidth: 220 }}
            >
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>{tenant.name}（{tenant.code}）</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="card">
        <div className="sectionTitle">租户能力配额</div>
        {loading ? (
          <div className="small" style={{ marginTop: 8 }}>加载中…</div>
        ) : (
          <div style={{ marginTop: 10, overflowX: 'auto' }}>
            <table className="table" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>能力</th>
                  <th>开通</th>
                  <th>配额</th>
                  <th>已用</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.feature}>
                    <td>{FEATURE_LABELS[row.feature] || row.feature}</td>
                    <td>
                      <input
                        type="checkbox"
                        checked={row.enabled}
                        onChange={(e) => updateEntitlement(row.feature, { enabled: e.target.checked })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        value={row.quota}
                        onChange={(e) => updateEntitlement(row.feature, { quota: Number(e.target.value) })}
                        style={{ width: 120 }}
                      />
                    </td>
                    <td>{row.usedCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
