import React, { useMemo, useState } from 'react'
import { getStoredUser } from '../../utils/auth'

type Status = '启用' | '停用'
type DataType = '机构' | '渠道' | '地区' | '书商'

type MasterDataItem = {
  id: number
  code: string
  name: string
  type: DataType
  owner: string
  status: Status
  updatedAt: string
  description: string
}

type FieldConfig = {
  field: string
  label: string
  type: '文本' | '枚举' | '日期' | '数值'
  required: boolean
  editable: boolean
  visible: boolean
}

const initialData: MasterDataItem[] = [
  {
    id: 1,
    code: 'ORG-001',
    name: '平台运营中心',
    type: '机构',
    owner: '数据治理组',
    status: '启用',
    updatedAt: '2024-08-18 10:30',
    description: '平台级主数据归口管理机构。',
  },
  {
    id: 2,
    code: 'CHN-008',
    name: '跨境电商渠道',
    type: '渠道',
    owner: '渠道管理部',
    status: '启用',
    updatedAt: '2024-08-16 09:12',
    description: '覆盖跨境电商渠道的统一编码。',
  },
  {
    id: 3,
    code: 'REG-021',
    name: '华东区域',
    type: '地区',
    owner: '区域协调组',
    status: '停用',
    updatedAt: '2024-08-14 16:45',
    description: '历史区域配置，正在迁移至新版区域体系。',
  },
  {
    id: 4,
    code: 'VND-103',
    name: '海外图书供应商A',
    type: '书商',
    owner: '供应链组',
    status: '启用',
    updatedAt: '2024-08-12 14:02',
    description: '稳定合作的海外图书供应商，覆盖多语种品类。',
  },
]

const initialFields: FieldConfig[] = [
  { field: 'code', label: '主数据编码', type: '文本', required: true, editable: false, visible: true },
  { field: 'name', label: '主数据名称', type: '文本', required: true, editable: true, visible: true },
  { field: 'type', label: '主数据类型', type: '枚举', required: true, editable: true, visible: true },
  { field: 'owner', label: '责任团队', type: '文本', required: true, editable: true, visible: true },
  { field: 'status', label: '状态', type: '枚举', required: true, editable: true, visible: true },
  { field: 'updatedAt', label: '更新时间', type: '日期', required: false, editable: false, visible: true },
  { field: 'description', label: '描述', type: '文本', required: false, editable: true, visible: true },
]

const typeOptions: DataType[] = ['机构', '渠道', '地区', '书商']
const statusOptions: Status[] = ['启用', '停用']

const includesSearch = (value: string, keyword: string) => value.toLowerCase().includes(keyword.toLowerCase())

