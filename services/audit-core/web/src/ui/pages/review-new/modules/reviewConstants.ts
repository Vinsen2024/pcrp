export const EVIDENCE_ELEMENT_TYPES = {
  TERM: 'TERM',
  PERSON: 'ENTITY',
  TOPIC: 'TOPIC',
} as const

export type EvidenceElementType = typeof EVIDENCE_ELEMENT_TYPES[keyof typeof EVIDENCE_ELEMENT_TYPES]

export const HIT_KIND = {
  PERSON: 'ENTITY',
  SUBJECT: 'THEME',
} as const

export const RULE_PREFIXES = {
  LIST_GROUP: 'LIST_GROUP_',
  PERSON: 'ENTITY_',
  SUBJECT: 'THEME_',
} as const
