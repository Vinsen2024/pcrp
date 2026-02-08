import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiDelete, apiGet, apiPost } from '../../../api/client'
import type {
  Attachment,
  MachineReviewConfig,
  MachineReviewFinding,
  MachineReviewJob,
  PlatformBookResponse,
  RiskSignal,
  TaskItem,
  UploadSessionResp,
  TenantEntitlement,
} from '../../../types/dto'
import { parsePages } from '../../../utils/parsePages'
import type {
  DecisionRecord,
  DecisionValue,
  DictsResp,
  MachineRiskLevel,
  RedactRow,
  RecordHistoryItem,
  SensitiveEntity,
  SensitiveTerm,
  SensitiveTopic,
} from './types'
import {
  fileToDataUrl,
  formatSignalText,
  getErrorMessage,
  getPlatformCover,
  getPlatformFields,
  getPlatformImages,
  parseMachineContext,
  toMachineRiskCategories,
  toRiskLevel,
} from './utils'

type HandleActions = {
  redact?: RedactRow[]
  tear?: number[]
  stamp?: boolean
}

type ReviewEntitlementOptions = {
  entitlements?: TenantEntitlement[]
  reloadEntitlements?: () => void
}

type SummarySource = 'TENANT' | 'PLATFORM'

type PlatformActiveVersion = {
  ruleVersion: string | null
  version?: string | null
  publishedAt?: string | null
  distributedAt?: string | null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const getString = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const buildSignalSummary = (signal: RiskSignal) => {
  const evidence = isRecord(signal.evidence) ? signal.evidence : {}
  const dimension = getString(evidence.dimension)
  const tag = getString(evidence.tag)
  const ruleName = getString(evidence.ruleName || evidence.patternName)
  const term = getString(evidence.term || evidence.contextTerm || evidence.text)
  const parts = [
    tag ? `标签:${tag}` : '',
    dimension ? `类别:${dimension}` : '',
    ruleName ? `规则:${ruleName}` : '',
    term ? `命中词:${term}` : '',
  ].filter(Boolean)
  return parts.join('，') || formatSignalText(signal)
}

const buildFindingSummary = (finding: MachineReviewFinding) => {
  const context = parseMachineContext(finding.context)
  const tag = context.tag ? `标签:${context.tag}` : ''
  const ruleName = context.ruleName
    ? `规则:${context.ruleName}`
    : context.patternName
      ? `Pattern:${context.patternName}`
      : finding.dimension
        ? `分类:${finding.dimension}`
        : ''
  const term = finding.term ? `命中词:${finding.term}` : ''
  return [tag, ruleName, term].filter(Boolean).join('，') || finding.dimension || '未知命中'
}

const buildFindingEvidence = (finding: MachineReviewFinding) => {
  const context = parseMachineContext(finding.context)
  const offsetStart = finding.offsetStart
  const offsetEnd = finding.offsetEnd
  const fallbackTerm = finding.term || '-'
  if (isNumber(offsetStart) && isNumber(offsetEnd) && offsetEnd > offsetStart) {
    return `${fallbackTerm}@${offsetStart}-${offsetEnd}`
  }
  const highlights = Array.isArray(context.highlights) ? context.highlights : []
  const first = highlights.find((item) => isNumber(item?.start) && isNumber(item?.end))
  if (first) {
    const term = first.term || fallbackTerm
    return `${term}@${first.start}-${first.end}`
  }
  return `${fallbackTerm}@缺少定位`
}

const buildSummaryText = ({
  sourceLabel,
  signals,
  findings,
  level,
}: {
  sourceLabel: SummarySource
  signals: RiskSignal[]
  findings: MachineReviewFinding[]
  level: string
}) => {
  const sourceName = sourceLabel === 'PLATFORM' ? '风险要素（平台）' : '敏感要素（租户）'
  const topSignals = signals.slice(0, 3).map(buildSignalSummary).filter(Boolean)
  const topFindings = findings.slice(0, 3).map(buildFindingSummary).filter(Boolean)
  const evidences = findings.slice(0, 3).map(buildFindingEvidence).filter(Boolean)
  const lines = [`${sourceName}建议风险等级：${level}`]
  if (topSignals.length > 0) lines.push(`信号Top3：${topSignals.join('；')}`)
  if (topFindings.length > 0) lines.push(`命中Top3：${topFindings.join('；')}`)
  if (evidences.length > 0) lines.push(`证据摘录：${evidences.join('；')}`)
  return lines.join('\n')
}

export function useReviewPage(taskId?: string, options?: ReviewEntitlementOptions) {
  const navigate = useNavigate()
  const entitlements = options?.entitlements || []
  const reloadEntitlements = options?.reloadEntitlements

  const [task, setTask] = useState<TaskItem | null>(null)
  const [dicts, setDicts] = useState<DictsResp>({})
  const [uploadSession, setUploadSession] = useState<UploadSessionResp | null>(null)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadErr, setUploadErr] = useState('')
  const [platformEnabled, setPlatformEnabled] = useState(false)
  const [platformInfo, setPlatformInfo] = useState<PlatformBookResponse | null>(null)
  const [platformLoading, setPlatformLoading] = useState(false)
  const [platformErr, setPlatformErr] = useState('')
  const [platformImageIndex, setPlatformImageIndex] = useState(0)
  const [platformUpdatedAt, setPlatformUpdatedAt] = useState('')

  const [humanResult, setHumanResult] = useState('')
  const [decision, setDecision] = useState<DecisionValue>('PASS')
  const [sensitiveReason, setSensitiveReason] = useState('')
  const [manualSensitiveTerms, setManualSensitiveTerms] = useState<SensitiveTerm[]>([])
  const [manualSensitiveEntities, setManualSensitiveEntities] = useState<SensitiveEntity[]>([])
  const [manualSensitiveTopics, setManualSensitiveTopics] = useState<SensitiveTopic[]>([])
  const [passType, setPassType] = useState('ONCE')
  const [remark, setRemark] = useState('')

  const [useRedact, setUseRedact] = useState(false)
  const [useTear, setUseTear] = useState(false)
  const [useStamp, setUseStamp] = useState(false)
  const [redactRows, setRedactRows] = useState<RedactRow[]>([])
  const [tearPagesText, setTearPagesText] = useState('')

  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string>('')

  const [history, setHistory] = useState<RecordHistoryItem[]>([])
  const [historyErr, setHistoryErr] = useState('')

  const [signals, setSignals] = useState<RiskSignal[]>([])
  const [signalsErr, setSignalsErr] = useState('')
  const [signalsLoading, setSignalsLoading] = useState(false)
  const [machineFindings, setMachineFindings] = useState<MachineReviewFinding[]>([])
  const [machineFindingsErr, setMachineFindingsErr] = useState<string>('')
  const [machineFindingsLoading, setMachineFindingsLoading] = useState(false)
  const [platformSignals, setPlatformSignals] = useState<RiskSignal[]>([])
  const [platformFindings, setPlatformFindings] = useState<MachineReviewFinding[]>([])
 const [platformFindingsErr, setPlatformFindingsErr] = useState<string>('')
  const [platformActiveVersion, setPlatformActiveVersion] = useState<PlatformActiveVersion | null>(null)
  const [platformMachineRunErr, setPlatformMachineRunErr] = useState('')
  const [platformMachineRunning, setPlatformMachineRunning] = useState(false)
  const [platformMachineJobs, setPlatformMachineJobs] = useState<MachineReviewJob[]>([])
  const [platformMachineChargeMsg, setPlatformMachineChargeMsg] = useState('')
  const [machineCategoryFilter, setMachineCategoryFilter] = useState('')
  const [machineConfig, setMachineConfig] = useState<MachineReviewConfig | null>(null)
  const [machineRunErr, setMachineRunErr] = useState('')
  const [machineRunning, setMachineRunning] = useState(false)
  const [machineJobs, setMachineJobs] = useState<MachineReviewJob[]>([])
  const [patternSnapshot, setPatternSnapshot] = useState<string | null>(null)
  const [patternSnapshotErr, setPatternSnapshotErr] = useState('')
  const [patternSnapshotStatus, setPatternSnapshotStatus] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')

  const [aiErr, setAiErr] = useState('')
  const [aiSummary, setAiSummary] = useState('')

  const handleEnabled = decision === 'PASS_AFTER_HANDLE'

  const isPlatformSignal = (signal: RiskSignal) => {
    const evidence = typeof signal.evidence === 'object' && signal.evidence ? signal.evidence as Record<string, unknown> : {}
    return typeof evidence.origin === 'string' && evidence.origin.toUpperCase() === 'PLATFORM'
  }

  const isPlatformFinding = (finding: MachineReviewFinding) => {
    const context = parseMachineContext(finding.context)
    return typeof context?.origin === 'string' && context.origin.toUpperCase() === 'PLATFORM'
  }

  const isPlatformJob = (job: MachineReviewJob) => {
    const version = String(job.ruleVersion || '').toLowerCase()
    return version.startsWith('platform-') || String(job.model || '').toUpperCase() === 'PLATFORM_MATRIX'
  }

  const machineRisk: MachineRiskLevel = useMemo(() => toRiskLevel(task?.machineResult || ''), [task?.machineResult])
  const machineRiskCategories = useMemo(() => toMachineRiskCategories(machineFindings), [machineFindings])

  const entityOptions = useMemo(() => {
    if (!task?.book) return []
    const options: SensitiveEntity[] = []
    if (task.book.author) options.push({ type: '作者', value: task.book.author })
    if (task.book.publisher) options.push({ type: '出版社', value: task.book.publisher })
    return options
  }, [task?.book])

  const aiSignals = useMemo(() => signals.filter((s) => s.dimension === 'AI_SEMANTIC'), [signals])
  const sensitiveEntitySignals = useMemo(
    () => signals.filter((s) => s.dimension.includes('ENTITY')),
    [signals]
  )
  const sensitiveTopicSignals = useMemo(
    () => signals.filter((s) => ['SENSITIVE_TOPIC', 'SENSITIVE_THEME'].includes(s.dimension)),
    [signals]
  )
  const sensitiveImageSignals = useMemo(
    () => signals.filter((s) => ['SENSITIVE_IMAGE', 'IMAGE'].includes(s.dimension)),
    [signals]
  )
  const machineCategories = useMemo(
    () => Array.from(new Set(machineFindings.map((finding) => finding.dimension))).filter(Boolean),
    [machineFindings]
  )
  const visibleFindings = useMemo(
    () => (machineCategoryFilter ? machineFindings.filter((finding) => finding.dimension === machineCategoryFilter) : machineFindings),
    [machineCategoryFilter, machineFindings]
  )
  const platformImageList = useMemo(() => getPlatformImages(platformInfo), [platformInfo])
  const platformCover = useMemo(() => getPlatformCover(platformInfo), [platformInfo])
  const platformFields = useMemo(() => getPlatformFields(platformInfo), [platformInfo])
  const machineReviewText = useMemo(
    () => [task?.isbn, task?.book?.title, task?.book?.author, task?.book?.publisher].filter(Boolean).join(' '),
    [task?.isbn, task?.book?.title, task?.book?.author, task?.book?.publisher]
  )
  const platformEntitlement = useMemo(
    () => entitlements.find((item) => item.feature === 'PLATFORM_MASTER_DATA'),
    [entitlements]
  )
  const machineEntitlement = useMemo(
    () => entitlements.find((item) => item.feature === 'MACHINE_REVIEW'),
    [entitlements]
  )
  const platformMachineEntitlement = useMemo(
    () => entitlements.find((item) => item.feature === 'PLATFORM_MACHINE_REVIEW'),
    [entitlements]
  )
  const aiEntitlement = useMemo(
    () => entitlements.find((item) => item.feature === 'AI'),
    [entitlements]
  )
  const effectiveMachineConfig = useMemo(() => {
    if (!machineEntitlement) return machineConfig
    return {
      id: machineConfig?.id ?? 0,
      enabled: machineEntitlement.enabled,
      autoRun: machineConfig?.autoRun ?? true,
      quota: machineEntitlement.quota,
      usedCount: machineEntitlement.usedCount,
      updatedAt: machineConfig?.updatedAt ?? '',
    }
  }, [machineConfig, machineEntitlement])

  function getPlatformStorageKey(isbn: string) {
    return `platform-data:${isbn}`
  }

  function getPlatformSignature(info: PlatformBookResponse | null) {
    if (!info) return ''
    return JSON.stringify({
      source: info.source,
      fields: info.fields,
      data: info.data,
      usageId: info.usageId,
    })
  }

  function readPlatformMeta(isbn: string) {
    if (typeof window === 'undefined') return null
    try {
      const raw = window.localStorage.getItem(getPlatformStorageKey(isbn))
      if (!raw) return null
      const parsed = JSON.parse(raw) as { signature?: string; updatedAt?: string }
      if (!parsed?.signature || !parsed?.updatedAt) return null
      return { signature: parsed.signature, updatedAt: parsed.updatedAt }
    } catch {
      return null
    }
  }

  function writePlatformMeta(isbn: string, meta: { signature: string; updatedAt: string }) {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(getPlatformStorageKey(isbn), JSON.stringify(meta))
  }

  function syncPlatformUpdatedAt(isbn: string, info: PlatformBookResponse | null) {
    const signature = getPlatformSignature(info)
    if (!signature) return
    const stored = readPlatformMeta(isbn)
    if (!stored || stored.signature !== signature) {
      const updatedAt = new Date().toISOString()
      writePlatformMeta(isbn, { signature, updatedAt })
      setPlatformUpdatedAt(updatedAt)
    } else {
      setPlatformUpdatedAt(stored.updatedAt)
    }
  }

  useEffect(() => {
    let cancelled = false
    const reportError = (message: string) => {
      if (cancelled) return
      setErr((prev) => prev || message)
    }
    async function init() {
      if (!taskId) return
      setErr('')
      setSignalsErr('')
      setPlatformSignalsErr('')
      setPlatformErr('')
      setHistoryErr('')

      let t: TaskItem
      try {
        t = await apiGet<TaskItem>(`/api/tasks/${taskId}`)
      } catch (error) {
        reportError(getErrorMessage(error))
        return
      }
      if (cancelled) return
      setTask(t)
      setPlatformEnabled(Boolean(t.usePlatformData))
      if (t.usePlatformData) {
        const stored = readPlatformMeta(t.isbn)
        if (stored?.updatedAt) setPlatformUpdatedAt(stored.updatedAt)
      }

      try {
        const d = await apiGet<DictsResp>('/api/dicts?types=human_result,pass_type,sensitive_reason')
        if (!cancelled) setDicts(d)
      } catch (error) {
        reportError(getErrorMessage(error, '加载字典失败'))
      }

      try {
        await apiPost(`/api/tasks/${taskId}/lock`, {})
      } catch (error) {
        reportError(getErrorMessage(error, '锁定审读任务失败'))
      }

      try {
        const us = await apiPost<UploadSessionResp>('/api/upload-sessions', { taskId: Number(taskId) })
        if (!cancelled) setUploadSession(us)
      } catch (error) {
        reportError(getErrorMessage(error, '创建上传会话失败'))
      }

      try {
        const attachmentsResp = await apiGet<Attachment[]>(`/api/tasks/${taskId}/attachments`)
        if (!cancelled) setAttachments(attachmentsResp)
      } catch (error) {
        reportError(getErrorMessage(error, '加载图片失败'))
      }

      try {
        const resp = await apiGet<{ items: DecisionRecord[] }>(
          `/api/decisions?isbn=${encodeURIComponent(t.isbn)}&page=1&pageSize=10`
        )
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
      } catch (error) {
        reportError(getErrorMessage(error, '加载历史审读记录失败'))
      }

      try {
        setSignalsLoading(true)
        const tenantParams = new URLSearchParams({
          isbn: t.isbn,
          dimension: 'TENANT_PATTERN',
          page: '1',
          pageSize: '200',
        })
        const platformParams = new URLSearchParams({
          isbn: t.isbn,
          dimension: 'SENSITIVE_MATRIX',
          origin: 'PLATFORM',
          page: '1',
          pageSize: '200',
        })
        const [tenantResp, platformResp] = await Promise.all([
          apiGet<{ items: RiskSignal[] }>(`/api/signals?${tenantParams.toString()}`),
          apiGet<{ items: RiskSignal[] }>(`/api/signals?${platformParams.toString()}`),
        ])
        if (!cancelled) {
          setSignals(tenantResp.items || [])
          setPlatformSignals(platformResp.items || [])
        }
      } catch (signalError) {
        if (!cancelled) {
          const message = getErrorMessage(signalError, '加载风险信号失败')
          setSignalsErr(message)
          setPlatformSignalsErr(message)
        }
      } finally {
        if (!cancelled) setSignalsLoading(false)
      }

      try {
        const resp = await apiGet<{ activeVersion: PlatformActiveVersion | null }>(
          '/api/platform/sensitive-matrix/active-version'
        )
        if (!cancelled) setPlatformActiveVersion(resp.activeVersion ?? null)
      } catch {
        if (!cancelled) setPlatformActiveVersion(null)
      }

      try {
        setMachineFindingsLoading(true)
        const findingsResp = await apiGet<{ items: MachineReviewFinding[] }>(
          `/api/machine-review/findings?taskId=${t.id}`
        )
        if (!cancelled) setMachineFindings(findingsResp.items || [])
      } catch (findingError) {
        if (!cancelled) setMachineFindingsErr(getErrorMessage(findingError, '加载机审命中失败'))
      } finally {
        if (!cancelled) setMachineFindingsLoading(false)
      }

      try {
        const jobsResp = await apiGet<{ items: MachineReviewJob[] }>(
          `/api/machine-review/jobs?taskId=${t.id}&page=1&pageSize=1`
        )
        if (!cancelled) setMachineJobs(jobsResp.items || [])
      } catch {
        if (!cancelled) setMachineJobs([])
      }

      apiGet<MachineReviewConfig>('/api/machine-review/config')
        .then((cfg) => {
          if (!cancelled) setMachineConfig(cfg)
        })
        .catch((error) => {
          if (!cancelled) setMachineRunErr(getErrorMessage(error, '加载机审配置失败'))
        })

      try {
        const snapshotResp = await apiGet<{ ok: boolean; data: { snapshot: string | null } }>('/api/patterns/snapshot')
        if (!cancelled) {
          setPatternSnapshot(snapshotResp.data?.snapshot ?? null)
          setPatternSnapshotErr('')
        }
      } catch (snapshotError) {
        if (!cancelled) setPatternSnapshotErr(getErrorMessage(snapshotError))
      }

      if (t.usePlatformData) {
        setPlatformLoading(true)
        try {
          const platform = await apiGet<PlatformBookResponse>(`/api/platform-books/${encodeURIComponent(t.isbn)}?taskId=${t.id}`)
          if (!cancelled) {
            setPlatformInfo(platform)
            syncPlatformUpdatedAt(t.isbn, platform)
          }
        } catch (platformError) {
          if (!cancelled) setPlatformErr(getErrorMessage(platformError, '加载平台数据失败'))
        } finally {
          if (!cancelled) setPlatformLoading(false)
        }
      }
    }

    init()

    return () => {
      cancelled = true
      if (taskId) {
        apiPost(`/api/tasks/${taskId}/unlock`, {}).catch(() => {})
      }
    }
  }, [taskId, platformEntitlement])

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
    const evidence = typeof latest.evidence === 'object' && latest.evidence ? latest.evidence : {}
    const text = typeof (evidence as { text?: unknown }).text === 'string' ? (evidence as { text: string }).text : ''
    if (text) setAiSummary(text)
  }, [aiSignals])

  async function submit() {
    if (!task) return
    setSaving(true)
    setErr('')
    try {
      const handleActions: HandleActions = {}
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
        sensitiveTerms: manualSensitiveTerms
          .filter((t) => t?.term)
          .map((t) => ({ term: t?.term ?? '', context: t?.context || '' })),
        sensitiveEntities: manualSensitiveEntities.filter((e) => e.type && e.value),
        sensitiveTopics: manualSensitiveTopics.filter((t) => t.topic).map((t) => ({ topic: t.topic, note: t.note || '' })),
        handleActions,
        passType,
        remark,
        uploadSessionId: uploadSession?.sessionId || null,
      }
      await apiPost(`/api/tasks/${task.id}/submit`, payload)
      navigate(-1)
    } catch (error) {
      setErr(getErrorMessage(error))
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
      if (resp.enabled) {
        syncPlatformUpdatedAt(task.isbn, resp)
      } else {
        setPlatformUpdatedAt('')
      }
      setTask((prev) => (prev ? { ...prev, usePlatformData: resp.enabled } : prev))
      if (reloadEntitlements) reloadEntitlements()
    } catch (platformError) {
      setPlatformErr(getErrorMessage(platformError, '平台数据切换失败'))
    } finally {
      setPlatformLoading(false)
    }
  }

  async function uploadLocal(file: File | null) {
    if (!file || !task) return
    if (!uploadSession) {
      setErr('缺少上传会话，请重新生成二维码后再上传。')
      return
    }
    setUploading(true)
    try {
      const base64 = await fileToDataUrl(file)
      const created = await apiPost<Attachment>(`/api/upload-sessions/${uploadSession.sessionId}/files`, {
        fileBase64: base64,
        fileName: file.name,
        mime: file.type || 'image/jpeg',
      })
      setAttachments((prev) => [...prev, created])
      const list = await apiGet<Attachment[]>(`/api/tasks/${task.id}/attachments`)
      setAttachments(list)
    } catch (error) {
      setErr(getErrorMessage(error, '上传失败'))
    } finally {
      setUploading(false)
    }
  }

  async function reloadUploadSession() {
    if (!taskId) return
    try {
      const us = await apiPost<UploadSessionResp>('/api/upload-sessions', { taskId: Number(taskId) })
      setUploadSession(us)
      setUploadErr('')
    } catch (error) {
      setUploadErr(getErrorMessage(error, '创建上传会话失败'))
    }
  }

  async function deleteAttachment(attachmentId: number) {
    if (!task) return
    setErr('')
    try {
      await apiDelete(`/api/tasks/${task.id}/attachments/${attachmentId}`)
      const list = await apiGet<Attachment[]>(`/api/tasks/${task.id}/attachments`)
      setAttachments(list)
    } catch (error) {
      setErr(getErrorMessage(error, '删除图片失败'))
    }
  }

  function reuseMachineReview() {
    if (!task || !hasMachineReview) return
    const tenantSignals = signals.filter((signal) => signal.dimension === 'TENANT_PATTERN')
    const tenantFindings = machineFindings.filter((finding) => {
      const context = parseMachineContext(finding.context)
      return Boolean(context.patternId || context.tag || context.patternName)
    })

    const totalCount = tenantSignals.reduce((acc, signal) => {
      const evidence = typeof signal.evidence === 'object' && signal.evidence ? signal.evidence as Record<string, unknown> : {}
      return acc + Number(evidence.count || 0)
    }, 0)
    const totalScore = tenantSignals.reduce((acc, signal) => {
      const evidence = typeof signal.evidence === 'object' && signal.evidence ? signal.evidence as Record<string, unknown> : {}
      return acc + Number(evidence.scoreTotal || 0)
    }, 0)
    const level: '高' | '中' | '低' = totalCount >= 3 || totalScore >= 180 ? '高' : totalCount >= 1 ? '中' : '低'
    const humanCode = resolveHumanResultCode(level)
    if (humanCode) setHumanResult(humanCode)
    setDecision(resolveDecision(level))
    setRemark(buildSummaryText({
      sourceLabel: 'TENANT',
      signals: tenantSignals,
      findings: tenantFindings,
      level,
    }))

    const termMap = new Map<string, SensitiveTerm>()
    tenantFindings.forEach((finding) => {
      const term = String(finding?.term || '').trim()
      if (!term) return
      const context = finding.context || ''
      const key = `${term}:${context}`
      if (!termMap.has(key)) termMap.set(key, { term, context })
    })
    setManualSensitiveTerms(Array.from(termMap.values()))
    setManualSensitiveTopics([])
    setManualSensitiveEntities([])
  }

  function reusePlatformMachineReview() {
    if (!task || (platformSignals.length === 0 && platformFindings.length === 0)) return
    const totalCount = platformSignals.length || platformFindings.length
    const level: '高' | '中' | '低' = totalCount >= 3 ? '高' : totalCount >= 1 ? '中' : '低'
    const humanCode = resolveHumanResultCode(level)
    if (humanCode) setHumanResult(humanCode)
    setDecision(resolveDecision(level))
    setRemark(buildSummaryText({
      sourceLabel: 'PLATFORM',
      signals: platformSignals,
      findings: platformFindings,
      level,
    }))
  }

  
  async function submitFindingFeedback(findingId: number, status: 'CONFIRMED' | 'FALSE_POSITIVE') {
    try {
      await apiPost(`/api/machine-review/findings/${findingId}/feedback`, { status })
      const patch = (items: MachineReviewFinding[]) =>
        items.map((item) => item.id === findingId
          ? { ...item, feedback: { ...(item.feedback || { id: Date.now(), reviewer: 'current', createdAt: new Date().toISOString() }), status } }
          : item
        )
      setMachineFindings((prev) => patch(prev))
      setPlatformFindings((prev) => patch(prev))
    } catch (error) {
      setMachineFindingsErr(getErrorMessage(error, '更新反馈失败'))
    }
  }

