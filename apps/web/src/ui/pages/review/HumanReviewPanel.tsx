import React, { useState } from 'react'
import QRCode from 'qrcode.react'
import type { Attachment, DictItem, UploadSessionResp } from '../../../types/dto'
import type { DecisionValue, RedactRow, SensitiveEntity, SensitiveTerm, SensitiveTopic } from './types'

type HumanReviewPanelProps = {
  dicts: Record<string, DictItem[]>
  decision: DecisionValue
  onDecisionChange: (nextValue: DecisionValue) => void
  sensitiveReason: string
  onSensitiveReasonChange: (nextValue: string) => void
  humanResult: string
  onHumanResultChange: (nextValue: string) => void
  handleEnabled: boolean
  useRedact: boolean
  onUseRedactChange: (nextValue: boolean) => void
  useTear: boolean
  onUseTearChange: (nextValue: boolean) => void
  useStamp: boolean
  onUseStampChange: (nextValue: boolean) => void
  redactRows: RedactRow[]
  onRedactRowsChange: (rows: RedactRow[]) => void
  tearPagesText: string
  onTearPagesTextChange: (nextValue: string) => void
  remark: string
  onRemarkChange: (nextValue: string) => void
  manualSensitiveTerms: SensitiveTerm[]
  onManualSensitiveTermsChange: (rows: SensitiveTerm[]) => void
  manualSensitiveEntities: SensitiveEntity[]
  onManualSensitiveEntitiesChange: (rows: SensitiveEntity[]) => void
  manualSensitiveTopics: SensitiveTopic[]
  onManualSensitiveTopicsChange: (rows: SensitiveTopic[]) => void
  entityOptions: SensitiveEntity[]
  uploadSession: UploadSessionResp | null
  attachments: Attachment[]
  onUploadLocal: (file: File | null) => void
}

