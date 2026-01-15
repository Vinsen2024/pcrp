import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode.react'
import { apiGet, apiPost } from '../../api/client'
import type { AiConfig, Attachment, DictItem, MachineReviewConfig, MachineReviewFinding, PlatformBookResponse, RiskSignal, TaskItem, UploadSessionResp } from '../../types/dto'
import { parsePages } from '../../utils/parsePages'
import { BookInfoCard } from '../review/BookInfoCard'
import { PlatformCard } from '../review/PlatformCard'

type BookInfoCardProps = {
  task: TaskItem | null
  coverNode: React.ReactNode
}

function BookInfoCard({ task, coverNode }: BookInfoCardProps) {
  return (
    <div className="card" style={{ position: 'relative' }}>
      <span className="badge" style={{ position: 'absolute', top: 12, right: 12 }}>来源：{task?.source || '-'}</span>
      <div className="sectionTitle">图书基本信息</div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>{coverNode}</div>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="grid2">
            <div>
              <div className="small">书名</div>
              <div style={{ fontWeight: 700 }}>{task?.book?.title || '-'}</div>
            </div>
            <div>
              <div className="small">ISBN</div>
              <div style={{ fontWeight: 700 }}>{task?.isbn || '-'}</div>
            </div>
            <div>
              <div className="small">作者</div>
              <div>{task?.book?.author || '-'}</div>
            </div>
            <div>
              <div className="small">出版社</div>
              <div>{task?.book?.publisher || '-'}</div>
            </div>
            <div>
              <div className="small">出版时间</div>
              <div>{task?.book?.publishDate || '-'}</div>
            </div>
            <div>
              <div className="small">装帧</div>
              <div>{task?.book?.binding || '-'}</div>
            </div>
          </div>

          <div className="row" style={{ marginTop: 10 }}>
            <span className="badge">机审：{task?.machineResult || '-'}</span>
            <span className="badge">状态：{task?.status || '-'}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

type DictsResp = Record<string, DictItem[]>

type RecordHistoryItem = {
  id: number
  humanResult: string
  passType: string
  reviewType?: string | null
  sensitiveReason?: string | null
  reviewer: string
  createdAt: string
  remark?: string | null
}

type SensitiveTerm = { term: string; context?: string }

type SensitiveEntity = { type: string; value: string }

type SensitiveTopic = { topic: string; note?: string }

const defaultAiPrompt = '你是审读系统的AI助手，请基于图书信息、风险点与历史记录，给出风险概要、可能问题与建议处置。'

export function ReviewPage() {
  const { taskId } = useParams()
  const nav = useNavigate()

  const [task, setTask] = useState<TaskItem | null>(null)
  const [dicts, setDicts] = useState<DictsResp>({})
  const [uploadSession, setUploadSession] = useState<UploadSessionResp | null>(null)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [coverOpen, setCoverOpen] = useState(false)
  const [platformEnabled, setPlatformEnabled] = useState(false)
  const [platformInfo, setPlatformInfo] = useState<PlatformBookResponse | null>(null)
  const [platformLoading, setPlatformLoading] = useState(false)
  const [platformErr, setPlatformErr] = useState('')
  const [platformImageIndex, setPlatformImageIndex] = useState(0)

  const [humanResult, setHumanResult] = useState('')
  const [decision, setDecision] = useState<'PASS' | 'PASS_AFTER_HANDLE' | 'REJECT'>('PASS')
  const [sensitiveReason, setSensitiveReason] = useState('')
  const [manualSensitiveTerms, setManualSensitiveTerms] = useState<SensitiveTerm[]>([])
  const [manualSensitiveEntities, setManualSensitiveEntities] = useState<SensitiveEntity[]>([])
  const [manualSensitiveTopics, setManualSensitiveTopics] = useState<SensitiveTopic[]>([])
  const [passType, setPassType] = useState('ONCE')
  const [remark, setRemark] = useState('')

  const [useRedact, setUseRedact] = useState(false)
  const [useTear, setUseTear] = useState(false)
  const [useStamp, setUseStamp] = useState(false)
  const [redactRows, setRedactRows] = useState<Array<{ page: number; text: string; note?: string }>>([])
  const [tearPagesText, setTearPagesText] = useState('')

  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string>('')

  const [history, setHistory] = useState<RecordHistoryItem[]>([])
  const [historyErr, setHistoryErr] = useState('')

  const [signals, setSignals] = useState<RiskSignal[]>([])
  const [signalsErr, setSignalsErr] = useState('')
  const [machineFindings, setMachineFindings] = useState<MachineReviewFinding[]>([])
  const [machineFindingsErr, setMachineFindingsErr] = useState('')
  const [machineCategoryFilter, setMachineCategoryFilter] = useState('')
  const [machineConfig, setMachineConfig] = useState<MachineReviewConfig | null>(null)
  const [machineRunErr, setMachineRunErr] = useState('')
  const [machineRunning, setMachineRunning] = useState(false)

  const [aiErr, setAiErr] = useState('')
  const [aiSummary, setAiSummary] = useState('')
  const [aiConfig, setAiConfig] = useState<AiConfig | null>(null)

  const handleEnabled = decision === 'PASS_AFTER_HANDLE'

  const machineRisk = useMemo(() => toRiskLevel(task?.machineResult || ''), [task?.machineResult])
  const machineRiskCategories = useMemo(() => toMachineRiskCategories(machineFindings), [machineFindings])

  const entityOptions = useMemo(() => {
    if (!task?.book) return []
    const options: SensitiveEntity[] = []
    if (task.book.author) options.push({ type: '作者', value: task.book.author })
    if (task.book.publisher) options.push({ type: '出版社', value: task.book.publisher })
    return options
  }, [task?.book])

  const aiSignals = useMemo(() => signals.filter((s) => s.dimension === 'AI_SEMANTIC'), [signals])
  const sensitiveTopicSignals = useMemo(
    () => signals.filter((s) => ['SENSITIVE_TOPIC', 'SENSITIVE_THEME'].includes(s.dimension)),
    [signals]
  )
  const sensitiveImageSignals = useMemo(
    () => signals.filter((s) => ['SENSITIVE_IMAGE', 'IMAGE'].includes(s.dimension)),
    [signals]
  )
  const machineCategories = useMemo(
    () => Array.from(new Set(machineFindings.map((finding) => finding.category))).filter(Boolean),
    [machineFindings]
  )
  const visibleFindings = useMemo(
    () => (machineCategoryFilter ? machineFindings.filter((finding) => finding.category === machineCategoryFilter) : machineFindings),
    [machineCategoryFilter, machineFindings]
  )
  const platformImageList = useMemo(() => getPlatformImages(platformInfo), [platformInfo])
  const platformCover = useMemo(() => getPlatformCover(platformInfo), [platformInfo])
  const platformFields = useMemo(() => getPlatformFields(platformInfo), [platformInfo])

  useEffect(() => {
    let cancelled = false
    async function init() {
      if (!taskId) return
      try {
        setErr('')
        setSignalsErr('')
        setPlatformErr('')
        const t = await apiGet<TaskItem>(`/api/tasks/${taskId}`)
        if (cancelled) return
        setTask(t)
        setPlatformEnabled(Boolean(t.usePlatformData))

        const d = await apiGet<DictsResp>('/api/dicts?types=human_result,pass_type,sensitive_reason')
        if (!cancelled) setDicts(d)

        await apiPost(`/api/tasks/${taskId}/lock`, {})

        const us = await apiPost<UploadSessionResp>('/api/upload-sessions', { taskId: Number(taskId) })
        if (cancelled) return
        setUploadSession(us)
        const attachmentsResp = await apiGet<Attachment[]>(`/api/tasks/${taskId}/attachments`)
        if (!cancelled) setAttachments(attachmentsResp)

        const resp = await apiGet<{ items: any[] }>(`/api/decisions?isbn=${encodeURIComponent(t.isbn)}&page=1&pageSize=10`)
        if (!cancelled) {
          setHistory(
            (resp.items || []).map((r) => ({
              id: r.id,
              humanResult: r.decision,
              passType: r.passType,
              reviewType: r.reviewType || r.reviewMode || null,
              sensitiveReason: r.remark,
              reviewer: r.reviewer,
              createdAt: r.createdAt,
              remark: r.remark,
            }))
          )
        }

        try {
          const signalResp = await apiGet<{ items: RiskSignal[] }>(`/api/signals?isbn=${encodeURIComponent(t.isbn)}&page=1&pageSize=200`)
          if (!cancelled) setSignals(signalResp.items || [])
        } catch (signalError: any) {
          if (!cancelled) setSignalsErr(signalError?.message || '加载风险信号失败')
        }

        try {
          const findingsResp = await apiGet<{ items: MachineReviewFinding[] }>(`/api/machine-review/findings?taskId=${t.id}`)
          if (!cancelled) setMachineFindings(findingsResp.items || [])
        } catch (findingError: any) {
          if (!cancelled) setMachineFindingsErr(findingError?.message || '加载机审命中失败')
        }

        apiGet<AiConfig>('/api/ai/config')
          .then((cfg) => {
            if (!cancelled) setAiConfig(cfg)
          })
          .catch(() => {})

        apiGet<MachineReviewConfig>('/api/machine-review/config')
          .then((cfg) => {
            if (!cancelled) setMachineConfig(cfg)
          })
          .catch(() => {})

        if (t.usePlatformData) {
          setPlatformLoading(true)
          try {
            const platform = await apiGet<PlatformBookResponse>(`/api/platform-books/${encodeURIComponent(t.isbn)}?taskId=${t.id}`)
            if (!cancelled) setPlatformInfo(platform)
          } catch (platformError: any) {
            if (!cancelled) setPlatformErr(platformError?.message || '加载平台数据失败')
          } finally {
            if (!cancelled) setPlatformLoading(false)
          }
        }
      } catch (e: any) {
        if (!cancelled) setErr(String(e?.message || e))
      }
    }

    init()

    return () => {
      cancelled = true
      if (taskId) {
        apiPost(`/api/tasks/${taskId}/unlock`, {}).catch(() => {})
      }
    }
  }, [taskId])

  useEffect(() => {
    if (!handleEnabled) {
      setUseRedact(false)
      setUseTear(false)
      setUseStamp(false)
    }
  }, [handleEnabled])

  useEffect(() => {
    if (aiSignals.length === 0) return
    const latest = aiSignals[0]
    const text = String((latest.evidence as any)?.text || '')
    if (text) setAiSummary(text)
  }, [aiSignals])

  async function submit() {
    if (!task) return
    setSaving(true)
    setErr('')
    try {
      const handleActions: any = {}
      if (handleEnabled) {
        if (useRedact) handleActions.redact = redactRows
        if (useTear) handleActions.tear = parsePages(tearPagesText)
        if (useStamp) handleActions.stamp = true
      }
      const payload = {
        machineResult: task.machineResult,
        humanResult,
        decision,
        sensitiveReason: sensitiveReason || null,
        sensitiveTerms: manualSensitiveTerms.filter((t) => t.term).map((t) => ({ term: t.term, context: t.context || '' })),
        sensitiveEntities: manualSensitiveEntities.filter((e) => e.type && e.value),
        sensitiveTopics: manualSensitiveTopics.filter((t) => t.topic).map((t) => ({ topic: t.topic, note: t.note || '' })),
        handleActions,
        passType,
        remark,
        uploadSessionId: uploadSession?.sessionId || null,
      }
      await apiPost(`/api/tasks/${task.id}/submit`, payload)
      nav(-1)
    } catch (e: any) {
      setErr(String(e?.message || e))
    } finally {
      setSaving(false)
    }
  }

  async function togglePlatformEnhancement(enable: boolean) {
    if (!task) return
    setPlatformLoading(true)
    setPlatformErr('')
    try {
      const resp = await apiPost<PlatformBookResponse>(`/api/platform-books/enhance`, { taskId: task.id, enable })
      setPlatformEnabled(resp.enabled)
      setPlatformInfo(resp.enabled ? resp : null)
      setTask((prev) => (prev ? { ...prev, usePlatformData: resp.enabled } : prev))
    } catch (platformError: any) {
      setPlatformErr(platformError?.message || '平台数据切换失败')
    } finally {
      setPlatformLoading(false)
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
    const list = await apiGet<Attachment[]>(`/api/tasks/${task?.id}/attachments`)
    setAttachments(list)
  }

  async function refreshMachineData(currentTaskId: number, isbn: string) {
    const findingsResp = await apiGet<{ items: MachineReviewFinding[] }>(`/api/machine-review/findings?taskId=${currentTaskId}`)
    setMachineFindings(findingsResp.items || [])
    const refreshed = await apiGet<{ items: RiskSignal[] }>(`/api/signals?isbn=${encodeURIComponent(isbn)}&page=1&pageSize=200`)
    setSignals(refreshed.items || [])
    const updatedTask = await apiGet<TaskItem>(`/api/tasks/${currentTaskId}`)
    setTask(updatedTask)
    const configResp = await apiGet<MachineReviewConfig>('/api/machine-review/config')
    setMachineConfig(configResp)
  }

  async function runMachineReview() {
    if (!task) return
    setMachineRunning(true)
    setMachineRunErr('')
    setAiErr('')
    try {
      const text = [task.isbn, task.book?.title, task.book?.author, task.book?.publisher].filter(Boolean).join(' ')
      await apiPost('/api/machine-review/run', {
        taskId: task.id,
        segments: [{ source: 'TEXT', text }],
        triggeredBy: 'manual',
      })
      try {
        const aiResp = await apiPost<{ text: string }>(`/api/ai/semantic`, { taskId: task.id })
        setAiSummary(aiResp.text)
      } catch (e: any) {
        setAiErr(String(e?.message || e))
      }
      await refreshMachineData(task.id, task.isbn)
    } catch (e: any) {
      setMachineRunErr(String(e?.message || e))
    } finally {
      setMachineRunning(false)
    }
  }

  const hasMachineReview = machineFindings.length > 0 || Boolean(task?.machineResult) || Boolean(aiSummary)
  const remainingQuota = machineConfig ? Math.max(0, machineConfig.quota - machineConfig.usedCount) : 0
  const canRunMachineReview = Boolean(machineConfig?.enabled) && remainingQuota > 0
  const platformToggleLabel = platformEnabled ? '关闭平台数据' : '启用平台数据'
  const coverNode = task?.book?.coverUrl ? (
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
  )

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">审读任务 - {task?.id ?? '-'}</div>
        </div>
        <div className="row">
          <button onClick={() => nav(-1)}>返回</button>
          <button className="primary" disabled={saving} onClick={submit}>{saving ? '提交中…' : '提交'}</button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f5c2c7', background: '#fff5f5' }}>{err}</div>}

      <div className="reviewGrid">
        <div className="reviewColumn">
          <div className="card" style={{ position: 'relative' }}>
            <span className="badge" style={{ position: 'absolute', top: 12, right: 12 }}>来源：{task?.source || '-'}</span>
            <div className="sectionTitle">图书基本信息</div>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <div>{coverNode}</div>
              <div style={{ flex: 1, minWidth: 260 }}>
                <div className="grid2">
                  <div>
                    <div className="small">书名</div>
                    <div style={{ fontWeight: 700 }}>{task?.book?.title || '-'}</div>
                  </div>
                  <div>
                    <div className="small">ISBN</div>
                    <div style={{ fontWeight: 700 }}>{task?.isbn || '-'}</div>
                  </div>
                  <div>
                    <div className="small">作者</div>
                    <div>{task?.book?.author || '-'}</div>
                  </div>
                  <div>
                    <div className="small">出版社</div>
                    <div>{task?.book?.publisher || '-'}</div>
                  </div>
                  <div>
                    <div className="small">出版时间</div>
                    <div>{task?.book?.publishDate || '-'}</div>
                  </div>
                  <div>
                    <div className="small">装帧</div>
                    <div>{task?.book?.binding || '-'}</div>
                  </div>
                </div>

                <div className="row" style={{ marginTop: 10 }}>
                  <span className="badge">机审：{task?.machineResult || '-'}</span>
                  <span className="badge">状态：{task?.status || '-'}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="sectionTitle">平台图书主数据库（可选）</div>
              <button
                className={platformEnabled ? '' : 'primary'}
                disabled={platformLoading}
                onClick={() => togglePlatformEnhancement(!platformEnabled)}
              >
                {platformToggleLabel}
              </button>
            </div>
            <div className="small" style={{ marginTop: 6 }}>
              启用后系统会在审读中补充平台主库信息，不会覆盖用户导入数据，并生成可计费的调用记录。
            </div>
            {platformErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{platformErr}</div>}
            {!platformEnabled && !platformErr && (
              <div className="small" style={{ marginTop: 8 }}>未启用平台增强，本次审读仅使用用户自带信息。</div>
            )}
            {platformEnabled && (
              <div style={{ marginTop: 10 }}>
                {platformLoading && <div className="small">平台数据加载中…</div>}
                {!platformLoading && platformInfo && (
                  <>
                    <div className="row" style={{ marginBottom: 8 }}>
                      <span className="badge">来源：{platformInfo.source === 'MASTER' ? '平台主库' : platformInfo.source === 'PENDING' ? '待确认数据' : '暂无数据'}</span>
                      {platformInfo.usageId ? <span className="badge">调用记录：#{platformInfo.usageId}</span> : null}
                    </div>
                    {platformInfo.source === 'NONE' ? (
                      <div className="small">平台主库暂无该书，已进入定制增强流程。</div>
                    ) : (
                      <>
                        <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
                          <div>
                            {platformCover ? (
                              <img className="thumb" src={platformCover} alt="平台封面" />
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
                          <div style={{ flex: 1 }} className="grid2">
                            {platformFields.map((field) => (
                              <div key={field.label}>
                                <div className="small">{field.label}</div>
                                <div>{field.value || '-'}</div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div style={{ marginTop: 16 }}>
                          <div className="subTitle">内页图</div>
                          {platformImageList.length === 0 && <div className="small">暂无内页图</div>}
                          {platformImageList.length > 0 && (
                            <div style={{ marginTop: 8 }}>
                              <div className="row" style={{ alignItems: 'center', gap: 12 }}>
                                <button
                                  disabled={platformImageIndex === 0}
                                  onClick={() => setPlatformImageIndex((prev) => Math.max(0, prev - 1))}
                                >
                                  上一张
                                </button>
                                <div className="small">第 {platformImageIndex + 1} / {platformImageList.length} 张</div>
                                <button
                                  disabled={platformImageIndex === platformImageList.length - 1}
                                  onClick={() => setPlatformImageIndex((prev) => Math.min(platformImageList.length - 1, prev + 1))}
                                >
                                  下一张
                                </button>
                              </div>
                              <div style={{ marginTop: 10 }}>
                                <img
                                  src={platformImageList[platformImageIndex]}
                                  alt={`内页图 ${platformImageIndex + 1}`}
                                  style={{ maxWidth: '100%', borderRadius: 12, border: '1px solid #eee' }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          <div className="card">
            <div className="sectionTitle">机审信息</div>
            {!task?.machineResult && machineFindings.length === 0 && signals.length === 0 && (
              <div className="small" style={{ marginTop: 6 }}>未启用机审或暂无机审信息。</div>
            )}

            {history.length > 0 && (
              <div style={{ marginTop: 6, border: '1px solid #eee', borderRadius: 12, overflow: 'hidden' }}>
                <table className="table" style={{ margin: 0 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 140 }}>时间</th>
                      <th style={{ width: 140 }}>审读结果</th>
                      <th style={{ width: 160 }}>审读人</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="small">{String(h.createdAt).slice(0, 19).replace('T', ' ')}</td>
                        <td><span className="badge">{h.humanResult}</span></td>
                        <td>{h.reviewer}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ marginTop: 8 }}>
              <div className="subTitle">机审命中</div>
              <div className="row" style={{ marginTop: 6, alignItems: 'center' }}>
                <div className="small" style={{ width: 80 }}>分类筛选</div>
                <select value={machineCategoryFilter} onChange={(e) => setMachineCategoryFilter(e.target.value)}>
                  <option value="">全部</option>
                  {machineCategories.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>
              {machineFindingsErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{machineFindingsErr}</div>}
              {machineFindings.length === 0 && !machineFindingsErr && hasMachineReview && <div className="small">暂无机审命中</div>}
              {machineFindings.length > 0 && visibleFindings.length === 0 && !machineFindingsErr && (
                <div className="small" style={{ marginTop: 6 }}>暂无匹配的机审命中</div>
              )}
              {visibleFindings.map((finding) => (
                <div key={finding.id} className="softPanel" style={{ marginTop: 8 }}>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span className="badge">{finding.category}</span>
                    <span className="pill">{finding.term}</span>
                    {finding.variant && <span className="small">变体：{finding.variant}</span>}
                    <span className="small">来源：{finding.source}</span>
                  </div>
                  <div className="small" style={{ marginTop: 4 }}>
                    位置：{[finding.chapter && `章节 ${finding.chapter}`, finding.page && `页码 ${finding.page}`, finding.paragraph && `段落 ${finding.paragraph}`]
                      .filter(Boolean)
                      .join(' / ') || '未知'}
                  </div>
                  <div className="small" style={{ marginTop: 4 }}>上下文：{finding.context || '暂无上下文'}</div>
                </div>
              ))}
              {!hasMachineReview && (
                <div className="softPanel" style={{ marginTop: 8 }}>
                  <div className="small">当前任务尚未执行机审。</div>
                  {machineConfig && (
                    <div className="small" style={{ marginTop: 4 }}>剩余额度：{remainingQuota} / {machineConfig.quota}</div>
                  )}
                  {machineRunErr && <div className="small" style={{ marginTop: 6, color: '#c00' }}>{machineRunErr}</div>}
                  <div style={{ marginTop: 8 }}>
                    <button className="primary" disabled={!canRunMachineReview || machineRunning} onClick={runMachineReview}>
                      {machineRunning ? '执行中…' : '执行机审'}
                    </button>
                    {!canRunMachineReview && machineConfig && (
                      <div className="small" style={{ marginTop: 6, color: '#c00' }}>
                        {machineConfig.enabled ? '机审额度已用完' : '机审能力未启用'}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div style={{ marginTop: 16 }}>
              <div className="subTitle">AI语义分析</div>
              <div className="small" style={{ marginTop: 4 }}>模型提示词：{aiConfig?.prompt || defaultAiPrompt}</div>
              {signalsErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{signalsErr}</div>}
              {aiErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{aiErr}</div>}
              <div className="softPanel" style={{ marginTop: 8 }}>
                <div className="small" style={{ whiteSpace: 'pre-wrap' }}>{aiSummary || (hasMachineReview ? '暂无分析内容' : '机审完成后生成AI语义分析结果。')}</div>
              </div>
              {aiSignals.length > 0 && (
                <div className="small" style={{ marginTop: 8 }}>最近生成：{String(aiSignals[0].createdAt).slice(0, 19).replace('T', ' ')}</div>
              )}
            </div>

            <div style={{ marginTop: 16 }}>
              <div className="subTitle">命中敏感主题</div>
              <div className="row" style={{ marginTop: 6, flexWrap: 'wrap', gap: 8 }}>
                {sensitiveTopicSignals.length === 0 && <div className="small">暂无敏感主题</div>}
                {sensitiveTopicSignals.map((signal) => (
                  <span key={signal.id} className="pill">{formatSignalText(signal)}</span>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 16 }}>
              <div className="subTitle">敏感图片</div>
              <div className="row" style={{ marginTop: 8 }}>
                {getSensitiveImages(sensitiveImageSignals).length === 0 && <div className="small">暂无敏感图片</div>}
                {getSensitiveImages(sensitiveImageSignals).map((url, idx) => (
                  <a key={`${url}-${idx}`} href={url} target="_blank" rel="noreferrer">
                    <img className="thumb" src={url} alt="敏感图片" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="reviewColumn">
          <div className="card">
            <div className="sectionTitle">人审操作</div>
            <div className="row" style={{ marginTop: 10 }}>
              <div style={{ flex: 1 }}>
                <div className="small">敏感原因</div>
                <select value={sensitiveReason} onChange={(e) => setSensitiveReason(e.target.value)} style={{ width: '100%' }}>
                  <option value="">请选择</option>
                  {(dicts.sensitive_reason || []).map((d) => (
                    <option key={d.code} value={d.code}>{d.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="row" style={{ marginTop: 10 }}>
              <div style={{ flex: 1 }}>
                <div className="small">敏感等级</div>
                <select value={humanResult} onChange={(e) => setHumanResult(e.target.value)} style={{ width: '100%' }}>
                  <option value="">请选择</option>
                  {(dicts.human_result || []).map((d) => (
                    <option key={d.code} value={d.code}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <div className="small">审读结果*</div>
                <select value={decision} onChange={(e) => setDecision(e.target.value as any)} style={{ width: '100%' }}>
                  <option value="PASS">通过</option>
                  <option value="PASS_AFTER_HANDLE">处置后通过</option>
                  <option value="REJECT">不通过</option>
                </select>
              </div>
            </div>

            <div className="row" style={{ marginTop: 10 }}>
              <div style={{ flex: 1 }}>
                <div className="small">敏感原因</div>
                <select value={sensitiveReason} onChange={(e) => setSensitiveReason(e.target.value)} style={{ width: '100%' }}>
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

                <label className="row" style={{ marginTop: 8 }}>
                  <input type="checkbox" checked={useStamp} onChange={(e) => setUseStamp(e.target.checked)} />
                  <span>盖章</span>
                </label>
              </>
            )}

            <div style={{ marginTop: 12 }}>
              <div className="small">人工审读备注</div>
              <textarea style={{ width: '100%', minHeight: 80 }} value={remark} onChange={(e) => setRemark(e.target.value)} />
            </div>
          </div>

          <div className="card">
            <div className="sectionTitle">人工补充信息</div>
            <div className="small">新增敏感信息将与机审结果并存，用于最终审读结论。</div>

            <div style={{ marginTop: 12 }}>
              <div className="subTitle">敏感词</div>
              <SensitiveTermEditor rows={manualSensitiveTerms} onChange={setManualSensitiveTerms} />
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
                            setManualSensitiveEntities((prev) => [...prev, option])
                          } else {
                            setManualSensitiveEntities((prev) => prev.filter((x) => !(x.type === option.type && x.value === option.value)))
                          }
                        }}
                      />
                      <span>{option.type}：{option.value}</span>
                    </label>
                  )
                })}
                {entityOptions.length === 0 && <div className="small">暂无可选实体</div>}
              </div>
              <SensitiveEntityEditor rows={manualSensitiveEntities} onChange={setManualSensitiveEntities} />
            </div>

            <div style={{ marginTop: 12 }}>
              <div className="subTitle">敏感主题</div>
              <SensitiveTopicEditor rows={manualSensitiveTopics} onChange={setManualSensitiveTopics} />
            </div>
          </div>
        </div>
      </div>

      {coverOpen && task?.book?.coverUrl ? (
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
    </div>
  )
}


type PlatformField = {
  label: string
  value?: string
}

type PlatformCardProps = {
  platformEnabled: boolean
  platformToggleLabel: string
  platformLoading: boolean
  platformErr: string
  platformInfo: PlatformBookResponse | null
  platformCover: string
  platformFields: PlatformField[]
  platformImageIndex: number
  platformImageList: string[]
  onToggle: (nextValue: boolean) => void
  onChangeImageIndex: React.Dispatch<React.SetStateAction<number>>
}

function PlatformCard({
  platformEnabled,
  platformToggleLabel,
  platformLoading,
  platformErr,
  platformInfo,
  platformCover,
  platformFields,
  platformImageIndex,
  platformImageList,
  onToggle,
  onChangeImageIndex,
}: PlatformCardProps) {
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="sectionTitle">平台图书主数据库（可选）</div>
        <button
          className={platformEnabled ? '' : 'primary'}
          disabled={platformLoading}
          onClick={() => onToggle(!platformEnabled)}
        >
          {platformToggleLabel}
        </button>
      </div>
      <div className="small" style={{ marginTop: 6 }}>
        启用后系统会在审读中补充平台主库信息，不会覆盖用户导入数据，并生成可计费的调用记录。
      </div>
      {platformErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{platformErr}</div>}
      {!platformEnabled && !platformErr && (
        <div className="small" style={{ marginTop: 8 }}>未启用平台增强，本次审读仅使用用户自带信息。</div>
      )}
      {platformEnabled && (
        <div style={{ marginTop: 10 }}>
          {platformLoading && <div className="small">平台数据加载中…</div>}
          {!platformLoading && platformInfo && (
            <>
              <div className="row" style={{ marginBottom: 8 }}>
                <span className="badge">来源：{platformInfo.source === 'MASTER' ? '平台主库' : platformInfo.source === 'PENDING' ? '待确认数据' : '暂无数据'}</span>
                {platformInfo.usageId ? <span className="badge">调用记录：#{platformInfo.usageId}</span> : null}
              </div>
              {platformInfo.source === 'NONE' ? (
                <div className="small">平台主库暂无该书，已进入定制增强流程。</div>
              ) : (
                <>
                  <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
                    <div>
                      {platformCover ? (
                        <img className="thumb" src={platformCover} alt="平台封面" />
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
                    <div style={{ flex: 1 }} className="grid2">
                      {platformFields.map((field) => (
                        <div key={field.label}>
                          <div className="small">{field.label}</div>
                          <div>{field.value || '-'}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ marginTop: 16 }}>
                    <div className="subTitle">内页图</div>
                    {platformImageList.length === 0 && <div className="small">暂无内页图</div>}
                    {platformImageList.length > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <div className="row" style={{ alignItems: 'center', gap: 12 }}>
                          <button
                            disabled={platformImageIndex === 0}
                            onClick={() => onChangeImageIndex((prev) => Math.max(0, prev - 1))}
                          >
                            上一张
                          </button>
                          <div className="small">第 {platformImageIndex + 1} / {platformImageList.length} 张</div>
                          <button
                            disabled={platformImageIndex === platformImageList.length - 1}
                            onClick={() => onChangeImageIndex((prev) => Math.min(platformImageList.length - 1, prev + 1))}
                          >
                            下一张
                          </button>
                        </div>
                        <div style={{ marginTop: 10 }}>
                          <img
                            src={platformImageList[platformImageIndex]}
                            alt={`内页图 ${platformImageIndex + 1}`}
                            style={{ maxWidth: '100%', borderRadius: 12, border: '1px solid #eee' }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

function toRiskLevel(code: string) {
  if (!code) return { level: '-', code: '-' }
  const v = String(code).toUpperCase()
  if (v.includes('HIGH') || v.includes('BLACK')) return { level: '高', code }
  if (v.includes('MEDIUM') || v.includes('GRAY') || v.includes('YELLOW')) return { level: '中', code }
  return { level: '低', code }
}

function toMachineRiskCategories(findings: MachineReviewFinding[]) {
  const categories = new Set<string>()
  findings.forEach((finding) => {
    const mapped = mapCategoryToRiskType(finding.category)
    if (mapped) categories.add(mapped)
  })
  return Array.from(categories)
}

function mapCategoryToRiskType(category: string) {
  if (!category) return ''
  if (category.includes('政治')) return '政治'
  if (category.includes('宗教')) return '宗教'
  if (category.includes('暴力')) return '暴力'
  if (category.includes('色情')) return '色情'
  if (category.includes('低俗')) return '低俗'
  return '其它'
}

function formatSignalText(signal: RiskSignal) {
  const evidence = signal.evidence as any
  return String(evidence?.topic || evidence?.theme || evidence?.term || evidence?.text || signal.dimension)
}

function getSensitiveImages(signals: RiskSignal[]) {
  const urls: string[] = []
  signals.forEach((signal) => {
    const evidence = signal.evidence as any
    const candidates = [evidence?.url, evidence?.imageUrl, evidence?.image, evidence?.cover]
    candidates.filter(Boolean).forEach((item) => {
      if (typeof item === 'string') urls.push(item)
      if (Array.isArray(item)) item.filter((x) => typeof x === 'string').forEach((x) => urls.push(x))
    })
    if (Array.isArray(evidence?.images)) {
      evidence.images.filter((x: any) => typeof x === 'string').forEach((x: string) => urls.push(x))
    }
  })
  return Array.from(new Set(urls)).slice(0, 5)
}

function getPlatformCover(info: PlatformBookResponse | null) {
  if (!info?.data) return ''
  const candidates = ['coverUrl', 'cover', 'coverImage', 'cover_image', 'cover_url']
  for (const key of candidates) {
    const value = info.data?.[key]
    if (value) return String(value)
  }
  return ''
}

function getPlatformFields(info: PlatformBookResponse | null) {
  const data = info?.data || {}
  const fields = [
    { label: '书名', keys: ['title', 'bookName', 'name'] },
    { label: 'ISBN', keys: ['isbn', 'bookNo', 'bookNumber'] },
    { label: '作者', keys: ['author'] },
    { label: '出版社', keys: ['publisher'] },
    { label: '出版时间', keys: ['publishDate', 'publish_date', 'publishTime'] },
    { label: '装帧', keys: ['binding'] },
    { label: '页数', keys: ['pages', 'pageCount', 'page_count'] },
    { label: '内容简介', keys: ['summary', 'contentSummary', 'contentIntro'] },
    { label: '作者简介', keys: ['authorIntro', 'authorSummary'] },
    { label: '分类', keys: ['category', 'classification'] },
    { label: '语种', keys: ['language'] },
    { label: '丛书', keys: ['series'] },
    { label: '版次', keys: ['edition'] },
  ]
  return fields.map((field) => ({
    label: field.label,
    value: field.keys.map((key) => data[key]).find((val) => val) as string | undefined,
  }))
}

function getPlatformImages(info: PlatformBookResponse | null) {
  if (!info?.data) return []
  const data = info.data
  const candidates = ['innerPages', 'innerImages', 'pageImages', 'inner_page_images', 'page_images', 'insideImages']
  for (const key of candidates) {
    const value = data[key]
    if (!value) continue
    if (Array.isArray(value)) {
      return value.filter((item) => typeof item === 'string').slice(0, 5) as string[]
    }
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value)
        if (Array.isArray(parsed)) {
          return parsed.filter((item) => typeof item === 'string').slice(0, 5)
        }
      } catch {}
      return value.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 5)
    }
  }
  return []
}

function SensitiveTermEditor(props: {
  rows: SensitiveTerm[]
  onChange: (rows: SensitiveTerm[]) => void
}) {
  const rows = props.rows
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
              props.onChange(next)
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
              props.onChange(next)
            }}
          />
          <button onClick={() => props.onChange(rows.filter((_, i) => i !== idx))}>删除</button>
        </div>
      ))}
      <button style={{ marginTop: 8 }} onClick={() => props.onChange([...rows, { term: '', context: '' }])}>+ 添加敏感词</button>
    </div>
  )
}

function SensitiveEntityEditor(props: {
  rows: SensitiveEntity[]
  onChange: (rows: SensitiveEntity[]) => void
}) {
  const rows = props.rows
  const [type, setType] = useState('')
  const [value, setValue] = useState('')

  function addEntity() {
    if (!type.trim() || !value.trim()) return
    props.onChange([...rows, { type: type.trim(), value: value.trim() }])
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
              <button onClick={() => props.onChange(rows.filter((_, i) => i !== idx))}>移除</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function SensitiveTopicEditor(props: {
  rows: SensitiveTopic[]
  onChange: (rows: SensitiveTopic[]) => void
}) {
  const rows = props.rows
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
              props.onChange(next)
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
              props.onChange(next)
            }}
          />
          <button onClick={() => props.onChange(rows.filter((_, i) => i !== idx))}>删除</button>
        </div>
      ))}
      <button style={{ marginTop: 8 }} onClick={() => props.onChange([...rows, { topic: '', note: '' }])}>+ 添加敏感主题</button>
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