async function refreshMachineData(currentTaskId: number, isbn: string) {
    try {
      setMachineFindingsLoading(true)
      const findingsResp = await apiGet<{ items: MachineReviewFinding[] }>(`/api/machine-review/findings?taskId=${currentTaskId}`)
      const allFindings = findingsResp.items || []
      const platformItems = allFindings.filter((finding) => isPlatformFinding(finding))
      const tenantItems = allFindings.filter((finding) => !isPlatformFinding(finding))
      setMachineFindings(tenantItems)
      setPlatformFindings(platformItems)
      setMachineFindingsErr('')
      setPlatformFindingsErr('')
    } catch (error) {
      setMachineFindings([])
      setPlatformFindings([])
      setMachineFindingsErr(getErrorMessage(error, '加载机审命中失败'))
    } finally {
      setMachineFindingsLoading(false)
    }

    try {
      const jobsResp = await apiGet<{ items: MachineReviewJob[] }>(
        `/api/machine-review/jobs?taskId=${currentTaskId}&page=1&pageSize=1`
      )
      const allJobs = jobsResp.items || []
      setPlatformMachineJobs(allJobs.filter((job) => isPlatformJob(job)))
      setMachineJobs(allJobs.filter((job) => !isPlatformJob(job)))
    } catch (error) {
      setMachineJobs([])
      setPlatformMachineJobs([])
      setMachineRunErr(getErrorMessage(error, '加载机审任务失败'))
    }

    try {
      setSignalsLoading(true)
      const tenantParams = new URLSearchParams({
        isbn,
        dimension: 'TENANT_PATTERN',
        page: '1',
        pageSize: '200',
      })
      const platformParams = new URLSearchParams({
        isbn,
        dimension: 'SENSITIVE_MATRIX',
        origin: 'PLATFORM',
        page: '1',
        pageSize: '200',
      })
      const [tenantResp, platformResp] = await Promise.all([
        apiGet<{ items: RiskSignal[] }>(`/api/signals?${tenantParams.toString()}`),
        apiGet<{ items: RiskSignal[] }>(`/api/signals?${platformParams.toString()}`),
      ])
      setSignals(tenantResp.items || [])
      setPlatformSignals(platformResp.items || [])
      setSignalsErr('')
      setPlatformSignalsErr('')
    } catch (error) {
      setSignals([])
      setPlatformSignals([])
      setSignalsErr(getErrorMessage(error, '加载风险信号失败'))
    } finally {
      setSignalsLoading(false)
    }

    try {
      const resp = await apiGet<{ activeVersion: PlatformActiveVersion | null }>(
        '/api/platform/sensitive-matrix/active-version'
      )
      setPlatformActiveVersion(resp.activeVersion ?? null)
    } catch {
      setPlatformActiveVersion(null)
    }

    try {
      const updatedTask = await apiGet<TaskItem>(`/api/tasks/${currentTaskId}`)
      setTask(updatedTask)
    } catch (error) {
      setErr(getErrorMessage(error, '刷新任务失败'))
    }

    try {
      const configResp = await apiGet<MachineReviewConfig>('/api/machine-review/config')
      setMachineConfig(configResp)
    } catch (error) {
      setMachineRunErr(getErrorMessage(error, '加载机审配置失败'))
    }

    await refreshPatternSnapshot()
  }

  async function refreshPatternSnapshot() {
    setPatternSnapshotStatus('loading')
    try {
      const resp = await apiGet<{ ok: boolean; data: { snapshot: string | null } }>('/api/patterns/snapshot')
      setPatternSnapshot(resp.data?.snapshot ?? null)
      setPatternSnapshotErr('')
      setPatternSnapshotStatus('ready')
    } catch (error) {
      setPatternSnapshotErr(getErrorMessage(error))
      setPatternSnapshotStatus('failed')
    }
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
      const aiAvailable = !aiEntitlement
        || (aiEntitlement.enabled && (aiEntitlement.quota === 0 || aiEntitlement.usedCount < aiEntitlement.quota))
      if (aiAvailable) {
        try {
          const aiResp = await apiPost<{ text: string }>(`/api/ai/semantic`, { taskId: task.id })
          setAiSummary(aiResp.text)
        } catch (error) {
          setAiErr(getErrorMessage(error))
        }
      }
      await refreshMachineData(task.id, task.isbn)
      if (reloadEntitlements) reloadEntitlements()
    } catch (error) {
      setMachineRunErr(getErrorMessage(error))
    } finally {
      setMachineRunning(false)
    }
  }

  async function runPlatformMachineReview() {
    if (!task) return
    setPlatformMachineRunning(true)
    setPlatformMachineRunErr('')
    setPlatformMachineChargeMsg('')
    try {
      const text = [task.isbn, task.book?.title, task.book?.author, task.book?.publisher].filter(Boolean).join(' ')
      const resp = await apiPost<{ charged?: boolean }>('/api/platform-machine-review/run', {
        taskId: task.id,
        segments: [{ source: 'TEXT', text }],
        triggeredBy: 'manual',
      })
      if (typeof resp?.charged === 'boolean') {
        setPlatformMachineChargeMsg(resp.charged ? '本次已计费' : '本次未计费（重复触发已合并）')
      }
      await refreshMachineData(task.id, task.isbn)
      if (reloadEntitlements) reloadEntitlements()
    } catch (error) {
      setPlatformMachineRunErr(getErrorMessage(error, '平台机审执行失败'))
    } finally {
      setPlatformMachineRunning(false)
    }
  }

  const hasMachineReview = machineFindings.length > 0 || Boolean(task?.machineResult) || Boolean(aiSummary)
  const effectiveQuota = machineEntitlement?.quota ?? machineConfig?.quota ?? 0
  const effectiveUsed = machineEntitlement?.usedCount ?? machineConfig?.usedCount ?? 0
  const effectiveEnabled = machineEntitlement?.enabled ?? machineConfig?.enabled ?? false
  const remainingQuota = Math.max(0, effectiveQuota - effectiveUsed)
  const canRunMachineReview = Boolean(effectiveEnabled) && remainingQuota > 0
  const platformToggleLabel = '获取平台数据'
  const machineReviewAt = machineJobs[0]?.finishedAt || machineJobs[0]?.startedAt || machineJobs[0]?.createdAt || ''
  const platformMachineQuota = platformMachineEntitlement?.quota ?? 0
  const platformMachineUsed = platformMachineEntitlement?.usedCount ?? 0
  const platformMachineRemaining = platformMachineQuota > 0
    ? Math.max(0, platformMachineQuota - platformMachineUsed)
    : null
  const platformMachineEnabled = platformMachineEntitlement?.enabled ?? false
  const canRunPlatformMachineReview = Boolean(platformMachineEnabled)
    && (platformMachineQuota === 0 || (platformMachineRemaining ?? 0) > 0)
  const platformMachineReviewAt = platformMachineJobs[0]?.finishedAt
    || platformMachineJobs[0]?.startedAt
    || platformMachineJobs[0]?.createdAt
    || ''
  const platformMachineRuleVersion = platformMachineJobs[0]?.ruleVersion ?? null
  const hasPlatformMachineReview = platformSignals.length > 0 || platformFindings.length > 0

  function onBack() {
    navigate(-1)
  }

  return {
    task,
    dicts,
    uploadSession,
    attachments,
    uploading,
    uploadErr,
    platformEnabled,
    platformInfo,
    platformLoading,
    platformErr,
    platformImageIndex,
    platformUpdatedAt,
    humanResult,
    decision,
    sensitiveReason,
    manualSensitiveTerms,
    manualSensitiveEntities,
    manualSensitiveTopics,
    passType,
    remark,
    useRedact,
    useTear,
    useStamp,
    redactRows,
    tearPagesText,
    saving,
    err,
    history,
    historyErr,
    signals,
    platformSignals,
    signalsErr,
    platformSignalsErr,
    signalsLoading,
    machineFindings,
    machineFindingsErr,
    machineFindingsLoading,
    platformFindings,
    machineCategoryFilter,
    machineConfig: effectiveMachineConfig,
    machineRunErr,
    machineRunning,
    machineJobs,
    platformMachineRunErr,
    platformMachineRunning,
    platformMachineJobs,
    platformMachineChargeMsg,
    platformActiveVersion,
    patternSnapshot,
    patternSnapshotErr,
    patternSnapshotStatus,
    aiErr,
    aiSummary,
    aiEntitlement,
    machineReviewAt,
    platformMachineReviewAt,
    platformMachineRuleVersion,
    handleEnabled,
    machineRisk,
    machineRiskCategories,
    entityOptions,
    aiSignals,
    sensitiveEntitySignals,
    sensitiveTopicSignals,
    sensitiveImageSignals,
    machineCategories,
    visibleFindings,
    platformImageList,
    platformCover,
    platformFields,
    machineReviewText,
    hasMachineReview,
    remainingQuota,
    canRunMachineReview,
    platformMachineEntitlement,
    hasPlatformMachineReview,
    canRunPlatformMachineReview,
    platformMachineRemaining,
    platformToggleLabel,
    reuseMachineReview,
    reusePlatformMachineReview,
    submit,
    togglePlatformEnhancement,
    uploadLocal,
    reloadUploadSession,
    deleteAttachment,
    refreshMachineData,
    runMachineReview,
    runPlatformMachineReview,
    setPlatformImageIndex,
    setHumanResult,
    setDecision,
    setSensitiveReason,
    setManualSensitiveTerms,
    setManualSensitiveEntities,
    setManualSensitiveTopics,
    setPassType,
    setRemark,
    setUseRedact,
    setUseTear,
    setUseStamp,
    setRedactRows,
    setTearPagesText,
    setMachineCategoryFilter,
    submitFindingFeedback,
    onBack,
  }
}
