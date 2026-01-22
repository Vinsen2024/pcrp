import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { getStoredUser } from '../../utils/auth'
import { apiDelete, apiGet, apiPost, apiPut } from '../../api/client'
import type { MachineReviewFinding, RiskSignal } from '../../types/dto'
import {
  parseMachineContext,
  parsePlatformContext,
  parsePlatformEvidence,
  resolveFindingHighlights,
} from './review/utils'

const userSubjectFactors = [
  { name: '张某某', subjectType: '作者', role: '作者', riskLevel: '高', reasons: ['涉恐历史背景', '极端言论记录'] },
  { name: '李某某', subjectType: '作者', role: '编者', riskLevel: '中', reasons: ['敏感历史叙述', '争议性观点'] },
  { name: '某海外出版机构', subjectType: '出版机构', riskLevel: '高', reasons: ['违规出版记录', '涉政内容集中'] },
  { name: '某高校出版社', subjectType: '出版机构', riskLevel: '低', reasons: ['可控合规'] },
]

const platformSubjectFactors = [
  { name: '某高风险组织', subjectType: '机构', role: '关联组织', riskLevel: '高', reasons: ['制裁名单收录', '涉恐关联'] },
  { name: '某敏感人物', subjectType: '人物', role: '关键人物', riskLevel: '中', reasons: ['历史争议发言', '关联敏感事件'] },
  { name: '某敏感事件', subjectType: '事件', role: '高风险事件', riskLevel: '高', reasons: ['涉政舆情', '风险等级高'] },
]

const userContentFactors = [
  {
    word: '某敏感词A',
    riskLevel: '高',
    category: '政治',
    reasons: ['触发政治敏感规则'],
    addedAt: '2024-07-20 14:32',
    addedBy: '审读管理员',
    status: '启用',
  },
  {
    word: '某敏感词B',
    riskLevel: '中',
    category: '宗教',
    reasons: ['涉及敏感宗教事件'],
    addedAt: '2024-07-19 09:10',
    addedBy: '审读专员',
    status: '启用',
  },
  {
    word: '某敏感词C',
    riskLevel: '低',
    category: '其它',
    reasons: ['不确定性主题'],
    addedAt: '2024-07-18 16:05',
    addedBy: '审读专员',
    status: '停用',
  },
]

const platformContentFactors = [
  {
    word: '涉政人物正则组合',
    ruleType: '正则 + 组合模式',
    matchStrategy: '文本/目录/OCR',
    riskLevel: '高',
    category: '政治',
    reasons: ['命中平台基线规则'],
    status: '启用',
  },
  {
    word: '极端组织别名扩展',
    ruleType: '同义名扩展',
    matchStrategy: '文本/语义',
    riskLevel: '高',
    category: '安全',
    reasons: ['平台高危实体库'],
    status: '启用',
  },
  {
    word: '争议事件变体模板',
    ruleType: '变体模板',
    matchStrategy: '文本/语义',
    riskLevel: '中',
    category: '社会',
    reasons: ['平台公共风险规则'],
    status: '启用',
  },
]

const userTopicFactors = [
  { topic: '宗教主题', description: '宗教叙事、宗教活动、宗教人物相关内容', riskLevel: '高', linkedRules: '需强制人工审读' },
  { topic: 'LGBT主题', description: '涉及性取向或性别认同讨论', riskLevel: '中', linkedRules: '命中敏感词需人工确认' },
  { topic: '暴力主题', description: '战争、暴力叙事或极端行为描写', riskLevel: '中', linkedRules: '需二次复核' },
]

const platformTopicFactors = [
  { topic: '宗教语义分类', description: '宗教语义标签与语境识别', riskLevel: '高', linkedRules: '置信度 ≥ 0.82 触发人工审读' },
  { topic: '政治语义分类', description: '政治敏感语义判别', riskLevel: '高', linkedRules: '置信度 ≥ 0.88 触发人工审读' },
  { topic: '医疗健康语义分类', description: '医疗健康主题识别与规避', riskLevel: '中', linkedRules: '置信度 ≥ 0.78 提升风险等级' },
]

const userTermGroups: TermGroup[] = []
const userPatterns: PatternConfig[] = []

const userTriggerFields = [
  { field: '书名/副标题', reason: '直接影响主题与敏感词匹配', impact: '触发敏感词重跑' },
  { field: '作者/编者', reason: '关联主体风险画像', impact: '触发主体要素重算' },
  { field: '出版机构', reason: '关联机构风险等级', impact: '触发主体要素重算' },
  { field: '目录/内容简介', reason: '内容变化会影响敏感词命中', impact: '触发敏感词重跑' },
  { field: '主题标签', reason: '主题要素与规则依赖字段', impact: '触发规则重评估' },
]

const platformServiceConfigs = [
  { field: 'OCR识别', reason: '用于图片文字抽取', impact: '补充平台增强机审命中' },
  { field: '语义识别模型', reason: '用于主题/实体语义判别', impact: '输出置信度与标签' },
  { field: '抓取与主库同步', reason: '更新平台敏感资产', impact: '支撑平台基线规则' },
]

const userRiskRules = [
  {
    rule: '敏感词等级为高',
    action: '强制触发人工审读',
    scope: '内容要素与主题要素关联的审读任务',
  },
  {
    rule: '主体要素风险等级为高',
    action: '进入二次复核队列',
    scope: '所有关联该主体的书目',
  },
  {
    rule: '主题要素为宗教/LGBT且命中敏感词',
    action: '自动标记需人工确认',
    scope: '内容审读与结果审核',
  },
  {
    rule: '敏感词等级为低且状态停用',
    action: '不触发人工审读，仅保留记录',
    scope: '可追溯审读日志',
  },
]

const platformRiskRules = [
  {
    rule: '平台增强机审已开通',
    action: '叠加平台敏感库与语义识别',
    scope: '基础规则机审执行后',
  },
  {
    rule: '平台命中高危实体/主题',
    action: '提升风险等级并建议阻断',
    scope: '所有审读任务',
  },
  {
    rule: '命中来源为平台规则',
    action: '标记为可计费调用记录',
    scope: '机审命中列表',
  },
]

const userReviewsBinding = [
  '审读任务的书目信息会绑定主体要素（作者/编者、出版机构）与主题要素，形成风险画像。',
  '内容要素（敏感词）命中记录与审读结果关联，作为“触发人工审读/复核”的依据。',
  '要素配置会在任务生成/重跑时自动加载，确保风险规则与审读流程一致。',
]

const platformReviewsBinding = [
  '平台风险要素属于平台资产，仅在开通平台增强机审后参与检测。',
  '平台命中会标注来源与证据定位，和用户数据结果并行展示。',
  '平台策略配置用于增强识别，不会覆盖用户自定义要素。',
]

const userLists: ListConfig[] = [
  {
    id: 1,
    name: '重点黑名单',
    listType: '黑名单',
    ruleAction: '禁止',
    status: '启用',
    updatedAt: '2024-07-20 09:10',
    items: [
      { isbn: '978-7-302-00001-9', title: '某敏感选题样本', author: '张某某', publisher: '某出版社', publishDate: '2022-11-01' },
      { isbn: '978-7-302-00002-6', title: '边界案例合集', author: '李某某', publisher: '某高校出版社', publishDate: '2023-05-10' },
    ],
  },
  {
    id: 2,
    name: '白名单',
    listType: '白名单',
    ruleAction: '放行',
    status: '启用',
    updatedAt: '2024-07-18 15:30',
    items: [
      { isbn: '978-7-302-00003-3', title: '合规选题集', author: '赵某', publisher: '某出版集团', publishDate: '2021-03-02' },
    ],
  },
  {
    id: 3,
    name: '重点观察名单',
    listType: '灰名单',
    ruleAction: '禁止',
    status: '停用',
    updatedAt: '2024-07-10 11:05',
    items: [],
  },
]

const riskLevelStyle: Record<string, React.CSSProperties> = {
  高: { background: '#FFEBE6', color: '#BF2600', borderColor: '#FFBDAD' },
  中: { background: '#FFF7E6', color: '#B65D00', borderColor: '#FFE2BD' },
  低: { background: '#E3FCEF', color: '#216E4E', borderColor: '#ABF5D1' },
}

const statusStyle: Record<string, React.CSSProperties> = {
  启用: { background: '#E3FCEF', color: '#216E4E', borderColor: '#ABF5D1' },
  停用: { background: '#DFE1E6', color: '#42526E', borderColor: '#C1C7D0' },
}

const pageSize = 5

type Scope = 'user' | 'platform'
type TabKey = 'subject' | 'content' | 'topic' | 'config' | 'list' | 'groups' | 'patterns'

type SubjectFactor = {
  name: string
  subjectType: string
  role?: string
  riskLevel: string
  reasons: string[]
}

type TopicFactor = {
  topic: string
  description: string
  riskLevel: string
  linkedRules: string
}

type ListRuleAction = '放行' | '禁止'

type BookItem = {
  isbn: string
  title: string
  author: string
  publisher: string
  publishDate: string
}

type ListConfig = {
  id: number
  name: string
  listType: string
  ruleAction: ListRuleAction
  status: string
  updatedAt: string
  items: BookItem[]
}

type TermGroup = {
  id: number
  name: string
  description?: string
  members: TermGroupMember[]
}

type TermGroupMember = {
  groupId: number
  termId: number
  term: TermSummary
}

type TermSummary = {
  id: number
  text: string
}

type PatternType = 'simple_hit' | 'near'
type PatternScope = 'sentence'

type PatternConfig = {
  id: number
  name: string
  tag: string
  type: PatternType
  enabled: boolean
  score: number
  lastUpdated: string
  termGroupId?: number
  anchorGroupId?: number
  contextGroupId?: number
  distance?: number
  scope?: PatternScope
}

type PatternDraft = {
  name: string
  tag: string
  type: PatternType
  enabled: boolean
  score: number
  termGroupId?: number
  anchorGroupId?: number
  contextGroupId?: number
  distance: number
  scope: PatternScope
}

type TermGroupApi = {
  id: number
  name: string
  description?: string | null
  members?: TermGroupMember[]
}

type PatternApi = {
  id: number
  name: string
  tag: string
  type: PatternType
  enabled: boolean
  score: number
  configJson: string
  updatedAt?: string
}

type PatternTestSignal = {
  dimension: string
  evidence?: {
    tag?: string
    scoreTotal?: number
    count?: number
    sample?: unknown
  }
}

type PatternTestFinding = {
  source: string
  category: string
  term: string
  variant?: string | null
  context?: string | null
  offsetStart?: number | null
  offsetEnd?: number | null
}

type MatrixItem = { id: number; term: string }
type MatrixRule = { id: number; slop: number; enabled: boolean }
type MatrixGroup = {
  id: number
  name: string
  description?: string | null
  enabled: boolean
  anchors: MatrixItem[]
  contexts: MatrixItem[]
  rule?: MatrixRule | null
}

type PublishItem = {
  id: number
  version: string
  note?: string | null
  active: boolean
  createdAt: string
  publishedAt?: string | null
}

type PublishStats = {
  last7DaysPublishCount: number
  last7DaysDistributeCount: number
  lastPublish: { status: 'SUCCESS' | 'FAILED'; at: string | null }
  lastDistribute: { status: 'SUCCESS' | 'FAILED'; at: string | null }
}

type PublishSummaryResponse = {
  items: PublishItem[]
  stats?: PublishStats
}

type PublishRecord = {
  id: string
  type: 'PUBLISH' | 'DISTRIBUTE'
  status: 'SUCCESS' | 'FAILED'
  version?: string | null
  note?: string | null
  tenantId?: string | null
  operator?: string | null
  createdAt: string
  occurredAt: string
}

const tabLabels: Record<TabKey, string> = {
  subject: '主体要素',
  content: '内容要素',
  topic: '主题要素',
  config: '要素配置',
  list: '名单管理',
  groups: '词组管理',
  patterns: '模式规则',
}

const platformTabLabels: Record<TabKey, string> = {
  subject: '敏感实体/知识库',
  content: '敏感词/模式',
  topic: '主体/语义规则',
  config: '平台策略配置',
  list: '名单管理',
  groups: '敏感词组',
  patterns: '模式规则',
}

const includesSearch = (value: string, keyword: string) => value.toLowerCase().includes(keyword.toLowerCase())
const nowTimestamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ')
const normalizeText = (value: string) => value.trim()
const formatTimestamp = (value?: string | null) => (value ? new Date(value).toLocaleString() : '-')
const formatStatus = (status?: 'SUCCESS' | 'FAILED') => {
  if (status === 'SUCCESS') return '成功'
  if (status === 'FAILED') return '失败'
  return '-'
}

const parseConfigJson = (raw: string) => {
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

const patternFromApi = (item: PatternApi): PatternConfig => {
  const config = parseConfigJson(item.configJson) as {
    termGroupId?: number
    anchorGroupId?: number
    contextGroupId?: number
    distance?: number
    scope?: PatternScope
  }
  return {
    id: item.id,
    name: item.name,
    tag: item.tag,
    type: item.type,
    enabled: item.enabled,
    score: item.score,
    lastUpdated: item.updatedAt ? item.updatedAt.replace('T', ' ').slice(0, 16) : nowTimestamp(),
    termGroupId: config.termGroupId,
    anchorGroupId: config.anchorGroupId,
    contextGroupId: config.contextGroupId,
    distance: config.distance,
    scope: config.scope ?? 'sentence',
  }
}

const patternToApi = (draft: PatternDraft) => {
  const config =
    draft.type === 'simple_hit'
      ? {
        termGroupId: draft.termGroupId,
      }
      : {
        anchorGroupId: draft.anchorGroupId,
        contextGroupId: draft.contextGroupId,
        distance: draft.distance,
        scope: draft.scope,
      }
  return {
    name: normalizeText(draft.name),
    tag: normalizeText(draft.tag),
    type: draft.type,
    enabled: draft.enabled,
    score: draft.score,
    configJson: JSON.stringify(config),
  }
}

const renderHighlightedText = (text: string, highlights: Array<{ term: string; start: number; end: number }>) => {
  if (!highlights.length) return <span>{text}</span>
  const sorted = [...highlights].sort((a, b) => a.start - b.start)
  const parts: Array<{ text: string; highlight: boolean }> = []
  let cursor = 0
  sorted.forEach((hit) => {
    if (hit.start > cursor) {
      parts.push({ text: text.slice(cursor, hit.start), highlight: false })
    }
    parts.push({ text: text.slice(hit.start, hit.end), highlight: true })
    cursor = Math.max(cursor, hit.end)
  })
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), highlight: false })
  }
  return (
    <span>
      {parts.map((part, index) => (
        part.highlight ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>
      ))}
    </span>
  )
}

const downloadBlob = (content: BlobPart, filename: string, type: string) => {
  const blob = new Blob([content], { type })
  const link = document.createElement('a')
  const objectUrl = URL.createObjectURL(blob)
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(objectUrl)
}

const normalizeHeader = (value: unknown) => String(value ?? '').trim()

