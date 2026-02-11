export const RULE_SCOPE_FIELD_OPTIONS = [
  { key: 'title', label: '书名' },
  { key: 'author', label: '作者' },
  { key: 'publisher', label: '出版社' },
  { key: 'bookSummary', label: '内容简介' },
  { key: 'authorSummary', label: '作者简介' },
  { key: 'tocAbstract', label: '目录/摘要' },
  { key: 'series', label: '丛书' },
  { key: 'keywords', label: '主题词' },
  { key: 'category', label: '分类' },
  { key: 'other', label: '其他' },
] as const

export type RuleScopeFieldKey = (typeof RULE_SCOPE_FIELD_OPTIONS)[number]['key']

export const RULE_SCOPE_FIELD_LABELS: Record<RuleScopeFieldKey, string> = RULE_SCOPE_FIELD_OPTIONS.reduce((acc, item) => {
  acc[item.key] = item.label
  return acc
}, {} as Record<RuleScopeFieldKey, string>)

export const META_FIELD_KEYS: Record<string, RuleScopeFieldKey | string> = {
  书名: 'title',
  作者: 'author',
  编者: 'author',
  译者: 'author',
  出版社: 'publisher',
  内容简介: 'bookSummary',
  作者简介: 'authorSummary',
  '目录/摘要': 'tocAbstract',
  其他: 'other',
  分类: 'category',
  主题词: 'keywords',
  丛书: 'series',
}
