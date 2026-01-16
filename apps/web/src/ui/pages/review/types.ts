import type { DictItem, TaskItem } from '../../../types/dto'

export type DictsResp = Record<string, DictItem[]>

export type RecordHistoryItem = {
  id: number
  humanResult: string
  passType: string
  reviewType?: string | null
  sensitiveReason?: string | null
  reviewer: string
  createdAt: string
  remark?: string | null
}

export type SensitiveTerm = { term: string; context?: string }

export type SensitiveEntity = { type: string; value: string }

export type SensitiveTopic = { topic: string; note?: string }

export type RedactRow = { page: number; text: string; note?: string }

export type DecisionValue = 'PASS' | 'PASS_AFTER_HANDLE' | 'REJECT'

export type PlatformField = {
  label: string
  value?: string
}

export type MachineRiskLevel = {
  level: '高' | '中' | '低' | '-'
  code: string
}

export type DecisionRecord = {
  id: number
  decision: string
  passType: string
  reviewType?: string | null
  reviewMode?: string | null
  remark?: string | null
  reviewer: string
  createdAt: string
}

export type ReviewTask = TaskItem | null
