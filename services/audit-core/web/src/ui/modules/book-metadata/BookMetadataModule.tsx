import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export type BookStatus = '在售' | '停售'
export type BookCategory = '文学' | '社科' | '童书' | '教育'

export type BookItem = {
  id: number
  isbn: string
  title: string
  dimension: BookCategory
  author: string
  publisher: string
  status: BookStatus
  updatedAt: string
  summary: string
  coverUrls?: string[]
}

export type FieldConfig = {
  field: string
  label: string
  type: '文本' | '枚举' | '日期' | '数值'
  enumOptions?: string[]
  required: boolean
  editable: boolean
  visible: boolean
  enabled: boolean
}

type ImportResult = {
  total: number
  success: number
  failed: number
  errors: string[]
}

type BookMetadataModuleProps = {
  title: string
  subtitle: string
  storageKey: string
  scopeLabel: string
}

const initialData: BookItem[] = [
  {
    id: 1,
    isbn: '978-7-121-30001-2',
    title: '平台产品方法论',
    dimension: '社科',
    author: '陈思远',
    publisher: '清风出版社',
    status: '在售',
    updatedAt: '2024-08-18 10:30',
    summary: `本书围绕平台型业务的战略定位、用户增长与生态治理展开，系统拆解平台从0到1的搭建路径，并结合真实案例讲述如何在多方参与者之间建立价值交换与治理机制。内容包含产品规划、数据指标、运营策略、风控设计与协作流程等模块，配套实操方法与复盘清单，适合希望建立平台化思维与落地方法的产品与运营人员。书中补充了平台常见失败模式的诊断清单、角色协同的沟通模板以及指标看板的搭建思路，帮助读者在真实业务环境中快速落地并持续迭代。此外还提供跨部门协作的会议纪要范式与关键指标监控清单，便于团队建立稳定的增长节奏与治理反馈机制。`,
    coverUrls: [
      'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1524578271613-d550eacf6090?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1528207776546-365bb710ee93?auto=format&fit=crop&w=900&q=80',
    ],
  },
  {
    id: 2,
    isbn: '978-7-121-30002-9',
    title: '风之信',
    dimension: '文学',
    author: '林瑾',
    publisher: '星河出版',
    status: '在售',
    updatedAt: '2024-08-16 09:12',
    summary: `一封封穿越时空的书信串起主人公在海边城市的成长轨迹。故事从一场旧宅修缮开始，逐步揭开家族与城市共同经历的变迁。作者以细腻的语言描绘街巷、码头与潮汐的记忆，同时通过人物的抉择呈现勇气与遗憾。全书兼具情感张力与时代气息，适合喜欢城市文学与成长叙事的读者。附录收录若干城市旧影与作者写作手记，让读者更直观地感受城市纹理与人物心境的交错。书末还补充了人物年表与地理索引，帮助读者把握时间线与场景流转。`,
    coverUrls: [
      'https://images.unsplash.com/photo-1455885666463-4ef2b4b9b551?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1481627834876-b7833e8f5570?auto=format&fit=crop&w=900&q=80',
    ],
  },
  {
    id: 3,
    isbn: '978-7-121-30003-6',
    title: '儿童科学探险',
    dimension: '童书',
    author: '王乐乐',
    publisher: '小太阳童书',
    status: '停售',
    updatedAt: '2024-08-14 16:45',
    summary: `本书以探险队的故事结构讲解基础科学概念，从天空与气象、地质与海洋到能源与材料，设置了多个孩子视角的实验与观察任务。每一章配有图解、实验步骤与安全提示，帮助小读者建立科学思维与动手能力。文字浅显易懂，适合亲子共读或课堂延伸阅读，激发对自然世界的好奇心。书末还提供科学小词典与延伸阅读清单，鼓励孩子继续探索并记录自己的观察日记。附加的“安全实验指南”帮助家长更好地陪伴孩子完成实验。`,
    coverUrls: ['https://images.unsplash.com/photo-1481627834876-b7833e8f5570?auto=format&fit=crop&w=900&q=80'],
  },
  {
    id: 4,
    isbn: '978-7-121-30004-3',
    title: '高效学习策略',
    dimension: '教育',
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
    dimension: '社科',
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
    dimension: '文学',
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
    dimension: '童书',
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
    dimension: '教育',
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
    dimension: '社科',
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
    dimension: '教育',
    author: '叶谨',
    publisher: '明朗教育',
    status: '在售',
    updatedAt: '2024-08-05 08:30',
    summary: `本书针对中学生阅读与写作能力提升设计，围绕主题阅读、文本拆解、观点提炼与结构写作展开训练。每章配有示例文本、写作任务与教师点评，强调从素材积累到表达输出的完整路径。书末提供学期阅读计划与评价量表，帮助学生形成稳定的阅读习惯与写作能力。附加“同题写作”训练与多维度评分示例，帮助学生理解表达差异并改进写作质量。并提供家庭阅读讨论指南，帮助家长与学生共同提升表达与思辨能力。`,
  },
]

