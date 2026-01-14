import React, { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode.react'
import { apiGet, apiPost } from '../../api/client'
import type { Attachment, DictItem, TaskItem, UploadSessionResp } from '../../types/dto'
import { parsePages } from '../../utils/parsePages'

type DictsResp = Record<string, DictItem[]>

type RecordHistoryItem = {
  id: number
  humanResult: string
  passType: string
  sensitiveReason?: string | null
  reviewer: string
  createdAt: string
  remark?: string | null
}

export function ReviewModal(props: { task: TaskItem; onClose: () => void; onSubmitted: () => void }) {
  const task = props.task

  const [dicts, setDicts] = useState<DictsResp>({})
  const [uploadSession, setUploadSession] = useState<UploadSessionResp | null>(null)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [coverOpen, setCoverOpen] = useState(false)

  const [humanResult, setHumanResult] = useState('')
  const [decision, setDecision] = useState<'PASS' | 'PASS_AFTER_HANDLE' | 'REJECT'>('PASS')
  const [sensitiveReason, setSensitiveReason] = useState('')
  const [sensitiveTermsText, setSensitiveTermsText] = useState('')
  const [passType, setPassType] = useState('ONCE')
  const [remark, setRemark] = useState('')

  const [useRedact, setUseRedact] = useState(false)
  const [useTear, setUseTear] = useState(false)
  const [redactRows, setRedactRows] = useState<Array<{ page: number; text: string; note?: string }>>([])
  const [tearPagesText, setTearPagesText] = useState('')

  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string>('')

  const [history, setHistory] = useState<RecordHistoryItem[]>([])
  const [historyErr, setHistoryErr] = useState('')

  const terms = useMemo(() => {
    return sensitiveTermsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }, [sensitiveTermsText])

  useEffect(() => {
    let ws: WebSocket | null = null
    let cancelled = false

    async function init() {
      try {
        setErr('')
        // lock
        await apiPost(`/api/tasks/${task.id}/lock`, {})
        // dicts
        const d = await apiGet<DictsResp>('/api/dicts?types=human_result,pass_type,sensitive_reason')
        if (cancelled) return
        setDicts(d)

        // create upload session
        const us = await apiPost<UploadSessionResp>('/api/upload-sessions', { taskId: task.id })
        if (cancelled) return
        setUploadSession(us)

        // load existing
        const list = await apiGet<Attachment[]>(`/api/upload-sessions/${us.sessionId}/files`)
        if (cancelled) return
        setAttachments(list)

        // ws
        ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?sessionId=${us.sessionId}`)
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data)
            if (msg.type === 'fileUploaded') {
              setAttachments((prev) => [...prev, msg.data])
            }
          } catch { /* ignore */ }
        }
      } catch (e: any) {
        setErr(String(e?.message || e))
      }
    }

    init()

    return () => {
      cancelled = true
      ws?.close()
      // best-effort unlock
      apiPost(`/api/tasks/${task.id}/unlock`, {}).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id])

  // load canonical decision history by ISBN (latest first)
  useEffect(() => {
    let cancelled = false
    async function loadHistory() {
      try {
        setHistoryErr('')
        const resp = await apiGet<{ items: any[] }>(
          `/api/decisions?isbn=${encodeURIComponent(task.isbn)}&page=1&pageSize=10`
        )
        if (cancelled) return
        setHistory(
          (resp.items || []).map((r) => ({
            id: r.id,
            humanResult: r.decision,
            passType: r.passType,
            sensitiveReason: r.remark,
            reviewer: r.reviewer,
            createdAt: r.createdAt,
            remark: r.remark,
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
  }, [task.isbn])

  async function submit() {
    setSaving(true)
    setErr('')
    try {
      const handleActions: any = {}
      if (useRedact) handleActions.redact = redactRows
      if (useTear) handleActions.tear = parsePages(tearPagesText)
      const payload = {
        machineResult: task.machineResult,
        humanResult,
        decision,
        sensitiveReason: sensitiveReason || null,
        sensitiveTerms: terms,
        handleActions,
        passType,
        remark,
        uploadSessionId: uploadSession?.sessionId || null,
      }
      await apiPost(`/api/tasks/${task.id}/submit`, payload)
      props.onSubmitted()
    } catch (e: any) {
      setErr(String(e?.message || e))
    } finally {
      setSaving(false)
    }
  }

  async function uploadLocal(file: File | null) {
    if (!file || !uploadSession) return
    const base64 = await fileToDataUrl(file)
    await apiPost(`/api/upload-sessions/${uploadSession.sessionId}/files`, {
      fileBase64: base64,
      fileName: file.name,
      mime: file.type || 'image/jpeg',
    })
  }

  return (
    <div className="modalMask" onMouseDown={props.onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHeader">
          <div>
            <div style={{ fontWeight: 800, fontSize: 16 }}>审读 - {task.isbn}</div>
            <div className="small">{task.book?.title || '-'} / {task.book?.author || '-'} / {task.book?.publisher || '-'}</div>
          </div>
          <div className="row">
            <button onClick={props.onClose}>取消</button>
            <button className="primary" disabled={saving} onClick={submit}>{saving ? '提交中…' : '确定'}</button>
          </div>
        </div>

        
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <div>
              {task.book?.coverUrl ? (
                <img
                  className="thumb"
                  src={task.book.coverUrl}
                  alt="封面"
                  style={{ cursor: 'zoom-in' }}
                  onClick={() => setCoverOpen(true)}
                />
              ) : (
                <div
                  className="thumb"
                  style={{
                    width: 96,
                    height: 96,
                    border: '1px dashed #ddd',
                    borderRadius: 10,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#888'
                  }}
                >
                  无封面
                </div>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 260 }}>
              <div className="grid2">
                <div>
                  <div className="small">书名</div>
                  <div style={{ fontWeight: 700 }}>{task.book?.title || '-'}</div>
                </div>
                <div>
                  <div className="small">ISBN</div>
                  <div style={{ fontWeight: 700 }}>{task.isbn}</div>
                </div>
                <div>
                  <div className="small">作者</div>
                  <div>{task.book?.author || '-'}</div>
                </div>
                <div>
                  <div className="small">出版社</div>
                  <div>{task.book?.publisher || '-'}</div>
                </div>
                <div>
                  <div className="small">出版时间</div>
                  <div>{task.book?.publishDate || '-'}</div>
                </div>
                <div>
                  <div className="small">装帧</div>
                  <div>{task.book?.binding || '-'}</div>
                </div>
              </div>

              <div className="row" style={{ marginTop: 10 }}>
                <span className="badge">来源：{task.source}</span>
                <span className="badge">机审：{task.machineResult || '-'}</span>
              </div>

              <div style={{ marginTop: 10 }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <div style={{ fontWeight: 700 }}>历史审读记录（同 ISBN）</div>
                  <div className="small">最近 10 条</div>
                </div>

                {historyErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{historyErr}</div>}
                {!historyErr && history.length === 0 && (
                  <div className="small" style={{ marginTop: 6 }}>暂无历史记录</div>
                )}

                {history.length > 0 && (
                  <div style={{ marginTop: 6, border: '1px solid #eee', borderRadius: 12, overflow: 'hidden' }}>
                    <table className="table" style={{ margin: 0 }}>
                      <thead>
                        <tr>
                          <th style={{ width: 120 }}>时间</th>
                          <th style={{ width: 120 }}>审读结果</th>
                          <th style={{ width: 120 }}>通过方式</th>
                          <th style={{ width: 140 }}>审读人</th>
                          <th>备注</th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.map((h) => (
                          <tr key={h.id}>
                            <td className="small">{String(h.createdAt).slice(0, 19).replace('T', ' ')}</td>
                            <td><span className="badge">{h.humanResult}</span></td>
                            <td><span className="badge">{h.passType}</span></td>
                            <td>{h.reviewer}</td>
                            <td className="small">{h.remark || '-'}</td>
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

        {coverOpen && task.book?.coverUrl ? (
          <div className="modalMask" onMouseDown={() => setCoverOpen(false)}>
            <div className="modal" style={{ width: 'min(880px, 100%)', padding: 10 }} onMouseDown={(e) => e.stopPropagation()}>
              <div className="modalHeader">
                <div style={{ fontWeight: 800 }}>封面预览</div>
                <button onClick={() => setCoverOpen(false)}>关闭</button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <img src={task.book.coverUrl} alt="封面大图" style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 12, border: '1px solid #eee' }} />
              </div>
            </div>
          </div>
        ) : null}

{err && <div className="card" style={{ borderColor: '#f5c2c7', background: '#fff5f5' }}>{err}</div>}

        <div className="grid2">
          <div className="card">
            <div className="row">
              <div style={{ width: 120 }} className="small">风险等级</div>
              <select value={humanResult} onChange={(e) => setHumanResult(e.target.value)} style={{ flex: 1 }}>
                <option value="">请选择</option>
                {(dicts.human_result || []).map((d) => (
                  <option key={d.code} value={d.code}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>

            <div className="row" style={{ marginTop: 10 }}>
              <div style={{ width: 120 }} className="small">结果应用*</div>
              <select value={decision} onChange={(e) => setDecision(e.target.value as any)} style={{ flex: 1 }}>
                <option value="PASS">通过</option>
                <option value="PASS_AFTER_HANDLE">处置后通过</option>
                <option value="REJECT">不通过</option>
              </select>
            </div>

            <div className="row" style={{ marginTop: 10 }}>
              <div style={{ width: 120 }} className="small">敏感原因</div>
              <select value={sensitiveReason} onChange={(e) => setSensitiveReason(e.target.value)} style={{ flex: 1 }}>
                <option value="">请选择</option>
                {(dicts.sensitive_reason || []).map((d) => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </select>
            </div>

            <div className="row" style={{ marginTop: 10 }}>
              <div style={{ width: 120 }} className="small">敏感词(逗号分隔)</div>
              <input style={{ flex: 1 }} value={sensitiveTermsText} onChange={(e) => setSensitiveTermsText(e.target.value)} />
            </div>

            <div className="row" style={{ marginTop: 10 }}>
              <div style={{ width: 120 }} className="small">通过方式*</div>
              <select value={passType} onChange={(e) => setPassType(e.target.value)} style={{ flex: 1 }}>
                {(dicts.pass_type || []).map((d) => (
                  <option key={d.code} value={d.code}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>

            <div style={{ marginTop: 12, fontWeight: 700 }}>处理方式</div>
            <label className="row" style={{ marginTop: 8 }}>
              <input type="checkbox" checked={useRedact} onChange={(e) => setUseRedact(e.target.checked)} />
              <span>涂改</span>
            </label>
            {useRedact && (
              <div style={{ marginTop: 8 }}>
                <RedactEditor rows={redactRows} onChange={setRedactRows} />
              </div>
            )}

            <label className="row" style={{ marginTop: 8 }}>
              <input type="checkbox" checked={useTear} onChange={(e) => setUseTear(e.target.checked)} />
              <span>撕页</span>
            </label>
            {useTear && (
              <div className="row" style={{ marginTop: 8 }}>
                <div className="small" style={{ width: 120 }}>页码</div>
                <input style={{ flex: 1 }} placeholder="例如 13,14-16" value={tearPagesText} onChange={(e) => setTearPagesText(e.target.value)} />
              </div>
            )}

            <div className="row" style={{ marginTop: 10 }}>
              <div style={{ width: 120 }} className="small">备注</div>
              <textarea style={{ flex: 1, minHeight: 70 }} value={remark} onChange={(e) => setRemark(e.target.value)} />
            </div>
          </div>

          <div className="card">
            <div style={{ fontWeight: 700 }}>图片证据</div>
            <div className="small" style={{ marginTop: 4 }}>可本地上传，也可用手机扫码拍照上传（推荐）。</div>

            <div style={{ marginTop: 10 }} className="row">
              <input type="file" accept="image/*" onChange={(e) => uploadLocal(e.target.files?.[0] || null)} />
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
                  <img className="thumb" src={a.url} />
                </a>
              ))}
              {attachments.length === 0 && <div className="small">暂无图片</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function RedactEditor(props: {
  rows: Array<{ page: number; text: string; note?: string }>
  onChange: (rows: Array<{ page: number; text: string; note?: string }>) => void
}) {
  const rows = props.rows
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
              props.onChange(next)
            }}
          />
          <input
            style={{ flex: 1 }}
            placeholder="涂改内容"
            value={r.text}
            onChange={(e) => {
              const next = [...rows]
              next[idx] = { ...next[idx], text: e.target.value }
              props.onChange(next)
            }}
          />
          <button onClick={() => props.onChange(rows.filter((_, i) => i !== idx))}>删除</button>
        </div>
      ))}
      <button style={{ marginTop: 8 }} onClick={() => props.onChange([...rows, { page: 0, text: '' }])}>+ 添加一行</button>
    </div>
  )
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}
