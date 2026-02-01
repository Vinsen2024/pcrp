import React from 'react'
import { getStoredUser } from '../../utils/auth'
import { BookMetadataModule } from '../modules/book-metadata/BookMetadataModule'

function buildTenantStorageKey() {
  if (typeof window === 'undefined') return 'book-metadata:tenant:server'
  const me = getStoredUser()
  const tenantToken = me?.tenantId || me?.tenantCode || me?.username || 'anonymous'
  return `book-metadata:tenant:${tenantToken}`
}

export function TenantBookMetadataPage() {
  const me = getStoredUser()

  return (
    <BookMetadataModule
      title="图书元数据库"
      subtitle="面向租户的图书元数据库，支持单条新增、批量导入、查询与字段配置，数据与平台隔离。"
      storageKey={buildTenantStorageKey()}
      scopeLabel={me?.tenantCode || me?.orgName || me?.username || '租户'}
    />
  )
}