export function PlatformMasterDataPage() {
  const me = getStoredUser()
  const canAdmin = me?.role === 'ADMIN'
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<DataType | '全部'>('全部')
  const [statusFilter, setStatusFilter] = useState<Status | '全部'>('全部')
  const [rows, setRows] = useState<MasterDataItem[]>(initialData)
  const [selectedId, setSelectedId] = useState<number>(initialData[0]?.id ?? 0)
  const [editing, setEditing] = useState(false)
  const [editDraft, setEditDraft] = useState<MasterDataItem | null>(initialData[0] ?? null)
  const [fields, setFields] = useState<FieldConfig[]>(initialFields)
  const [message, setMessage] = useState<string | null>(null)

  const selected = useMemo(
    () => rows.find((item) => item.id === selectedId) ?? null,
    [rows, selectedId],
  )

  const filteredRows = useMemo(() => {
    return rows.filter((item) => (
      (typeFilter === '全部' || item.type === typeFilter)
      && (statusFilter === '全部' || item.status === statusFilter)
      && (
        !query
        || includesSearch(item.code, query)
        || includesSearch(item.name, query)
        || includesSearch(item.owner, query)
        || includesSearch(item.description, query)
      )
    ))
  }, [rows, query, typeFilter, statusFilter])

  const visibleFields = useMemo(() => fields.filter((field) => field.visible), [fields])

  function startEdit() {
    if (!selected) return
    setEditing(true)
    setEditDraft({ ...selected })
    setMessage(null)
  }

  function cancelEdit() {
    setEditing(false)
    setEditDraft(null)
    setMessage(null)
  }

  function saveEdit() {
    if (!editDraft) return
    setRows((prev) => prev.map((item) => (item.id === editDraft.id ? {
      ...editDraft,
      updatedAt: new Date().toLocaleString(),
    } : item)))
    setEditing(false)
    setMessage('保存成功：已更新平台主数据条目。')
  }

  function selectRow(item: MasterDataItem) {
    setSelectedId(item.id)
    setEditing(false)
    setEditDraft(null)
    setMessage(null)
  }

  function updateFieldConfig(index: number, patch: Partial<FieldConfig>) {
    setFields((prev) => prev.map((field, idx) => (idx === index ? { ...field, ...patch } : field)))
    setMessage('字段配置已更新。')
  }

  if (!me || !canAdmin) {
    return (
      <div className="card" style={{ padding: 16 }}>
        <div style={{ fontSize: 18, fontWeight: 900 }}>平台主数据管理</div>
        <div style={{ color: 'crimson', marginTop: 6 }}>无权限：仅管理员可访问</div>
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">平台主数据管理</div>
          <div className="small">集中管理平台基础数据，支持查询、详情查看、编辑与字段配置。</div>
        </div>
      </div>

      <div className="card" style={{ display: 'grid', gap: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 900 }}>数据列表</div>
            <div className="small muted">共 {filteredRows.length} 条记录</div>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <label className="row" style={{ gap: 6 }}>
              <span className="small">类型</span>
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as DataType | '全部')}>
                <option value="全部">全部</option>
                {typeOptions.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="row" style={{ gap: 6 }}>
              <span className="small">状态</span>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as Status | '全部')}>
                <option value="全部">全部</option>
                {statusOptions.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <input
              placeholder="输入编码/名称/责任团队查询"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <table style={{ marginTop: 4 }}>
          <thead>
            <tr>
              <th style={{ width: 90 }}>编码</th>
              <th>名称</th>
              <th style={{ width: 90 }}>类型</th>
              <th style={{ width: 110 }}>责任团队</th>
              <th style={{ width: 90 }}>状态</th>
              <th style={{ width: 160 }}>更新时间</th>
              <th style={{ width: 90 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((item) => (
              <tr key={item.id} style={{ background: item.id === selectedId ? '#F4F5F7' : undefined }}>
                <td style={{ fontWeight: 700 }}>{item.code}</td>
                <td>{item.name}</td>
                <td><span className="badge">{item.type}</span></td>
                <td>{item.owner}</td>
                <td><span className="badge">{item.status}</span></td>
                <td>{item.updatedAt}</td>
                <td>
                  <button onClick={() => selectRow(item)}>详情</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ display: 'grid', gap: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 900 }}>数据详情</div>
            <div className="small muted">查看与编辑主数据字段</div>
          </div>
          {!editing ? (
            <button className="primary" disabled={!selected} onClick={startEdit}>编辑</button>
          ) : (
            <div className="row" style={{ gap: 8 }}>
              <button onClick={cancelEdit}>取消</button>
              <button className="primary" onClick={saveEdit}>保存</button>
            </div>
          )}
        </div>

        {selected ? (
          <div style={{ display: 'grid', gap: 10 }}>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <label style={{ flex: 1, minWidth: 220 }}>
                <div className="small">主数据编码</div>
                <input value={editing ? editDraft?.code ?? '' : selected.code} disabled />
              </label>
              <label style={{ flex: 1, minWidth: 220 }}>
                <div className="small">主数据名称</div>
                <input
                  value={editing ? editDraft?.name ?? '' : selected.name}
                  disabled={!editing}
                  onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, name: e.target.value } : prev))}
                />
              </label>
              <label style={{ flex: 1, minWidth: 220 }}>
                <div className="small">主数据类型</div>
                <select
                  value={editing ? editDraft?.type ?? selected.type : selected.type}
                  disabled={!editing}
                  onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, type: e.target.value as DataType } : prev))}
                >
                  {typeOptions.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="row" style={{ flexWrap: 'wrap' }}>
              <label style={{ flex: 1, minWidth: 220 }}>
                <div className="small">责任团队</div>
                <input
                  value={editing ? editDraft?.owner ?? '' : selected.owner}
                  disabled={!editing}
                  onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, owner: e.target.value } : prev))}
                />
              </label>
              <label style={{ flex: 1, minWidth: 220 }}>
                <div className="small">状态</div>
                <select
                  value={editing ? editDraft?.status ?? selected.status : selected.status}
                  disabled={!editing}
                  onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, status: e.target.value as Status } : prev))}
                >
                  {statusOptions.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label style={{ flex: 1, minWidth: 220 }}>
                <div className="small">最近更新</div>
                <input value={selected.updatedAt} disabled />
              </label>
            </div>

            <label>
              <div className="small">描述</div>
              <textarea
                rows={3}
                value={editing ? editDraft?.description ?? '' : selected.description}
                disabled={!editing}
                onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, description: e.target.value } : prev))}
              />
            </label>
          </div>
        ) : (
          <div className="small muted">暂无选中数据</div>
        )}

        {message ? <div style={{ color: 'green' }}>{message}</div> : null}
      </div>

      <div className="card" style={{ display: 'grid', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 900 }}>数据字段配置</div>
          <div className="small muted">配置字段可见性、必填与编辑权限，影响数据录入与校验。</div>
        </div>

        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          {visibleFields.map((field) => (
            <div key={field.field} className="card" style={{ padding: 12, minWidth: 200 }}>
              <div style={{ fontWeight: 700 }}>{field.label}</div>
              <div className="small muted">字段：{field.field}</div>
              <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                <span className="badge">{field.type}</span>
                {field.required ? <span className="badge">必填</span> : <span className="badge">非必填</span>}
                {field.editable ? <span className="badge">可编辑</span> : <span className="badge">只读</span>}
              </div>
            </div>
          ))}
        </div>

        <table>
          <thead>
            <tr>
              <th style={{ width: 140 }}>字段</th>
              <th>中文名</th>
              <th style={{ width: 90 }}>类型</th>
              <th style={{ width: 110 }}>必填</th>
              <th style={{ width: 110 }}>可编辑</th>
              <th style={{ width: 110 }}>可见</th>
            </tr>
          </thead>
          <tbody>
            {fields.map((field, index) => (
              <tr key={field.field}>
                <td style={{ fontWeight: 700 }}>{field.field}</td>
                <td>{field.label}</td>
                <td>{field.type}</td>
                <td>
                  <select
                    value={field.required ? '1' : '0'}
                    onChange={(e) => updateFieldConfig(index, { required: e.target.value === '1' })}
                  >
                    <option value="1">必填</option>
                    <option value="0">非必填</option>
                  </select>
                </td>
                <td>
                  <select
                    value={field.editable ? '1' : '0'}
                    onChange={(e) => updateFieldConfig(index, { editable: e.target.value === '1' })}
                  >
                    <option value="1">可编辑</option>
                    <option value="0">只读</option>
                  </select>
                </td>
                <td>
                  <select
                    value={field.visible ? '1' : '0'}
                    onChange={(e) => updateFieldConfig(index, { visible: e.target.value === '1' })}
                  >
                    <option value="1">可见</option>
                    <option value="0">隐藏</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
