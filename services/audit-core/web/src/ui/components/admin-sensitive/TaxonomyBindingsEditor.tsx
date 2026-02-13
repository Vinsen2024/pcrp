import React, { useMemo, useState } from 'react'
import type { TaxonomyOption } from './useTaxonomyOptions'

function pickByQuery(options: TaxonomyOption[], query: string, selected: string[]) {
  const q = query.trim().toLowerCase()
  return options
    .filter((option) => !selected.includes(option.id))
    .filter((option) => !q || option.name.toLowerCase().includes(q) || String(option.id).includes(q))
    .slice(0, 8)
}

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
  const [tagQuery, setTagQuery] = useState('')
  const [groupQuery, setGroupQuery] = useState('')

  const tagMap = useMemo(() => new Map(tags.map((item) => [item.id, item.name])), [tags])
  const groupMap = useMemo(() => new Map(groups.map((item) => [item.id, item.name])), [groups])

  const tagSuggestions = useMemo(() => pickByQuery(tags, tagQuery, tagIds), [tags, tagQuery, tagIds])
  const groupSuggestions = useMemo(() => pickByQuery(groups, groupQuery, groupIds), [groups, groupQuery, groupIds])

  function addTag(id: string) {
    if (tagIds.includes(id)) return
    onChangeTagIds([...tagIds, id])
    setTagQuery('')
  }

  function addGroup(id: string) {
    if (groupIds.includes(id)) return
    onChangeGroupIds([...groupIds, id])
    setGroupQuery('')
  }

  return (
    <div style={{ gridColumn: '1 / -1' }}>
      <div className="small muted" style={{ marginBottom: 6 }}>标签 / 集合绑定（输入检索快速添加）</div>
      {disabled && reason && <div className="small muted" style={{ marginBottom: 6 }}>{reason}</div>}

      <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
        <div style={{ minWidth: 280, flex: 1 }}>
          <div className="small muted" style={{ marginBottom: 6 }}>标签</div>
          <input
            value={tagQuery}
            onChange={(e) => setTagQuery(e.target.value)}
            placeholder="输入标签名检索并添加"
            disabled={disabled}
            style={{ width: '100%' }}
          />
          <div className="row" style={{ marginTop: 6, gap: 6 }}>
            {tagIds.length === 0 && <span className="small muted">未绑定标签</span>}
            {tagIds.map((id) => (
              <span key={id} className="badge" style={{ gap: 6 }}>
                {tagMap.get(id) || id}
                {!disabled && (
                  <button className="ghostButton" style={{ padding: '0 6px' }} onClick={() => onChangeTagIds(tagIds.filter((it) => it !== id))}>×</button>
                )}
              </span>
            ))}
          </div>
          {!disabled && tagQuery.trim() && (
            <div style={{ marginTop: 6, border: '1px solid #dfe1e6', borderRadius: 8, padding: 6 }}>
              {tagSuggestions.length === 0 ? (
                <div className="small muted">无匹配标签</div>
              ) : (
                tagSuggestions.map((item) => (
                  <button key={item.id} className="ghostButton" style={{ margin: 2 }} onClick={() => addTag(item.id)}>{item.name}</button>
                ))
              )}
            </div>
          )}
        </div>

        <div style={{ minWidth: 280, flex: 1 }}>
          <div className="small muted" style={{ marginBottom: 6 }}>集合</div>
          <input
            value={groupQuery}
            onChange={(e) => setGroupQuery(e.target.value)}
            placeholder="输入集合名检索并添加"
            disabled={disabled}
            style={{ width: '100%' }}
          />
          <div className="row" style={{ marginTop: 6, gap: 6 }}>
            {groupIds.length === 0 && <span className="small muted">未绑定集合</span>}
            {groupIds.map((id) => (
              <span key={id} className="badge" style={{ gap: 6 }}>
                {groupMap.get(id) || id}
                {!disabled && (
                  <button className="ghostButton" style={{ padding: '0 6px' }} onClick={() => onChangeGroupIds(groupIds.filter((it) => it !== id))}>×</button>
                )}
              </span>
            ))}
          </div>
          {!disabled && groupQuery.trim() && (
            <div style={{ marginTop: 6, border: '1px solid #dfe1e6', borderRadius: 8, padding: 6 }}>
              {groupSuggestions.length === 0 ? (
                <div className="small muted">无匹配集合</div>
              ) : (
                groupSuggestions.map((item) => (
                  <button key={item.id} className="ghostButton" style={{ margin: 2 }} onClick={() => addGroup(item.id)}>{item.name}</button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