export function HumanReviewPanel({
  dicts,
  decision,
  onDecisionChange,
  sensitiveReason,
  onSensitiveReasonChange,
  humanResult,
  onHumanResultChange,
  handleEnabled,
  useRedact,
  onUseRedactChange,
  useTear,
  onUseTearChange,
  useStamp,
  onUseStampChange,
  redactRows,
  onRedactRowsChange,
  tearPagesText,
  onTearPagesTextChange,
  remark,
  onRemarkChange,
  manualSensitiveTerms,
  onManualSensitiveTermsChange,
  manualSensitiveEntities,
  onManualSensitiveEntitiesChange,
  manualSensitiveTopics,
  onManualSensitiveTopicsChange,
  entityOptions,
  uploadSession,
  attachments,
  onUploadLocal,
}: HumanReviewPanelProps) {
  return (
    <div className="card">
      <div className="sectionTitle">人审操作</div>
      <div className="row" style={{ marginTop: 10 }}>
        <div style={{ flex: 1 }}>
          <div className="small">敏感等级</div>
          <select
            value={humanResult}
            onChange={(e) => onHumanResultChange(e.target.value)}
            style={{ width: '100%' }}
          >
            <option value="">请选择</option>
            {(dicts.human_result || []).map((d) => (
              <option key={d.code} value={d.code}>{d.name}</option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1 }}>
          <div className="small">审读结果*</div>
          <select
            value={decision}
            onChange={(e) => onDecisionChange(e.target.value as DecisionValue)}
            style={{ width: '100%' }}
          >
            <option value="PASS">通过</option>
            <option value="PASS_AFTER_HANDLE">处置后通过</option>
            <option value="REJECT">不通过</option>
          </select>
        </div>
      </div>

      <div className="row" style={{ marginTop: 10 }}>
        <div style={{ flex: 1 }}>
          <div className="small">敏感原因</div>
          <select
            value={sensitiveReason}
            onChange={(e) => onSensitiveReasonChange(e.target.value)}
            style={{ width: '100%' }}
          >
            <option value="">请选择</option>
            {(dicts.sensitive_reason || []).map((d) => (
              <option key={d.code} value={d.code}>{d.name}</option>
            ))}
          </select>
        </div>
      </div>

      {handleEnabled && (
        <>
          <div className="sectionTitle" style={{ marginTop: 16 }}>处理方式</div>
          <div className="small">当审读结果选择“处置后通过”时可勾选</div>

          <label className="row" style={{ marginTop: 8 }}>
            <input type="checkbox" checked={useRedact} onChange={(e) => onUseRedactChange(e.target.checked)} />
            <span>涂改</span>
          </label>
          {useRedact && (
            <div style={{ marginTop: 8 }}>
              <RedactEditor rows={redactRows} onChange={onRedactRowsChange} />
            </div>
          )}

          <label className="row" style={{ marginTop: 8 }}>
            <input type="checkbox" checked={useTear} onChange={(e) => onUseTearChange(e.target.checked)} />
            <span>撕页</span>
          </label>
          {useTear && (
            <div className="row" style={{ marginTop: 8 }}>
              <div className="small" style={{ width: 120 }}>页码</div>
              <input
                style={{ flex: 1 }}
                placeholder="例如 13,14-16"
                value={tearPagesText}
                onChange={(e) => onTearPagesTextChange(e.target.value)}
              />
            </div>
          )}

          <label className="row" style={{ marginTop: 8 }}>
            <input type="checkbox" checked={useStamp} onChange={(e) => onUseStampChange(e.target.checked)} />
            <span>盖章</span>
          </label>
        </>
      )}

      <div style={{ marginTop: 12 }}>
        <div className="small">人工审读备注</div>
        <textarea style={{ width: '100%', minHeight: 80 }} value={remark} onChange={(e) => onRemarkChange(e.target.value)} />
      </div>

      <div style={{ marginTop: 16 }}>
        <div className="sectionTitle">图片证据</div>
        <div className="small">可本地上传，也可用手机扫码拍照上传（推荐）。</div>

        <div style={{ marginTop: 10 }} className="row">
          <input type="file" accept="image/*" onChange={(e) => onUploadLocal(e.target.files?.[0] || null)} />
          {uploadSession && (
            <div style={{ marginLeft: 'auto' }} className="small">
              会话有效期至：{new Date(uploadSession.expireAt).toLocaleTimeString()}
            </div>
          )}
        </div>

        {uploadSession && (
          <div style={{ marginTop: 12 }}>
            <div className="small">手机微信扫一扫：</div>
            <div style={{ marginTop: 8, display: 'inline-block', padding: 10, border: '1px solid #eee', borderRadius: 12 }}>
              <QRCode value={uploadSession.mobileUrl} size={160} />
            </div>
            <div className="small" style={{ marginTop: 8, wordBreak: 'break-all' }}>{uploadSession.mobileUrl}</div>
          </div>
        )}

        <div style={{ marginTop: 12 }} className="row">
          {attachments.map((a) => (
            <a key={a.id} href={a.url} target="_blank" rel="noreferrer">
              <img className="thumb" src={a.url} alt="上传图片" />
            </a>
          ))}
          {attachments.length === 0 && <div className="small">暂无图片</div>}
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <div className="sectionTitle">人工补充信息</div>
        <div className="small">新增敏感信息将与机审结果并存，用于最终审读结论。</div>

        <div style={{ marginTop: 12 }}>
          <div className="subTitle">敏感词</div>
          <SensitiveTermEditor rows={manualSensitiveTerms} onChange={onManualSensitiveTermsChange} />
        </div>

        <div style={{ marginTop: 12 }}>
          <div className="subTitle">敏感实体</div>
          <div className="row" style={{ marginTop: 6 }}>
            {entityOptions.map((option) => {
              const checked = manualSensitiveEntities.some((e) => e.type === option.type && e.value === option.value)
              return (
                <label key={`${option.type}-${option.value}`} className="pill" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      if (e.target.checked) {
                        onManualSensitiveEntitiesChange([...manualSensitiveEntities, option])
                      } else {
                        onManualSensitiveEntitiesChange(
                          manualSensitiveEntities.filter((x) => !(x.type === option.type && x.value === option.value))
                        )
                      }
                    }}
                  />
                  <span>{option.type}：{option.value}</span>
                </label>
              )
            })}
            {entityOptions.length === 0 && <div className="small">暂无可选实体</div>}
          </div>
          <SensitiveEntityEditor rows={manualSensitiveEntities} onChange={onManualSensitiveEntitiesChange} />
        </div>

        <div style={{ marginTop: 12 }}>
          <div className="subTitle">敏感主题</div>
          <SensitiveTopicEditor rows={manualSensitiveTopics} onChange={onManualSensitiveTopicsChange} />
        </div>
      </div>
    </div>
  )
}

type SensitiveTermEditorProps = {
  rows: SensitiveTerm[]
  onChange: (rows: SensitiveTerm[]) => void
}

