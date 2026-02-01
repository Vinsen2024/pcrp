import React from 'react'
import { Route } from 'react-router-dom'
import { TenantBookMetadataPage } from '../../ui/pages/TenantBookMetadataPage'

export function BookMetadataPluginRoutes() {
  return <Route path="book-metadata" element={<TenantBookMetadataPage />} />
}
