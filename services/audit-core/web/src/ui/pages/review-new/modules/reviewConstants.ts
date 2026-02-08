export const EVIDENCE_ELEMENT_TYPES = {
  TERM: 'TERM',
  PERSON: 'ENTITY',
  TOPIC: 'TOPIC',
} as const

export type EvidenceElementType = typeof EVIDENCE_ELEMENT_TYPES[keyof typeof EVIDENCE_ELEMENT_TYPES]

export const EVIDENCE_ELEMENT_LABELS: Record<EvidenceElementType, string> = {
  [EVIDENCE_ELEMENT_TYPES.TERM]: '敏感词',
  [EVIDENCE_ELEMENT_TYPES.PERSON]: '主体',
  [EVIDENCE_ELEMENT_TYPES.TOPIC]: '主题',
}

export const EVIDENCE_ELEMENT_OPTIONS: EvidenceElementType[] = [
  EVIDENCE_ELEMENT_TYPES.TERM,
  EVIDENCE_ELEMENT_TYPES.PERSON,
  EVIDENCE_ELEMENT_TYPES.TOPIC,
]

export const EVIDENCE_SOURCE_LABELS = {
  MACHINE_LEAD: '来自机审线索',
  MANUAL: '人工',
} as const

export const HIT_KIND = {
  PERSON: 'ENTITY',
  SUBJECT: 'THEME',
} as const

export const RULE_PREFIXES = {
  LIST_GROUP: 'LIST_GROUP_',
  PERSON: 'ENTITY_',
  SUBJECT: 'THEME_',
} as const
