export type DictItem = { code: string; name: string; sort?: number }

export type TaskItem = {
  id: number
  taskType: 'ORDER' | 'PHYSICAL'
  source: 'RBS' | 'ERP' | 'PHYSICAL'
  status: 'PENDING' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'AUTO_APPROVED'
  statusDetail?: 'PENDING_DECISION' | 'DRAFT' | 'SUBMITTED' | 'AUTO_APPROVED'
  isbn: string
  bookId?: number | null
  customerId?: number | null
  referenceTaskId?: number | null
  usePlatformData?: boolean
  book: {
    title: string
    author?: string | null
    subtitle?: string | null
    translatedTitle?: string | null
    editor?: string | null
    translator?: string | null
    publisher?: string | null
    publishDate?: string | null
    language?: string | null
    publishCountry?: string | null
    dimension?: string | null
    subject?: string | null
    audience?: string | null
    summary?: string | null
    authorIntro?: string | null
    catalog?: string | null
    otherInfo?: string | null
    binding?: string | null
    edition?: string | null
    pages?: string | null
    size?: string | null
    weight?: string | null
    price?: string | null
    coverUrl?: string | null
  } | null
  machineResult?: string | null
  lockedBy?: string | null
  lockedAt?: string | null
  createdAt: string
  latestRecord?: { id: number; humanResult: string; passType: string; reviewer: string; createdAt: string } | null
  autoApproved?: boolean
  autoApprovedDecision?: ReviewDecision | null
}

export type Paged<T> = { page: number; pageSize: number; total: number; items: T[] }

export type DecisionType = 'PASS_ONCE' | 'PASS_FOREVER' | 'PASS_WITH_ACTION' | 'REJECT'
export type DecisionScopeType = 'GLOBAL' | 'CUSTOMER'
export type DecisionStatus = 'DRAFT' | 'SUBMITTED'

export type ReviewDecision = {
  id: number
  taskId: number
  bookId: number
  decisionType: DecisionType
  scopeType: DecisionScopeType
  scopeCustomerIds: number[]
  actionDetails: Record<string, unknown> | null
  remark?: string | null
  status: DecisionStatus
  decidedBy: number
  decidedAt?: string | null
  consumedAt?: string | null
  createdAt: string
  updatedAt: string
}

export type ReviewDecisionHistoryItem = {
  id: number
  decisionId: number
  taskId: number
  bookId: number
  decisionType: DecisionType
  scopeType: DecisionScopeType
  scopeCustomerIds: number[]
  actionDetails: Record<string, unknown> | null
  remark?: string | null
  operation: 'CREATE' | 'UPDATE' | 'SUBMIT' | string
  operatedBy: number
  operatedAt: string
}

export type RecordItem = {
  id: number
  taskId: number
  taskType: string
  source: string
  isbn: string
  book: {
    title: string
    author?: string | null
    subtitle?: string | null
    translatedTitle?: string | null
    editor?: string | null
    translator?: string | null
    publisher?: string | null
    publishDate?: string | null
    language?: string | null
    publishCountry?: string | null
    dimension?: string | null
    subject?: string | null
    audience?: string | null
    summary?: string | null
    authorIntro?: string | null
    catalog?: string | null
    otherInfo?: string | null
    binding?: string | null
    edition?: string | null
    pages?: string | null
    size?: string | null
    weight?: string | null
    price?: string | null
    coverUrl?: string | null
  } | null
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
  tenantId?: number | null
  bundleId?: string | null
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
  bundleId?: string | null
  bundleVersion?: number | null
  jobId: number
  taskId: number
  source: string
  field?: string | null
  dimension: string
  term: string
  variant?: string | null
  context?: string | null
  chapter?: string | null
  page?: string | null
  paragraph?: string | null
  offsetStart?: number | null
  offsetEnd?: number | null
  normalizationJson?: Record<string, unknown> | null
  ruleId?: string | null
  ruleType?: string | null
  rulesetHash?: string | null
  decisionSummary?: {
    decision?: string | null
    reason?: string | null
    evidence?: Record<string, unknown> | null
  } | null
  job?: {
    id: number
    effectiveAt?: string | null
    rulesetHash?: string | null
  } | null
  createdAt: string
  feedback?: MachineReviewFeedback | null
}

