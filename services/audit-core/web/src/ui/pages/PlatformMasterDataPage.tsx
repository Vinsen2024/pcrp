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
    summary: `本书围绕平台型业务的战略定位、用户增长与生态治理展开，系统拆解平台从0到1的搭建路径，并结合真实案例讲述如何在多方参与者之间建立价值交换与治理机制。内容包含产品规划、数据指标、运营策略、风控设计与协作流程等模块，配套实操方法与复盘清单，适合希望建立平台化思维与落地方法的产品与运营人员。书中补充了平台常见失败模式的诊断清单、角色协同的沟通模板以及指标看板的搭建思路，帮助读者在真实业务环境中快速落地并持续迭代。此外还提供跨部门协作的会议纪要范式与关键指标监控清单，便于团队建立稳定的增长节奏与治理反馈机制。`,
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
    summary: `一封封穿越时空的书信串起主人公在海边城市的成长轨迹。故事从一场旧宅修缮开始，逐步揭开家族与城市共同经历的变迁。作者以细腻的语言描绘街巷、码头与潮汐的记忆，同时通过人物的抉择呈现勇气与遗憾。全书兼具情感张力与时代气息，适合喜欢城市文学与成长叙事的读者。附录收录若干城市旧影与作者写作手记，让读者更直观地感受城市纹理与人物心境的交错。书末还补充了人物年表与地理索引，帮助读者把握时间线与场景流转。`,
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
    summary: `本书以探险队的故事结构讲解基础科学概念，从天空与气象、地质与海洋到能源与材料，设置了多个孩子视角的实验与观察任务。每一章配有图解、实验步骤与安全提示，帮助小读者建立科学思维与动手能力。文字浅显易懂，适合亲子共读或课堂延伸阅读，激发对自然世界的好奇心。书末还提供科学小词典与延伸阅读清单，鼓励孩子继续探索并记录自己的观察日记。附加的“安全实验指南”帮助家长更好地陪伴孩子完成实验。`,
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
    summary: `作者结合教育心理学与学习科学研究，总结出一套可复制的高效学习策略。从目标拆解、时间管理、深度阅读到记忆巩固、错题复盘、考试节奏控制，提供清晰的执行步骤与案例演示。书中附有学习计划模板与自测清单，帮助读者建立长期可持续的学习系统，适合学生、家长与教育从业者使用。每个章节都配有“行动卡片”，指导读者在一周内完成练习并形成反馈闭环，提升执行力与自我评估能力。另附学习日志示例与家长沟通建议，便于监督与长期跟进。`,
  },
  {
    id: 5,
    isbn: '978-7-121-30005-0',
    title: '数据驱动的运营增长',
    category: '社科',
    author: '宋远',
    publisher: '星耀出版社',
    status: '在售',
    updatedAt: '2024-08-10 11:18',
    summary: `本书以增长模型为主线，讲解如何通过数据指标定位增长瓶颈，并结合用户旅程拆解获取、激活、留存与裂变的关键策略。作者提供从埋点设计、指标看板搭建到实验评估的完整流程，穿插B端与C端案例，强调数据治理与增长文化建设。适合需要建立增长体系与精细化运营能力的产品与运营团队。附加章节介绍了增长实验失败的复盘方法与跨部门协作机制，帮助团队形成稳定的增长节奏。书后还提供实验记录表与指标定义范例，便于快速启动增长实验。`,
  },
  {
    id: 6,
    isbn: '978-7-121-30006-7',
    title: '山海之间的星光',
    category: '文学',
    author: '顾清言',
    publisher: '远岸文学',
    status: '在售',
    updatedAt: '2024-08-09 15:50',
    summary: `小说以山地小镇为背景，通过两代人的命运交织展开叙事。主人公在寻找父亲的过程中，重访故乡的河流、矿区与旧剧院，逐渐理解家族与时代的关系。文字温润而富有画面感，既有对个体成长的凝视，也有对乡土变迁的叙述，呈现出一种克制而深情的现实主义气质。作者以多视角叙述补全历史细节，使读者在情感共鸣中理解记忆与身份的重建。附录的地方史资料让故事背景更具真实感。`,
  },
  {
    id: 7,
    isbn: '978-7-121-30007-4',
    title: '小小发明家实验室',
    category: '童书',
    author: '周周',
    publisher: '小太阳童书',
    status: '在售',
    updatedAt: '2024-08-08 13:05',
    summary: `本书通过十多个可在家完成的创意实验，引导孩子理解物理与化学的基本原理。内容涵盖弹力、摩擦力、静电、光学与简单电路等主题，每个实验都提供材料清单、步骤说明与思考题，帮助孩子在动手过程中建立科学概念。适合8-12岁儿童阅读与实践，也适用于科普课堂。书中还设置“发明家记录卡”，鼓励孩子记录实验现象、提出假设并总结规律。附带的亲子互动提示让家长更容易参与实验过程。`,
  },
  {
    id: 8,
    isbn: '978-7-121-30008-1',
    title: '教育设计与课程创新',
    category: '教育',
    author: '许致远',
    publisher: '启思教育',
    status: '停售',
    updatedAt: '2024-08-07 09:40',
    summary: `面向教育管理者与一线教师的课程设计指南，系统介绍课程目标设定、学习成果评估、项目式学习与跨学科教学的实施路径。书中包含学校与培训机构的实践案例，强调学习体验、课堂互动与评价机制的协同设计，并提供课程模板与实施清单，帮助读者建立可持续的课程创新体系。特别章节展示了课程打磨与教学共同体建设的方法，帮助组织形成持续改进的教学文化。附录提供课程评价量表与课堂观察表，方便教学督导与质量追踪。`,
  },
  {
    id: 9,
    isbn: '978-7-121-30009-8',
    title: '城市记忆档案',
    category: '社科',
    author: '安若',
    publisher: '清风出版社',
    status: '在售',
    updatedAt: '2024-08-06 17:22',
    summary: `作者通过口述史与影像资料重构城市在产业转型中的日常生活图景，记录社区、工厂、河岸与公共空间的变迁。书中不仅呈现宏观的规划脉络，也关注普通居民的个体故事与情感记忆，体现社会学观察与人文关怀并重的写作风格。适合关注城市研究与社会文化变迁的读者。附录提供访谈提纲与档案索引，便于进一步开展地方研究。另设“城市地标笔记”，帮助读者理解空间与记忆的联系。`,
  },
  {
    id: 10,
    isbn: '978-7-121-30010-4',
    title: '多元阅读与写作训练',
    category: '教育',
    author: '叶谨',
    publisher: '明朗教育',
    status: '在售',
    updatedAt: '2024-08-05 08:30',
    summary: `本书针对中学生阅读与写作能力提升设计，围绕主题阅读、文本拆解、观点提炼与结构写作展开训练。每章配有示例文本、写作任务与教师点评，强调从素材积累到表达输出的完整路径。书末提供学期阅读计划与评价量表，帮助学生形成稳定的阅读习惯与写作能力。附加“同题写作”训练与多维度评分示例，帮助学生理解表达差异并改进写作质量。并提供家庭阅读讨论指南，帮助家长与学生共同提升表达与思辨能力。`,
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
