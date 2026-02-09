import React, { useEffect } from 'react'
import type { RiskFactLevel } from '../../../../types/dto'
import { DIMENSION_OPTIONS, getReasonOptions } from '../../../admin-sensitive/riskDimensions'
import type { MetaPickSelection } from './MetaPickMode'

type PendingElementType = 'TERM' | 'COOCCURRENCE' | 'ENTITY' | 'THEME'
type MetaPickLanguageMode = 'AUTO' | 'ZH' | 'EN' | 'UNKNOWN'
type MetaPickFlow = 'NONE' | 'EVIDENCE' | 'PENDING_COOCCURRENCE_COMPANION'

type PendingTermForm = {
  term: string
  language: string
  dimension: string
  reasonCode: string
  level: RiskFactLevel
}

type PendingCooccurrenceForm = {
  anchor: string
  companions: string[]
  slop: number
  level: RiskFactLevel
}

type PendingEntityForm = {
  name: string
  type: string
  aliasesText: string
  dimension: string
  reasonCode: string
  level: RiskFactLevel
}

type PendingThemeForm = {
  code: string
  name: string
  description: string
  dimension: string
  reasonCode: string
  level: RiskFactLevel
}

const ENTITY_TYPE_OPTIONS = [
  { value: 'CONTRIBUTOR', label: '作者/贡献者' },
  { value: 'PUBLISHER', label: '出版社' },
]

type MetaPickPopoverProps = {
  open: boolean
  view: 'SUMMARY' | 'PENDING'
  selection: MetaPickSelection | null
  detectedLanguage: 'zh' | 'en' | 'unknown'
  languageMode: MetaPickLanguageMode
  pendingElementType: PendingElementType
  pendingTermForm: PendingTermForm
  pendingCooccurrenceForm: PendingCooccurrenceForm
  pendingEntityForm: PendingEntityForm
  pendingThemeForm: PendingThemeForm
  metaPickFlow: MetaPickFlow
  onClose: () => void
  onLanguageModeChange: (value: MetaPickLanguageMode) => void
  onOpenPending: () => void
  onAddEvidence: () => void
  onPendingElementTypeChange: (value: PendingElementType) => void
  onPendingTermChange: (next: PendingTermForm) => void
  onPendingCooccurrenceChange: (next: PendingCooccurrenceForm) => void
  onPendingEntityChange: (next: PendingEntityForm) => void
  onPendingThemeChange: (next: PendingThemeForm) => void
  onRemoveCompanion: (value: string) => void
  onSwapCompanion: (value: string) => void
  onStartCompanionPick: () => void
  onStopCompanionPick: () => void
  onSubmitPending: () => void
}

const LANGUAGE_LABELS: Record<MetaPickLanguageMode, string> = {
  AUTO: '自动',
  ZH: '中文',
  EN: '英文',
  UNKNOWN: '未知',
}

const DETECT_LABELS: Record<'zh' | 'en' | 'unknown', string> = {
  zh: '中文',
  en: '英文',
  unknown: '未知',
}

export const detectLanguage = (text: string) => {
  const trimmed = text.trim()
  if (!trimmed) return 'unknown'
  const zh = trimmed.match(/[\u4e00-\u9fa5]/g)?.length ?? 0
  const en = trimmed.match(/[A-Za-z]/g)?.length ?? 0
  if (zh >= en && zh > 0) return 'zh'
  if (en > zh && en > 0) return 'en'
  return 'unknown'
}