const readFileAsArrayBuffer = (file: File) => new Promise<ArrayBuffer>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result as ArrayBuffer)
  reader.onerror = () => reject(new Error('文件读取失败'))
  reader.readAsArrayBuffer(file)
})

const readFileAsText = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result ?? ''))
  reader.onerror = () => reject(new Error('文件读取失败'))
  reader.readAsText(file)
})

const readWorkbook = async (file: File) => {
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv')) {
    const text = await readFileAsText(file)
    return XLSX.read(text, { type: 'string' })
  }
  const buffer = await readFileAsArrayBuffer(file)
  return XLSX.read(buffer, { type: 'array' })
}

const buildWorksheet = (headers: string[], rows: (string | number)[][]) => {
  const data = [headers, ...rows]
  return XLSX.utils.aoa_to_sheet(data)
}

const exportSheet = (sheet: XLSX.WorkSheet, filename: string, format: 'csv' | 'excel') => {
  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(sheet)
    downloadBlob(csv, filename.replace(/\.xlsx?$/i, '.csv'), 'text/csv;charset=utf-8')
    return
  }
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'sheet1')
  XLSX.writeFile(workbook, filename.replace(/\.csv$/i, '.xlsx'))
}

function Pager(props: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const maxPage = Math.max(1, Math.ceil(props.total / props.pageSize))

  return (
    <div className="row" style={{ marginTop: 10 }}>
      <button disabled={props.page <= 1} onClick={() => props.onPage(props.page - 1)}>上一页</button>
      <div className="small">{props.page} / {maxPage}</div>
      <button disabled={props.page >= maxPage} onClick={() => props.onPage(props.page + 1)}>下一页</button>
    </div>
  )
}

function BatchActions(props: { label: string; disabled?: boolean; onAction: (action: '导入' | '导出') => void }) {
  return (
    <div className="row" style={{ gap: 6 }}>
      <button disabled={props.disabled} onClick={() => props.onAction('导入')}>导入{props.label}</button>
      <button disabled={props.disabled} onClick={() => props.onAction('导出')}>导出{props.label}</button>
    </div>
  )
}

