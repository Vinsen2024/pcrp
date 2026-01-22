import React from 'react'
import type { TenantEntitlement } from '../types/dto'

type FeatureGateProps = {
  feature: string
  entitlements: TenantEntitlement[]
  loading?: boolean
  children: React.ReactNode
}

const FEATURE_LABELS: Record<string, string> = {
  AI: 'AI语义分析',
  VECTOR_FILTER: '向量过滤',
  PLATFORM_MASTER_DATA: '平台数据增强',
  DASHBOARD: '仪表盘',
  MACHINE_REVIEW: '机审信息',
}

function getEntitlement(entitlements: TenantEntitlement[], feature: string) {
  return entitlements.find((item) => item.feature === feature)
}

export function FeatureGate({ feature, entitlements, loading, children }: FeatureGateProps) {
  const label = FEATURE_LABELS[feature] || feature
  if (loading) {
    return (
      <div className="card">
        <div className="sectionTitle">{label}</div>
        <div className="small" style={{ marginTop: 8 }}>能力加载中…</div>
      </div>
    )
  }

  const entitlement = getEntitlement(entitlements, feature)
  if (!entitlement || !entitlement.enabled) {
    return (
      <div className="card">
        <div className="sectionTitle">{label}</div>
        <div className="small" style={{ marginTop: 8 }}>
          该能力未开通，请联系管理员在“运营管理系统-配置中心”开通
        </div>
      </div>
    )
  }

  if (entitlement.quota > 0 && entitlement.usedCount >= entitlement.quota) {
    return (
      <div className="card">
        <div className="sectionTitle">{label}</div>
        <div className="small" style={{ marginTop: 8 }}>
          本月额度已用完，请扩容或下月重置
        </div>
      </div>
    )
  }

  return <>{children}</>
}