const initialFields: FieldConfig[] = [
  { field: 'isbn', label: 'ISBN', type: '文本', required: true, editable: false, visible: true, enabled: true },
  { field: 'title', label: '图书名称', type: '文本', required: true, editable: true, visible: true, enabled: true },
  { field: 'dimension', label: '图书分类', type: '枚举', enumOptions: ['文学', '社科', '童书', '教育'], required: true, editable: true, visible: true, enabled: true },
  { field: 'author', label: '作者', type: '文本', required: true, editable: true, visible: true, enabled: true },
  { field: 'publisher', label: '出版社', type: '文本', required: true, editable: true, visible: true, enabled: true },
  { field: 'status', label: '状态', type: '枚举', enumOptions: ['在售', '停售'], required: true, editable: true, visible: true, enabled: true },
  { field: 'updatedAt', label: '更新时间', type: '日期', required: false, editable: false, visible: true, enabled: true },
  { field: 'summary', label: '内容简介', type: '文本', required: false, editable: true, visible: true, enabled: true },
]

const categoryOptions: BookCategory[] = ['文学', '社科', '童书', '教育']
const statusOptions: BookStatus[] = ['在售', '停售']

const includesSearch = (value: string, keyword: string) => value.toLowerCase().includes(keyword.toLowerCase())

const STORAGE_VERSION = 2

function nowString() {
  return new Date().toLocaleString()
}

function loadState(storageKey: string) {
  if (typeof window === 'undefined') {
    return { books: initialData, fields: initialFields }
  }
  const raw = window.localStorage.getItem(storageKey)
  if (!raw) return { books: initialData, fields: initialFields }
  try {
    const parsed = JSON.parse(raw) as { version?: number; books?: BookItem[]; fields?: FieldConfig[] }
    if (parsed.version !== STORAGE_VERSION) {
      return { books: initialData, fields: initialFields }
    }
    const normalizedFields = (parsed.fields && parsed.fields.length ? parsed.fields : initialFields).map((field) => {
      const defaultEnumOptions = field.field === 'dimension'
        ? ['文学', '社科', '童书', '教育']
        : field.field === 'status'
          ? ['在售', '停售']
          : []
      return {
        ...field,
        enabled: field.enabled ?? true,
        enumOptions: field.enumOptions ?? defaultEnumOptions,
      }
    })
    return {
      books: parsed.books && parsed.books.length ? parsed.books : initialData,
      fields: normalizedFields,
    }
  } catch {
    return { books: initialData, fields: initialFields }
  }
}

function persistState(storageKey: string, books: BookItem[], fields: FieldConfig[]) {
  if (typeof window === 'undefined') return
  const payload = JSON.stringify({ version: STORAGE_VERSION, books, fields })
  window.localStorage.setItem(storageKey, payload)
}