export function MetaPickPopover({
  open,
  view,
  selection,
  detectedLanguage,
  languageMode,
  pendingElementType,
  pendingTermForm,
  pendingCooccurrenceForm,
  pendingEntityForm,
  pendingThemeForm,
  metaPickFlow,
  onClose,
  onLanguageModeChange,
  onOpenPending,
  onAddEvidence,
  onPendingElementTypeChange,
  onPendingTermChange,
  onPendingCooccurrenceChange,
  onPendingEntityChange,
  onPendingThemeChange,
  onRemoveCompanion,
  onSwapCompanion,
  onStartCompanionPick,
  onStopCompanionPick,
  onSubmitPending,
}: MetaPickPopoverProps) {
  useEffect(() => {
    if (!open) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, open])

  if (!open || !selection) return null

  const selectionLength = selection.selectionText.length
  const showCompanionHint = metaPickFlow === 'PENDING_COOCCURRENCE_COMPANION'

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onMouseDown={onClose}>
      {/* 选词浮层保持轻量化，避免复用右侧抽屉导致页面跳转。 */}
      <div className="modal-card" style={{ width: 'min(720px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">已选词（{selectionLength}/20）</div>
          <button className="btn btn-ghost" type="button" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="modal-body">
          <div className="evidence-summary softPanel" style={{ marginBottom: 16 }}>
            <div className="summary-main">{selection.selectionText}</div>
            <div className="summary-sub">来源字段：{selection.fieldLabel}</div>
            <div className="summary-sub">自动识别：{DETECT_LABELS[detectedLanguage]}</div>
          </div>
          <label className="evidence-field" style={{ marginBottom: 16 }}>
            <span>语种</span>
            <select className="select" value={languageMode} onChange={(e) => onLanguageModeChange(e.target.value as MetaPickLanguageMode)}>
              {Object.entries(LANGUAGE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          {view === 'SUMMARY' ? (
            <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" type="button" onClick={onAddEvidence}>
                加入证据
              </button>
              <button className="btn btn-primary" type="button" onClick={onOpenPending}>
                添加为敏感元素（入库）
              </button>
            </div>
          ) : (
            <div className="pending-element-form">
              <label className="evidence-field">
                <span>元素类型</span>
                <select
                  className="select"
                  value={pendingElementType}
                  onChange={(e) => onPendingElementTypeChange(e.target.value as PendingElementType)}
                >
                  <option value="TERM">单一词</option>
                  <option value="COOCCURRENCE">组合词</option>
                  <option value="ENTITY">主体</option>
                  <option value="THEME">主题</option>
                </select>
              </label>

              {pendingElementType === 'TERM' && (
                <div className="evidence-form-grid">
                  <label className="evidence-field">
                    <span>term</span>
                    <input
                      className="input"
                      value={pendingTermForm.term}
                      onChange={(e) => onPendingTermChange({ ...pendingTermForm, term: e.target.value })}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>语言</span>
                    <select
                      className="select"
                      value={pendingTermForm.language}
                      onChange={(e) => onPendingTermChange({ ...pendingTermForm, language: e.target.value })}
                    >
                      <option value="ZH">中文</option>
                      <option value="EN">英文</option>
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>风险维度</span>
                    <select
                      className="select"
                      value={pendingTermForm.dimension}
                      onChange={(e) => {
                        const next = e.target.value
                        onPendingTermChange({ ...pendingTermForm, dimension: next, reasonCode: '' })
                      }}
                    >
                      <option value="">请选择</option>
                      {DIMENSION_OPTIONS.map((dimension) => (
                        <option key={dimension} value={dimension}>{dimension}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>命中原因</span>
                    <select
                      className="select"
                      value={pendingTermForm.reasonCode}
                      onChange={(e) => onPendingTermChange({ ...pendingTermForm, reasonCode: e.target.value })}
                      disabled={!pendingTermForm.dimension}
                    >
                      <option value="">请选择</option>
                      {pendingTermForm.dimension && getReasonOptions(pendingTermForm.dimension).map((reason) => (
                        <option key={reason} value={reason}>{reason}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>风险等级</span>
                    <select
                      className="select"
                      value={pendingTermForm.level}
                      onChange={(e) => onPendingTermChange({ ...pendingTermForm, level: e.target.value as RiskFactLevel })}
                    >
                      <option value="HIGH">高</option>
                      <option value="MEDIUM">中</option>
                      <option value="LOW">低</option>
                    </select>
                  </label>
                </div>
              )}

              {pendingElementType === 'COOCCURRENCE' && (
                <div className="evidence-form">
                  {/* 组合词二段流程：先确认 anchor，再进入选伴随词模式。 */}
                  <label className="evidence-field">
                    <span>anchor</span>
                    <input
                      className="input"
                      value={pendingCooccurrenceForm.anchor}
                      onChange={(e) => onPendingCooccurrenceChange({ ...pendingCooccurrenceForm, anchor: e.target.value })}
                    />
                  </label>
                  <div className="meta-chip-group" style={{ marginTop: 8 }}>
                    {pendingCooccurrenceForm.companions.length === 0 && (
                      <span className="small muted">尚未添加伴随词。</span>
                    )}
                    {pendingCooccurrenceForm.companions.map((token) => (
                      <span key={token} className="meta-chip">
                        伴随词：{token}
                        <button type="button" onClick={() => onSwapCompanion(token)}>设为主词</button>
                        <button type="button" onClick={() => onRemoveCompanion(token)}>×</button>
                      </span>
                    ))}
                  </div>
                  <div className="row" style={{ gap: 8, marginTop: 8 }}>
                    {showCompanionHint ? (
                      <button className="btn btn-ghost" type="button" onClick={onStopCompanionPick}>
                        结束选伴随词
                      </button>
                    ) : (
                      <button className="btn btn-secondary" type="button" onClick={onStartCompanionPick}>
                        继续选伴随词
                      </button>
                    )}
                    {showCompanionHint && <span className="small muted">请在元数据文本中继续选择伴随词</span>}
                  </div>
                  <label className="evidence-field" style={{ marginTop: 12 }}>
                    <span>slop</span>
                    <input
                      className="input"
                      type="number"
                      value={pendingCooccurrenceForm.slop}
                      onChange={(e) => onPendingCooccurrenceChange({
                        ...pendingCooccurrenceForm,
                        slop: Number.isFinite(Number(e.target.value)) ? Number(e.target.value) : pendingCooccurrenceForm.slop,
                      })}
                    />
                  </label>
                  <label className="evidence-field" style={{ marginTop: 8 }}>
                    <span>风险等级</span>
                    <select
                      className="select"
                      value={pendingCooccurrenceForm.level}
                      onChange={(e) => onPendingCooccurrenceChange({ ...pendingCooccurrenceForm, level: e.target.value as RiskFactLevel })}
                    >
                      <option value="HIGH">高</option>
                      <option value="MEDIUM">中</option>
                      <option value="LOW">低</option>
                    </select>
                  </label>
                </div>
              )}

              {pendingElementType === 'ENTITY' && (
                <div className="evidence-form-grid">
                  <label className="evidence-field">
                    <span>name</span>
                    <input
                      className="input"
                      value={pendingEntityForm.name}
                      onChange={(e) => onPendingEntityChange({ ...pendingEntityForm, name: e.target.value })}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>type</span>
                    <select
                      className="select"
                      value={pendingEntityForm.type}
                      onChange={(e) => onPendingEntityChange({ ...pendingEntityForm, type: e.target.value })}
                    >
                      {ENTITY_TYPE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>aliases</span>
                    <textarea
                      className="textarea"
                      rows={2}
                      value={pendingEntityForm.aliasesText}
                      onChange={(e) => onPendingEntityChange({ ...pendingEntityForm, aliasesText: e.target.value })}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>风险维度</span>
                    <select
                      className="select"
                      value={pendingEntityForm.dimension}
                      onChange={(e) => {
                        const next = e.target.value
                        onPendingEntityChange({ ...pendingEntityForm, dimension: next, reasonCode: '' })
                      }}
                    >
                      <option value="">请选择</option>
                      {DIMENSION_OPTIONS.map((dimension) => (
                        <option key={dimension} value={dimension}>{dimension}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>命中原因</span>
                    <select
                      className="select"
                      value={pendingEntityForm.reasonCode}
                      onChange={(e) => onPendingEntityChange({ ...pendingEntityForm, reasonCode: e.target.value })}
                      disabled={!pendingEntityForm.dimension}
                    >
                      <option value="">请选择</option>
                      {pendingEntityForm.dimension && getReasonOptions(pendingEntityForm.dimension).map((reason) => (
                        <option key={reason} value={reason}>{reason}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>风险等级</span>
                    <select
                      className="select"
                      value={pendingEntityForm.level}
                      onChange={(e) => onPendingEntityChange({ ...pendingEntityForm, level: e.target.value as RiskFactLevel })}
                    >
                      <option value="HIGH">高</option>
                      <option value="MEDIUM">中</option>
                      <option value="LOW">低</option>
                    </select>
                  </label>
                </div>
              )}

              {pendingElementType === 'THEME' && (
                <div className="evidence-form-grid">
                  <label className="evidence-field">
                    <span>code</span>
                    <input
                      className="input"
                      value={pendingThemeForm.code}
                      onChange={(e) => onPendingThemeChange({ ...pendingThemeForm, code: e.target.value })}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>name</span>
                    <input
                      className="input"
                      value={pendingThemeForm.name}
                      onChange={(e) => onPendingThemeChange({ ...pendingThemeForm, name: e.target.value })}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>description</span>
                    <textarea
                      className="textarea"
                      rows={2}
                      value={pendingThemeForm.description}
                      onChange={(e) => onPendingThemeChange({ ...pendingThemeForm, description: e.target.value })}
                    />
                  </label>
                  <label className="evidence-field">
                    <span>风险维度</span>
                    <select
                      className="select"
                      value={pendingThemeForm.dimension}
                      onChange={(e) => {
                        const next = e.target.value
                        onPendingThemeChange({ ...pendingThemeForm, dimension: next, reasonCode: '' })
                      }}
                    >
                      <option value="">请选择</option>
                      {DIMENSION_OPTIONS.map((dimension) => (
                        <option key={dimension} value={dimension}>{dimension}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>命中原因</span>
                    <select
                      className="select"
                      value={pendingThemeForm.reasonCode}
                      onChange={(e) => onPendingThemeChange({ ...pendingThemeForm, reasonCode: e.target.value })}
                      disabled={!pendingThemeForm.dimension}
                    >
                      <option value="">请选择</option>
                      {pendingThemeForm.dimension && getReasonOptions(pendingThemeForm.dimension).map((reason) => (
                        <option key={reason} value={reason}>{reason}</option>
                      ))}
                    </select>
                  </label>
                  <label className="evidence-field">
                    <span>风险等级</span>
                    <select
                      className="select"
                      value={pendingThemeForm.level}
                      onChange={(e) => onPendingThemeChange({ ...pendingThemeForm, level: e.target.value as RiskFactLevel })}
                    >
                      <option value="HIGH">高</option>
                      <option value="MEDIUM">中</option>
                      <option value="LOW">低</option>
                    </select>
                  </label>
                </div>
              )}

              <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
                <button className="btn btn-secondary" type="button" onClick={onSubmitPending}>
                  提交入库
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn btn-ghost" type="button" onClick={onClose}>
            取消
          </button>
        </div>
      </div>
    </div>
  )
}
