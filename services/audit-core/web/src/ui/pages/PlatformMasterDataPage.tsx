import React, { useEffect, useMemo, useState } from 'react'
import { getStoredUser } from '../../utils/auth'

type BookStatus = '在售' | '停售'
type BookCategory = '文学' | '社科' | '童书' | '教育'

type BookItem = {
  id: number
  isbn: string
  title: string
  category: BookCategory
  author: string
  publisher: string
  status: BookStatus
  updatedAt: string
  summary: string
}

type FieldConfig = {
  field: string
  label: string
  type: '文本' | '枚举' | '日期' | '数值'
  required: boolean
  editable: boolean
  visible: boolean
}

const initialData: BookItem[] = [
  {
    id: 1,
    isbn: '978-7-121-30001-2',
    title: '平台产品方法论',
    category: '社科',
    author: '陈思远',
    publisher: '清风出版社',
    status: '在售',
    updatedAt: '2024-08-18 10:30',
    summary: '面向平台业务的产品方法论与案例解析。',
  },
  {
    id: 2,
    isbn: '978-7-121-30002-9',
    title: '风之信',
    category: '文学',
    author: '林瑾',
    publisher: '星河出版',
    status: '在售',
    updatedAt: '2024-08-16 09:12',
    summary: '以城市记忆为线索的成长故事。',
  },
  {
    id: 3,
    isbn: '978-7-121-30003-6',
    title: '儿童科学探险',
    category: '童书',
    author: '王乐乐',
    publisher: '小太阳童书',
    status: '停售',
    updatedAt: '2024-08-14 16:45',
    summary: '面向小学年龄段的科学启蒙读物。',
  },
  {
    id: 4,
    isbn: '978-7-121-30004-3',
    title: '高效学习策略',
    category: '教育',
    author: '赵晴',
    publisher: '启思教育',
    status: '在售',
    updatedAt: '2024-08-12 14:02',
    summary: '聚焦学习方法与记忆训练的实用指南。',
  },
]

const initialFields: FieldConfig[] = [
  { field: 'isbn', label: 'ISBN', type: '文本', required: true, editable: false, visible: true },
  { field: 'title', label: '图书名称', type: '文本', required: true, editable: true, visible: true },
  { field: 'category', label: '图书分类', type: '枚举', required: true, editable: true, visible: true },
  { field: 'author', label: '作者', type: '文本', required: true, editable: true, visible: true },
  { field: 'publisher', label: '出版社', type: '文本', required: true, editable: true, visible: true },
  { field: 'status', label: '状态', type: '枚举', required: true, editable: true, visible: true },
  { field: 'updatedAt', label: '更新时间', type: '日期', required: false, editable: false, visible: true },
  { field: 'summary', label: '内容简介', type: '文本', required: false, editable: true, visible: true },
]

const categoryOptions: BookCategory[] = ['文学', '社科', '童书', '教育']
const statusOptions: BookStatus[] = ['在售', '停售']

const includesSearch = (value: string, keyword: string) => value.toLowerCase().includes(keyword.toLowerCase())

