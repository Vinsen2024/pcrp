import React, { useEffect, useState } from 'react'
import { apiGet, apiPost } from '../../api/client'
import type { DictItem, RecordItem } from '../../types/dto'

type DictsResp = Record<string, DictItem[]>

export function EditRecordModal(props: { record: RecordItem; onClose: () => void; onSaved: () => void }) {
  const r = props.record
  const [dicts, setDicts] = useState<DictsResp>({})
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const [history, setHistory] = useState<Array<{ id: number; decision: string; passType: string; reviewer: string; createdAt: string }>>([])
  const [historyErr, setHistoryErr] = useState('')

  const [humanResult, setHumanResult] = useState(r.humanResult)
  const [decision, setDecision] = useState(r.decision || 'PASS')
  const [passType, setPassType] = useState(r.passType)
  const [sensitiveReason, setSensitiveReason] = useState(r.sensitiveReason || '')
  const [remark, setRemark] = useState(r.remark || '')
  const [updateReason, setUpdateReason] = useState('')

  useEffect(() => {
    apiGet<DictsResp>('/api/dicts?types=human_result,pass_type,sensitive_reason')
      .then(setDicts)
      .catch(() => {})
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadHistory() {
      try {
        setHistoryErr('')
        const resp = await apiGet<{ items: any[] }>(`/api/decisions?isbn=${encodeURIComponent(r.isbn)}&page=1&pageSize=10`)
        if (cancelled) return
        setHistory(
          (resp.items || []).map((x) => ({
            id: x.id,
            decision: x.decision,
            passType: x.passType,
            reviewer: x.reviewer,
            createdAt: x.createdAt,
          }))
        )
      } catch (e: any) {
        if (cancelled) return
        setHistoryErr(e?.message || '加载历史记录失败')
      }
    }
    loadHistory()
    return () => {
      cancelled = true
    }
  }, [r.isbn])

  async function save() {
    setErr('')
    setSaving(true)
    try {
      if (!updateReason.trim()) {
        setErr('请填写修改原因')
        return
      }
      await apiPost(`/api/records/${r.id}/update`, {
        humanResult,
        decision,
        passType,
        sensitiveReason: sensitiveReason || null,
        remark: remark || null,
        updateReason: updateReason.trim(),
      })
      props.onSaved()
    } catch (e: any) {
      setErr(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modalMask" onMouseDown={props.onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHeader">
          <div>
            <div style={{ fontWeight: 800, fontSize: 16 }}>修改审读结果 - {r.isbn}</div>
            <div className="small">{r.book?.title || '-'} / {r.book?.author || '-'} / {r.book?.publisher || '-'}</div>
          </div>
          <div className="row">
            <button onClick={props.onClose}>取消</button>
            <button className="primary" disabled={saving} onClick={save}>{saving ? '保存中…' : '保存'}</button>
          </div>
        </div>

        {err ? <div className="card" style={{ borderColor: '#f2c3c3', background: '#fff5f5' }}>{err}</div> : null}

        <div className="card">
          <div className="row">
            <div style={{ flex: 1 }}>
              <div className="small">风险等级</div>
              <select value={humanResult} onChange={(e) => setHumanResult(e.target.value)} style={{ width: '100%' }}>
                <option value="">请选择</option>
                {(dicts.human_result || []).map((d) => (
                  <option key={d.code} value={d.code}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <div className="small">审读结果</div>
              <select value={decision} onChange={(e) => setDecision(e.target.value)} style={{ width: '100%' }}>
                <option value="PASS">通过</option>
                <option value="PASS_AFTER_HANDLE">处置后通过</option>
                <option value="REJECT">不通过</option>
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <div className="small">通过方式</div>
              <select value={passType} onChange={(e) => setPassType(e.target.value)} style={{ width: '100%' }}>
                <option value="">请选择</option>
                {(dicts.pass_type || []).map((d) => (
                  <option key={d.code} value={d.code}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="row" style={{ marginTop: 10 }}>
            <div style={{ flex: 1 }}>
              <div className="small">敏感原因</div>
              <select value={sensitiveReason} onChange={(e) => setSensitiveReason(e.target.value)} style={{ width: '100%' }}>
                <option value="">无</option>
                {(dicts.sensitive_reason || []).map((d) => (
                  <option key={d.code} value={d.code}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="small">修改原因（必填）</div>
            <input value={updateReason} onChange={(e) => setUpdateReason(e.target.value)} placeholder="例如：误操作，修正结果" style={{ width: '100%' }} />
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="small">备注</div>
            <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={4} style={{ width: '100%' }} />
          </div>

          <div className="small" style={{ marginTop: 8 }}>
            提示：此功能仅用于修正审读结果（会记录审计日志）。
          </div>

          <div style={{ marginTop: 12 }}>
            <div style={{ fontWeight: 700 }}>历史审读记录（同 ISBN，最近 10 条）</div>
            {historyErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{historyErr}</div>}
            {!historyErr && history.length === 0 && <div className="small" style={{ marginTop: 6 }}>暂无历史记录</div>}
            {history.length > 0 && (
              <div style={{ marginTop: 6, border: '1px solid #eee', borderRadius: 12, overflow: 'hidden' }}>
                <table className="table" style={{ margin: 0 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 160 }}>时间</th>
                      <th style={{ width: 140 }}>审读结果</th>
                      <th style={{ width: 140 }}>通过方式</th>
                      <th>审读人</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="small">{String(h.createdAt).slice(0, 19).replace('T', ' ')}</td>
                        <td><span className="badge">{h.decision}</span></td>
                        <td><span className="badge">{h.passType}</span></td>
                        <td>{h.reviewer}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
