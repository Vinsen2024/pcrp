import React, { useEffect, useState } from 'react'
import { apiGet, apiPatch } from '../../api/client'
import type { DecisionItem, DictItem, RiskSignalItem } from '../../types/dto'

type DictsResp = Record<string, DictItem[]>

const DECISION_OPTIONS: Array<{ code: string; name: string }> = [
  { code: 'PASS', name: '通过' },
  { code: 'PASS_AFTER_HANDLE', name: '处置后通过' },
  { code: 'REJECT', name: '不通过' }
]

export function EditDecisionModal(props: {
  decision: DecisionItem
  onClose: () => void
  onSaved: () => void
}) {
  const d0 = props.decision

  const [dicts, setDicts] = useState<DictsResp>({})
  const [decision, setDecision] = useState(d0.decision)
  const [passType, setPassType] = useState(d0.passType)
  const [riskLevel, setRiskLevel] = useState(d0.riskLevel || '')
  const [actionsText, setActionsText] = useState(d0.actions ? JSON.stringify(d0.actions, null, 2) : '')
  const [remark, setRemark] = useState(d0.remark || '')
  const [updateReason, setUpdateReason] = useState('')

  const [signals, setSignals] = useState<RiskSignalItem[]>([])
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    apiGet<DictsResp>('/api/dicts?types=human_result,pass_type').then(setDicts).catch(() => {})
    apiGet<{ items: RiskSignalItem[] }>(`/api/signals?decisionId=${d0.id}&page=1&pageSize=100`)
      .then((r) => setSignals(r.items || []))
      .catch(() => {})
  }, [d0.id])

  async function save() {
    setSaving(true)
    setErr('')
    try {
      let actions: any = null
      if (actionsText.trim()) {
        try {
          actions = JSON.parse(actionsText)
        } catch {
          throw new Error('处置动作必须是合法 JSON（可留空）')
        }
      }
      await apiPatch(`/api/decisions/${d0.id}`, {
        decision,
        passType,
        riskLevel: riskLevel || null,
        actions: actions ?? {},
        remark: remark || null,
        updateReason,
        // 追加一条信号用于留痕
        signals: updateReason
          ? [{ dimension: 'MANUAL_NOTE', evidence: { text: `修改原因：${updateReason}` } }]
          : []
      })
      props.onSaved()
    } catch (e: any) {
      setErr(String(e?.message || e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modalMask" onMouseDown={props.onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHeader">
          <div>
            <div style={{ fontWeight: 800, fontSize: 16 }}>修改结论 - {d0.isbn}</div>
            <div className="small">{d0.book?.title || '-'}</div>
          </div>
          <div className="row">
            <button onClick={props.onClose}>取消</button>
            <button className="primary" disabled={saving} onClick={save}>{saving ? '保存中…' : '保存'}</button>
          </div>
        </div>

        {err ? <div className="small" style={{ color: '#c00', marginBottom: 8 }}>{err}</div> : null}

        <div className="grid2">
          <div className="card">
            <div style={{ fontWeight: 800 }}>结论</div>
            <div className="grid2" style={{ marginTop: 8 }}>
              <div>
                <div className="small">结论</div>
                <select value={decision} onChange={(e) => setDecision(e.target.value)}>
                  {DECISION_OPTIONS.map((x) => (
                    <option key={x.code} value={x.code}>{x.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <div className="small">通过策略</div>
                <select value={passType} onChange={(e) => setPassType(e.target.value)}>
                  {(dicts.pass_type || []).map((x) => (
                    <option key={x.code} value={x.code}>{x.name}</option>
                  ))}
                  {(!dicts.pass_type || dicts.pass_type.length === 0) ? (
                    <>
                      <option value="ONCE">一次性</option>
                      <option value="PERMANENT">永久</option>
                    </>
                  ) : null}
                </select>
              </div>
              <div>
                <div className="small">风险等级</div>
                <select value={riskLevel} onChange={(e) => setRiskLevel(e.target.value)}>
                  <option value="">未选择</option>
                  {(dicts.human_result || []).map((x) => (
                    <option key={x.code} value={x.code}>{x.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="small">处置动作（JSON，可留空）</div>
              <textarea rows={6} value={actionsText} onChange={(e) => setActionsText(e.target.value)} />
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="small">备注</div>
              <textarea rows={3} value={remark} onChange={(e) => setRemark(e.target.value)} />
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="small">修改原因（必填）</div>
              <input placeholder="例如：复核后修正为处置后通过" value={updateReason} onChange={(e) => setUpdateReason(e.target.value)} />
            </div>
          </div>

          <div className="card">
            <div style={{ fontWeight: 800 }}>风险信号</div>
            <div className="small" style={{ marginTop: 4 }}>与本条结论关联的信号（用于留痕与复核）</div>
            {signals.length === 0 ? (
              <div className="small" style={{ marginTop: 8 }}>暂无</div>
            ) : (
              <div style={{ marginTop: 8, border: '1px solid #eee', borderRadius: 12, overflow: 'hidden' }}>
                <table className="table" style={{ margin: 0 }}>
                  <thead>
                    <tr>
                      <th>维度</th>
                      <th>来源</th>
                      <th>证据</th>
                    </tr>
                  </thead>
                  <tbody>
                    {signals.slice(0, 20).map((s) => (
                      <tr key={s.id}>
                        <td><span className="badge">{s.dimension}</span></td>
                        <td><span className="badge">{s.source}</span></td>
                        <td className="small" style={{ maxWidth: 420 }}>{s.evidence ? JSON.stringify(s.evidence) : '-'}</td>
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