export function PlatformMasterDataPage() {
  const me = getStoredUser()
  const canAdmin = me?.role === 'ADMIN'
  const [activeTab, setActiveTab] = useState<'books' | 'fields'>('books')
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<BookCategory | '全部'>('全部')
  const [statusFilter, setStatusFilter] = useState<BookStatus | '全部'>('全部')
  const [rows, setRows] = useState<BookItem[]>(initialData)
  const [selectedId, setSelectedId] = useState<number>(initialData[0]?.id ?? 0)
  const [detailOpen, setDetailOpen] = useState(false)
  const [page, setPage] = useState(1)
  const pageSize = 4
  const [editing, setEditing] = useState(false)
  const [editDraft, setEditDraft] = useState<BookItem | null>(initialData[0] ?? null)
  const [fields, setFields] = useState<FieldConfig[]>(initialFields)
  const [newField, setNewField] = useState<FieldConfig>({
    field: '',
    label: '',
    type: '文本',
    required: false,
    editable: true,
    visible: true,
  })
  const [message, setMessage] = useState<string | null>(null)

  const selected = useMemo(
    () => rows.find((item) => item.id === selectedId) ?? null,
    [rows, selectedId],
  )

  const filteredRows = useMemo(() => {
    return rows.filter((item) => (
      (categoryFilter === '全部' || item.category === categoryFilter)
      && (statusFilter === '全部' || item.status === statusFilter)
      && (
        !query
        || includesSearch(item.isbn, query)
        || includesSearch(item.title, query)
        || includesSearch(item.author, query)
        || includesSearch(item.publisher, query)
        || includesSearch(item.summary, query)
      )
    ))
  }, [rows, query, categoryFilter, statusFilter])

  useEffect(() => {
    setPage(1)
  }, [query, categoryFilter, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize))

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredRows.slice(start, start + pageSize)
  }, [filteredRows, page, pageSize])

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
    setMessage('保存成功：已更新图书主数据库条目。')
  }

  function selectRow(item: BookItem) {
    setSelectedId(item.id)
    setDetailOpen(true)
    setEditing(false)
    setEditDraft(null)
    setMessage(null)
  }

  function closeDetail() {
    setDetailOpen(false)
    setEditing(false)
    setEditDraft(null)
  }

  function updateFieldConfig(index: number, patch: Partial<FieldConfig>) {
    setFields((prev) => prev.map((field, idx) => (idx === index ? { ...field, ...patch } : field)))
    setMessage('字段配置已更新。')
  }

  function addField() {
    const fieldKey = newField.field.trim()
    const fieldLabel = newField.label.trim()
    if (!fieldKey || !fieldLabel) {
      setMessage('请填写字段标识与中文名。')
      return
    }
    if (fields.some((field) => field.field === fieldKey)) {
      setMessage('字段标识已存在，请更换后再试。')
      return
    }
    setFields((prev) => [...prev, { ...newField, field: fieldKey, label: fieldLabel }])
    setNewField({
      field: '',
      label: '',
      type: '文本',
      required: false,
      editable: true,
      visible: true,
    })
    setMessage('已新增数据字段配置。')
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
          <div className="small">集中管理图书主数据库与数据字段配置，支持查询、详情查看、编辑与字段维护。</div>
        </div>
      </div>

      <div className="row" style={{ gap: 8 }}>
        <button
          className={activeTab === 'books' ? 'primary' : undefined}
          onClick={() => setActiveTab('books')}
        >
          图书主数据库
        </button>
        <button
          className={activeTab === 'fields' ? 'primary' : undefined}
          onClick={() => setActiveTab('fields')}
        >
          数据字段配置
        </button>
      </div>

      {activeTab === 'books' ? (
        <>
          <div className="card" style={{ display: 'grid', gap: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontWeight: 900 }}>图书主数据库</div>
                <div className="small muted">共 {filteredRows.length} 条记录</div>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <label className="row" style={{ gap: 6 }}>
                  <span className="small">分类</span>
                  <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as BookCategory | '全部')}>
                    <option value="全部">全部</option>
                    {categoryOptions.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label className="row" style={{ gap: 6 }}>
                  <span className="small">状态</span>
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as BookStatus | '全部')}>
                    <option value="全部">全部</option>
                    {statusOptions.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <input
                  placeholder="输入ISBN/书名/作者/出版社查询"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>

            <table style={{ marginTop: 4 }}>
              <thead>
                <tr>
                  <th style={{ width: 140 }}>ISBN</th>
                  <th>书名</th>
                  <th style={{ width: 90 }}>分类</th>
                  <th style={{ width: 110 }}>作者</th>
                  <th style={{ width: 140 }}>出版社</th>
                  <th style={{ width: 90 }}>状态</th>
                  <th style={{ width: 160 }}>更新时间</th>
                  <th style={{ width: 90 }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((item) => (
                  <tr key={item.id} style={{ background: item.id === selectedId ? '#F4F5F7' : undefined }}>
                    <td style={{ fontWeight: 700 }}>{item.isbn}</td>
                    <td>{item.title}</td>
                    <td><span className="badge">{item.category}</span></td>
                    <td>{item.author}</td>
                    <td>{item.publisher}</td>
                    <td><span className="badge">{item.status}</span></td>
                    <td>{item.updatedAt}</td>
                    <td>
                      <button onClick={() => selectRow(item)}>详情</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="small muted">第 {page} / {totalPages} 页</div>
              <div className="row">
                <button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
                <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</button>
              </div>
            </div>
            {message ? <div style={{ color: 'green' }}>{message}</div> : null}
          </div>
        </>
      ) : (
        <div className="card" style={{ display: 'grid', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 900 }}>数据字段配置</div>
            <div className="small muted">增加数据字段并维护字段属性，影响数据录入与校验。</div>
          </div>

          <div className="card" style={{ padding: 12, display: 'grid', gap: 8 }}>
            <div style={{ fontWeight: 700 }}>新增字段</div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <label style={{ minWidth: 180 }}>
                <div className="small">字段标识</div>
                <input
                  placeholder="如: language"
                  value={newField.field}
                  onChange={(e) => setNewField((prev) => ({ ...prev, field: e.target.value }))}
                />
              </label>
              <label style={{ minWidth: 180 }}>
                <div className="small">中文名</div>
                <input
                  placeholder="如: 语言"
                  value={newField.label}
                  onChange={(e) => setNewField((prev) => ({ ...prev, label: e.target.value }))}
                />
              </label>
              <label style={{ minWidth: 140 }}>
                <div className="small">类型</div>
                <select
                  value={newField.type}
                  onChange={(e) => setNewField((prev) => ({ ...prev, type: e.target.value as FieldConfig['type'] }))}
                >
                  <option value="文本">文本</option>
                  <option value="枚举">枚举</option>
                  <option value="日期">日期</option>
                  <option value="数值">数值</option>
                </select>
              </label>
              <label className="row" style={{ gap: 6 }}>
                <span className="small">必填</span>
                <select
                  value={newField.required ? '1' : '0'}
                  onChange={(e) => setNewField((prev) => ({ ...prev, required: e.target.value === '1' }))}
                >
                  <option value="1">必填</option>
                  <option value="0">非必填</option>
                </select>
              </label>
              <label className="row" style={{ gap: 6 }}>
                <span className="small">可编辑</span>
                <select
                  value={newField.editable ? '1' : '0'}
                  onChange={(e) => setNewField((prev) => ({ ...prev, editable: e.target.value === '1' }))}
                >
                  <option value="1">可编辑</option>
                  <option value="0">只读</option>
                </select>
              </label>
              <label className="row" style={{ gap: 6 }}>
                <span className="small">可见</span>
                <select
                  value={newField.visible ? '1' : '0'}
                  onChange={(e) => setNewField((prev) => ({ ...prev, visible: e.target.value === '1' }))}
                >
                  <option value="1">可见</option>
                  <option value="0">隐藏</option>
                </select>
              </label>
              <button className="primary" onClick={addField}>新增字段</button>
            </div>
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

          {message ? <div style={{ color: 'green' }}>{message}</div> : null}
        </div>
      )}
      {detailOpen && selected ? (
        <div className="modalMask">
          <div className="modal">
            <div className="modalHeader">
              <div>
                <div style={{ fontWeight: 900 }}>图书详情</div>
                <div className="small muted">查看与编辑图书主数据</div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                {!editing ? (
                  <button className="primary" disabled={!selected} onClick={startEdit}>编辑</button>
                ) : (
                  <>
                    <button onClick={cancelEdit}>取消</button>
                    <button className="primary" onClick={saveEdit}>保存</button>
                  </>
                )}
                <button onClick={closeDetail}>关闭</button>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">ISBN</div>
                  <input value={editing ? editDraft?.isbn ?? '' : selected.isbn} disabled />
                </label>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">图书名称</div>
                  <input
                    value={editing ? editDraft?.title ?? '' : selected.title}
                    disabled={!editing}
                    onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, title: e.target.value } : prev))}
                  />
                </label>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">图书分类</div>
                  <select
                    value={editing ? editDraft?.category ?? selected.category : selected.category}
                    disabled={!editing}
                    onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, category: e.target.value as BookCategory } : prev))}
                  >
                    {categoryOptions.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="row" style={{ flexWrap: 'wrap' }}>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">作者</div>
                  <input
                    value={editing ? editDraft?.author ?? '' : selected.author}
                    disabled={!editing}
                    onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, author: e.target.value } : prev))}
                  />
                </label>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">出版社</div>
                  <input
                    value={editing ? editDraft?.publisher ?? '' : selected.publisher}
                    disabled={!editing}
                    onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, publisher: e.target.value } : prev))}
                  />
                </label>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">状态</div>
                  <select
                    value={editing ? editDraft?.status ?? selected.status : selected.status}
                    disabled={!editing}
                    onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, status: e.target.value as BookStatus } : prev))}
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
                <div className="small">内容简介</div>
                <textarea
                  rows={3}
                  value={editing ? editDraft?.summary ?? '' : selected.summary}
                  disabled={!editing}
                  onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, summary: e.target.value } : prev))}
                />
              </label>
            </div>

            {message ? <div style={{ color: 'green', marginTop: 10 }}>{message}</div> : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
