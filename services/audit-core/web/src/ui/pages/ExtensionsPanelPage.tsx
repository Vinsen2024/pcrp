import React, { useCallback, useEffect, useRef, useState } from 'react'
import { apiGet } from '../../api/client'

type ExtensionItem = {
  serviceName: string
  path: string
  requiredEntitlement: string
  userHasEntitlement: boolean | 'unknown'
  userHasEntitlementReason?: string
}

type ExtensionsResponse = {
  items: ExtensionItem[]
}

function formatEntitlementStatus(item: ExtensionItem) {
  if (item.userHasEntitlement === 'unknown') return '未知'
  return item.userHasEntitlement ? '已授权' : '未授权'
}

export function ExtensionsPanelPage() {
  const mountedRef = useRef(true)
  const [items, setItems] = useState<ExtensionItem[]>([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [err, setErr] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  useEffect(() => {
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadExtensions = useCallback(async (isManual = false) => {
    if (isManual) {
      setLoading(true)
    } else {
      setRefreshing(true)
    }
    setErr('')
    try {
      const resp = await apiGet<ExtensionsResponse>('/api/ops/extensions')
      if (!mountedRef.current) return
      setItems(resp.items || [])
      setLastUpdated(new Date())
    } catch (e: any) {
      if (!mountedRef.current) return
      setErr(e?.message || '加载扩展服务失败')
    } finally {
      if (!mountedRef.current) return
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadExtensions(true)
    const timer = window.setInterval(() => {
      loadExtensions(false)
    }, 10000)
    return () => {
      window.clearInterval(timer)
    }
  }, [loadExtensions])

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">扩展服务面板</div>
          <div className="small">展示核心服务挂载的扩展接口与当前用户授权状态（每 10 秒自动刷新）。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={() => loadExtensions(true)} disabled={loading}>
            {loading ? '刷新中…' : '手动刷新'}
          </button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="small">共 {items.length} 项扩展服务</div>
          <div className="small">
            {refreshing ? '自动刷新中…' : lastUpdated ? `更新时间：${lastUpdated.toLocaleTimeString()}` : '等待首次加载'}
          </div>
        </div>

        <div style={{ marginTop: 12, overflow: 'auto' }}>
          <table className="table" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th style={{ width: 180 }}>服务名称</th>
                <th style={{ width: 200 }}>挂载路径</th>
                <th style={{ width: 220 }}>所需权限</th>
                <th>当前用户授权</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={4} className="small">加载中…</td>
                </tr>
              )}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={4} className="small">暂无扩展服务数据</td>
                </tr>
              )}
              {!loading && items.map((item) => (
                <tr key={item.serviceName}>
                  <td style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' }}>
                    {item.serviceName}
                  </td>
                  <td>{item.path}</td>
                  <td>{item.requiredEntitlement}</td>
                  <td>
                    <div>{formatEntitlementStatus(item)}</div>
                    {item.userHasEntitlement === 'unknown' && item.userHasEntitlementReason && (
                      <div className="small">{item.userHasEntitlementReason}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
