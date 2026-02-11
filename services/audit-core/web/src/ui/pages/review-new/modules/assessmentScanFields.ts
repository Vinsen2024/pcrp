import type { TaskItem } from '../../../../types/dto'
import { RULE_SCOPE_FIELD_OPTIONS } from './ruleScopeFields'

type BookFieldKey = keyof NonNullable<TaskItem['book']>

type AssessmentScanField = {
  key: BookFieldKey
  label: string
  priority: 'core' | 'ext' | 'risky'
}

export const ASSESSMENT_SCAN_FIELDS: AssessmentScanField[] = [
  { key: 'title', label: RULE_SCOPE_FIELD_OPTIONS.find((item) => item.key === 'title')?.label || '书名', priority: 'core' },
  { key: 'summary', label: RULE_SCOPE_FIELD_OPTIONS.find((item) => item.key === 'bookSummary')?.label || '内容简介', priority: 'core' },
  { key: 'authorIntro', label: RULE_SCOPE_FIELD_OPTIONS.find((item) => item.key === 'authorSummary')?.label || '作者简介', priority: 'core' },
  { key: 'catalog', label: RULE_SCOPE_FIELD_OPTIONS.find((item) => item.key === 'tocAbstract')?.label || '目录/摘要', priority: 'core' },
  { key: 'subject', label: RULE_SCOPE_FIELD_OPTIONS.find((item) => item.key === 'keywords')?.label || '主题词', priority: 'core' },
  { key: 'dimension', label: RULE_SCOPE_FIELD_OPTIONS.find((item) => item.key === 'category')?.label || '分类', priority: 'core' },
  { key: 'otherInfo', label: RULE_SCOPE_FIELD_OPTIONS.find((item) => item.key === 'other')?.label || '其他', priority: 'core' },

  { key: 'author', label: '作者', priority: 'ext' },
  { key: 'publisher', label: '出版社', priority: 'ext' },
  { key: 'seriesName', label: '丛书', priority: 'ext' },

  { key: 'subtitle', label: '副书名', priority: 'risky' },
  { key: 'translatedTitle', label: '译名', priority: 'risky' },
]