function PlatformRiskTester({ activeVersion }: { activeVersion?: string | null }) {
  const [text, setText] = useState('ISBN: 978-7-302-00001-9 / 书名: 示例内容 / 作者: 张某 / 出版社: 某出版社')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [signals, setSignals] = useState<RiskSignal[]>([])
  const [findings, setFindings] = useState<MachineReviewFinding[]>([])
  const [selectedRule, setSelectedRule] = useState<string | null>(null)
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null)
  const [selectedFindingIndex, setSelectedFindingIndex] = useState<number | null>(null)

  const platformSignals = useMemo(
    () => signals.filter((signal) => Boolean(parsePlatformEvidence(signal.evidence))),
    [signals]
  )
  const platformFindings = useMemo(
    () => findings.filter((finding) => Boolean(parsePlatformContext(finding.context))),
    [findings]
  )
  const resolveGroupName = (data: Record<string, unknown>) => {
    const candidates = ['groupName', 'group', 'ruleGroup', 'patternGroup', 'termGroup']
    const text = candidates.map((key) => (typeof data[key] === 'string' ? String(data[key]) : '')).find(Boolean)
    if (text) return text
    const numeric = data.termGroupId ?? data.groupId ?? data.anchorGroupId ?? data.contextGroupId
    if (typeof numeric === 'number') return `Group#${numeric}`
    return ''
  }

  const groupOptions = useMemo(() => {
    const options = new Set<string>()
    platformSignals.forEach((signal) => {
      const evidence = parsePlatformEvidence(signal.evidence) || {}
      const group = resolveGroupName(evidence)
      if (group) options.add(group)
    })
    platformFindings.forEach((finding) => {
      const context = parsePlatformContext(finding.context) || {}
      const group = resolveGroupName(context as Record<string, unknown>)
      if (group) options.add(group)
    })
    return Array.from(options)
  }, [platformFindings, platformSignals])

  const filteredSignals = useMemo(() => {
    if (!selectedGroup) return platformSignals
    return platformSignals.filter((signal) => {
      const evidence = parsePlatformEvidence(signal.evidence) || {}
      return resolveGroupName(evidence) === selectedGroup
    })
  }, [platformSignals, selectedGroup])

  const ruleOptions = useMemo(() => {
    const options = new Set<string>()
    filteredSignals.forEach((signal) => {
      const evidence = parsePlatformEvidence(signal.evidence)
      const category = typeof evidence?.category === 'string' ? evidence.category : ''
      const ruleName = typeof evidence?.ruleName === 'string' ? evidence.ruleName : ''
      const key = category || ruleName
      if (key) options.add(key)
    })
    platformFindings.forEach((finding) => {
      const context = parsePlatformContext(finding.context)
      const ruleName = typeof context?.ruleName === 'string' ? context.ruleName : ''
      const key = ruleName || finding.category
      if (key) options.add(key)
    })
    return Array.from(options)
  }, [filteredSignals, platformFindings])
  const filteredFindings = useMemo(() => {
    const base = selectedGroup
      ? platformFindings.filter((finding) => {
        const context = parsePlatformContext(finding.context) || {}
        return resolveGroupName(context as Record<string, unknown>) === selectedGroup
      })
      : platformFindings
    if (!selectedRule) return base
    return base.filter((finding) => finding.category === selectedRule)
  }, [platformFindings, selectedGroup, selectedRule])
  const selectedFinding = selectedFindingIndex !== null ? filteredFindings[selectedFindingIndex] : null
  const selectedContext = selectedFinding ? parsePlatformContext(selectedFinding.context) : null
  const highlightResult = useMemo(
    () => resolveFindingHighlights(selectedFinding, selectedContext),
    [selectedFinding, selectedContext]
  )

  useEffect(() => {
    setSelectedFindingIndex(null)
  }, [selectedRule, selectedGroup])

  const runTest = async () => {
    if (!text.trim()) {
      setError('请先输入测试文本')
      return
    }
    setError('')
    setLoading(true)
    try {
      const resp = await apiPost<{ ok: boolean; data: { signals: RiskSignal[]; findings: MachineReviewFinding[] } }>(
        '/api/platform-machine-review/test',
        { segments: [{ source: 'TEXT', text }] }
      )
      setSignals(resp.data?.signals || [])
      setFindings(resp.data?.findings || [])
      setSelectedRule(null)
      setSelectedFindingIndex(null)
    } catch (e) {
      setError(String((e as Error).message || e))
      setSignals([])
      setFindings([])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="sectionTitle">风险要素测试器</div>
      <div className="small" style={{ marginBottom: 8 }}>
        用于快速验证平台风险要素命中效果（仅影响平台规则，不与租户敏感要素混用）。
      </div>
      <div className="small" style={{ marginBottom: 8 }}>
        平台规则版本：{activeVersion || '-'}
      </div>
      {error && <div className="small" style={{ color: '#BF2600', marginBottom: 8 }}>{error}</div>}
      <div style={{ display: 'grid', gap: 8 }}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder="输入待测试文本"
        />
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="primary" onClick={runTest} disabled={loading || !text.trim()}>
            {loading ? '测试中…' : '运行测试'}
          </button>
          <select
            value={selectedGroup ?? ''}
            onChange={(e) => setSelectedGroup(e.target.value || null)}
            disabled={groupOptions.length === 0}
          >
            <option value="">分组筛选（预留）</option>
            {groupOptions.map((group) => (
              <option key={group} value={group}>{group}</option>
            ))}
          </select>
          <select
            value={selectedRule ?? ''}
            onChange={(e) => setSelectedRule(e.target.value || null)}
            disabled={ruleOptions.length === 0}
          >
            <option value="">规则筛选（预留）</option>
            {ruleOptions.map((rule) => (
              <option key={rule} value={rule}>{rule}</option>
            ))}
          </select>
        </div>
      </div>
      <div style={{ marginTop: 12, display: 'grid', gap: 12 }}>
        <div className="card" style={{ background: '#F7F8FA' }}>
          <div className="subTitle">Signals</div>
          {loading && <div className="small">加载中…</div>}
          {!loading && filteredSignals.length === 0 && <div className="small">暂无命中信号。</div>}
          {!loading && filteredSignals.length > 0 && (
            <div style={{ display: 'grid', gap: 6 }}>
              {filteredSignals.map((signal, index) => {
                const evidence = parsePlatformEvidence(signal.evidence)
                const category = typeof evidence?.category === 'string' ? evidence.category : signal.dimension
                const active = selectedRule === category
                return (
                  <button
                    key={`platform-signal-${index}-${category}`}
                    className={active ? 'primary' : ''}
                    onClick={() => setSelectedRule((prev) => (prev === category ? null : category))}
                    style={{ textAlign: 'left' }}
                  >
                    {category}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="card" style={{ background: '#F7F8FA' }}>
          <div className="subTitle">Findings</div>
          {loading && <div className="small">加载中…</div>}
          {!loading && filteredFindings.length === 0 && (
            <div className="small">{selectedRule ? '暂无匹配的平台命中' : '暂无命中结果。'}</div>
          )}
          {!loading && filteredFindings.length > 0 && (
            <div style={{ display: 'grid', gap: 8 }}>
              {filteredFindings.map((finding, index) => {
                const context = parsePlatformContext(finding.context)
                const ruleName = context?.ruleName || finding.category
                const active = selectedFindingIndex === index
                return (
                  <button
                    key={`platform-finding-${index}`}
                    className={active ? 'primary' : ''}
                    onClick={() => setSelectedFindingIndex(active ? null : index)}
                    style={{ textAlign: 'left' }}
                  >
                    {ruleName} · {finding.term}{finding.variant ? ` / ${finding.variant}` : ''} · {finding.source}
                  </button>
                )
              })}
            </div>
          )}
          {selectedFinding && (
            <div style={{ marginTop: 8 }}>
              <div className="small">{renderHighlightedText(text, highlightResult.highlights)}</div>
              {highlightResult.missingCoordinates && (
                <div className="small" style={{ color: '#8C8C8C', marginTop: 4 }}>
                  缺少定位坐标，已降级为纯文本展示。
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function PlatformAssetOverview({
  loading,
  error,
  groups,
  publishes,
  stats,
  records,
}: {
  loading: boolean
  error: string
  groups: MatrixGroup[]
  publishes: PublishItem[]
  stats: PublishStats | null
  records: PublishRecord[]
}) {
  const groupCount = groups.length
  const anchorCount = groups.reduce((acc, group) => acc + (group.anchors?.length ?? 0), 0)
  const contextCount = groups.reduce((acc, group) => acc + (group.contexts?.length ?? 0), 0)
  const ruleCount = groups.filter((group) => Boolean(group.rule)).length
  const activePublish = publishes.find((item) => item.active)
  const [selectedRecord, setSelectedRecord] = useState<PublishRecord | null>(null)
  const [copyMsg, setCopyMsg] = useState('')
  const latestRecordItems = records.slice(0, 12)

  const handleCopyVersion = async (version?: string | null) => {
    if (!version) return
    try {
      await navigator.clipboard.writeText(version)
      setCopyMsg('已复制版本号')
    } catch {
      setCopyMsg('复制失败')
    }
  }

  const recordTypeLabel = (type: PublishRecord['type']) => (type === 'PUBLISH' ? '发布' : '分发')

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {selectedRecord && (
        <div className="modalMask" onMouseDown={() => setSelectedRecord(null)}>
          <div
            className="card"
            style={{ width: 380, marginLeft: 'auto', height: '100%', borderRadius: 0 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="sectionTitle">记录详情</div>
              <button type="button" onClick={() => setSelectedRecord(null)}>关闭</button>
            </div>
            <div className="small" style={{ marginTop: 8 }}>
              类型：{recordTypeLabel(selectedRecord.type)} · 状态：{formatStatus(selectedRecord.status)}
            </div>
            <div className="small" style={{ marginTop: 6 }}>
              时间：{formatTimestamp(selectedRecord.occurredAt)}
            </div>
            <div className="small" style={{ marginTop: 6 }}>
              版本：{selectedRecord.version || '-'}
            </div>
            {selectedRecord.tenantId && (
              <div className="small" style={{ marginTop: 6 }}>
                租户：{selectedRecord.tenantId}
              </div>
            )}
            <div className="small" style={{ marginTop: 6 }}>
              备注：{selectedRecord.note || selectedRecord.operator || '-'}
            </div>
            <div className="card" style={{ marginTop: 12, background: '#F7F8FA' }}>
              <div className="subTitle">版本摘要（当前规则）</div>
              <div className="small" style={{ marginTop: 6 }}>
                矩阵组：{groupCount} · Anchors：{anchorCount} · Contexts：{contextCount} · 规则数：{ruleCount}
              </div>
            </div>
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 12, alignItems: 'center' }}>
              {copyMsg && <div className="small">{copyMsg}</div>}
              <button className="primary" type="button" onClick={() => handleCopyVersion(selectedRecord.version)}>
                复制版本号
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="card">
        <div className="sectionTitle">资产概览</div>
        <div className="small" style={{ marginBottom: 8 }}>
          风险要素（平台）资产数量与发布状态汇总。
        </div>
        {loading && <div className="small">加载中…</div>}
        {!loading && error && <div className="small" style={{ color: '#BF2600' }}>{error}</div>}
        {!loading && !error && (
          <div className="configGrid" style={{ marginTop: 12 }}>
            <div>
              <div className="small">矩阵组</div>
              <div style={{ marginTop: 8, fontWeight: 700 }}>{groupCount}</div>
            </div>
            <div>
              <div className="small">Anchors</div>
              <div style={{ marginTop: 8, fontWeight: 700 }}>{anchorCount}</div>
            </div>
            <div>
              <div className="small">Contexts</div>
              <div style={{ marginTop: 8, fontWeight: 700 }}>{contextCount}</div>
            </div>
            <div>
              <div className="small">规则数</div>
              <div style={{ marginTop: 8, fontWeight: 700 }}>{ruleCount}</div>
            </div>
            <div>
              <div className="small">当前生效版本</div>
              <div style={{ marginTop: 8 }}>{activePublish?.version || '-'}</div>
            </div>
            <div>
              <div className="small">最近发布</div>
              <div style={{ marginTop: 8 }}>
                {formatStatus(stats?.lastPublish.status)} · {formatTimestamp(stats?.lastPublish.at)}
              </div>
            </div>
            <div>
              <div className="small">最近分发</div>
              <div style={{ marginTop: 8 }}>
                {formatStatus(stats?.lastDistribute.status)} · {formatTimestamp(stats?.lastDistribute.at)}
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="card" style={{ background: '#EEF4FF', borderColor: '#B3CFFF' }}>
        <div className="sectionTitle">运营统计（近 7 天）</div>
        <div className="small" style={{ marginBottom: 8 }}>
          统计来自平台发布与分发记录，便于跟踪运营节奏。
        </div>
        {loading && <div className="small">加载中…</div>}
        {!loading && error && <div className="small" style={{ color: '#BF2600' }}>{error}</div>}
        {!loading && !error && (
          <div className="configGrid" style={{ marginTop: 12 }}>
            <div>
              <div className="small">最近 7 天 publish 次数</div>
              <div style={{ marginTop: 8, fontWeight: 700, fontSize: 22 }}>{stats?.last7DaysPublishCount ?? 0}</div>
            </div>
            <div>
              <div className="small">最近 7 天 distribute 次数</div>
              <div style={{ marginTop: 8, fontWeight: 700, fontSize: 22 }}>{stats?.last7DaysDistributeCount ?? 0}</div>
            </div>
            <div>
              <div className="small">最近一次 publish</div>
              <div style={{ marginTop: 8 }}>
                {formatStatus(stats?.lastPublish.status)} · {formatTimestamp(stats?.lastPublish.at)}
              </div>
            </div>
            <div>
              <div className="small">最近一次 distribute</div>
              <div style={{ marginTop: 8 }}>
                {formatStatus(stats?.lastDistribute.status)} · {formatTimestamp(stats?.lastDistribute.at)}
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="card" style={{ borderColor: '#D6E4FF' }}>
        <div className="sectionTitle">发布 / 分发记录</div>
        <div className="small" style={{ marginBottom: 8 }}>
          最近记录（{latestRecordItems.length} 条），点击查看版本详情。
        </div>
        {loading && <div className="small">加载中…</div>}
        {!loading && error && <div className="small" style={{ color: '#BF2600' }}>{error}</div>}
        {!loading && !error && (
          <div style={{ overflowX: 'auto' }}>
            <table className="table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>类型</th>
                  <th style={{ textAlign: 'left' }}>时间</th>
                  <th style={{ textAlign: 'left' }}>状态</th>
                  <th style={{ textAlign: 'left' }}>版本号</th>
                  <th style={{ textAlign: 'left' }}>备注/操作者</th>
                </tr>
              </thead>
              <tbody>
                {latestRecordItems.length === 0 && (
                  <tr>
                    <td colSpan={5} className="small">暂无发布/分发记录</td>
                  </tr>
                )}
                {latestRecordItems.map((record) => (
                  <tr key={record.id}>
                    <td>{recordTypeLabel(record.type)}</td>
                    <td>{formatTimestamp(record.occurredAt)}</td>
                    <td>{formatStatus(record.status)}</td>
                    <td>
                      <button className="ghostButton" onClick={() => {
                        setCopyMsg('')
                        setSelectedRecord(record)
                      }}>
                        {record.version || '-'}
                      </button>
                    </td>
                    <td>{record.note || record.operator || record.tenantId || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function PlatformPublishPanel({
  publishes,
  stats,
  onRefresh,
  canManage,
}: {
  publishes: PublishItem[]
  stats: PublishStats | null
  onRefresh: () => Promise<void>
  canManage: boolean
}) {
  const [publishVersion, setPublishVersion] = useState('')
  const [publishNote, setPublishNote] = useState('')
  const [tenantId, setTenantId] = useState('')
  const [publishId, setPublishId] = useState<number | ''>('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const activePublish = publishes.find((item) => item.active)

  const handlePublish = async () => {
    setSubmitting(true)
    setError('')
    setMessage('')
    try {
      await apiPost('/api/platform/sensitive-matrix/publish', {
        version: publishVersion.trim() || undefined,
        note: publishNote.trim() || undefined,
      })
      setPublishVersion('')
      setPublishNote('')
      setMessage('已触发发布')
      await onRefresh()
    } catch (err) {
      setError(String((err as Error).message || err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleDistribute = async () => {
    if (!tenantId.trim()) {
      setError('请填写租户标识')
      return
    }
    setSubmitting(true)
    setError('')
    setMessage('')
    try {
      await apiPost('/api/platform/sensitive-matrix/distribute', {
        tenantId: tenantId.trim(),
        publishId: publishId || undefined,
      })
      setTenantId('')
      setMessage('已触发分发')
      await onRefresh()
    } catch (err) {
      setError(String((err as Error).message || err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="card">
      <div className="sectionTitle">发布与分发</div>
      <div className="small" style={{ marginBottom: 8 }}>
        平台基线发布/分发统一入口，展示最近执行结果。
      </div>
      {error && <div className="small" style={{ color: '#BF2600', marginBottom: 8 }}>{error}</div>}
      {message && <div className="small" style={{ color: '#216E4E', marginBottom: 8 }}>{message}</div>}
      <div className="card" style={{ background: '#F7F8FA', marginBottom: 12 }}>
        <div className="subTitle">发布基线</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input
            placeholder="版本号（可选）"
            value={publishVersion}
            onChange={(e) => setPublishVersion(e.target.value)}
            disabled={!canManage || submitting}
          />
          <input
            placeholder="发布说明"
            value={publishNote}
            onChange={(e) => setPublishNote(e.target.value)}
            disabled={!canManage || submitting}
          />
          <button onClick={handlePublish} disabled={!canManage || submitting}>发布</button>
          <div className="small">
            最近发布：{formatStatus(stats?.lastPublish.status)} · {formatTimestamp(stats?.lastPublish.at)}
          </div>
          {activePublish && <div className="small">当前生效版本：{activePublish.version}</div>}
        </div>
      </div>
      <div className="card" style={{ background: '#F7F8FA' }}>
        <div className="subTitle">分发到租户</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input
            placeholder="租户标识"
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value)}
            disabled={!canManage || submitting}
          />
          <select
            value={publishId}
            onChange={(e) => setPublishId(Number(e.target.value))}
            disabled={!canManage || submitting}
          >
            <option value="">选择发布版本</option>
            {publishes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.version}{item.active ? '（当前）' : ''}
              </option>
            ))}
          </select>
          <button onClick={handleDistribute} disabled={!canManage || submitting}>分发</button>
          <div className="small">
            最近分发：{formatStatus(stats?.lastDistribute.status)} · {formatTimestamp(stats?.lastDistribute.at)}
          </div>
        </div>
      </div>
    </div>
  )
}

function SensitiveMatrixPanel({ scope, canManage }: { scope: Scope; canManage: boolean }) {
  const apiBase = scope === 'user' ? '/api/user/sensitive-matrix' : '/api/platform/sensitive-matrix'
  const [groups, setGroups] = useState<MatrixGroup[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [createName, setCreateName] = useState('')
  const [createDesc, setCreateDesc] = useState('')
  const [createEnabled, setCreateEnabled] = useState(true)
  const [anchorText, setAnchorText] = useState('')
  const [contextText, setContextText] = useState('')
  const [slop, setSlop] = useState(0)
  const [ruleEnabled, setRuleEnabled] = useState(true)
  const [publishes, setPublishes] = useState<PublishItem[]>([])
  const [publishVersion, setPublishVersion] = useState('')
  const [publishNote, setPublishNote] = useState('')
  const [tenantId, setTenantId] = useState('')
  const [publishId, setPublishId] = useState<number | ''>('')
  const [compileMsg, setCompileMsg] = useState('')

  const selected = useMemo(() => groups.find((g) => g.id === selectedId) || null, [groups, selectedId])

  const loadGroups = async () => {
    setLoading(true)
    setErr('')
    try {
      const resp = await apiGet<{ items: MatrixGroup[] }>(`${apiBase}/groups`)
      setGroups(resp.items || [])
      setSelectedId((prev) => {
        if (resp.items?.some((g) => g.id === prev)) return prev
        return resp.items?.[0]?.id ?? null
      })
    } catch (e) {
      setErr(String((e as Error).message || e))
    } finally {
      setLoading(false)
    }
  }

  const loadPublishes = async () => {
    if (scope !== 'platform') return
    try {
      const resp = await apiGet<PublishSummaryResponse>(`${apiBase}/publishes`)
      setPublishes(resp.items || [])
      setPublishId((prev) => {
        if (prev) return prev
        return resp.items?.[0]?.id ?? ''
      })
    } catch {
      setPublishes([])
    }
  }

  useEffect(() => {
    loadGroups()
    loadPublishes()
  }, [apiBase])

  useEffect(() => {
    if (!selected) return
    setSlop(selected.rule?.slop ?? 0)
    setRuleEnabled(selected.rule?.enabled ?? true)
  }, [selected])

  const handleCreateGroup = async () => {
    if (!createName.trim()) {
      setErr('请填写矩阵组名称')
      return
    }
    setErr('')
    const resp = await apiPost<{ item: MatrixGroup }>(`${apiBase}/groups`, {
      name: createName.trim(),
      description: createDesc.trim() || null,
      enabled: createEnabled,
    })
    setCreateName('')
    setCreateDesc('')
    setCreateEnabled(true)
    await loadGroups()
    if (resp.item?.id) setSelectedId(resp.item.id)
  }

  const handleUpdateGroup = async () => {
    if (!selected) return
    await apiPut(`${apiBase}/groups/${selected.id}`, {
      name: selected.name,
      description: selected.description ?? null,
      enabled: selected.enabled,
    })
    await loadGroups()
  }

  const handleDeleteGroup = async (id: number) => {
    if (!confirm('确认删除该矩阵组？')) return
    await apiDelete(`${apiBase}/groups/${id}`)
    await loadGroups()
  }

  const handleAddAnchor = async () => {
    if (!selected || !anchorText.trim()) return
    await apiPost(`${apiBase}/groups/${selected.id}/anchors`, { term: anchorText.trim() })
    setAnchorText('')
    await loadGroups()
  }

  const handleAddContext = async () => {
    if (!selected || !contextText.trim()) return
    await apiPost(`${apiBase}/groups/${selected.id}/contexts`, { term: contextText.trim() })
    setContextText('')
    await loadGroups()
  }

  const handleDeleteAnchor = async (anchorId: number) => {
    if (!selected) return
    await apiDelete(`${apiBase}/groups/${selected.id}/anchors/${anchorId}`)
    await loadGroups()
  }

  const handleDeleteContext = async (contextId: number) => {
    if (!selected) return
    await apiDelete(`${apiBase}/groups/${selected.id}/contexts/${contextId}`)
    await loadGroups()
  }

  const handleSaveRule = async () => {
    if (!selected) return
    await apiPut(`${apiBase}/groups/${selected.id}/rule`, { slop, enabled: ruleEnabled })
    await loadGroups()
  }

  const handleCompile = async () => {
    setCompileMsg('')
    const resp = await apiPost<{ compiledAt: string }>(`${apiBase}/compile-or-apply`, {})
    setCompileMsg(`已编译生效：${resp.compiledAt}`)
  }

  const handlePublish = async () => {
    const resp = await apiPost<{ item: PublishItem }>(`${apiBase}/publish`, {
      version: publishVersion.trim() || undefined,
      note: publishNote.trim() || undefined,
    })
    setPublishVersion('')
    setPublishNote('')
    await loadPublishes()
    setCompileMsg(`已发布版本：${resp.item.version}`)
  }

  const handleDistribute = async () => {
    if (!tenantId.trim()) {
      setErr('请填写租户标识')
      return
    }
    setErr('')
    await apiPost(`${apiBase}/distribute`, {
      tenantId: tenantId.trim(),
      publishId: publishId || undefined,
    })
    setTenantId('')
    setCompileMsg('已分发至租户')
  }

  const activePublish = publishes.find((p) => p.active)

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="sectionTitle">矩阵规则（V2）</div>
      <div className="small" style={{ marginBottom: 8 }}>
        维护 Group/Anchor/Context 组合规则及 Slop 参数，支持机审矩阵化命中。
      </div>
      {err && <div className="small" style={{ color: '#BF2600', marginBottom: 8 }}>{err}</div>}
      <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <input
          placeholder="矩阵组名称"
          value={createName}
          onChange={(e) => setCreateName(e.target.value)}
          disabled={!canManage}
        />
        <input
          placeholder="描述（可选）"
          value={createDesc}
          onChange={(e) => setCreateDesc(e.target.value)}
          disabled={!canManage}
        />
        <label className="row" style={{ gap: 6 }}>
          <input type="checkbox" checked={createEnabled} onChange={(e) => setCreateEnabled(e.target.checked)} disabled={!canManage} />
          启用
        </label>
        <button className="primary" onClick={handleCreateGroup} disabled={!canManage}>
          新增矩阵组
        </button>
        <button onClick={loadGroups} disabled={loading}>刷新</button>
      </div>

      <table>
        <thead>
          <tr>
            <th>矩阵组</th>
            <th>Anchor 数</th>
            <th>Context 数</th>
            <th>Slop</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {groups.length === 0 ? (
            <tr>
              <td colSpan={6} className="small">暂无矩阵组</td>
            </tr>
          ) : (
            groups.map((item) => (
              <tr key={item.id}>
                <td>{item.name}</td>
                <td>{item.anchors.length}</td>
                <td>{item.contexts.length}</td>
                <td>{item.rule?.slop ?? 0}</td>
                <td>{item.enabled ? '启用' : '停用'}</td>
                <td className="row" style={{ gap: 6 }}>
                  <button onClick={() => setSelectedId(item.id)}>编辑</button>
                  <button onClick={() => handleDeleteGroup(item.id)} disabled={!canManage}>删除</button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {selected && (
        <div className="card" style={{ marginTop: 12, background: '#F7F8FA' }}>
          <div className="subTitle">矩阵组详情：{selected.name}</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <input
              value={selected.name}
              onChange={(e) => {
                setGroups((prev) => prev.map((g) => (g.id === selected.id ? { ...g, name: e.target.value } : g)))
              }}
              disabled={!canManage}
            />
            <input
              value={selected.description ?? ''}
              placeholder="描述"
              onChange={(e) => {
                setGroups((prev) => prev.map((g) => (g.id === selected.id ? { ...g, description: e.target.value } : g)))
              }}
              disabled={!canManage}
            />
            <label className="row" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={selected.enabled}
                onChange={(e) => {
                  setGroups((prev) => prev.map((g) => (g.id === selected.id ? { ...g, enabled: e.target.checked } : g)))
                }}
                disabled={!canManage}
              />
              启用
            </label>
            <button onClick={handleUpdateGroup} disabled={!canManage}>保存矩阵组</button>
          </div>

          <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <input
              placeholder="新增 Anchor"
              value={anchorText}
              onChange={(e) => setAnchorText(e.target.value)}
              disabled={!canManage}
            />
            <button onClick={handleAddAnchor} disabled={!canManage}>添加 Anchor</button>
            <input
              placeholder="新增 Context"
              value={contextText}
              onChange={(e) => setContextText(e.target.value)}
              disabled={!canManage}
            />
            <button onClick={handleAddContext} disabled={!canManage}>添加 Context</button>
          </div>

          <div className="row" style={{ gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div>
              <div className="small">Anchors</div>
              {selected.anchors.length === 0 ? (
                <div className="small">暂无 Anchor</div>
              ) : (
                selected.anchors.map((anchor) => (
                  <div key={anchor.id} className="row" style={{ gap: 6 }}>
                    <span>{anchor?.term ?? '-'}</span>
                    <button onClick={() => handleDeleteAnchor(anchor.id)} disabled={!canManage}>移除</button>
                  </div>
                ))
              )}
            </div>
            <div>
              <div className="small">Contexts</div>
              {selected.contexts.length === 0 ? (
                <div className="small">暂无 Context</div>
              ) : (
                selected.contexts.map((context) => (
                  <div key={context.id} className="row" style={{ gap: 6 }}>
                    <span>{context?.term ?? '-'}</span>
                    <button onClick={() => handleDeleteContext(context.id)} disabled={!canManage}>移除</button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <input
              type="number"
              min={0}
              value={slop}
              onChange={(e) => setSlop(Number(e.target.value))}
              disabled={!canManage}
              style={{ width: 120 }}
            />
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={ruleEnabled} onChange={(e) => setRuleEnabled(e.target.checked)} disabled={!canManage} />
              规则启用
            </label>
            <button onClick={handleSaveRule} disabled={!canManage}>保存规则参数</button>
          </div>
        </div>
      )}

      {scope === 'user' ? (
        <div className="row" style={{ marginTop: 12, gap: 8 }}>
          <button onClick={handleCompile} disabled={!canManage}>编译/生效矩阵规则</button>
          {compileMsg && <div className="small">{compileMsg}</div>}
        </div>
      ) : (
        <div style={{ marginTop: 12 }}>
          <div className="card" style={{ background: '#F7F8FA', marginBottom: 12 }}>
            <div className="subTitle">平台基线发布</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <input
                placeholder="版本号（可选）"
                value={publishVersion}
                onChange={(e) => setPublishVersion(e.target.value)}
                disabled={!canManage}
              />
              <input
                placeholder="发布说明"
                value={publishNote}
                onChange={(e) => setPublishNote(e.target.value)}
                disabled={!canManage}
              />
              <button onClick={handlePublish} disabled={!canManage}>发布基线</button>
              {activePublish && <span className="small">当前生效版本：{activePublish.version}</span>}
            </div>
          </div>
          <div className="card" style={{ background: '#F7F8FA' }}>
            <div className="subTitle">分发到租户</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <input
                placeholder="租户标识"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                disabled={!canManage}
              />
              <select value={publishId} onChange={(e) => setPublishId(Number(e.target.value))} disabled={!canManage}>
                <option value="">选择发布版本</option>
                {publishes.map((item) => (
                  <option key={item.id} value={item.id}>{item.version}{item.active ? '（当前）' : ''}</option>
                ))}
              </select>
              <button onClick={handleDistribute} disabled={!canManage}>分发</button>
              {compileMsg && <span className="small">{compileMsg}</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function RiskFactorsBase({
  scope,
  activeTab,
  onTabChange,
}: {
  scope: Scope
  activeTab?: TabKey
  onTabChange?: (tab: TabKey) => void
}) {
  const me = getStoredUser()
  const canManage = scope === 'platform' ? me?.role === 'ADMIN' : me?.role === 'TENANT_ADMIN'
  const [tab, setTab] = useState<TabKey>(activeTab ?? 'content')
  const [userSubjectData, setUserSubjectData] = useState<SubjectFactor[]>(userSubjectFactors)
  const [userTopicData, setUserTopicData] = useState<TopicFactor[]>(userTopicFactors)
  const [userListData, setUserListData] = useState<ListConfig[]>(userLists)
  const [termGroups, setTermGroups] = useState<TermGroup[]>(userTermGroups)
  const [patterns, setPatterns] = useState<PatternConfig[]>(userPatterns)
  const [selectedListId, setSelectedListId] = useState<number | null>(userLists[0]?.id ?? null)
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(userTermGroups[0]?.id ?? null)
  const [subjectDraft, setSubjectDraft] = useState({
    subjectType: '作者',
    name: '',
    role: '',
    riskLevel: '高',
    reasons: '',
  })
  const [topicDraft, setTopicDraft] = useState({
    topic: '',
    description: '',
    riskLevel: '高',
    linkedRules: '',
  })
  const [listDraft, setListDraft] = useState({
    name: '',
    listType: '黑名单',
    ruleAction: '禁止' as ListRuleAction,
    status: '启用',
  })
  const [bookDraft, setBookDraft] = useState({
    isbn: '',
    title: '',
    author: '',
    publisher: '',
    publishDate: '',
  })
  const [subjectExportFormat, setSubjectExportFormat] = useState<'csv' | 'excel'>('excel')
  const [topicExportFormat, setTopicExportFormat] = useState<'csv' | 'excel'>('excel')
  const [listExportFormat, setListExportFormat] = useState<'csv' | 'excel'>('excel')
  const subjectFileRef = useRef<HTMLInputElement | null>(null)
  const topicFileRef = useRef<HTMLInputElement | null>(null)
  const listFileRef = useRef<HTMLInputElement | null>(null)
  const [subjectTypeFilter, setSubjectTypeFilter] = useState('全部')
  const [subjectQuery, setSubjectQuery] = useState('')
  const [contentQuery, setContentQuery] = useState('')
  const [topicQuery, setTopicQuery] = useState('')
  const [configQuery, setConfigQuery] = useState('')
  const [listQuery, setListQuery] = useState('')
  const [bookQuery, setBookQuery] = useState('')
  const [groupQuery, setGroupQuery] = useState('')
  const [groupDraft, setGroupDraft] = useState({ name: '', description: '' })
  const [memberQuery, setMemberQuery] = useState('')
  const [termSearchResults, setTermSearchResults] = useState<TermSummary[]>([])
  const [termSearchLoading, setTermSearchLoading] = useState(false)
  const [termSearchError, setTermSearchError] = useState<string | null>(null)
  const [groupsLoading, setGroupsLoading] = useState(false)
  const [groupsError, setGroupsError] = useState<string | null>(null)
  const [patternsLoading, setPatternsLoading] = useState(false)
  const [patternsError, setPatternsError] = useState<string | null>(null)
  const [groupMutating, setGroupMutating] = useState(false)
  const [patternMutating, setPatternMutating] = useState(false)
  const [patternModalOpen, setPatternModalOpen] = useState(false)
  const [patternEditing, setPatternEditing] = useState<PatternConfig | null>(null)
  const [patternTestOpen, setPatternTestOpen] = useState(false)
  const [patternTestText, setPatternTestText] = useState('ISBN: 978-7-302-00001-9 / 书名: 示例内容 / 作者: 张某 / 出版社: 某出版社')
  const [patternTestLoading, setPatternTestLoading] = useState(false)
  const [patternTestError, setPatternTestError] = useState<string | null>(null)
  const [patternTestFindings, setPatternTestFindings] = useState<PatternTestFinding[]>([])
  const [patternTestSignals, setPatternTestSignals] = useState<PatternTestSignal[]>([])
  const [patternTestIds, setPatternTestIds] = useState<number[] | undefined>(undefined)
  const [patternDraft, setPatternDraft] = useState<PatternDraft>({
    name: '',
    tag: '',
    type: 'simple_hit',
    enabled: true,
    score: 60,
    termGroupId: undefined,
    anchorGroupId: undefined,
    contextGroupId: undefined,
    distance: 20,
    scope: 'sentence',
  })
  const [subjectPage, setSubjectPage] = useState(1)
  const [contentPage, setContentPage] = useState(1)
  const [topicPage, setTopicPage] = useState(1)
  const [triggerPage, setTriggerPage] = useState(1)
  const [rulePage, setRulePage] = useState(1)
  const [listPage, setListPage] = useState(1)
  const [bookPage, setBookPage] = useState(1)
  const [platformGroups, setPlatformGroups] = useState<MatrixGroup[]>([])
  const [platformPublishes, setPlatformPublishes] = useState<PublishItem[]>([])
  const [platformPublishStats, setPlatformPublishStats] = useState<PublishStats | null>(null)
  const [platformPublishRecords, setPlatformPublishRecords] = useState<PublishRecord[]>([])
  const [platformSummaryLoading, setPlatformSummaryLoading] = useState(false)
  const [platformSummaryError, setPlatformSummaryError] = useState('')
  const [platformSection, setPlatformSection] = useState<'overview' | 'publish' | 'tester' | TabKey>(
    scope === 'platform' ? 'overview' : tab
  )

  const subjectFactors = scope === 'user' ? userSubjectData : platformSubjectFactors
  const contentFactors = scope === 'user' ? userContentFactors : platformContentFactors
  const topicFactors = scope === 'user' ? userTopicData : platformTopicFactors
  const triggerFields = scope === 'user' ? userTriggerFields : platformServiceConfigs
  const riskRules = scope === 'user' ? userRiskRules : platformRiskRules
  const reviewsBinding = scope === 'user' ? userReviewsBinding : platformReviewsBinding
  const currentTabLabels = scope === 'user' ? tabLabels : platformTabLabels
  const availableTabs: TabKey[] = scope === 'user'
    ? ['content', 'subject', 'topic', 'groups', 'patterns', 'list', 'config']
    : ['content', 'subject', 'topic', 'config']

  const platformMenuItems = useMemo(
    () => [
      { key: 'overview', label: '资产概览' },
      { key: 'publish', label: '发布与分发' },
      { key: 'tester', label: '测试器' },
    ],
    []
  )

  const activePublish = useMemo(
    () => platformPublishes.find((item) => item.active),
    [platformPublishes]
  )
  const showTabContent = true

  useEffect(() => {
    if (activeTab && activeTab !== tab) {
      setTab(activeTab)
    }
  }, [activeTab, tab])

  const loadPlatformSummary = async () => {
    if (scope !== 'platform') return
    setPlatformSummaryLoading(true)
    setPlatformSummaryError('')
    try {
      const [groupsResp, publishResp, recordsResp] = await Promise.all([
        apiGet<{ items: MatrixGroup[] }>('/api/platform/sensitive-matrix/groups'),
        apiGet<PublishSummaryResponse>('/api/platform/sensitive-matrix/publishes'),
        apiGet<{ items: PublishRecord[] }>('/api/platform/sensitive-matrix/records?limit=20'),
      ])
      setPlatformGroups(groupsResp.items || [])
      setPlatformPublishes(publishResp.items || [])
      setPlatformPublishStats(publishResp.stats || null)
      setPlatformPublishRecords(recordsResp.items || [])
    } catch (err) {
      setPlatformSummaryError(String((err as Error).message || err))
    } finally {
      setPlatformSummaryLoading(false)
    }
  }

  useEffect(() => {
    if (scope !== 'platform') return
    loadPlatformSummary()
  }, [scope])

  const handleTabChange = (next: TabKey) => {
    if (onTabChange) {
      onTabChange(next)
      return
    }
    setTab(next)
  }

  const handlePlatformSectionChange = (next: 'overview' | 'publish' | 'tester' | TabKey) => {
    setPlatformSection(next)
    if (availableTabs.includes(next as TabKey)) {
      setTab(next as TabKey)
    }
  }

  const filteredSubjects = useMemo(() => {
    return subjectFactors.filter((item) => (
      (subjectTypeFilter === '全部' || item.subjectType === subjectTypeFilter)
      && (includesSearch(item.name, subjectQuery)
      || includesSearch(item.subjectType, subjectQuery)
      || item.reasons.some((reason) => includesSearch(reason, subjectQuery)))
    ))
  }, [subjectFactors, subjectQuery, subjectTypeFilter])

  const filteredContentFactors = useMemo(() => {
    if (!contentQuery) return contentFactors
    return contentFactors.filter((item) => (
      includesSearch(item.word, contentQuery)
      || includesSearch(item.category, contentQuery)
      || ('ruleType' in item && includesSearch(item.ruleType, contentQuery))
      || ('matchStrategy' in item && includesSearch(item.matchStrategy, contentQuery))
      || item.reasons.some((reason) => includesSearch(reason, contentQuery))
    ))
  }, [contentQuery, contentFactors])

  const filteredTopicFactors = useMemo(() => {
    if (!topicQuery) return topicFactors
    return topicFactors.filter((item) => (
      includesSearch(item.topic, topicQuery)
      || includesSearch(item.description, topicQuery)
      || includesSearch(item.linkedRules, topicQuery)
    ))
  }, [topicQuery, topicFactors])

  const filteredTriggerFields = useMemo(() => {
    if (!configQuery) return triggerFields
    return triggerFields.filter((item) => (
      includesSearch(item.field, configQuery)
      || includesSearch(item.reason, configQuery)
      || includesSearch(item.impact, configQuery)
    ))
  }, [configQuery, triggerFields])

  const filteredRiskRules = useMemo(() => {
    if (!configQuery) return riskRules
    return riskRules.filter((item) => (
      includesSearch(item.rule, configQuery)
      || includesSearch(item.action, configQuery)
      || includesSearch(item.scope, configQuery)
    ))
  }, [configQuery, riskRules])

  const selectedList = useMemo(() => userListData.find((item) => item.id === selectedListId) || null, [selectedListId, userListData])
  const selectedGroup = useMemo(() => termGroups.find((item) => item.id === selectedGroupId) || null, [selectedGroupId, termGroups])

  const filteredLists = useMemo(() => {
    if (!listQuery) return userListData
    return userListData.filter((item) => (
      includesSearch(item.name, listQuery)
      || includesSearch(item.listType, listQuery)
      || includesSearch(item.ruleAction, listQuery)
    ))
  }, [listQuery, userListData])

  const filteredGroups = useMemo(() => {
    if (!groupQuery) return termGroups
    return termGroups.filter((item) => (
      includesSearch(item.name, groupQuery)
      || includesSearch(item.description ?? '', groupQuery)
      || item.members.some((member) => includesSearch(member?.term?.text ?? '', groupQuery))
    ))
  }, [groupQuery, termGroups])

  const filteredBookItems = useMemo(() => {
    if (!selectedList) return []
    if (!bookQuery) return selectedList.items
    return selectedList.items.filter((item) => (
      includesSearch(item.isbn, bookQuery)
      || includesSearch(item.title, bookQuery)
      || includesSearch(item.author, bookQuery)
      || includesSearch(item.publisher, bookQuery)
    ))
  }, [bookQuery, selectedList])

  const subjectRows = filteredSubjects.slice((subjectPage - 1) * pageSize, subjectPage * pageSize)
  const contentRows = filteredContentFactors.slice((contentPage - 1) * pageSize, contentPage * pageSize)
  const topicRows = filteredTopicFactors.slice((topicPage - 1) * pageSize, topicPage * pageSize)
  const triggerRows = filteredTriggerFields.slice((triggerPage - 1) * pageSize, triggerPage * pageSize)
  const ruleRows = filteredRiskRules.slice((rulePage - 1) * pageSize, rulePage * pageSize)
  const listRows = filteredLists.slice((listPage - 1) * pageSize, listPage * pageSize)
  const bookRows = filteredBookItems.slice((bookPage - 1) * pageSize, bookPage * pageSize)

  const handleAddFactor = (label: string) => {
    if (!canManage && scope === 'user') {
      alert('子账号仅可查看，无法维护敏感要素。')
      return
    }
    alert(`进入${label}新增流程（示意）`)
  }

  const handleBatchAction = (label: string, action: '导入' | '导出') => {
    if (!canManage && scope === 'user') {
      alert('子账号仅可查看，无法执行导入/导出。')
      return
    }
    alert(`${action}${label}（示意）`)
  }

  const subjectHeaders = ['主体名称', '主体类型', '角色', '风险等级', '风险原因标签']
  const topicHeaders = ['主题', '描述', '风险等级', '关联规则']
  const listItemHeaders = ['ISBN', '书名', '作者', '出版社', '出版时间']

  const handleSubjectSubmit = () => {
    if (!canManage) return
    if (!subjectDraft.name.trim()) {
      alert('请填写主体名称')
      return
    }
    const next: SubjectFactor = {
      name: subjectDraft.name.trim(),
      subjectType: subjectDraft.subjectType,
      role: subjectDraft.role.trim() || '-',
      riskLevel: subjectDraft.riskLevel,
      reasons: subjectDraft.reasons.split(/[,，]/).map((item) => item.trim()).filter(Boolean),
    }
    setUserSubjectData((prev) => [next, ...prev])
    setSubjectDraft((prev) => ({ ...prev, name: '', role: '', reasons: '' }))
    alert('主体要素已新增')
  }

  const handleTopicSubmit = () => {
    if (!canManage) return
    if (!topicDraft.topic.trim()) {
      alert('请填写主题名称')
      return
    }
    const next: TopicFactor = {
      topic: topicDraft.topic.trim(),
      description: topicDraft.description.trim(),
      riskLevel: topicDraft.riskLevel,
      linkedRules: topicDraft.linkedRules.trim(),
    }
    setUserTopicData((prev) => [next, ...prev])
    setTopicDraft((prev) => ({ ...prev, topic: '', description: '', linkedRules: '' }))
    alert('主题要素已新增')
  }

  const exportSubjects = (format: 'csv' | 'excel') => {
    const rows = subjectFactors.map((item) => [
      item.name,
      item.subjectType,
      item.role ?? '',
      item.riskLevel,
      item.reasons.join('，'),
    ])
    const sheet = buildWorksheet(subjectHeaders, rows)
    exportSheet(sheet, `主体要素_${new Date().toISOString().slice(0, 10)}.${format === 'csv' ? 'csv' : 'xlsx'}`, format)
  }

  const exportTopics = (format: 'csv' | 'excel') => {
    const rows = topicFactors.map((item) => [item.topic, item.description, item.riskLevel, item.linkedRules])
    const sheet = buildWorksheet(topicHeaders, rows)
    exportSheet(sheet, `主题要素_${new Date().toISOString().slice(0, 10)}.${format === 'csv' ? 'csv' : 'xlsx'}`, format)
  }

  const exportListItems = (format: 'csv' | 'excel') => {
    if (!selectedList) {
      alert('请先选择需要导出的名单')
      return
    }
    const rows = selectedList.items.map((item) => [
      item.isbn,
      item.title,
      item.author,
      item.publisher,
      item.publishDate,
    ])
    const sheet = buildWorksheet(listItemHeaders, rows)
    exportSheet(sheet, `${selectedList.name}_书目_${new Date().toISOString().slice(0, 10)}.${format === 'csv' ? 'csv' : 'xlsx'}`, format)
  }

  const downloadSubjectTemplate = (format: 'csv' | 'excel') => {
    const sheet = buildWorksheet(subjectHeaders, [])
    exportSheet(sheet, `主体要素导入模板.${format === 'csv' ? 'csv' : 'xlsx'}`, format)
  }

  const downloadTopicTemplate = (format: 'csv' | 'excel') => {
    const sheet = buildWorksheet(topicHeaders, [])
    exportSheet(sheet, `主题要素导入模板.${format === 'csv' ? 'csv' : 'xlsx'}`, format)
  }

  const downloadListTemplate = (format: 'csv' | 'excel') => {
    const sheet = buildWorksheet(listItemHeaders, [])
    exportSheet(sheet, `名单书目导入模板.${format === 'csv' ? 'csv' : 'xlsx'}`, format)
  }

  const handleSubjectImport = async (file?: File) => {
    if (!file) return
    try {
      const workbook = await readWorkbook(file)
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as (string | number)[][]
      const [headerRow, ...dataRows] = rows
      const headers = (headerRow ?? []).map(normalizeHeader)
      const getIndex = (label: string) => headers.findIndex((item) => item === label)
      const indexes = {
        name: getIndex('主体名称'),
        type: getIndex('主体类型'),
        role: getIndex('角色'),
        level: getIndex('风险等级'),
        reasons: getIndex('风险原因标签'),
      }
      const next = dataRows
        .map((row) => {
          const name = String(row[indexes.name] ?? '').trim()
          if (!name) return null
          return {
            name,
            subjectType: String(row[indexes.type] ?? '').trim() || '作者',
            role: String(row[indexes.role] ?? '').trim(),
            riskLevel: String(row[indexes.level] ?? '').trim() || '中',
            reasons: String(row[indexes.reasons] ?? '')
              .split(/[,，]/)
              .map((item) => item.trim())
              .filter(Boolean),
          } as SubjectFactor
        })
        .filter(Boolean) as SubjectFactor[]
      if (!next.length) {
        alert('未识别到有效的主体要素数据')
        return
      }
      setUserSubjectData((prev) => [...next, ...prev])
      alert(`主体要素导入完成：新增 ${next.length} 条`)
    } catch (error) {
      alert('主体要素导入失败，请检查文件格式')
    }
  }

  const handleTopicImport = async (file?: File) => {
    if (!file) return
    try {
      const workbook = await readWorkbook(file)
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as (string | number)[][]
      const [headerRow, ...dataRows] = rows
      const headers = (headerRow ?? []).map(normalizeHeader)
      const getIndex = (label: string) => headers.findIndex((item) => item === label)
      const indexes = {
        topic: getIndex('主题'),
        desc: getIndex('描述'),
        level: getIndex('风险等级'),
        rule: getIndex('关联规则'),
      }
      const next = dataRows
        .map((row) => {
          const topic = String(row[indexes.topic] ?? '').trim()
          if (!topic) return null
          return {
            topic,
            description: String(row[indexes.desc] ?? '').trim(),
            riskLevel: String(row[indexes.level] ?? '').trim() || '中',
            linkedRules: String(row[indexes.rule] ?? '').trim(),
          } as TopicFactor
        })
        .filter(Boolean) as TopicFactor[]
      if (!next.length) {
        alert('未识别到有效的主题要素数据')
        return
      }
      setUserTopicData((prev) => [...next, ...prev])
      alert(`主题要素导入完成：新增 ${next.length} 条`)
    } catch (error) {
      alert('主题要素导入失败，请检查文件格式')
    }
  }

  const handleListImport = async (file?: File) => {
    if (!file || !selectedList) return
    try {
      const workbook = await readWorkbook(file)
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as (string | number)[][]
      const [headerRow, ...dataRows] = rows
      const headers = (headerRow ?? []).map(normalizeHeader)
      const getIndex = (label: string) => headers.findIndex((item) => item === label)
      const indexes = {
        isbn: getIndex('ISBN'),
        title: getIndex('书名'),
        author: getIndex('作者'),
        publisher: getIndex('出版社'),
        date: getIndex('出版时间'),
      }
      const nextItems = dataRows
        .map((row) => {
          const isbn = String(row[indexes.isbn] ?? '').trim()
          const title = String(row[indexes.title] ?? '').trim()
          if (!isbn && !title) return null
          return {
            isbn,
            title,
            author: String(row[indexes.author] ?? '').trim(),
            publisher: String(row[indexes.publisher] ?? '').trim(),
            publishDate: String(row[indexes.date] ?? '').trim(),
          } as BookItem
        })
        .filter(Boolean) as BookItem[]
      if (!nextItems.length) {
        alert('未识别到有效的书目数据')
        return
      }
      setUserListData((prev) => prev.map((item) => (
        item.id === selectedList.id
          ? { ...item, items: [...nextItems, ...item.items], updatedAt: nowTimestamp() }
          : item
      )))
      alert(`书目导入完成：新增 ${nextItems.length} 条`)
    } catch (error) {
      alert('书目导入失败，请检查文件格式')
    }
  }

  const handleCreateList = () => {
    if (!canManage) return
    if (!listDraft.name.trim()) {
      alert('请填写名单名称')
      return
    }
    const next: ListConfig = {
      id: Math.max(0, ...userListData.map((item) => item.id)) + 1,
      name: listDraft.name.trim(),
      listType: listDraft.listType,
      ruleAction: listDraft.ruleAction,
      status: listDraft.status,
      updatedAt: nowTimestamp(),
      items: [],
    }
    setUserListData((prev) => [next, ...prev])
    setSelectedListId(next.id)
    setListDraft((prev) => ({ ...prev, name: '' }))
    alert('名单已创建')
  }

  const handleUpdateListRule = (ruleAction: ListRuleAction) => {
    if (!selectedList) return
    setUserListData((prev) => prev.map((item) => (
      item.id === selectedList.id ? { ...item, ruleAction, updatedAt: nowTimestamp() } : item
    )))
  }

  const handleAddBookItem = () => {
    if (!canManage || !selectedList) return
    if (!bookDraft.isbn.trim() && !bookDraft.title.trim()) {
      alert('请至少填写 ISBN 或书名')
      return
    }
    const next: BookItem = {
      isbn: bookDraft.isbn.trim(),
      title: bookDraft.title.trim(),
      author: bookDraft.author.trim(),
      publisher: bookDraft.publisher.trim(),
      publishDate: bookDraft.publishDate.trim(),
    }
    setUserListData((prev) => prev.map((item) => (
      item.id === selectedList.id ? { ...item, items: [next, ...item.items], updatedAt: nowTimestamp() } : item
    )))
    setBookDraft({ isbn: '', title: '', author: '', publisher: '', publishDate: '' })
    alert('书目已添加')
  }

  const createPatternDraft = (seed: Partial<PatternDraft> = {}): PatternDraft => ({
    name: '',
    tag: '',
    type: 'simple_hit',
    enabled: true,
    score: 60,
    termGroupId: termGroups[0]?.id,
    anchorGroupId: termGroups[0]?.id,
    contextGroupId: termGroups[1]?.id ?? termGroups[0]?.id,
    distance: 20,
    scope: 'sentence',
    ...seed,
  })

  const fetchGroups = async () => {
    if (scope !== 'user') return
    setGroupsLoading(true)
    setGroupsError(null)
    try {
      const resp = await apiGet<{ ok: boolean; data: { items: TermGroupApi[] } }>('/api/term-groups')
      const items = (resp?.data?.items ?? []).map((item) => ({
        ...item,
        members: item.members ?? [],
      }))
      setTermGroups(items)
      if (items.length && !selectedGroupId) {
        setSelectedGroupId(items[0].id)
      }
    } catch (error) {
      setGroupsError('加载 Groups 失败')
    } finally {
      setGroupsLoading(false)
    }
  }

  const fetchPatterns = async () => {
    if (scope !== 'user') return
    setPatternsLoading(true)
    setPatternsError(null)
    try {
      const resp = await apiGet<{ ok: boolean; data: { items: PatternApi[] } }>('/api/patterns')
      const items = resp?.data?.items ?? []
      setPatterns(items.map(patternFromApi))
    } catch (error) {
      setPatternsError('加载 Patterns 失败')
    } finally {
      setPatternsLoading(false)
    }
  }

  const handleCreateGroup = async () => {
    if (!canManage) {
      alert('子账号仅可查看，无法维护敏感词组。')
      return
    }
    const name = normalizeText(groupDraft.name)
    if (!name) {
      alert('请填写 Group 名称')
      return
    }
    setGroupMutating(true)
    try {
      const resp = await apiPost<{ ok: boolean; data: TermGroupApi }>('/api/term-groups', {
        name,
        description: normalizeText(groupDraft.description || ''),
      })
      if (resp?.data) {
        const nextGroup = { ...resp.data, members: resp.data.members ?? [] }
        setTermGroups((prev) => [nextGroup, ...prev])
        setSelectedGroupId(nextGroup.id)
      } else {
        await fetchGroups()
      }
      setGroupDraft({ name: '', description: '' })
    } catch (error) {
      alert('创建 Group 失败')
    } finally {
      setGroupMutating(false)
    }
  }

  const handleUpdateGroup = async () => {
    if (!selectedGroup) return
    const name = window.prompt('更新 Group 名称', selectedGroup.name)
    if (!name) return
    const description = window.prompt('更新描述（可选）', selectedGroup.description ?? '') ?? ''
    setGroupMutating(true)
    try {
      await apiPut(`/api/term-groups/${selectedGroup.id}`, {
        name: normalizeText(name),
        description: normalizeText(description),
      })
      await fetchGroups()
    } catch (error) {
      alert('更新 Group 失败')
    } finally {
      setGroupMutating(false)
    }
  }

  const handleDeleteGroup = async () => {
    if (!selectedGroup) return
    if (!window.confirm('确认删除该 Group 吗？')) return
    setGroupMutating(true)
    try {
      await apiDelete(`/api/term-groups/${selectedGroup.id}`)
      setTermGroups((prev) => prev.filter((item) => item.id !== selectedGroup.id))
      setSelectedGroupId((prev) => (prev === selectedGroup.id ? null : prev))
    } catch (error) {
      alert('删除 Group 失败')
    } finally {
      setGroupMutating(false)
    }
  }

  const handleAddMember = async (termId: number) => {
    if (!canManage) {
      alert('子账号仅可查看，无法维护敏感词组。')
      return
    }
    if (!selectedGroup) return
    setGroupMutating(true)
    try {
      const resp = await apiPost<{ ok: boolean; data: TermGroupApi }>(`/api/term-groups/${selectedGroup.id}/members`, {
        termId,
        action: 'add',
      })
      if (resp?.data) {
        const nextGroup = { ...resp.data, members: resp.data.members ?? [] }
        setTermGroups((prev) => prev.map((item) => (
          item.id === selectedGroup.id ? nextGroup : item
        )))
      } else {
        await fetchGroups()
      }
      setMemberQuery('')
    } catch (error) {
      alert('加入成员失败')
    } finally {
      setGroupMutating(false)
    }
  }

  const handleRemoveMember = async (termId: number) => {
    if (!canManage) {
      alert('子账号仅可查看，无法维护敏感词组。')
      return
    }
    if (!selectedGroup) return
    setGroupMutating(true)
    try {
      const resp = await apiPost<{ ok: boolean; data: TermGroupApi }>(`/api/term-groups/${selectedGroup.id}/members`, {
        termId,
        action: 'remove',
      })
      if (resp?.data) {
        const nextGroup = { ...resp.data, members: resp.data.members ?? [] }
        setTermGroups((prev) => prev.map((item) => (
          item.id === selectedGroup.id ? nextGroup : item
        )))
      } else {
        await fetchGroups()
      }
    } catch (error) {
      alert('移除成员失败')
    } finally {
      setGroupMutating(false)
    }
  }

  const openPatternBuilder = (pattern?: PatternConfig) => {
    if (pattern) {
      setPatternDraft(createPatternDraft({
        name: pattern.name,
        tag: pattern.tag,
        type: pattern.type,
        enabled: pattern.enabled,
        score: pattern.score,
        termGroupId: pattern.termGroupId,
        anchorGroupId: pattern.anchorGroupId,
        contextGroupId: pattern.contextGroupId,
        distance: pattern.distance ?? 20,
        scope: pattern.scope ?? 'sentence',
      }))
      setPatternEditing(pattern)
    } else {
      setPatternDraft(createPatternDraft())
      setPatternEditing(null)
    }
    setPatternModalOpen(true)
  }

  const handleSavePattern = async () => {
    if (!canManage) {
      alert('子账号仅可查看，无法维护 Pattern。')
      return
    }
    if (!patternDraft.name.trim()) {
      alert('请填写 Pattern 名称')
      return
    }
    if (!patternDraft.tag.trim()) {
      alert('请填写或选择 Tag')
      return
    }
    setPatternMutating(true)
    try {
      const payload = patternToApi(patternDraft)
      if (patternEditing) {
        await apiPut(`/api/patterns/${patternEditing.id}`, payload)
      } else {
        await apiPost('/api/patterns', payload)
      }
      await fetchPatterns()
      setPatternModalOpen(false)
    } catch (error) {
      alert('保存 Pattern 失败')
    } finally {
      setPatternMutating(false)
    }
  }

  const handleClosePatternBuilder = () => {
    setPatternModalOpen(false)
    setPatternEditing(null)
  }

  const handleDeletePattern = async (pattern: PatternConfig) => {
    if (!canManage) {
      alert('子账号仅可查看，无法维护 Pattern。')
      return
    }
    if (!window.confirm('确认删除该 Pattern 吗？')) return
    setPatternMutating(true)
    try {
      await apiDelete(`/api/patterns/${pattern.id}`)
      setPatterns((prev) => prev.filter((item) => item.id !== pattern.id))
    } catch (error) {
      alert('删除 Pattern 失败')
    } finally {
      setPatternMutating(false)
    }
  }

  const openPatternTest = (patternIds?: number[]) => {
    setPatternTestIds(patternIds)
    setPatternTestOpen(true)
    setPatternTestError(null)
    setPatternTestFindings([])
    setPatternTestSignals([])
  }

  const closePatternTest = () => {
    setPatternTestOpen(false)
    setPatternTestError(null)
  }

  const runPatternTest = async () => {
    if (!patternTestText.trim()) return
    setPatternTestLoading(true)
    setPatternTestError(null)
    try {
      const resp = await apiPost<{ ok: boolean; data: { signals: PatternTestSignal[]; findings: PatternTestFinding[] } }>(
        '/api/machine-review/test',
        {
          segments: [{ source: 'TEXT', text: patternTestText.trim() }],
          patternIds: patternTestIds,
        }
      )
      setPatternTestSignals(resp?.data?.signals ?? [])
      setPatternTestFindings(resp?.data?.findings ?? [])
    } catch (error) {
      setPatternTestError('规则测试失败')
    } finally {
      setPatternTestLoading(false)
    }
  }

  const resolveGroupName = (groupId?: number) => {
    if (!groupId) return '未选择'
    return termGroups.find((item) => item.id === groupId)?.name ?? '未选择'
  }

  const patternDescription = useMemo(() => {
    const scoreText = `评分 ${patternDraft.score}`
    const tagText = patternDraft.tag ? `标签 ${patternDraft.tag}` : '未设置标签'
    if (patternDraft.type === 'simple_hit') {
      return `当命中词组「${resolveGroupName(patternDraft.termGroupId)}」时，按${tagText}并${scoreText}。`
    }
    return `当锚点词组「${resolveGroupName(patternDraft.anchorGroupId)}」与上下文词组「${resolveGroupName(patternDraft.contextGroupId)}」在 ${patternDraft.scope} 范围内距离 ≤ ${patternDraft.distance} 时，按${tagText}并${scoreText}。`
  }, [patternDraft, termGroups])

  useEffect(() => {
    if (scope !== 'user') return
    fetchGroups()
    fetchPatterns()
  }, [scope])

  useEffect(() => {
    if (!memberQuery.trim()) {
      setTermSearchResults([])
      setTermSearchError(null)
      return
    }
    let active = true
    const run = async () => {
      setTermSearchLoading(true)
      setTermSearchError(null)
      try {
        const resp = await apiGet<{ ok: boolean; data: { items: TermSummary[] } }>(`/api/terms?query=${encodeURIComponent(memberQuery.trim())}`)
        if (!active) return
        setTermSearchResults(resp?.data?.items ?? [])
      } catch (error) {
        if (!active) return
        setTermSearchError('搜索词条失败')
      } finally {
        if (active) {
          setTermSearchLoading(false)
        }
      }
    }
    const timer = window.setTimeout(run, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [memberQuery])

  const handleCreateTerm = async () => {
    if (!canManage) {
      alert('子账号仅可查看，无法维护敏感词组。')
      return
    }
    if (!memberQuery.trim()) return
    try {
      const resp = await apiPost<{ ok: boolean; data: TermSummary }>('/api/terms', {
        text: normalizeText(memberQuery),
      })
      const termId = resp?.data?.id
      if (termId && selectedGroup) {
        await handleAddMember(termId)
      }
      setMemberQuery('')
    } catch (error) {
      alert('创建词条失败')
    }
  }

  useEffect(() => {
    setBookPage(1)
    setBookQuery('')
  }, [selectedListId])

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">{scope === 'user' ? '敏感要素管理' : '风险要素中心'}</div>
          <div className="small">
            {scope === 'user'
              ? '管理用户自建敏感词、敏感实体、主题与名单规则，用于支撑审读流程。'
              : '平台风险要素库与策略配置，用于增强机审引擎能力。'}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">与审读操作的关联逻辑</div>
        <ul className="small" style={{ marginTop: 6, paddingLeft: 18 }}>
          {reviewsBinding.map((item) => (
            <li key={item} style={{ marginBottom: 4 }}>{item}</li>
          ))}
        </ul>
      </div>

      {!canManage && scope === 'user' ? (
        <div className="card" style={{ borderColor: '#FFBDAD', color: '#BF2600' }}>
          当前账号为子账号，仅支持查看敏感要素与名单配置，无法新增或导入导出。
        </div>
      ) : null}

      {scope === 'platform' && (
        <div className="row" style={{ marginTop: 12, gap: 16, alignItems: 'flex-start' }}>
          <div className="card" style={{ minWidth: 200 }}>
            <div className="sectionTitle">二级菜单</div>
            <div className="small" style={{ marginTop: 6 }}>
              风险要素（平台）管理入口。
            </div>
            <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
              {platformMenuItems.map((item) => (
                <button
                  key={item.key}
                  className={platformSection === item.key ? 'primary' : ''}
                  onClick={() => handlePlatformSectionChange(item.key)}
                  style={{ textAlign: 'left' }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div style={{ flex: 1, display: 'grid', gap: 16 }}>
            {platformSection === 'overview' && (
              <PlatformAssetOverview
                loading={platformSummaryLoading}
                error={platformSummaryError}
                groups={platformGroups}
                publishes={platformPublishes}
                stats={platformPublishStats}
                records={platformPublishRecords}
              />
            )}
            {platformSection === 'publish' && (
              <PlatformPublishPanel
                publishes={platformPublishes}
                stats={platformPublishStats}
                onRefresh={loadPlatformSummary}
                canManage={canManage}
              />
            )}
            {platformSection === 'tester' && (
              <PlatformRiskTester activeVersion={activePublish?.version} />
            )}
          </div>
        </div>
      )}

      <div className="tabs" style={{ marginTop: 12 }}>
        {availableTabs.map((item) => (
          <button key={item} className={`tab ${tab === item ? 'active' : ''}`} onClick={() => handleTabChange(item)}>
            {currentTabLabels[item]}
          </button>
        ))}
      </div>

      {showTabContent && tab === 'subject' && (
        <div className="card">
          <div className="sectionTitle">{scope === 'user' ? '主体要素' : '平台敏感实体/知识库'}</div>
          <div className="small" style={{ marginBottom: 8 }}>
            {scope === 'user'
              ? '作者/编者、出版机构的风险画像将随审读任务自动绑定。'
              : '平台高风险人物、组织、事件作为增强识别基线，仅在平台机审启用后参与检测。'}
          </div>
          <div className="small" style={{ color: '#5E6C84', marginBottom: 8 }}>
            当前主体要素仍为前端模板展示，后端接口接入中。
          </div>
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {scope === 'user' ? (
                <>
                  <button onClick={() => subjectFileRef.current?.click()} disabled={!canManage}>导入主体要素</button>
                  <button onClick={() => exportSubjects(subjectExportFormat)} disabled={!canManage}>导出主体要素</button>
                  <button onClick={() => downloadSubjectTemplate(subjectExportFormat)} disabled={!canManage}>下载导入模板</button>
                  <select value={subjectExportFormat} onChange={(e) => setSubjectExportFormat(e.target.value as 'csv' | 'excel')}>
                    <option value="excel">格式：Excel</option>
                    <option value="csv">格式：CSV</option>
                  </select>
                  <input
                    ref={subjectFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (!file) return
                      handleSubjectImport(file)
                    }}
                  />
                </>
              ) : (
                <BatchActions label="主体要素" disabled={!canManage} onAction={(action) => handleBatchAction('主体要素', action)} />
              )}
              <select
                value={subjectTypeFilter}
                onChange={(e) => {
                  setSubjectTypeFilter(e.target.value)
                  setSubjectPage(1)
                }}
              >
                <option value="全部">主体类型：全部</option>
                {scope === 'user' ? (
                  <>
                    <option value="作者">主体类型：作者</option>
                    <option value="出版机构">主体类型：出版机构</option>
                  </>
                ) : (
                  <>
                    <option value="人物">主体类型：人物</option>
                    <option value="机构">主体类型：机构</option>
                    <option value="事件">主体类型：事件</option>
                  </>
                )}
              </select>
              <input
                placeholder="搜索主体名称、类型、风险原因"
                value={subjectQuery}
                onChange={(e) => {
                  setSubjectQuery(e.target.value)
                  setSubjectPage(1)
                }}
              />
            </div>
          </div>
          {scope === 'user' ? (
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增主体要素</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <select
                  value={subjectDraft.subjectType}
                  onChange={(e) => setSubjectDraft((prev) => ({ ...prev, subjectType: e.target.value }))}
                  disabled={!canManage}
                >
                  <option value="作者">主体类型：作者</option>
                  <option value="出版机构">主体类型：出版机构</option>
                </select>
                <input
                  placeholder="主体名称"
                  value={subjectDraft.name}
                  onChange={(e) => setSubjectDraft((prev) => ({ ...prev, name: e.target.value }))}
                  disabled={!canManage}
                />
                <input
                  placeholder="角色/岗位（作者/编者）"
                  value={subjectDraft.role}
                  onChange={(e) => setSubjectDraft((prev) => ({ ...prev, role: e.target.value }))}
                  disabled={!canManage}
                />
                <select
                  value={subjectDraft.riskLevel}
                  onChange={(e) => setSubjectDraft((prev) => ({ ...prev, riskLevel: e.target.value }))}
                  disabled={!canManage}
                >
                  <option value="高">风险等级：高</option>
                  <option value="中">风险等级：中</option>
                  <option value="低">风险等级：低</option>
                </select>
                <input
                  placeholder="风险原因标签（逗号分隔）"
                  value={subjectDraft.reasons}
                  onChange={(e) => setSubjectDraft((prev) => ({ ...prev, reasons: e.target.value }))}
                  disabled={!canManage}
                />
                <button onClick={handleSubjectSubmit} disabled={!canManage}>提交新增</button>
              </div>
            </div>
          ) : (
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增平台敏感实体</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <select>
                  <option>主体类型：人物</option>
                  <option>主体类型：机构</option>
                  <option>主体类型：事件</option>
                </select>
                <input placeholder="实体名称" />
                <input placeholder="别名/历史名（逗号分隔）" />
                <select>
                  <option>风险等级：高</option>
                  <option>风险等级：中</option>
                  <option>风险等级：低</option>
                </select>
                <input placeholder="关联标签/严重度" />
                <button onClick={() => handleAddFactor('平台敏感实体')}>提交新增</button>
              </div>
            </div>
          )}
          <table>
            <thead>
              <tr>
                <th>主体名称</th>
                <th>主体类型</th>
                <th>角色</th>
                <th>风险等级</th>
                <th>风险原因标签</th>
              </tr>
            </thead>
            <tbody>
              {subjectRows.map((item) => (
                <tr key={`${item.name}-${item.subjectType}`}>
                  <td>{item.name}</td>
                  <td>{item.subjectType}</td>
                  <td>{item.role ?? '-'}</td>
                  <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                  <td>{item.reasons.map((reason) => (<span key={reason} className="badge" style={{ marginRight: 6 }}>{reason}</span>))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={subjectPage} pageSize={pageSize} total={filteredSubjects.length} onPage={setSubjectPage} />
        </div>
      )}

      {showTabContent && tab === 'content' && (
        <div>
          <SensitiveMatrixPanel scope={scope} canManage={canManage} />
          <div className="card">
            <div className="sectionTitle">{scope === 'user' ? '内容要素（敏感词）' : '平台敏感词/模式'}</div>
            <div className="small" style={{ marginBottom: 8 }}>
              {scope === 'user'
                ? '敏感词命中结果会记录在审读日志，并作为规则触发依据。'
                : '平台基线规则支持正则、变体与组合模式，命中后会标注来源。'}
            </div>
            <div className="small" style={{ color: '#5E6C84', marginBottom: 8 }}>
              当前内容要素列表仍为前端模板展示，可通过上方矩阵规则（V2）进行真实维护。
            </div>
            <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
              <button className="primary" onClick={() => handleAddFactor(scope === 'user' ? '内容要素' : '平台敏感词/模式')} disabled={!canManage}>
                新增要素
              </button>
              <BatchActions label="内容要素" disabled={!canManage} onAction={(action) => handleBatchAction('内容要素', action)} />
              <input
                placeholder="搜索敏感词、类别、状态"
                value={contentQuery}
                onChange={(e) => {
                  setContentQuery(e.target.value)
                  setContentPage(1)
                }}
              />
            </div>
          {scope === 'user' ? (
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增内容要素</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <input placeholder="敏感词" disabled={!canManage} />
                <select disabled={!canManage}>
                  <option>风险等级：高</option>
                  <option>风险等级：中</option>
                  <option>风险等级：低</option>
                </select>
                <input placeholder="风险类别" disabled={!canManage} />
                <input placeholder="风险原因标签（逗号分隔）" disabled={!canManage} />
                <select disabled={!canManage}>
                  <option>状态：启用</option>
                  <option>状态：停用</option>
                </select>
                <button onClick={() => handleAddFactor('内容要素')} disabled={!canManage}>提交新增</button>
              </div>
            </div>
          ) : (
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增平台敏感词/模式</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <input placeholder="规则名称/模式" />
                <select>
                  <option>规则类型：正则/组合模式</option>
                  <option>规则类型：同义名扩展</option>
                  <option>规则类型：变体模板</option>
                </select>
                <input placeholder="匹配策略（文本/OCR/语义）" />
                <select>
                  <option>风险等级：高</option>
                  <option>风险等级：中</option>
                  <option>风险等级：低</option>
                </select>
                <input placeholder="风险类别" />
                <select>
                  <option>状态：启用</option>
                  <option>状态：停用</option>
                </select>
                <button onClick={() => handleAddFactor('平台敏感词/模式')}>提交新增</button>
              </div>
            </div>
          )}
            <table>
            <thead>
              <tr>
                <th>{scope === 'user' ? '敏感词' : '规则名称/模式'}</th>
                {scope === 'platform' && <th>规则类型</th>}
                {scope === 'platform' && <th>匹配策略</th>}
                <th>风险等级</th>
                <th>风险类别</th>
                <th>风险原因标签</th>
                {scope === 'user' && <th>添加时间</th>}
                {scope === 'user' && <th>添加人</th>}
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {contentRows.map((item) => (
                <tr key={item.word}>
                  <td>{item.word}</td>
                  {'ruleType' in item && <td>{item.ruleType}</td>}
                  {'matchStrategy' in item && <td>{item.matchStrategy}</td>}
                  <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                  <td>{item.category}</td>
                  <td>{item.reasons.map((reason) => (<span key={reason} className="badge" style={{ marginRight: 6 }}>{reason}</span>))}</td>
                  {'addedAt' in item && <td>{item.addedAt}</td>}
                  {'addedBy' in item && <td>{item.addedBy}</td>}
                  <td><span className="badge" style={statusStyle[item.status]}>{item.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
            <Pager page={contentPage} pageSize={pageSize} total={filteredContentFactors.length} onPage={setContentPage} />
          </div>
        </div>
      )}

      {showTabContent && tab === 'topic' && (
        <div className="card">
          <div className="sectionTitle">{scope === 'user' ? '主题要素' : '平台主题/语义规则'}</div>
          <div className="small" style={{ marginBottom: 8 }}>
            {scope === 'user'
              ? '主题要素与审读任务绑定，用于快速识别高风险主题内容。'
              : '平台主题规则用于语义分类与阈值判断，仅在平台机审开通后生效。'}
          </div>
          <div className="small" style={{ color: '#5E6C84', marginBottom: 8 }}>
            当前主题要素仍为前端模板展示，后端接口接入中。
          </div>
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            {scope === 'user' ? (
              <>
                <button onClick={() => topicFileRef.current?.click()} disabled={!canManage}>导入主题要素</button>
                <button onClick={() => exportTopics(topicExportFormat)} disabled={!canManage}>导出主题要素</button>
                <button onClick={() => downloadTopicTemplate(topicExportFormat)} disabled={!canManage}>下载导入模板</button>
                <select value={topicExportFormat} onChange={(e) => setTopicExportFormat(e.target.value as 'csv' | 'excel')}>
                  <option value="excel">格式：Excel</option>
                  <option value="csv">格式：CSV</option>
                </select>
                <input
                  ref={topicFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    handleTopicImport(file)
                  }}
                />
              </>
            ) : (
              <BatchActions label="主题要素" disabled={!canManage} onAction={(action) => handleBatchAction('主题要素', action)} />
            )}
            <input
              placeholder="搜索主题、描述、规则"
              value={topicQuery}
              onChange={(e) => {
                setTopicQuery(e.target.value)
                setTopicPage(1)
              }}
            />
          </div>
          {scope === 'user' ? (
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增主题要素</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <input
                  placeholder="主题名称"
                  value={topicDraft.topic}
                  onChange={(e) => setTopicDraft((prev) => ({ ...prev, topic: e.target.value }))}
                  disabled={!canManage}
                />
                <input
                  placeholder="主题描述"
                  value={topicDraft.description}
                  onChange={(e) => setTopicDraft((prev) => ({ ...prev, description: e.target.value }))}
                  disabled={!canManage}
                />
                <select
                  value={topicDraft.riskLevel}
                  onChange={(e) => setTopicDraft((prev) => ({ ...prev, riskLevel: e.target.value }))}
                  disabled={!canManage}
                >
                  <option value="高">风险等级：高</option>
                  <option value="中">风险等级：中</option>
                  <option value="低">风险等级：低</option>
                </select>
                <input
                  placeholder="关联规则说明"
                  value={topicDraft.linkedRules}
                  onChange={(e) => setTopicDraft((prev) => ({ ...prev, linkedRules: e.target.value }))}
                  disabled={!canManage}
                />
                <button onClick={handleTopicSubmit} disabled={!canManage}>提交新增</button>
              </div>
            </div>
          ) : (
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增平台主题规则</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <input placeholder="主题/语义标签" />
                <input placeholder="语义描述" />
                <select>
                  <option>风险等级：高</option>
                  <option>风险等级：中</option>
                  <option>风险等级：低</option>
                </select>
                <input placeholder="阈值/置信度策略" />
                <button onClick={() => handleAddFactor('平台主题规则')}>提交新增</button>
              </div>
            </div>
          )}
          <table>
            <thead>
              <tr>
                <th>主题</th>
                <th>描述</th>
                <th>风险等级</th>
                <th>{scope === 'user' ? '关联规则' : '阈值/策略'}</th>
              </tr>
            </thead>
            <tbody>
              {topicRows.map((item) => (
                <tr key={item.topic}>
                  <td>{item.topic}</td>
                  <td>{item.description}</td>
                  <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                  <td>{item.linkedRules}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={topicPage} pageSize={pageSize} total={filteredTopicFactors.length} onPage={setTopicPage} />
        </div>
      )}

      {showTabContent && tab === 'groups' && scope === 'user' && (
        <div className="card">
          <div className="sectionTitle">敏感词组（Groups）</div>
          <div className="small" style={{ marginBottom: 12 }}>
            维护敏感词组以支撑 Pattern 规则，支持成员搜索与快速增删。
          </div>
          {groupsLoading && <div className="small">正在加载 Groups...</div>}
          {groupsError && <div className="small" style={{ color: '#BF2600' }}>{groupsError}</div>}
          <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(240px, 1fr) minmax(0, 2fr)' }}>
            <div className="card" style={{ background: '#F7F8FA' }}>
              <div className="subTitle">Group 列表</div>
              <input
                placeholder="搜索 Group 或成员"
                value={groupQuery}
                onChange={(e) => setGroupQuery(e.target.value)}
                style={{ marginBottom: 12 }}
              />
              <div style={{ display: 'grid', gap: 8 }}>
                {filteredGroups.map((item) => (
                  <button
                    key={item.id}
                    className={`tab ${selectedGroupId === item.id ? 'active' : ''}`}
                    onClick={() => setSelectedGroupId(item.id)}
                    style={{ textAlign: 'left' }}
                  >
                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                    <div className="small muted">成员 {item.members.length}</div>
                  </button>
                ))}
                {filteredGroups.length === 0 && <div className="small muted">暂无匹配的 Group。</div>}
              </div>
              <div className="subTitle" style={{ marginTop: 16 }}>创建 Group</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <input
                  placeholder="Group 名称"
                  value={groupDraft.name}
                  onChange={(e) => setGroupDraft((prev) => ({ ...prev, name: e.target.value }))}
                  disabled={!canManage || groupMutating}
                />
                <input
                  placeholder="描述（可选）"
                  value={groupDraft.description}
                  onChange={(e) => setGroupDraft((prev) => ({ ...prev, description: e.target.value }))}
                  disabled={!canManage || groupMutating}
                />
                <button onClick={handleCreateGroup} disabled={!canManage || groupMutating}>创建</button>
              </div>
            </div>
            <div className="card">
              <div className="subTitle">Group 详情</div>
              {selectedGroup ? (
                <>
                  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{selectedGroup.name}</div>
                      <div className="small muted">{selectedGroup.description || '暂无描述'}</div>
                    </div>
                    <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                      <span className="small muted">成员 {selectedGroup.members.length}</span>
                      <button onClick={handleUpdateGroup} disabled={!canManage || groupMutating}>编辑</button>
                      <button onClick={handleDeleteGroup} disabled={!canManage || groupMutating}>删除</button>
                    </div>
                  </div>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <input
                      placeholder="搜索敏感词"
                      value={memberQuery}
                      onChange={(e) => setMemberQuery(e.target.value)}
                      disabled={!canManage || groupMutating}
                    />
                    <button onClick={handleCreateTerm} disabled={!canManage || groupMutating || !memberQuery.trim()}>创建 term</button>
                  </div>
                  <div style={{ marginTop: 8, display: 'grid', gap: 6 }}>
                    {termSearchLoading && <div className="small muted">正在搜索词条...</div>}
                    {termSearchError && <div className="small" style={{ color: '#BF2600' }}>{termSearchError}</div>}
                    {!termSearchLoading && memberQuery.trim() && termSearchResults.length === 0 && (
                      <div className="small muted">暂无匹配词条，可点击“创建 term”。</div>
                    )}
                    {termSearchResults.map((term) => (
                      <div key={term.id} className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="small">{term.text}</span>
                        <button onClick={() => handleAddMember(term.id)} disabled={!canManage || groupMutating}>加入</button>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
                    {selectedGroup.members.map((member) => (
                      <div
                        key={member.termId}
                        className="row"
                        style={{
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: '#F7F8FA',
                          borderRadius: 8,
                          padding: '6px 10px',
                        }}
                      >
                        <span>{member?.term?.text ?? '-'}</span>
                        <button onClick={() => handleRemoveMember(member.termId)} disabled={!canManage || groupMutating}>移除</button>
                      </div>
                    ))}
                    {selectedGroup.members.length === 0 && <div className="small muted">暂无成员，请通过搜索框加入。</div>}
                  </div>
                </>
              ) : (
                <div className="small muted">请选择左侧 Group 查看详情。</div>
              )}
            </div>
          </div>
        </div>
      )}

      {showTabContent && tab === 'patterns' && scope === 'user' && (
        <div className="card">
          <div className="sectionTitle">模式规则（Patterns）</div>
          <div className="small" style={{ marginBottom: 12 }}>
            基于敏感词组构建 Pattern 规则，支持 simple_hit 与 near 模式。
          </div>
          {patternsLoading && <div className="small">正在加载 Patterns...</div>}
          {patternsError && <div className="small" style={{ color: '#BF2600' }}>{patternsError}</div>}
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            <button className="primary" onClick={() => openPatternBuilder()} disabled={!canManage || patternMutating}>新建 Pattern</button>
            <button onClick={() => openPatternTest()} disabled={patternMutating}>规则测试器</button>
          </div>
          <table>
            <thead>
              <tr>
                <th>name</th>
                <th>tag</th>
                <th>type</th>
                <th>enabled</th>
                <th>score</th>
                <th>lastUpdated</th>
              </tr>
            </thead>
            <tbody>
              {patterns.map((item) => {
                const enabledLabel = item.enabled ? '启用' : '停用'
                return (
                  <tr key={item.id}>
                    <td>
                      <div className="row" style={{ gap: 8 }}>
                        <span>{item.name}</span>
                        <button onClick={() => openPatternBuilder(item)} disabled={!canManage || patternMutating}>编辑</button>
                        <button onClick={() => openPatternTest([item.id])} disabled={patternMutating}>测试</button>
                        <button onClick={() => handleDeletePattern(item)} disabled={!canManage || patternMutating}>删除</button>
                      </div>
                    </td>
                    <td>{item.tag}</td>
                    <td>{item.type}</td>
                    <td><span className="badge" style={statusStyle[enabledLabel]}>{enabledLabel}</span></td>
                    <td>{item.score}</td>
                    <td>{item.lastUpdated}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {patternModalOpen && scope === 'user' ? (
        <div className="modalMask" onMouseDown={handleClosePatternBuilder}>
          <div className="modal" style={{ width: 'min(960px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
            <div className="modalHeader">
              <div>
                <div style={{ fontWeight: 900 }}>Pattern Builder</div>
                <div className="small muted">{patternEditing ? '编辑 Pattern 规则' : '新建 Pattern 规则'}</div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button onClick={handleClosePatternBuilder}>取消</button>
                <button className="primary" onClick={handleSavePattern} disabled={!canManage || patternMutating}>保存</button>
              </div>
            </div>
            <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0, 2fr) minmax(240px, 1fr)' }}>
              <div style={{ display: 'grid', gap: 12 }}>
                <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                  <label style={{ flex: 1, minWidth: 220 }}>
                    <div className="small">name</div>
                    <input
                      value={patternDraft.name}
                      onChange={(e) => setPatternDraft((prev) => ({ ...prev, name: e.target.value }))}
                      disabled={!canManage}
                    />
                  </label>
                  <label style={{ flex: 1, minWidth: 220 }}>
                    <div className="small">type</div>
                    <select
                      value={patternDraft.type}
                      onChange={(e) => setPatternDraft((prev) => ({ ...prev, type: e.target.value as PatternType }))}
                      disabled={!canManage}
                    >
                      <option value="simple_hit">simple_hit</option>
                      <option value="near">near</option>
                    </select>
                  </label>
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                  <label style={{ flex: 1, minWidth: 220 }}>
                    <div className="small">tag</div>
                    <input
                      list="pattern-tag-options"
                      value={patternDraft.tag}
                      onChange={(e) => setPatternDraft((prev) => ({ ...prev, tag: e.target.value }))}
                      disabled={!canManage}
                    />
                    <datalist id="pattern-tag-options">
                      <option value="政治" />
                      <option value="宗教" />
                      <option value="暴力" />
                      <option value="社会" />
                      <option value="安全" />
                    </datalist>
                  </label>
                  <label style={{ flex: 1, minWidth: 220 }}>
                    <div className="small">score</div>
                    <input
                      type="number"
                      value={patternDraft.score}
                      min={0}
                      max={100}
                      onChange={(e) => setPatternDraft((prev) => ({ ...prev, score: Number(e.target.value) }))}
                      disabled={!canManage}
                    />
                  </label>
                  <label style={{ flex: 1, minWidth: 220 }}>
                    <div className="small">enabled</div>
                    <select
                      value={patternDraft.enabled ? '1' : '0'}
                      onChange={(e) => setPatternDraft((prev) => ({ ...prev, enabled: e.target.value === '1' }))}
                      disabled={!canManage}
                    >
                      <option value="1">启用</option>
                      <option value="0">停用</option>
                    </select>
                  </label>
                </div>
                {patternDraft.type === 'simple_hit' ? (
                  <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                    <label style={{ flex: 1, minWidth: 220 }}>
                      <div className="small">termGroup</div>
                      <select
                        value={patternDraft.termGroupId}
                        onChange={(e) => setPatternDraft((prev) => ({ ...prev, termGroupId: Number(e.target.value) }))}
                        disabled={!canManage}
                      >
                        {termGroups.map((item) => (
                          <option key={item.id} value={item.id}>{item.name}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : (
                  <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                    <label style={{ flex: 1, minWidth: 220 }}>
                      <div className="small">anchorGroup</div>
                      <select
                        value={patternDraft.anchorGroupId}
                        onChange={(e) => setPatternDraft((prev) => ({ ...prev, anchorGroupId: Number(e.target.value) }))}
                        disabled={!canManage}
                      >
                        {termGroups.map((item) => (
                          <option key={item.id} value={item.id}>{item.name}</option>
                        ))}
                      </select>
                    </label>
                    <label style={{ flex: 1, minWidth: 220 }}>
                      <div className="small">contextGroup</div>
                      <select
                        value={patternDraft.contextGroupId}
                        onChange={(e) => setPatternDraft((prev) => ({ ...prev, contextGroupId: Number(e.target.value) }))}
                        disabled={!canManage}
                      >
                        {termGroups.map((item) => (
                          <option key={item.id} value={item.id}>{item.name}</option>
                        ))}
                      </select>
                    </label>
                    <label style={{ flex: 1, minWidth: 220 }}>
                      <div className="small">distance</div>
                      <input
                        type="number"
                        value={patternDraft.distance}
                        min={1}
                        onChange={(e) => setPatternDraft((prev) => ({ ...prev, distance: Number(e.target.value) }))}
                        disabled={!canManage}
                      />
                    </label>
                    <label style={{ flex: 1, minWidth: 220 }}>
                      <div className="small">scope</div>
                      <select
                        value={patternDraft.scope}
                        onChange={(e) => setPatternDraft((prev) => ({ ...prev, scope: e.target.value as PatternScope }))}
                        disabled={!canManage}
                      >
                        <option value="sentence">sentence</option>
                      </select>
                    </label>
                  </div>
                )}
              </div>
              <div className="card" style={{ background: '#F7F8FA', height: 'fit-content' }}>
                <div className="subTitle">实时描述</div>
                <div className="small">{patternDescription}</div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {patternTestOpen && scope === 'user' ? (
        <div className="modalMask" onMouseDown={closePatternTest}>
          <div className="modal" style={{ width: 'min(980px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
            <div className="modalHeader">
              <div>
                <div style={{ fontWeight: 900 }}>规则测试器</div>
                <div className="small muted">输入文本后运行测试，查看 signals 与 findings 命中。</div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button onClick={closePatternTest}>关闭</button>
                <button className="primary" onClick={runPatternTest} disabled={patternTestLoading || !patternTestText.trim()}>运行测试</button>
              </div>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              <textarea
                value={patternTestText}
                onChange={(e) => setPatternTestText(e.target.value)}
                rows={4}
                placeholder="输入待测试文本"
              />
              {patternTestLoading && <div className="small muted">正在运行测试...</div>}
              {patternTestError && <div className="small" style={{ color: '#BF2600' }}>{patternTestError}</div>}
              <div className="card" style={{ background: '#F7F8FA' }}>
                <div className="subTitle">Signals</div>
                {patternTestSignals.length === 0 ? (
                  <div className="small muted">暂无命中信号。</div>
                ) : (
                  <div style={{ display: 'grid', gap: 6 }}>
                    {patternTestSignals.map((signal, index) => (
                      <div key={`${signal.dimension}-${index}`} className="small">
                        {signal.evidence?.tag || '未分类'} · 分数 {signal.evidence?.scoreTotal ?? 0} · 命中 {signal.evidence?.count ?? 0}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="card" style={{ background: '#F7F8FA' }}>
                <div className="subTitle">Findings</div>
                {patternTestFindings.length === 0 ? (
                  <div className="small muted">暂无命中结果。</div>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {patternTestFindings.filter(Boolean).map((finding, index) => {
                      const context = parseMachineContext(finding.context)
                      const highlightResult = resolveFindingHighlights(finding, context)
                      return (
                        <div key={`${finding?.term ?? 'unknown'}-${index}`}>
                          <div className="small">
                            {finding.category} · {context?.patternName || finding.variant || '-'} · {finding?.term ?? '-'} · 分数 {context?.score ?? '-'}
                            {context?.suppressed ? (
                              <span
                                style={{
                                  marginLeft: 8,
                                  padding: '2px 6px',
                                  borderRadius: 999,
                                  background: '#EBECF0',
                                  color: '#5E6C84',
                                  fontSize: 12,
                                  fontWeight: 600,
                                }}
                              >
                                已排除
                              </span>
                            ) : null}
                          </div>
                          {context?.suppressed && context?.suppressedReason ? (
                            <div className="small muted" style={{ marginTop: 4 }}>
                              排除原因：{context.suppressedReason}
                            </div>
                          ) : null}
                        <div className="small muted">
                          {renderHighlightedText(patternTestText, highlightResult.highlights)}
                        </div>
                        {highlightResult.missingCoordinates && (
                          <div className="small" style={{ color: '#8C8C8C' }}>
                            缺少定位坐标，已降级为纯文本展示。
                          </div>
                        )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {showTabContent && tab === 'list' && scope === 'user' && (
        <div>
          <div className="card">
            <div className="sectionTitle">名单管理</div>
            <div className="small" style={{ marginBottom: 8 }}>
              先创建名单，再导入/添加书目并配置命中规则；机审命中后直接按名单规则处理。
            </div>
            <div className="small" style={{ color: '#5E6C84', marginBottom: 8 }}>
              当前名单管理仍为前端模板展示，后端接口接入中。
            </div>
            <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <input
                  placeholder="搜索名单名称、类型、规则"
                  value={listQuery}
                  onChange={(e) => {
                    setListQuery(e.target.value)
                    setListPage(1)
                  }}
                />
              </div>
            </div>
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">创建名单</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <input
                  placeholder="名单名称"
                  value={listDraft.name}
                  onChange={(e) => setListDraft((prev) => ({ ...prev, name: e.target.value }))}
                  disabled={!canManage}
                />
                <select
                  value={listDraft.listType}
                  onChange={(e) => setListDraft((prev) => ({ ...prev, listType: e.target.value }))}
                  disabled={!canManage}
                >
                  <option value="黑名单">名单类型：黑名单</option>
                  <option value="白名单">名单类型：白名单</option>
                  <option value="灰名单">名单类型：灰名单</option>
                </select>
                <select
                  value={listDraft.ruleAction}
                  onChange={(e) => setListDraft((prev) => ({ ...prev, ruleAction: e.target.value as ListRuleAction }))}
                  disabled={!canManage}
                >
                  <option value="禁止">命中规则：禁止</option>
                  <option value="放行">命中规则：放行</option>
                </select>
                <select
                  value={listDraft.status}
                  onChange={(e) => setListDraft((prev) => ({ ...prev, status: e.target.value }))}
                  disabled={!canManage}
                >
                  <option value="启用">状态：启用</option>
                  <option value="停用">状态：停用</option>
                </select>
                <button onClick={handleCreateList} disabled={!canManage}>提交新增</button>
              </div>
            </div>
            <table>
              <thead>
                <tr>
                  <th>名单名称</th>
                  <th>类型</th>
                  <th>规则</th>
                  <th>条目数</th>
                  <th>状态</th>
                  <th>更新时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {listRows.map((item) => (
                  <tr
                    key={item.id}
                    style={item.id === selectedListId ? { background: '#DEEBFF' } : undefined}
                  >
                    <td>{item.name}</td>
                    <td>{item.listType}</td>
                    <td>全部：{item.ruleAction}</td>
                    <td>{item.items.length}</td>
                    <td><span className="badge" style={statusStyle[item.status]}>{item.status}</span></td>
                    <td>{item.updatedAt}</td>
                    <td>
                      <button onClick={() => setSelectedListId(item.id)}>管理书目</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={listPage} pageSize={pageSize} total={filteredLists.length} onPage={setListPage} />
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <div className="sectionTitle">名单规则配置</div>
            {selectedList ? (
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <div className="small">当前名单：{selectedList.name}</div>
                <select
                  value={selectedList.ruleAction}
                  onChange={(e) => handleUpdateListRule(e.target.value as ListRuleAction)}
                  disabled={!canManage}
                >
                  <option value="放行">命中后执行：放行</option>
                  <option value="禁止">命中后执行：禁止</option>
                </select>
                <div className="small">类型：{selectedList.listType}</div>
                <div className="small">状态：{selectedList.status}</div>
              </div>
            ) : (
              <div className="small">请先在上方选择要管理的名单。</div>
            )}
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <div className="sectionTitle">名单书目管理</div>
            <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
              <button onClick={() => listFileRef.current?.click()} disabled={!canManage || !selectedList}>导入书目</button>
              <button onClick={() => exportListItems(listExportFormat)} disabled={!canManage || !selectedList}>导出书目</button>
              <button onClick={() => downloadListTemplate(listExportFormat)} disabled={!canManage || !selectedList}>下载导入模板</button>
              <select value={listExportFormat} onChange={(e) => setListExportFormat(e.target.value as 'csv' | 'excel')}>
                <option value="excel">格式：Excel</option>
                <option value="csv">格式：CSV</option>
              </select>
              <input
                placeholder="搜索ISBN、书名、作者、出版社"
                value={bookQuery}
                onChange={(e) => {
                  setBookQuery(e.target.value)
                  setBookPage(1)
                }}
                disabled={!selectedList}
              />
              <input
                ref={listFileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  handleListImport(file)
                }}
              />
            </div>
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增书目</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <input
                  placeholder="ISBN"
                  value={bookDraft.isbn}
                  onChange={(e) => setBookDraft((prev) => ({ ...prev, isbn: e.target.value }))}
                  disabled={!canManage || !selectedList}
                />
                <input
                  placeholder="书名"
                  value={bookDraft.title}
                  onChange={(e) => setBookDraft((prev) => ({ ...prev, title: e.target.value }))}
                  disabled={!canManage || !selectedList}
                />
                <input
                  placeholder="作者"
                  value={bookDraft.author}
                  onChange={(e) => setBookDraft((prev) => ({ ...prev, author: e.target.value }))}
                  disabled={!canManage || !selectedList}
                />
                <input
                  placeholder="出版社"
                  value={bookDraft.publisher}
                  onChange={(e) => setBookDraft((prev) => ({ ...prev, publisher: e.target.value }))}
                  disabled={!canManage || !selectedList}
                />
                <input
                  placeholder="出版时间"
                  value={bookDraft.publishDate}
                  onChange={(e) => setBookDraft((prev) => ({ ...prev, publishDate: e.target.value }))}
                  disabled={!canManage || !selectedList}
                />
                <button onClick={handleAddBookItem} disabled={!canManage || !selectedList}>提交新增</button>
              </div>
            </div>
            {selectedList ? (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>ISBN</th>
                      <th>书名</th>
                      <th>作者</th>
                      <th>出版社</th>
                      <th>出版时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookRows.map((item, index) => (
                      <tr key={`${item.isbn}-${item.title}-${index}`}>
                        <td>{item.isbn || '-'}</td>
                        <td>{item.title || '-'}</td>
                        <td>{item.author || '-'}</td>
                        <td>{item.publisher || '-'}</td>
                        <td>{item.publishDate || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pager page={bookPage} pageSize={pageSize} total={filteredBookItems.length} onPage={setBookPage} />
              </>
            ) : (
              <div className="small">请选择一个名单以维护书目。</div>
            )}
          </div>
        </div>
      )}

      {showTabContent && tab === 'config' && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="sectionTitle">矩阵规则（V2）入口</div>
            <div className="small" style={{ marginBottom: 8 }}>
              矩阵规则维护与 Slop 参数已在「{scope === 'user' ? '内容要素' : '平台敏感词/模式'}」内提供，点击进入进行维护。
            </div>
            <button className="primary" onClick={() => handleTabChange('content')}>进入矩阵规则（V2）</button>
          </div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="sectionTitle">{scope === 'user' ? '要素配置' : '平台策略配置'}</div>
            <div className="small" style={{ marginBottom: 8 }}>
              {scope === 'user'
                ? '配置字段变化触发机制与风险规则，保证审读策略一致性。'
                : '配置平台增强机审策略与服务接入项，确保叠加能力透明可控。'}
            </div>
            <div className="small" style={{ color: '#5E6C84', marginBottom: 8 }}>
              当前要素配置仍为前端模板展示，后端接口接入中。
            </div>
            <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
              <button className="primary" onClick={() => handleAddFactor(scope === 'user' ? '要素配置' : '平台策略')} disabled={!canManage}>
                新增配置
              </button>
              <BatchActions label="配置" disabled={!canManage} onAction={(action) => handleBatchAction('配置', action)} />
              <input
                placeholder="搜索字段、原因、规则"
                value={configQuery}
                onChange={(e) => {
                  setConfigQuery(e.target.value)
                  setTriggerPage(1)
                  setRulePage(1)
                }}
              />
            </div>
          </div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="subTitle">{scope === 'user' ? '触发敏感词重跑的字段' : '平台服务配置项'}</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
              <input placeholder={scope === 'user' ? '字段名称' : '服务名称'} disabled={!canManage} />
              <input placeholder={scope === 'user' ? '触发原因' : '作用说明'} disabled={!canManage} />
              <input placeholder={scope === 'user' ? '影响说明' : '输出范围'} disabled={!canManage} />
              <button onClick={() => handleAddFactor(scope === 'user' ? '触发字段配置' : '平台服务配置')} disabled={!canManage}>提交新增</button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>{scope === 'user' ? '字段' : '服务项'}</th>
                  <th>{scope === 'user' ? '原因' : '作用'}</th>
                  <th>{scope === 'user' ? '影响' : '输出'}</th>
                </tr>
              </thead>
              <tbody>
                {triggerRows.map((item) => (
                  <tr key={item.field}>
                    <td>{item.field}</td>
                    <td>{item.reason}</td>
                    <td>{item.impact}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={triggerPage} pageSize={pageSize} total={filteredTriggerFields.length} onPage={setTriggerPage} />
          </div>

          <div className="card">
            <div className="subTitle">{scope === 'user' ? '风险规则' : '平台机审策略'}</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
              <input placeholder="规则条件" disabled={!canManage} />
              <input placeholder="触发动作" disabled={!canManage} />
              <input placeholder="作用范围" disabled={!canManage} />
              <button onClick={() => handleAddFactor(scope === 'user' ? '风险规则配置' : '平台机审策略')} disabled={!canManage}>提交新增</button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>规则条件</th>
                  <th>触发动作</th>
                  <th>作用范围</th>
                </tr>
              </thead>
              <tbody>
                {ruleRows.map((item, index) => (
                  <tr key={`${item.rule}-${index}`}>
                    <td>{item.rule}</td>
                    <td>{item.action}</td>
                    <td>{item.scope}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={rulePage} pageSize={pageSize} total={filteredRiskRules.length} onPage={setRulePage} />
          </div>
        </div>
      )}
    </div>
  )
}

const userTabKeys: Record<string, TabKey> = {
  content: 'content',
  subject: 'subject',
  topic: 'topic',
  list: 'list',
  config: 'config',
  groups: 'groups',
  patterns: 'patterns',
}

export function UserSensitiveElementsPage() {
  const { section } = useParams()
  const navigate = useNavigate()
  const activeTab = userTabKeys[section ?? 'content']

  if (!activeTab) {
    return <Navigate to="/app/sensitive-elements/content" replace />
  }

  const handleTabChange = (next: TabKey) => {
    navigate(`/app/sensitive-elements/${next}`)
  }

  return <RiskFactorsBase scope="user" activeTab={activeTab} onTabChange={handleTabChange} />
}

export function PlatformRiskFactorsPage() {
  return <RiskFactorsBase scope="platform" />
}