export type MachineReviewJob = {
  id: number
  tenantId?: number | null
  bundleId?: string | null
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

export type RuleBundleSummary = {
  id: string
  tenantId: number
  version: number
  status: string
  isActive: boolean
  note?: string | null
  fingerprint: string
  counts?: Record<string, number> | null
  createdBy?: number | null
  createdAt: string
  publishedAt?: string | null
}

export type MachineReviewConfig = {
  id: number
  enabled: boolean
  autoRun: boolean
  quota: number
  usedCount: number
  textStandardizeEnableNFKC?: boolean
  textStandardizeEnableHansConversion?: boolean
  textStandardizeEnablePunctGapFold?: boolean
  updatedAt: string
}

export type SensitiveLevel = 'HIGH' | 'MEDIUM' | 'LOW'
export type SensitiveEntityType = 'CONTRIBUTOR' | 'PUBLISHER'

export type SensitiveLibraryTermItem = {
  id: number
  tenantId?: number
  term: string
  language?: string | null
  dimension: string
  reasonCode?: string | null
  level: SensitiveLevel
  enabled: boolean
  aliases?: string[]
  variants?: string[]
  synonyms?: string[]
  tagIds?: string[]
  groupIds?: string[]
  createdAt: string
  updatedAt: string
}

export type SensitiveLibraryCooccurrenceItem = {
  id: number
  tenantId?: number
  anchor: string
  companions: string[]
  slop: number
  level: SensitiveLevel
  enabled: boolean
  aliases?: string[]
  variants?: string[]
  synonyms?: string[]
  tagIds?: string[]
  groupIds?: string[]
  createdAt: string
  updatedAt: string
}

export type SensitiveEntityItem = {
  id: number
  tenantId: number
  type: SensitiveEntityType
  name: string
  aliases: string[]
  aliasesJson?: string | null
  aliasesCount: number
  dimension: string
  reasonCode?: string | null
  level: SensitiveLevel
  enabled: boolean
  aliases?: string[]
  variants?: string[]
  synonyms?: string[]
  tagIds?: string[]
  groupIds?: string[]
  createdBy?: number | null
  createdAt: string
  updatedAt: string
}

export type SensitiveThemeItem = {
  id: number
  tenantId: number
  code: string
  name: string
  description?: string | null
  dimension: string
  reasonCode?: string | null
  level: SensitiveLevel
  enabled: boolean
  aliases?: string[]
  variants?: string[]
  synonyms?: string[]
  tagIds?: string[]
  groupIds?: string[]
  createdBy?: number | null
  createdAt: string
  updatedAt: string
}

export type SensitiveEntitySnapshot = {
  id: number
  type: SensitiveEntityType
  name: string
  aliases: string[]
  dimension?: string
  reasonCode?: string | null
  level: SensitiveLevel
}

export type SensitiveThemeSnapshot = {
  id: number
  code: string
  name: string
  dimension?: string
  reasonCode?: string | null
  level: SensitiveLevel
}

export type SensitivePendingElementItem = {
  id: number
  tenantId: number
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  elementType: 'TERM' | 'COOCCURRENCE' | 'ENTITY' | 'THEME'
  payload: Record<string, any>
  binding: Record<string, any>
  createdBy?: number | null
  createdByName?: string | null
  createdAt: string
  reviewedBy?: number | null
  reviewedByName?: string | null
  reviewedAt?: string | null
  reviewNote?: string | null
}

export type SensitiveLibraryReleaseItem = {
  id: number
  tenantId?: number
  status: 'draft' | 'published' | string
  isActive?: boolean
  configVersion?: string | null
  publishedAt?: string | null
  publishedById?: number | null
  publishedByName?: string | null
  createdAt: string
  updatedAt: string
  terms?: SensitiveLibraryTermItem[]
  cooccurrences?: SensitiveLibraryCooccurrenceItem[]
  lists?: {
    groups: SensitiveListGroupItem[]
    items: SensitiveListItem[]
  }
  entities?: SensitiveEntitySnapshot[]
  themes?: SensitiveThemeSnapshot[]
}

export type SensitiveLibraryPreview = {
  nextConfigVersion: string
  counts: {
    termsEnabled: number
    cooccurrencesEnabled: number
    listGroupsEnabled: number
    listItemsEnabled: number
    entitiesEnabled: number
    themesEnabled: number
  }
  diffSummary: {
    terms: { added: number; removed: number; changed: number }
    cooccurrences: { added: number; removed: number; changed: number }
    listGroups: { added: number; removed: number; changed: number }
    listItems: { added: number; removed: number; changed: number }
    entities: { added: number; removed: number; changed: number }
    themes: { added: number; removed: number; changed: number }
  }
}

export type SensitiveListType = 'BLACK' | 'WHITE'

export type SensitiveListGroupItem = {
  id: number
  tenantId: number
  name: string
  listType: SensitiveListType
  enabled: boolean
  createdBy: number
  createdAt: string
  updatedAt: string
}

export type SensitiveListItem = {
  id: number
  tenantId: number
  groupId: number
  matchType: 'ISBN'
  matchValue: string
  reason?: string | null
  enabled: boolean
  aliases?: string[]
  variants?: string[]
  synonyms?: string[]
  tagIds?: string[]
  groupIds?: string[]
  createdAt: string
  updatedAt: string
}

export type ReviewDecisionEventItem = {
  id: number
  tenantId: number
  bookId: number
  taskId?: number | null
  kind: string
  listType: SensitiveListType
  groupId?: number | null
  groupName: string
  action: 'AUTO_PASS' | 'AUTO_BLOCK' | 'NO_ACTION' | string
  configVersion: string
  occurredAt: string
  details?: Record<string, unknown> | null
  stillMatches?: boolean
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

export type BookAssetRole = 'METADATA' | 'CONTENT' | 'EVIDENCE'
export type BookAssetType = 'COVER' | 'ILLUSTRATION' | 'TOC' | 'COPYRIGHT' | 'OTHER'
export type BookAssetSource = 'UPLOAD' | 'QR_UPLOAD' | 'IMPORT'
export type BookAssetStatus = 'ACTIVE' | 'DELETED'

export type AssetAnnotationKind = 'BOX' | 'POLYGON'

export type NormalizedBbox = {
  x: number
  y: number
  w: number
  h: number
}

export type AssetAnnotation = {
  id: string
  assetId: string
  tenantId: number
  kind: AssetAnnotationKind
  label?: string | null
  bbox: string
  note?: string | null
  createdBy?: number | null
  createdAt: string
}

export type AssetRecognitionJob = {
  id: string
  assetId: string
  tenantId: number
  provider: 'OCR' | 'VISION'
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
  errorMessage?: string | null
  resultJson?: string | null
  createdAt: string
  updatedAt: string
}

export type BookAsset = {
  id: string
  tenantId: number
  bookId: string
  bookVersion?: string | null
  taskId?: number | null
  role: BookAssetRole
  type: BookAssetType
  source: BookAssetSource
  url: string
  storageKey?: string | null
  width?: number | null
  height?: number | null
  status: BookAssetStatus
  createdBy?: number | null
  createdAt: string
  annotations?: AssetAnnotation[]
  recognition?: {
    latestJob?: {
      id: string
      provider: 'OCR' | 'VISION'
      status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
      updatedAt: string
    }
  }
}

export type RiskFactLevel = 'HIGH' | 'MEDIUM' | 'LOW'

export type RiskFact = {
  id: string
  tenantId: number
  bookId: string
  bookVersion?: string | null
  taskId?: number | null
  source: 'MACHINE' | 'HUMAN'
  type: 'TEXT' | 'IMAGE'
  level?: RiskFactLevel | null
  termMain?: string | null
  termCompanions?: any
  locationJson: any
  evidenceJson?: any
  explainJson?: any
  createdBy?: number | null
  creator?: {
    id: number
    username: string
    displayName?: string | null
    email?: string | null
  } | null
  createdAt: string
}

export type MachineReviewScanExplain = {
  ruleId?: string | null
  id?: string | null
  ruleName?: string | null
  ruleType?: string | null
  slop?: number | null
  segmentIndex?: number | null
  evidence?: Record<string, unknown> | null
  listType?: 'WHITE' | 'BLACK'
  groupId?: number | null
  entityId?: number | null
  themeId?: number | null
  matchedGroups?: Array<{ groupId: number; groupName: string; itemId?: number; reason?: string | null }>
  configVersion?: string | null
}

export type MachineReviewScanHit = {
  id?: string
  type?: string
  level?: string | null
  dimension?: string
  term?: string
  termMain?: string
  termCompanions?: string[]
  snippet?: string
  // Full segment text; span/highlights coordinates are relative to this text.
  segmentText?: string
  span?: { start?: number | null; end?: number | null }
  chapter?: string | null
  page?: string | null
  paragraph?: string | null
  field?: string | null
  explain?: MachineReviewScanExplain
  location?: {
    source?: string
    field?: string | null
    value?: string | null
  }
}

export type MachineReviewScanResult = {
  hits: MachineReviewScanHit[]
  configVersion?: string | null
}

export type MachineReviewDecisionAction = 'AUTO_PASS' | 'AUTO_BLOCK' | 'NO_DECISION'
export type MachineReviewDecisionSource = 'LIST' | 'NONE'

export type MachineReviewDecisionGroupSummary = {
  groupId: number
  groupName: string
  listType?: 'WHITE' | 'BLACK' | null
}

export type MachineReviewDecision = {
  action: MachineReviewDecisionAction
  source: MachineReviewDecisionSource
  reason: string
  configVersion: string | null
  list: { listType: 'WHITE' | 'BLACK'; groupsSummary: MachineReviewDecisionGroupSummary[] } | null
}

export type MachineReviewScanResponse = {
  ok: true
  configVersion?: string | null
  scanResult: MachineReviewScanResult
  decision?: MachineReviewDecision
}

export type RuleMetaStatus = 'ACTIVE' | 'DEPRECATED'

export type RuleMetaItem = {
  ruleId: string
  ruleType: string
  configVersion: string | null
  publishedAt: string | null
  status: RuleMetaStatus
  deprecatedAt: string | null
  deprecatedBy: string | null
}

export type RuleMetaResponse = {
  ok: true
  items: RuleMetaItem[]
}
