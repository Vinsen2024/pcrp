import type { TaskItem } from '../../../../types/dto'

type BookFieldKey = keyof NonNullable<TaskItem['book']>

type AssessmentScanField = {
  key: BookFieldKey
  label: string
  priority: 'core' | 'ext' | 'risky'
}

export const ASSESSMENT_SCAN_FIELDS: AssessmentScanField[] = [
  { key: 'title', label: '书名', priority: 'core' },
  { key: 'subtitle', label: '副书名', priority: 'core' },
  { key: 'translatedTitle', label: '译名', priority: 'core' },
  { key: 'summary', label: '内容简介', priority: 'core' },
  { key: 'subject', label: '主题', priority: 'core' },
  { key: 'authorIntro', label: '作者简介', priority: 'core' },
  { key: 'catalog', label: '目录', priority: 'core' },
  { key: 'otherInfo', label: '其他信息', priority: 'core' },

  { key: 'author', label: '作者', priority: 'ext' },
  { key: 'editor', label: '编者', priority: 'ext' },
  { key: 'translator', label: '译者', priority: 'ext' },
  { key: 'publisher', label: '出版社', priority: 'ext' },
  { key: 'publishCountry', label: '出版地', priority: 'ext' },
  { key: 'dimension', label: '类别', priority: 'ext' },
  { key: 'audience', label: '适读人群', priority: 'ext' },

  { key: 'publishDate', label: '出版时间', priority: 'risky' },
  { key: 'binding', label: '装帧', priority: 'risky' },
  { key: 'language', label: '语种', priority: 'risky' },
  { key: 'edition', label: '版次', priority: 'risky' },
  { key: 'pages', label: '页数', priority: 'risky' },
  { key: 'size', label: '开本', priority: 'risky' },
  { key: 'weight', label: '重量', priority: 'risky' },
  { key: 'price', label: '定价', priority: 'risky' },
  { key: 'coverUrl', label: '封面链接', priority: 'risky' },
]
