import React from 'react'
import type { TaxonomyOption } from './useTaxonomyOptions'

export function TaxonomyBindingsEditor({
  tagIds,
  groupIds,
  tags,
  groups,
  onChangeTagIds,
  onChangeGroupIds,
  disabled,
  reason,
}: {
  tagIds: string[]
  groupIds: string[]
  tags: TaxonomyOption[]
  groups: TaxonomyOption[]
  onChangeTagIds: (ids: string[]) => void
  onChangeGroupIds: (ids: string[]) => void
  disabled?: boolean
  reason?: string
}) {
  return (
    <div style={{ gridColumn: '1 / -1' }}>
      <div className="small muted" style={{ marginBottom: 6 }}>标签 / 集合绑定</div>
      {disabled && reason && <div className="small muted" style={{ marginBottom: 6 }}>{reason}</div>}
      <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
        <select
          multiple
          value={tagIds}
          onChange={(e) => onChangeTagIds(Array.from(e.target.selectedOptions).map((o) => o.value))}
          style={{ minWidth: 180, minHeight: 80 }}
          disabled={disabled}
        >
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>{tag.name}</option>
          ))}
        </select>
        <select
          multiple
          value={groupIds}
          onChange={(e) => onChangeGroupIds(Array.from(e.target.selectedOptions).map((o) => o.value))}
          style={{ minWidth: 180, minHeight: 80 }}
          disabled={disabled}
        >
          {groups.map((group) => (
            <option key={group.id} value={group.id}>{group.name}</option>
          ))}
        </select>
      </div>
    </div>
  )
}
