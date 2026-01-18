import { useCallback, useEffect, useState } from 'react'
import { apiGet } from '../api/client'
import type { EntitlementsResponse, TenantEntitlement, TenantInfo } from '../types/dto'

type EntitlementsState = {
  tenant: TenantInfo | null
  entitlements: TenantEntitlement[]
  loading: boolean
  error: string
}

export function useEntitlements() {
  const [state, setState] = useState<EntitlementsState>({
    tenant: null,
    entitlements: [],
    loading: true,
    error: '',
  })

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: '' }))
    try {
      const resp = await apiGet<EntitlementsResponse>('/api/entitlements')
      setState({ tenant: resp.tenant, entitlements: resp.entitlements || [], loading: false, error: '' })
    } catch (e: any) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: e?.message || '加载租户权限失败',
      }))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return {
    ...state,
    reload: load,
  }
}
