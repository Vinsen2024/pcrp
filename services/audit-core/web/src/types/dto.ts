export type DictItem = { code: string; name: string; sort?: number }

export type TaskItem = {
  id: number
  taskType: 'ORDER' | 'PHYSICAL'
  source: 'RBS' | 'ERP' | 'PHYSICAL'
  status: 'PENDING' | 'IN_PROGRESS' | 'DONE'
  isbn: string
  usePlatformData?: boolean
  book: { title: string; author?: string | null; publisher?: string | null; publishDate?: string | null; binding?: string | null; coverUrl?: string | null } | null
  machineResult?: string | null
  lockedBy?: string | null
  lockedAt?: string | null
  createdAt: string
  latestRecord?: { id: number; humanResult: string; passType: string; reviewer: string; createdAt: string } | null
}

export type Paged<T> = { page: number; pageSize: number; total: number; items: T[] }

export type RecordItem = {
  id: number
  taskId: number
  taskType: string
  source: string
  isbn: string
  book: { title: string; author?: string | null; publisher?: string | null; publishDate?: string | null; binding?: string | null; coverUrl?: string | null } | null
  machineResult?: string | null
  humanResult: string
  decision?: string | null
  passType: string
  sensitiveReason?: string | null
  remark?: string | null
  reviewer: string
  createdAt: string
  attachmentCount: number
}

export type UploadSessionResp = { sessionId: string; mobileUrl: string; expireAt: string }

export type Attachment = { id: number; url: string; mime?: string | null; size?: number | null; createdAt: string }

export type RiskSignal = {
  id: number
  isbn: string
  recordId?: number | null
  dimension: string
  evidence?: any
  source: string
  severity?: string | null
  createdAt: string
}

export type MachineReviewFeedback = {
  id: number
  reviewer: string
  status: 'CONFIRMED' | 'FALSE_POSITIVE'
  note?: string | null
  createdAt: string
}

export type MachineReviewFinding = {
  id: number
  jobId: number
  taskId: number
  source: string
  field?: string | null
  category: string
  term: string
  variant?: string | null
  context?: string | null
  chapter?: string | null
  page?: string | null
  paragraph?: string | null
  offsetStart?: number | null
  offsetEnd?: number | null
  createdAt: string
  feedback?: MachineReviewFeedback | null
}

export type MachineReviewJob = {
  id: number
  taskId: number
  status: string
  triggeredBy: string
  ruleVersion?: string | null
  model?: string | null
  summary?: any
  startedAt?: string | null
  finishedAt?: string | null
  error?: string | null
  createdAt: string
}

export type MachineReviewConfig = {
  id: number
  enabled: boolean
  autoRun: boolean
  quota: number
  usedCount: number
  updatedAt: string
}

export type AiConfig = {
  apiUrl: string
  apiKey: string
  model: string
  prompt: string
  temperature: number
  maxTokens: number
}

export type PlatformBookField = {
  key: string
  label: string
  dataType: string
  sort?: number
}

export type PlatformBookResponse = {
  enabled: boolean
  source?: 'MASTER' | 'PENDING' | 'NONE'
  fields?: PlatformBookField[]
  data?: Record<string, string | null>
  usageId?: number | null
}

export type TenantInfo = {
  id: number
  code: string
  name: string
  shortName?: string | null
  address?: string | null
  phone?: string | null
  contactName?: string | null
  contactEmail?: string | null
}

export type TenantEntitlement = {
  feature: string
  enabled: boolean
  quota: number
  usedCount: number
}

export type EntitlementsResponse = {
  tenant: TenantInfo
  entitlements: TenantEntitlement[]
}