function parseCsv(text: string) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim())
  if (lines.length <= 1) return []
  const headers = lines[0].split(',').map((item) => item.trim())
  return lines.slice(1).map((line) => {
    const values = line.split(',')
    return headers.reduce<Record<string, string>>((acc, header, index) => {
      acc[header] = (values[index] || '').trim()
      return acc
    }, {})
  })
}

export function BookMetadataModule({ title, subtitle, storageKey, scopeLabel }: BookMetadataModuleProps) {
  const [activeTab, setActiveTab] = useState<'books' | 'fields'>('books')
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<BookCategory | '全部'>('全部')
  const [statusFilter, setStatusFilter] = useState<BookStatus | '全部'>('全部')
  const [rows, setRows] = useState<BookItem[]>(() => loadState(storageKey).books)
  const [selectedId, setSelectedId] = useState<number>(rows[0]?.id ?? 0)
  const [detailOpen, setDetailOpen] = useState(false)
  const [page, setPage] = useState(1)
  const pageSize = 4
  const [editing, setEditing] = useState(false)
  const [editDraft, setEditDraft] = useState<BookItem | null>(rows[0] ?? null)
  const [detailImageIndex, setDetailImageIndex] = useState(0)
  const [fields, setFields] = useState<FieldConfig[]>(() => loadState(storageKey).fields)
  const [newField, setNewField] = useState<FieldConfig>({
    field: '',
    label: '',
    type: '文本',
    enumOptions: [],
    required: false,
    editable: true,
    visible: true,
    enabled: true,
  })
  const [message, setMessage] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [createDraft, setCreateDraft] = useState<BookItem>({
    id: 0,
    isbn: '',
    title: '',
    dimension: '文学',
    author: '',
    publisher: '',
    status: '在售',
    updatedAt: nowString(),
    summary: '',
    coverUrls: [],
  })
  const [createCoverUrlInput, setCreateCoverUrlInput] = useState('')
  const [createCoverPreviewIndex, setCreateCoverPreviewIndex] = useState<number | null>(null)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    persistState(storageKey, rows, fields)
  }, [rows, fields, storageKey])

  const selected = useMemo(
    () => rows.find((item) => item.id === selectedId) ?? null,
    [rows, selectedId],
  )

  const detailFields = useMemo(
    () => [
      { label: 'ISBN', value: selected?.isbn ?? '', editable: false, key: 'isbn' },
      { label: '图书名称', value: selected?.title ?? '', editable: true, key: 'title' },
      { label: '图书分类', value: selected?.dimension ?? '', editable: true, key: 'dimension' },
      { label: '作者', value: selected?.author ?? '', editable: true, key: 'author' },
      { label: '出版社', value: selected?.publisher ?? '', editable: true, key: 'publisher' },
      { label: '状态', value: selected?.status ?? '', editable: true, key: 'status' },
      { label: '最近更新', value: selected?.updatedAt ?? '', editable: false, key: 'updatedAt' },
    ],
    [selected],
  )

  const detailImages = useMemo(() => selected?.coverUrls?.filter(Boolean) ?? [], [selected?.coverUrls])
  const activeDetailImage = detailImages[detailImageIndex] || ''

  const filteredRows = useMemo(() => {
    return rows.filter((item) => (
      (categoryFilter === '全部' || item.dimension === categoryFilter)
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

  const visibleFields = useMemo(() => fields.filter((field) => field.visible && field.enabled), [fields])
  const fieldConfigMap = useMemo(() => {
    const map = new Map<string, FieldConfig>()
    fields.forEach((field) => map.set(field.field, field))
    return map
  }, [fields])

  const resetMessage = useCallback(() => {
    setMessage(null)
    setImportResult(null)
  }, [])

  function startEdit() {
    if (!selected) return
    setEditing(true)
    setEditDraft({ ...selected })
    resetMessage()
  }

  function cancelEdit() {
    setEditing(false)
    setEditDraft(null)
    resetMessage()
  }

  function saveEdit() {
    if (!editDraft) return
    setRows((prev) => prev.map((item) => (item.id === editDraft.id ? {
      ...editDraft,
      updatedAt: nowString(),
    } : item)))
    setEditing(false)
    setMessage('保存成功：已更新图书元数据条目。')
  }

  function selectRow(item: BookItem) {
    setSelectedId(item.id)
    setDetailOpen(true)
    setEditing(false)
    setEditDraft(null)
    setDetailImageIndex(0)
    resetMessage()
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
    if (newField.type === '枚举' && (!newField.enumOptions || newField.enumOptions.length === 0)) {
      setMessage('枚举字段需要填写枚举值。')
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
      enumOptions: [],
      required: false,
      editable: true,
      visible: true,
      enabled: true,
    })
    setMessage('已新增数据字段配置。')
  }

  function openCreate() {
    setCreateDraft({
      id: 0,
      isbn: '',
      title: '',
      dimension: '文学',
      author: '',
      publisher: '',
      status: '在售',
      updatedAt: nowString(),
      summary: '',
      coverUrls: [],
    })
    setCreateCoverUrlInput('')
    setCreateCoverPreviewIndex(null)
    setCreateOpen(true)
    resetMessage()
  }

  function addCreateCoverUrls(urls: string[]) {
    if (!urls.length) return
    setCreateDraft((prev) => ({ ...prev, coverUrls: [...(prev.coverUrls ?? []), ...urls] }))
  }

  function removeCreateCover(index: number) {
    setCreateDraft((prev) => ({ ...prev, coverUrls: (prev.coverUrls ?? []).filter((_, idx) => idx !== index) }))
    setCreateCoverPreviewIndex((prev) => {
      if (prev == null) return prev
      if (prev === index) return null
      if (prev > index) return prev - 1
      return prev
    })
  }

  function createBook() {
    const trimmedIsbn = createDraft.isbn.trim()
    const trimmedTitle = createDraft.title.trim()
    if (!trimmedIsbn || !trimmedTitle) {
      setMessage('ISBN 与图书名称为必填项。')
      return
    }
    if (rows.some((item) => item.isbn === trimmedIsbn)) {
      setMessage('ISBN 已存在，请勿重复新增。')
      return
    }
    const nextId = Math.max(0, ...rows.map((item) => item.id)) + 1
    const newItem: BookItem = {
      ...createDraft,
      id: nextId,
      isbn: trimmedIsbn,
      title: trimmedTitle,
      updatedAt: nowString(),
    }
    setRows((prev) => [newItem, ...prev])
    setCreateOpen(false)
    setMessage('新增成功：已添加图书元数据条目。')
  }

  function deleteBook(item: BookItem) {
    if (!window.confirm(`确定删除《${item.title}》吗？`)) return
    setRows((prev) => prev.filter((row) => row.id !== item.id))
    setMessage('删除成功：图书元数据已移除。')
    if (selectedId === item.id) {
      setSelectedId(0)
      setDetailOpen(false)
    }
  }

  function triggerImport() {
    fileInputRef.current?.click()
  }

  function downloadTemplate() {
    const headers = ['isbn', 'title', 'dimension', 'author', 'publisher', 'status', 'summary']
    const sample = ['978-7-121-30011-1', '示例书名', '社科', '作者名', '出版社', '在售', '内容简介']
    const content = [headers.join(','), sample.join(',')].join('\n')
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `book-metadata-template-${scopeLabel}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(link.href)
  }

  function handleImportFile(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      const records = parseCsv(text)
      if (!records.length) {
        setMessage('导入失败：请确保 CSV 包含表头与数据行。')
        return
      }
      let success = 0
      let failed = 0
      const errors: string[] = []
      const created: BookItem[] = []
      const nextIdBase = Math.max(0, ...rows.map((item) => item.id))
      records.forEach((record, index) => {
        const isbn = (record.isbn || '').trim()
        const title = (record.title || '').trim()
        if (!isbn || !title) {
          failed += 1
          errors.push(`第 ${index + 2} 行缺少 ISBN 或书名`) // +2 for header
          return
        }
        if (rows.some((item) => item.isbn === isbn)) {
          failed += 1
          errors.push(`第 ${index + 2} 行 ISBN 已存在`) // +2 for header
          return
        }
        const dimension = categoryOptions.includes(record.dimension as BookCategory)
          ? (record.dimension as BookCategory)
          : '社科'
        const status = statusOptions.includes(record.status as BookStatus)
          ? (record.status as BookStatus)
          : '在售'
        created.push({
          id: nextIdBase + success + 1,
          isbn,
          title,
          dimension,
          author: record.author || '',
          publisher: record.publisher || '',
          status,
          updatedAt: nowString(),
          summary: record.summary || '',
        })
        success += 1
      })
      if (created.length) {
        setRows((prev) => [...created, ...prev])
      }
      setImportResult({ total: records.length, success, failed, errors })
      setMessage('批量导入完成。')
    }
    reader.readAsText(file)
  }

  const createCoverUrls = createDraft.coverUrls ?? []
  const activeCreateCoverUrl = createCoverPreviewIndex != null ? createCoverUrls[createCoverPreviewIndex] : ''

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    handleImportFile(file)
    event.target.value = ''
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">{title}</div>
          <div className="small">{subtitle}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={downloadTemplate}>下载模板</button>
          <button onClick={triggerImport}>批量导入</button>
          <button className="primary" onClick={openCreate}>单条新增</button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            style={{ display: 'none' }}
            onChange={onFileChange}
          />
        </div>
      </div>

      <div className="row" style={{ gap: 8 }}>
        <button
          className={activeTab === 'books' ? 'primary' : undefined}
          onClick={() => setActiveTab('books')}
        >
          图书元数据库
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
                <div style={{ fontWeight: 900 }}>图书元数据库</div>
                <div className="small muted">共 {filteredRows.length} 条记录 · 数据域：{scopeLabel}</div>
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
                  <th style={{ width: 160 }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((item) => (
                  <tr key={item.id} style={{ background: item.id === selectedId ? '#F4F5F7' : undefined }}>
                    <td style={{ fontWeight: 700 }}>{item.isbn}</td>
                    <td>{item.title}</td>
                    <td><span className="badge">{item.dimension}</span></td>
                    <td>{item.author}</td>
                    <td>{item.publisher}</td>
                    <td><span className="badge">{item.status}</span></td>
                    <td>{item.updatedAt}</td>
                    <td className="row" style={{ gap: 6 }}>
                      <button onClick={() => selectRow(item)}>详情</button>
                      <button onClick={() => deleteBook(item)}>删除</button>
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
            {importResult ? (
              <div className="small" style={{ color: '#0B6E4F' }}>
                导入结果：共 {importResult.total} 条，成功 {importResult.success} 条，失败 {importResult.failed} 条。
                {importResult.errors.length ? (
                  <div style={{ marginTop: 6, color: '#a40000' }}>
                    {importResult.errors.slice(0, 5).map((err) => (
                      <div key={err}>{err}</div>
                    ))}
                    {importResult.errors.length > 5 ? <div>... 其余 {importResult.errors.length - 5} 条错误</div> : null}
                  </div>
                ) : null}
              </div>
            ) : null}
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
              {newField.type === '枚举' && (
                <label style={{ minWidth: 240 }}>
                  <div className="small">枚举值</div>
                  <input
                    placeholder="用逗号分隔，如: 中文,英文"
                    value={(newField.enumOptions ?? []).join(',')}
                    onChange={(e) => {
                      const next = e.target.value.split(',').map((item) => item.trim()).filter(Boolean)
                      setNewField((prev) => ({ ...prev, enumOptions: next }))
                    }}
                  />
                </label>
              )}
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
              <label className="row" style={{ gap: 6 }}>
                <span className="small">启用</span>
                <select
                  value={newField.enabled ? '1' : '0'}
                  onChange={(e) => setNewField((prev) => ({ ...prev, enabled: e.target.value === '1' }))}
                >
                  <option value="1">启用</option>
                  <option value="0">停用</option>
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
                  {field.enabled ? <span className="badge">启用</span> : <span className="badge">停用</span>}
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
                <th>枚举值</th>
                <th style={{ width: 110 }}>必填</th>
                <th style={{ width: 110 }}>可编辑</th>
                <th style={{ width: 110 }}>可见</th>
                <th style={{ width: 110 }}>启用</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((field, index) => (
                <tr key={field.field}>
                  <td style={{ fontWeight: 700 }}>{field.field}</td>
                  <td>{field.label}</td>
                  <td>{field.type}</td>
                  <td>
                    {field.type === '枚举' ? (
                      <input
                        value={(field.enumOptions ?? []).join(',')}
                        onChange={(e) => {
                          const next = e.target.value.split(',').map((item) => item.trim()).filter(Boolean)
                          updateFieldConfig(index, { enumOptions: next })
                        }}
                        placeholder="用逗号分隔"
                      />
                    ) : (
                      <span className="small muted">—</span>
                    )}
                  </td>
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
                  <td>
                    <select
                      value={field.enabled ? '1' : '0'}
                      onChange={(e) => updateFieldConfig(index, { enabled: e.target.value === '1' })}
                    >
                      <option value="1">启用</option>
                      <option value="0">停用</option>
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
                <div className="small muted">查看与编辑图书元数据</div>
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

            <div className="book-metadata-detail">
              <div className="book-metadata-detail-media">
                {activeDetailImage ? (
                  <img src={activeDetailImage} alt={`${selected.title}-cover`} />
                ) : (
                  <div className="book-metadata-detail-placeholder">暂无封面</div>
                )}
                {detailImages.length > 1 && (
                  <div className="book-metadata-carousel">
                    <button
                      type="button"
                      className="ghostButton"
                      disabled={detailImageIndex === 0}
                      onClick={() => setDetailImageIndex((prev) => Math.max(0, prev - 1))}
                    >
                      上一张
                    </button>
                    <div className="book-metadata-carousel-indicators">
                      {detailImages.map((url, index) => (
                        <button
                          key={`${url}-${index}`}
                          type="button"
                          className={`book-metadata-carousel-dot ${index === detailImageIndex ? 'active' : ''}`}
                          onClick={() => setDetailImageIndex(index)}
                          aria-label={`切换到第${index + 1}张`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="ghostButton"
                      disabled={detailImageIndex >= detailImages.length - 1}
                      onClick={() => setDetailImageIndex((prev) => Math.min(detailImages.length - 1, prev + 1))}
                    >
                      下一张
                    </button>
                  </div>
                )}
                {detailImages.length > 0 && (
                  <div className="small muted">第 {detailImageIndex + 1} / {detailImages.length} 张</div>
                )}
              </div>

              <div className="book-metadata-detail-body">
                <div className="book-metadata-detail-grid">
                  {detailFields.map((field) => (
                    fieldConfigMap.get(field.key)?.enabled !== false && fieldConfigMap.get(field.key)?.visible !== false ? (
                    <label key={field.key} className="book-metadata-detail-field">
                      <div className="small muted">{field.label}</div>
                      {field.key === 'dimension' && (fieldConfigMap.get(field.key)?.type === '枚举') ? (
                        <select
                          value={editing ? editDraft?.dimension ?? selected.dimension : selected.dimension}
                          disabled={!editing}
                          onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, dimension: e.target.value as BookCategory } : prev))}
                        >
                          {(fieldConfigMap.get(field.key)?.enumOptions?.length
                            ? fieldConfigMap.get(field.key)?.enumOptions
                            : categoryOptions
                          )?.map((item) => (
                            <option key={item} value={item}>{item}</option>
                          ))}
                        </select>
                      ) : field.key === 'status' && (fieldConfigMap.get(field.key)?.type === '枚举') ? (
                        <select
                          value={editing ? editDraft?.status ?? selected.status : selected.status}
                          disabled={!editing}
                          onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, status: e.target.value as BookStatus } : prev))}
                        >
                          {(fieldConfigMap.get(field.key)?.enumOptions?.length
                            ? fieldConfigMap.get(field.key)?.enumOptions
                            : statusOptions
                          )?.map((item) => (
                            <option key={item} value={item}>{item}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          value={
                            editing
                              ? editDraft?.[field.key as keyof BookItem]?.toString() ?? ''
                              : field.value
                          }
                          disabled={!editing || !field.editable}
                          onChange={(e) =>
                            setEditDraft((prev) => (prev ? { ...prev, [field.key]: e.target.value } : prev))
                          }
                        />
                      )}
                    </label>
                    ) : null
                  ))}
                </div>

                <label className="book-metadata-detail-field">
                  <div className="small muted">内容简介</div>
                  <textarea
                    rows={5}
                    value={editing ? editDraft?.summary ?? '' : selected.summary}
                    disabled={!editing}
                    onChange={(e) => setEditDraft((prev) => (prev ? { ...prev, summary: e.target.value } : prev))}
                  />
                </label>
              </div>
            </div>

            {message ? <div style={{ color: 'green', marginTop: 10 }}>{message}</div> : null}
          </div>
        </div>
      ) : null}

      {createOpen ? (
        <div className="modalMask">
          <div className="modal">
            <div className="modalHeader">
              <div>
                <div style={{ fontWeight: 900 }}>新增图书元数据</div>
                <div className="small muted">单条新增图书元数据</div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button onClick={() => setCreateOpen(false)}>取消</button>
                <button className="primary" onClick={createBook}>保存</button>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">ISBN</div>
                  <input
                    value={createDraft.isbn}
                    onChange={(e) => setCreateDraft((prev) => ({ ...prev, isbn: e.target.value }))}
                  />
                </label>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">图书名称</div>
                  <input
                    value={createDraft.title}
                    onChange={(e) => setCreateDraft((prev) => ({ ...prev, title: e.target.value }))}
                  />
                </label>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">图书分类</div>
                  <select
                    value={createDraft.dimension}
                    onChange={(e) => setCreateDraft((prev) => ({ ...prev, dimension: e.target.value as BookCategory }))}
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
                    value={createDraft.author}
                    onChange={(e) => setCreateDraft((prev) => ({ ...prev, author: e.target.value }))}
                  />
                </label>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">出版社</div>
                  <input
                    value={createDraft.publisher}
                    onChange={(e) => setCreateDraft((prev) => ({ ...prev, publisher: e.target.value }))}
                  />
                </label>
                <label style={{ flex: 1, minWidth: 220 }}>
                  <div className="small">状态</div>
                  <select
                    value={createDraft.status}
                    onChange={(e) => setCreateDraft((prev) => ({ ...prev, status: e.target.value as BookStatus }))}
                  >
                    {statusOptions.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label>
                <div className="small">内容简介</div>
                <textarea
                  rows={3}
                  value={createDraft.summary}
                  onChange={(e) => setCreateDraft((prev) => ({ ...prev, summary: e.target.value }))}
                />
              </label>
              <div className="book-metadata-detail">
                <div className="book-metadata-detail-media">
                  {createCoverUrls[0] ? (
                    <button
                      type="button"
                      className="book-metadata-preview"
                      onClick={() => setCreateCoverPreviewIndex(0)}
                    >
                      <img src={createCoverUrls[0]} alt="封面预览" />
                    </button>
                  ) : (
                    <div className="book-metadata-detail-placeholder">暂无封面</div>
                  )}
                  <div className="book-metadata-upload-row">
                    <label className="btn btn-ghost">
                      上传图片
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        style={{ display: 'none' }}
                        onChange={async (event) => {
                          const files = Array.from(event.target.files || [])
                          event.target.value = ''
                          if (!files.length) return
                          const readers = files.map((file) => new Promise<string>((resolve, reject) => {
                            const reader = new FileReader()
                            reader.onload = () => resolve(String(reader.result || ''))
                            reader.onerror = () => reject(new Error('图片读取失败'))
                            reader.readAsDataURL(file)
                          }))
                          try {
                            const results = await Promise.all(readers)
                            addCreateCoverUrls(results.filter(Boolean))
                          } catch {
                            setMessage('图片读取失败')
                          }
                        }}
                      />
                    </label>
                    <div className="book-metadata-url-input">
                      <input
                        className="input"
                        placeholder="输入图片地址并添加"
                        value={createCoverUrlInput}
                        onChange={(e) => setCreateCoverUrlInput(e.target.value)}
                      />
                      <button
                        className="btn btn-secondary"
                        type="button"
                        onClick={() => {
                          const next = createCoverUrlInput.trim()
                          if (!next) {
                            setMessage('请先输入图片地址')
                            return
                          }
                          addCreateCoverUrls([next])
                          setCreateCoverUrlInput('')
                        }}
                      >
                        添加
                      </button>
                    </div>
                  </div>
                  {createCoverUrls.length > 0 && (
                    <div className="book-metadata-image-list">
                      {createCoverUrls.map((url, index) => (
                        <div key={`${url}-${index}`} className="book-metadata-thumb-item">
                          <button
                            type="button"
                            className={`book-metadata-thumb ${index === 0 ? 'active' : ''}`}
                            onClick={() => {
                              setCreateDraft((prev) => {
                                const list = prev.coverUrls ? [...prev.coverUrls] : []
                                const [picked] = list.splice(index, 1)
                                return { ...prev, coverUrls: [picked, ...list] }
                              })
                            }}
                            title="设为主封面"
                          >
                            <img src={url} alt={`封面${index + 1}`} />
                          </button>
                          <div className="book-metadata-thumb-actions">
                            <button
                              type="button"
                              className="thumb-action-button"
                              onClick={() => setCreateCoverPreviewIndex(index)}
                              title="查看大图"
                            >
                              🔍
                            </button>
                            <button
                              type="button"
                              className="thumb-action-button is-danger"
                              onClick={() => removeCreateCover(index)}
                              title="删除图片"
                            >
                              🗑
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {message ? <div style={{ color: 'green', marginTop: 10 }}>{message}</div> : null}
          </div>
        </div>
      ) : null}
      {activeCreateCoverUrl && createCoverPreviewIndex != null && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="image-viewer-card">
            <div className="image-viewer-header">
              <span>封面预览</span>
              <button type="button" className="btn btn-ghost" onClick={() => setCreateCoverPreviewIndex(null)}>关闭</button>
            </div>
            <img className="image-viewer-image" src={activeCreateCoverUrl} alt={`封面${createCoverPreviewIndex + 1}`} />
            {createCoverUrls.length > 1 && (
              <div className="image-viewer-controls">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={createCoverPreviewIndex === 0}
                  onClick={() => setCreateCoverPreviewIndex((prev) => (prev == null ? 0 : Math.max(0, prev - 1)))}
                >
                  上一张
                </button>
                <div className="small muted">第 {createCoverPreviewIndex + 1} / {createCoverUrls.length} 张</div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={createCoverPreviewIndex >= createCoverUrls.length - 1}
                  onClick={() => setCreateCoverPreviewIndex((prev) => (prev == null ? 0 : Math.min(createCoverUrls.length - 1, prev + 1)))}
                >
                  下一张
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