function SensitiveTermEditor({ rows, onChange }: SensitiveTermEditorProps) {
  return (
    <div style={{ marginTop: 8 }}>
      <div className="row small" style={{ fontWeight: 700 }}>
        <div style={{ width: 140 }}>敏感词</div>
        <div style={{ flex: 1 }}>上下文</div>
        <div style={{ width: 80 }} />
      </div>
      {rows.map((r, idx) => (
        <div key={idx} className="row" style={{ marginTop: 6 }}>
          <input
            style={{ width: 140 }}
            value={r.term}
            onChange={(e) => {
              const next = [...rows]
              next[idx] = { ...next[idx], term: e.target.value }
              onChange(next)
            }}
            placeholder="敏感词"
          />
          <input
            style={{ flex: 1 }}
            placeholder="上下文"
            value={r.context || ''}
            onChange={(e) => {
              const next = [...rows]
              next[idx] = { ...next[idx], context: e.target.value }
              onChange(next)
            }}
          />
          <button onClick={() => onChange(rows.filter((_, i) => i !== idx))}>删除</button>
        </div>
      ))}
      <button style={{ marginTop: 8 }} onClick={() => onChange([...rows, { term: '', context: '' }])}>+ 添加敏感词</button>
    </div>
  )
}

type SensitiveEntityEditorProps = {
  rows: SensitiveEntity[]
  onChange: (rows: SensitiveEntity[]) => void
}

function SensitiveEntityEditor({ rows, onChange }: SensitiveEntityEditorProps) {
  const [type, setType] = useState('')
  const [value, setValue] = useState('')

  function addEntity() {
    if (!type.trim() || !value.trim()) return
    onChange([...rows, { type: type.trim(), value: value.trim() }])
    setType('')
    setValue('')
  }

  return (
    <div style={{ marginTop: 8 }}>
      <div className="row">
        <input style={{ width: 120 }} placeholder="实体类型" value={type} onChange={(e) => setType(e.target.value)} />
        <input style={{ flex: 1 }} placeholder="实体内容" value={value} onChange={(e) => setValue(e.target.value)} />
        <button onClick={addEntity}>添加</button>
      </div>
      {rows.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {rows.map((r, idx) => (
            <div key={`${r.type}-${r.value}-${idx}`} className="row" style={{ marginTop: 6 }}>
              <div className="pill">{r.type}：{r.value}</div>
              <button onClick={() => onChange(rows.filter((_, i) => i !== idx))}>移除</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

type SensitiveTopicEditorProps = {
  rows: SensitiveTopic[]
  onChange: (rows: SensitiveTopic[]) => void
}

function SensitiveTopicEditor({ rows, onChange }: SensitiveTopicEditorProps) {
  return (
    <div style={{ marginTop: 8 }}>
      <div className="row small" style={{ fontWeight: 700 }}>
        <div style={{ width: 160 }}>敏感主题</div>
        <div style={{ flex: 1 }}>备注</div>
        <div style={{ width: 80 }} />
      </div>
      {rows.map((r, idx) => (
        <div key={idx} className="row" style={{ marginTop: 6 }}>
          <input
            style={{ width: 160 }}
            value={r.topic}
            onChange={(e) => {
              const next = [...rows]
              next[idx] = { ...next[idx], topic: e.target.value }
              onChange(next)
            }}
            placeholder="主题"
          />
          <input
            style={{ flex: 1 }}
            placeholder="备注"
            value={r.note || ''}
            onChange={(e) => {
              const next = [...rows]
              next[idx] = { ...next[idx], note: e.target.value }
              onChange(next)
            }}
          />
          <button onClick={() => onChange(rows.filter((_, i) => i !== idx))}>删除</button>
        </div>
      ))}
      <button style={{ marginTop: 8 }} onClick={() => onChange([...rows, { topic: '', note: '' }])}>+ 添加敏感主题</button>
    </div>
  )
}

type RedactEditorProps = {
  rows: RedactRow[]
  onChange: (rows: RedactRow[]) => void
}

function RedactEditor({ rows, onChange }: RedactEditorProps) {
  return (
    <div>
      <div className="row small" style={{ fontWeight: 700 }}>
        <div style={{ width: 70 }}>页码</div>
        <div style={{ flex: 1 }}>涂改内容</div>
        <div style={{ width: 80 }} />
      </div>
      {rows.map((r, idx) => (
        <div key={idx} className="row" style={{ marginTop: 6 }}>
          <input
            style={{ width: 70 }}
            value={String(r.page)}
            onChange={(e) => {
              const n = Number(e.target.value)
              const next = [...rows]
              next[idx] = { ...next[idx], page: Number.isFinite(n) ? n : 0 }
              onChange(next)
            }}
          />
          <input
            style={{ flex: 1 }}
            placeholder="涂改内容"
            value={r.text}
            onChange={(e) => {
              const next = [...rows]
              next[idx] = { ...next[idx], text: e.target.value }
              onChange(next)
            }}
          />
          <button onClick={() => onChange(rows.filter((_, i) => i !== idx))}>删除</button>
        </div>
      ))}
      <button style={{ marginTop: 8 }} onClick={() => onChange([...rows, { page: 0, text: '' }])}>+ 添加一行</button>
    </div>
  )
}
