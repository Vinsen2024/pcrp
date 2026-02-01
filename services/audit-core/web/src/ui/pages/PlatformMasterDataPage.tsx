import React from 'react'
import { getStoredUser } from '../../utils/auth'
import { BookMetadataModule } from '../modules/book-metadata/BookMetadataModule'

const PLATFORM_STORAGE_KEY = 'book-metadata:platform'

export function PlatformMasterDataPage() {
  const me = getStoredUser()
  const canAdmin = me?.role === 'ADMIN'

  if (!me || !canAdmin) {
    return (
      <div className="card" style={{ padding: 16 }}>
        <div style={{ fontSize: 18, fontWeight: 900 }}>平台主数据管理</div>
        <div style={{ color: 'crimson', marginTop: 6 }}>无权限：仅管理员可访问</div>
      </div>
    )
  }

  return (
    <BookMetadataModule
      title="平台主数据管理"
      subtitle="集中管理图书主数据库与数据字段配置，支持查询、详情查看、编辑与字段维护。"
      storageKey={PLATFORM_STORAGE_KEY}
      scopeLabel="平台"
    />
  )
}
