import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode.react'
import { useLocation, useParams } from 'react-router-dom'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, apiUpload } from '../../../api/client'
import type {
  AssetAnnotation,
  BookAsset,
  BookAssetRole,
  BookAssetType,
  NormalizedBbox,
  RiskFact,
  ReviewDecision,
  ReviewDecisionHistoryItem,
  TaskItem,
  UploadSessionResp,
} from '../../../types/dto'
import { resolveAssetUrl } from '../review/utils'

type ScanExplain = {
  ruleId?: string | null
  ruleName?: string | null
  slop?: number | null
  segmentIndex?: number | null
  evidence?: Record<string, unknown> | null
}

type ScanHit = {
  id?: string
  type?: string
  level?: string | null
  category?: string
  term?: string
  termMain?: string
  termCompanions?: string[]
  snippet?: string
  field?: string | null
  explain?: ScanExplain
}

type ScanResult = {
  hits: ScanHit[]
  configVersion?: string | null
}

type ScanResponse = {
  ok: true
  configVersion?: string | null
  scanResult: ScanResult
}

type RuleMetaStatus = 'ACTIVE' | 'DEPRECATED'

type RuleMetaItem = {
  ruleId: string
  ruleType: string
  configVersion: string | null
  publishedAt: string | null
  status: RuleMetaStatus
  deprecatedAt: string | null
  deprecatedBy: string | null
}

type RuleMetaResponse = {
  ok: true
  items: RuleMetaItem[]
}

type AssetsResponse = {
  ok: true
  assets: BookAsset[]
}

type RiskFactsResponse = {
  ok: true
  riskFacts: RiskFact[]
}

type AnnotationPayload = {
  id: string
  label?: string | null
  note?: string | null
  bbox: NormalizedBbox
  raw: AssetAnnotation
}

type ViewerState = {
  asset: BookAsset
  isMock?: boolean
}

const ROLE_LABEL: Record<BookAssetRole, string> = {
  METADATA: '元数据',
  CONTENT: '内容证据',
  EVIDENCE: '现场证据',
}

const TYPE_LABEL: Record<BookAssetType, string> = {
  COVER: '封面',
  ILLUSTRATION: '插图',
  TOC: '目录',
  COPYRIGHT: '版权页',
  OTHER: '其他',
}

const CONTENT_ROLES: BookAssetRole[] = ['CONTENT', 'EVIDENCE']
const CONTENT_TYPES: BookAssetType[] = ['ILLUSTRATION', 'TOC', 'COPYRIGHT', 'OTHER']

const DECISION_TYPE_OPTIONS = [
  { value: 'PASS_ONCE', label: '通过一次' },
  { value: 'PASS_FOREVER', label: '永久通过（免人审）' },
  { value: 'PASS_WITH_ACTION', label: '通过但需动作' },
  { value: 'REJECT', label: '拒绝' },
] as const

const SCOPE_TYPE_OPTIONS = [
  { value: 'GLOBAL', label: '全局' },
  { value: 'CUSTOMER', label: '指定客户' },
] as const

type DecisionResponse = {
  decision: ReviewDecision | null
  taskStatus?: string
}

type DecisionHistoryResponse = {
  items: ReviewDecisionHistoryItem[]
}

type DecisionFormState = {
  decisionType: ReviewDecision['decisionType']
  scopeType: ReviewDecision['scopeType']
  scopeCustomerIdsText: string
  actionDetailsText: string
  remark: string
}

const DEFAULT_DECISION_FORM: DecisionFormState = {
  decisionType: 'PASS_ONCE',
  scopeType: 'GLOBAL',
  scopeCustomerIdsText: '',
  actionDetailsText: '',
  remark: '',
}

function useQuery() {
  const location = useLocation()
  return useMemo(() => new URLSearchParams(location.search), [location.search])
}

function parseAnnotation(raw: AssetAnnotation): AnnotationPayload | null {
  try {
    const bbox = JSON.parse(raw.bbox) as NormalizedBbox
    return {
      id: raw.id,
      label: raw.label ?? null,
      note: raw.note ?? null,
      bbox,
      raw,
    }
  } catch (_error) {
    return null
  }
}

function buildMetadataSegments(task: TaskItem | null) {
  if (!task?.book) return []
  const segments = [
    { field: 'title', text: task.book.title },
    { field: 'author', text: task.book.author },
    { field: 'publisher', text: task.book.publisher },
    { field: 'publishDate', text: task.book.publishDate },
    { field: 'binding', text: task.book.binding },
  ]
  return segments
    .filter((seg) => typeof seg.text === 'string' && seg.text.trim())
    .map((seg) => ({
      field: seg.field,
      source: 'TEXT',
      text: String(seg.text ?? '').trim(),
    }))
}

function getCoverAsset(taskAssets: BookAsset[], bookAssets: BookAsset[], mockAssets: BookAsset[]) {
  const isCover = (asset: BookAsset) => asset.role === 'METADATA' && asset.type === 'COVER' && asset.status === 'ACTIVE'
  return taskAssets.find(isCover) || bookAssets.find(isCover) || mockAssets.find(isCover) || null
}

function filterContentAssets(assets: BookAsset[]) {
  return assets.filter((asset) => CONTENT_ROLES.includes(asset.role) && asset.status === 'ACTIVE')
}

function hasNonMetadataAssets(assets: BookAsset[]) {
  return assets.some((asset) => asset.status === 'ACTIVE' && asset.role !== 'METADATA')
}

function createMockAssets(bookId: string, taskId: number) {
  const createdAt = new Date().toISOString()
  const mock = (
    id: string,
    role: BookAssetRole,
    type: BookAssetType,
    url: string,
    annotations: AssetAnnotation[] = [],
  ): BookAsset => ({
    id,
    tenantId: -1,
    bookId,
    taskId,
    role,
    type,
    source: 'IMPORT',
    url,
    status: 'ACTIVE',
    createdAt,
    annotations,
    recognition: {},
  })

  const annotatedContentId = 'mock-content-annotated'
  const annotatedAssetAnnotations: AssetAnnotation[] = [
    {
      id: 'mock-annotation-1',
      assetId: annotatedContentId,
      tenantId: -1,
      kind: 'BOX',
      label: 'Mock Data · 敏感图像',
      bbox: JSON.stringify({ x: 0.18, y: 0.22, w: 0.46, h: 0.38 }),
      note: 'Mock Data：示例标注框',
      createdBy: -1,
      createdAt,
    },
  ]

  return [
    mock('mock-cover-1', 'METADATA', 'COVER', 'https://dummyimage.com/600x800/e2e8f0/0f172a&text=Mock+Cover'),
    mock(
      annotatedContentId,
      'CONTENT',
      'ILLUSTRATION',
      'https://dummyimage.com/600x800/edf2f7/475569&text=Mock+Content+A',
      annotatedAssetAnnotations,
    ),
    mock('mock-content-2', 'CONTENT', 'TOC', 'https://dummyimage.com/600x800/e0f2fe/075985&text=Mock+Content+TOC'),
    mock('mock-evidence-1', 'EVIDENCE', 'OTHER', 'https://dummyimage.com/600x800/fef3c7/92400e&text=Mock+Evidence'),
  ]
}

function isDevEnv() {
  return typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV)
}

function roleTypeText(asset: BookAsset) {
  return `${ROLE_LABEL[asset.role]} / ${TYPE_LABEL[asset.type]}`
}

function normalizeStringArray(value: Array<string | null | undefined>) {
  const normalized = value.map((item) => String(item || '').trim()).filter(Boolean)
  return Array.from(new Set(normalized))
}

function formatDate(dateStr: string | null | undefined) {
  if (!dateStr) return '—'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function formatDateTime(dateStr: string | null | undefined) {
  if (!dateStr) return '—'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function formatRuleStatus(status: RuleMetaStatus | undefined) {
  return status === 'DEPRECATED' ? '已停用' : '生效中'
}

function getHitRuleId(hit: ScanHit) {
  const candidate = hit.explain?.ruleId || hit.termMain || hit.term
  const normalized = String(candidate || '').trim()
  return normalized || null
}

function buildMetaQuery(ruleIds: string[], configVersions: string[]) {
  const params = new URLSearchParams()
  ruleIds.forEach((ruleId) => params.append('ruleIds', ruleId))
  configVersions.forEach((version) => params.append('configVersions', version))
  const query = params.toString()
  return query ? `/api/sensitive/rules/meta?${query}` : '/api/sensitive/rules/meta'
}

type UploadActionType = 'cover' | 'content'

type UploadPanelProps = {
  taskId: number
  bookId: string
  onUploaded: () => Promise<void> | void
}

function UploadPanel({ taskId, bookId, onUploaded }: UploadPanelProps) {
  const [session, setSession] = useState<UploadSessionResp | null>(null)
  const [sessionErr, setSessionErr] = useState<string | null>(null)
  const [role, setRole] = useState<BookAssetRole>('CONTENT')
  const [type, setType] = useState<BookAssetType>('ILLUSTRATION')
  const [uploading, setUploading] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const ensureSession = useCallback(async () => {
    if (session) return session
    try {
      const created = await apiPost<UploadSessionResp>('/api/upload-sessions', { taskId })
      setSession(created)
      setSessionErr(null)
      return created
    } catch (error) {
      setSessionErr(error instanceof Error ? error.message : '生成上传会话失败')
      return null
    }
  }, [session, taskId])

  const handleUpload = useCallback(async (actionType: UploadActionType) => {
    const file = fileRef.current?.files?.[0]
    if (!file) return
    const currentSession = await ensureSession()
    if (!currentSession) return

    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const attachment = await apiUpload<{ url: string }>(`/api/upload-sessions/${currentSession.sessionId}/files-multipart`, form)
      const payloadRole: BookAssetRole = actionType === 'cover' ? 'METADATA' : role
      const payloadType: BookAssetType = actionType === 'cover' ? 'COVER' : type
      await apiPost(`/api/books/${bookId}/assets`, {
        taskId,
        role: payloadRole,
        type: payloadType,
        source: actionType === 'cover' ? 'UPLOAD' : 'UPLOAD',
        url: attachment.url,
      })
      if (fileRef.current) fileRef.current.value = ''
      await onUploaded()
    } finally {
      setUploading(false)
    }
  }, [bookId, ensureSession, onUploaded, role, taskId, type])

  const openQrModal = useCallback(async () => {
    const currentSession = await ensureSession()
    if (!currentSession) return
    setQrOpen(true)
  }, [ensureSession])

  return (
    <div className="asset-upload-panel">
      <div className="asset-upload-row">
        <input ref={fileRef} type="file" accept="image/*" />
        <button className="btn btn-primary" disabled={uploading} onClick={() => handleUpload('content')}>
          {uploading ? '上传中…' : '上传图片'}
        </button>
        <button className="btn btn-secondary" disabled={uploading} onClick={() => handleUpload('cover')}>
          上传封面
        </button>
        <button className="btn btn-ghost" disabled={uploading} onClick={openQrModal}>
          扫码上传
        </button>
      </div>
      <div className="asset-upload-row">
        <label className="asset-upload-field">
          <span>用途</span>
          <select value={role} onChange={(e) => setRole(e.target.value as BookAssetRole)}>
            <option value="CONTENT">内容证据</option>
            <option value="EVIDENCE">现场证据</option>
          </select>
        </label>
        <label className="asset-upload-field">
          <span>类型</span>
          <select value={type} onChange={(e) => setType(e.target.value as BookAssetType)}>
            {CONTENT_TYPES.map((option) => (
              <option key={option} value={option}>
                {TYPE_LABEL[option]}
              </option>
            ))}
          </select>
        </label>
        {session && (
          <div className="asset-upload-session small">会话有效期至：{new Date(session.expireAt).toLocaleString()}</div>
        )}
      </div>
      {sessionErr && <div className="asset-upload-error small">{sessionErr}</div>}
      {qrOpen && session && (
        <QrUploadModal
          session={session}
          taskId={taskId}
          bookId={bookId}
          role={role}
          type={type}
          onClose={() => setQrOpen(false)}
          onUploaded={onUploaded}
        />
      )}
    </div>
  )
}

type QrUploadModalProps = {
  session: UploadSessionResp
  taskId: number
  bookId: string
  role: BookAssetRole
  type: BookAssetType
  onClose: () => void
  onUploaded: () => Promise<void> | void
}

function QrUploadModal({ session, taskId, bookId, role, type, onClose, onUploaded }: QrUploadModalProps) {
  const [files, setFiles] = useState<{ id: number; url: string }[]>([])
  const processedIdsRef = useRef<Set<number>>(new Set())

  const loadFiles = useCallback(async () => {
    const list = await apiGet<{ id: number; url: string }[]>(`/api/upload-sessions/${session.sessionId}/files`)
    setFiles(list)
    return list
  }, [session.sessionId])

  useEffect(() => {
    let cancelled = false
    const tick = async () => {
      if (cancelled) return
      const list = await loadFiles()
      for (let index = 0; index < list.length; index += 1) {
        const file = list[index]
        if (processedIdsRef.current.has(file.id)) continue
        processedIdsRef.current.add(file.id)
        await apiPost(`/api/books/${bookId}/assets`, {
          taskId,
          role,
          type,
          source: 'QR_UPLOAD',
          url: file.url,
        })
        await onUploaded()
      }
    }

    tick()
    const timer = window.setInterval(tick, 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [bookId, loadFiles, onUploaded, role, taskId, type])

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title">扫码上传（{ROLE_LABEL[role]} / {TYPE_LABEL[type]}）</div>
          <button className="btn btn-ghost" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="modal-body">
          <div className="qr-panel">
            <QRCode value={session.mobileUrl} size={180} />
            <div className="small qr-url">{session.mobileUrl}</div>
          </div>
          <div className="qr-files">
            <div className="small">已收到 {files.length} 张图片，系统会自动入库。</div>
            <div className="qr-file-list">
              {files.map((file) => (
                <img key={file.id} src={resolveAssetUrl(file.url)} alt="扫码上传" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

type RecognitionBadgeProps = {
  asset: BookAsset
}

function RecognitionBadge({ asset }: RecognitionBadgeProps) {
  const latest = asset.recognition?.latestJob
  if (!latest) return <span className="badge badge-muted">识别未运行</span>
  const status = latest.status
  const cls = status === 'SUCCEEDED' ? 'badge-success' : status === 'FAILED' ? 'badge-danger' : 'badge-warn'
  return <span className={`badge ${cls}`}>{latest.provider}: {status}</span>
}

type AssetCardProps = {
  asset: BookAsset
  isMock?: boolean
  onOpen: (asset: BookAsset, isMock?: boolean) => void
}

function AssetCard({ asset, isMock, onOpen }: AssetCardProps) {
  const annotationCount = asset.annotations?.length ?? 0
  return (
    <button className={`asset-card ${isMock ? 'is-mock' : ''}`} onClick={() => onOpen(asset, isMock)}>
      <div className="asset-card-thumb">
        <img src={resolveAssetUrl(asset.url)} alt={roleTypeText(asset)} />
      </div>
      <div className="asset-card-meta">
        <div className="asset-card-title">
          <span>{roleTypeText(asset)}</span>
          {isMock && <span className="badge badge-muted">Mock Data</span>}
        </div>
        <div className="asset-card-sub">
          <RecognitionBadge asset={asset} />
          <span className="small">标注 {annotationCount}</span>
        </div>
      </div>
    </button>
  )
}

type AssetsPanelProps = {
  assets: BookAsset[]
  mockAssets: BookAsset[]
  onOpen: (asset: BookAsset, isMock?: boolean) => void
}

function AssetsPanel({ assets, mockAssets, onOpen }: AssetsPanelProps) {
  const grouped = useMemo(() => {
    const map: Record<BookAssetRole, BookAsset[]> = {
      METADATA: [],
      CONTENT: [],
      EVIDENCE: [],
    }
    assets.forEach((asset) => {
      map[asset.role].push(asset)
    })
    return map
  }, [assets])

  return (
    <div className="assets-panel">
      <div className="assets-panel-section">
        <div className="assets-panel-title">内容证据</div>
        <div className="assets-panel-grid">
          {grouped.CONTENT.map((asset) => (
            <AssetCard key={asset.id} asset={asset} onOpen={onOpen} />
          ))}
          {grouped.CONTENT.length === 0 && mockAssets.map((asset) => (
            <AssetCard key={asset.id} asset={asset} isMock onOpen={onOpen} />
          ))}
        </div>
      </div>
      <div className="assets-panel-section">
        <div className="assets-panel-title">现场证据</div>
        <div className="assets-panel-grid">
          {grouped.EVIDENCE.map((asset) => (
            <AssetCard key={asset.id} asset={asset} onOpen={onOpen} />
          ))}
          {grouped.EVIDENCE.length === 0 && mockAssets.map((asset) => (
            <AssetCard key={`mock-${asset.id}`} asset={asset} isMock onOpen={onOpen} />
          ))}
          {grouped.EVIDENCE.length === 0 && mockAssets.length === 0 && assets.length === 0 && (
            <div className="small">暂无现场证据</div>
          )}
        </div>
      </div>
    </div>
  )
}

type AnnotationCanvasProps = {
  asset: BookAsset
  annotations: AnnotationPayload[]
  onCreate: (bbox: NormalizedBbox, label?: string, note?: string) => Promise<void>
}

function clamp01(value: number) {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

type DraftBox = {
  startX: number
  startY: number
  endX: number
  endY: number
}

function draftToNormalized(draft: DraftBox): NormalizedBbox {
  const x1 = clamp01(Math.min(draft.startX, draft.endX))
  const y1 = clamp01(Math.min(draft.startY, draft.endY))
  const x2 = clamp01(Math.max(draft.startX, draft.endX))
  const y2 = clamp01(Math.max(draft.startY, draft.endY))
  return {
    x: x1,
    y: y1,
    w: clamp01(x2 - x1),
    h: clamp01(y2 - y1),
  }
}

function AnnotationCanvas({ asset, annotations, onCreate }: AnnotationCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [draft, setDraft] = useState<DraftBox | null>(null)
  const [pending, setPending] = useState<NormalizedBbox | null>(null)
  const [label, setLabel] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const toNormalizedPoint = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return null
    const x = clamp01((clientX - rect.left) / rect.width)
    const y = clamp01((clientY - rect.top) / rect.height)
    return { x, y }
  }, [])

  const handleMouseDown = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (pending) return
    const point = toNormalizedPoint(event.clientX, event.clientY)
    if (!point) return
    setDraft({ startX: point.x, startY: point.y, endX: point.x, endY: point.y })
  }, [pending, toNormalizedPoint])

  const handleMouseMove = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (!draft) return
    const point = toNormalizedPoint(event.clientX, event.clientY)
    if (!point) return
    setDraft((prev) => (prev ? { ...prev, endX: point.x, endY: point.y } : prev))
  }, [draft, toNormalizedPoint])

  const handleMouseUp = useCallback(() => {
    if (!draft) return
    const normalized = draftToNormalized(draft)
    setDraft(null)
    if (normalized.w < 0.01 || normalized.h < 0.01) return
    setPending(normalized)
    setLabel('')
    setNote('')
  }, [draft])

  const handleSavePending = useCallback(async () => {
    if (!pending) return
    setSaving(true)
    try {
      await onCreate(pending, label.trim() || undefined, note.trim() || undefined)
      setPending(null)
    } finally {
      setSaving(false)
    }
  }, [label, note, onCreate, pending])

  return (
    <div className="annotation-canvas">
      <div
        className="annotation-stage"
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <img className="annotation-image" src={resolveAssetUrl(asset.url)} alt={roleTypeText(asset)} />
        {annotations.map((annotation) => (
          <div
            key={annotation.id}
            className="annotation-box"
            style={{
              left: `${annotation.bbox.x * 100}%`,
              top: `${annotation.bbox.y * 100}%`,
              width: `${annotation.bbox.w * 100}%`,
              height: `${annotation.bbox.h * 100}%`,
            }}
            title={annotation.label || '标注'}
          />
        ))}
        {draft && (
          <div
            className="annotation-box is-draft"
            style={{
              left: `${Math.min(draft.startX, draft.endX) * 100}%`,
              top: `${Math.min(draft.startY, draft.endY) * 100}%`,
              width: `${Math.abs(draft.endX - draft.startX) * 100}%`,
              height: `${Math.abs(draft.endY - draft.startY) * 100}%`,
            }}
          />
        )}
      </div>
      {pending && (
        <div className="annotation-editor">
          <div className="annotation-editor-title">新标注</div>
          <label>
            标签
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="例如：敏感图像" />
          </label>
          <label>
            备注
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="可选" rows={3} />
          </label>
          <div className="annotation-editor-actions">
            <button className="btn btn-primary" disabled={saving} onClick={handleSavePending}>
              {saving ? '保存中…' : '保存标注'}
            </button>
            <button className="btn btn-ghost" disabled={saving} onClick={() => setPending(null)}>
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

type AssetViewerProps = {
  state: ViewerState
  onClose: () => void
  onChanged: () => Promise<void> | void
}

function AssetViewerModal({ state, onClose, onChanged }: AssetViewerProps) {
  const { asset, isMock } = state
  const taskIdForOps = asset.taskId ?? null
  const taskIdQuery = taskIdForOps != null ? `?taskId=${taskIdForOps}` : ''
  const annotations = useMemo(
    () => (asset.annotations ?? []).map(parseAnnotation).filter(Boolean) as AnnotationPayload[],
    [asset.annotations],
  )

  const createAnnotation = useCallback(async (bbox: NormalizedBbox, label?: string, note?: string) => {
    if (isMock) return
    await apiPost(`/api/assets/${asset.id}/annotations${taskIdQuery}`, {
      kind: 'BOX',
      bbox,
      label,
      note,
    })
    await onChanged()
  }, [asset.id, isMock, onChanged, taskIdQuery])

  const handleDelete = useCallback(async (annotation: AnnotationPayload) => {
    if (isMock) return
    await apiDelete(`/api/assets/${asset.id}/annotations/${annotation.id}`)
    await onChanged()
  }, [asset.id, isMock, onChanged])

  const handleEdit = useCallback(async (annotation: AnnotationPayload) => {
    if (isMock) return
    const nextLabel = window.prompt('标签', annotation.label ?? '')
    if (nextLabel == null) return
    const nextNote = window.prompt('备注', annotation.note ?? '')
    if (nextNote == null) return
    await apiPatch(`/api/assets/${asset.id}/annotations/${annotation.id}`, {
      label: nextLabel,
      note: nextNote,
    })
    await onChanged()
  }, [asset.id, isMock, onChanged])

  const handleUpgrade = useCallback(async (annotation: AnnotationPayload) => {
    if (isMock) return
    await apiPost(`/api/assets/${asset.id}/annotations/${annotation.id}/to-risk-fact${taskIdQuery}`, {
      level: 'MEDIUM',
    })
    await onChanged()
  }, [asset.id, isMock, onChanged, taskIdQuery])

  const runRecognition = useCallback(async (provider: 'OCR' | 'VISION') => {
    if (isMock) return
    await apiPost(`/api/assets/${asset.id}/recognition-jobs${taskIdQuery}`, { provider })
    await onChanged()
  }, [asset.id, isMock, onChanged, taskIdQuery])

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card modal-card-large">
        <div className="modal-header">
          <div className="modal-title">{roleTypeText(asset)}</div>
          <div className="modal-actions">
            <button className="btn btn-secondary" disabled={Boolean(isMock)} onClick={() => runRecognition('OCR')}>
              运行 OCR
            </button>
            <button className="btn btn-secondary" disabled={Boolean(isMock)} onClick={() => runRecognition('VISION')}>
              运行识别
            </button>
            <button className="btn btn-ghost" onClick={onClose}>关闭</button>
          </div>
        </div>
        <div className="modal-body modal-body-split">
          <AnnotationCanvas asset={asset} annotations={annotations} onCreate={createAnnotation} />
          <div className="asset-annotation-list">
            <div className="asset-annotation-list-title">标注列表</div>
            {annotations.length === 0 && <div className="small">暂无标注，可在左侧拖拽画框。</div>}
            {annotations.map((annotation) => (
              <div key={annotation.id} className="asset-annotation-item">
                <div className="asset-annotation-item-title">{annotation.label || '未命名标注'}</div>
                {annotation.note && <div className="small">{annotation.note}</div>}
                <div className="asset-annotation-actions">
                  <button className="btn btn-ghost" disabled={Boolean(isMock)} onClick={() => handleEdit(annotation)}>
                    编辑
                  </button>
                  <button className="btn btn-ghost" disabled={Boolean(isMock)} onClick={() => handleDelete(annotation)}>
                    删除
                  </button>
                  <button className="btn btn-primary" disabled={Boolean(isMock)} onClick={() => handleUpgrade(annotation)}>
                    升级为风险点
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

type DecisionDockProps = {
  taskId: number
  task: TaskItem | null
  onTaskChanged: () => Promise<void>
}

function parseScopeCustomerIds(text: string) {
  return text
    .split(/[,\n\s]+/)
    .map((v) => Number(v.trim()))
    .filter((v) => Number.isFinite(v))
}

function safeParseJson(text: string) {
  if (!text.trim()) return { value: null as Record<string, unknown> | null, error: null as string | null }
  try {
    const parsed = JSON.parse(text)
    if (parsed && typeof parsed === 'object') return { value: parsed as Record<string, unknown>, error: null }
    return { value: null, error: 'actionDetails 需为 JSON 对象' }
  } catch (_err) {
    return { value: null, error: 'actionDetails JSON 解析失败' }
  }
}

function decisionHint(decision: ReviewDecision | null) {
  if (!decision) return { badge: '⚪ 未裁决', locked: false, editable: true, message: '请选择裁决并暂存/提交' }
  if (decision.status === 'DRAFT') return { badge: '🟡 暂存', locked: false, editable: true, message: '当前为暂存裁决' }
  if (decision.consumedAt) {
    return { badge: '🔒 已生效', locked: true, editable: false, message: '已生效（裁决已被使用，需重新发起审读）' }
  }
  return { badge: '🟢 已提交', locked: false, editable: true, message: '已提交（尚未生效，可修改）' }
}

function DecisionDock({ taskId, task, onTaskChanged }: DecisionDockProps) {
  const [decision, setDecision] = useState<ReviewDecision | null>(null)
  const [history, setHistory] = useState<ReviewDecisionHistoryItem[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [form, setForm] = useState<DecisionFormState>(DEFAULT_DECISION_FORM)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const applyDecisionToForm = useCallback((next: ReviewDecision | null) => {
    if (!next) {
      setForm(DEFAULT_DECISION_FORM)
      return
    }
    setForm({
      decisionType: next.decisionType,
      scopeType: next.scopeType,
      scopeCustomerIdsText: next.scopeCustomerIds.join(','),
      actionDetailsText: next.actionDetails ? JSON.stringify(next.actionDetails, null, 2) : '',
      remark: next.remark || '',
    })
  }, [])

  const loadHistory = useCallback(async () => {
    if (!Number.isFinite(taskId)) return
    try {
      const resp = await apiGet<DecisionHistoryResponse>(`/api/review-tasks/${taskId}/decision/history`)
      setHistory(resp.items || [])
    } catch (_err) {
      setHistory([])
    }
  }, [taskId])

  const loadDecision = useCallback(async () => {
    if (!Number.isFinite(taskId)) return
    setLoading(true)
    try {
      const resp = await apiGet<DecisionResponse>(`/api/review-tasks/${taskId}/decision`)
      setDecision(resp.decision)
      applyDecisionToForm(resp.decision)
      setError(null)
      await loadHistory()
    } catch (err) {
      setError(err instanceof Error ? err.message : '裁决加载失败')
    } finally {
      setLoading(false)
    }
  }, [applyDecisionToForm, loadHistory, taskId])

  useEffect(() => {
    loadDecision()
  }, [loadDecision])

  useEffect(() => {
    setSuccess(null)
    setFormError(null)
  }, [form.decisionType, form.scopeType, form.scopeCustomerIdsText, form.actionDetailsText, form.remark])

  const hint = decisionHint(decision)
  const isDraft = decision?.status === 'DRAFT'
  const isSubmitted = decision?.status === 'SUBMITTED'
  const isLocked = Boolean(decision?.consumedAt)
  const editable = hint.editable && !isLocked

  const formatDecisionType = useCallback((value: ReviewDecision['decisionType'] | undefined) => {
    switch (value) {
      case 'PASS_ONCE':
        return '通过一次'
      case 'PASS_FOREVER':
        return '永久通过'
      case 'PASS_WITH_ACTION':
        return '通过但需动作'
      case 'REJECT':
        return '拒绝'
      default:
        return value || '-'
    }
  }, [])

  const formatScopeType = useCallback((value: ReviewDecision['scopeType'] | undefined) => {
    if (value === 'GLOBAL') return '全局'
    if (value === 'CUSTOMER') return '客户'
    return value || '-'
  }, [])

  const formatDateTime = useCallback((value?: string | null) => {
    if (!value) return '-'
    return String(value).slice(0, 19).replace('T', ' ')
  }, [])

  const buildPayload = useCallback(() => {
    const scopeCustomerIds = form.scopeType === 'CUSTOMER' ? parseScopeCustomerIds(form.scopeCustomerIdsText) : []
    const actionParsed = safeParseJson(form.actionDetailsText)
    if (actionParsed.error) return { error: actionParsed.error }

    if (form.decisionType === 'PASS_WITH_ACTION' && !actionParsed.value) {
      return { error: 'PASS_WITH_ACTION 需要 actionDetails（JSON）' }
    }
    if (form.scopeType === 'CUSTOMER' && scopeCustomerIds.length === 0) {
      return { error: 'CUSTOMER 作用域需要填写客户 ID' }
    }

    return {
      payload: {
        decisionType: form.decisionType,
        scopeType: form.scopeType,
        scopeCustomerIds,
        actionDetails: actionParsed.value,
        remark: form.remark.trim() || null,
      },
    }
  }, [form])

  const handleDraft = useCallback(async () => {
    const built = buildPayload()
    if ('error' in built) {
      setFormError(built.error)
      return
    }
    setSaving(true)
    try {
      const resp = await apiPost<{ decision: ReviewDecision }>(`/api/review-tasks/${taskId}/decision/draft`, built.payload)
      setDecision(resp.decision)
      applyDecisionToForm(resp.decision)
      setFormError(null)
      setSuccess('裁决已暂存')
    } catch (err) {
      setSuccess(null)
      setFormError(err instanceof Error ? err.message : '裁决暂存失败')
    } finally {
      setSaving(false)
    }
  }, [applyDecisionToForm, buildPayload, taskId])

  const handleSubmit = useCallback(async () => {
    const built = buildPayload()
    if ('error' in built) {
      setFormError(built.error)
      return
    }
    setSaving(true)
    try {
      const resp = await apiPost<{ decision: ReviewDecision }>(`/api/review-tasks/${taskId}/decision/submit`, built.payload)
      setDecision(resp.decision)
      applyDecisionToForm(resp.decision)
      setFormError(null)
      setSuccess('裁决已提交')
      await onTaskChanged()
      await loadDecision()
    } catch (err) {
      setSuccess(null)
      setFormError(err instanceof Error ? err.message : '裁决提交失败')
    } finally {
      setSaving(false)
    }
  }, [applyDecisionToForm, buildPayload, loadDecision, onTaskChanged, taskId])

  const handleRevise = useCallback(async () => {
    const built = buildPayload()
    if ('error' in built) {
      setFormError(built.error)
      return
    }
    setSaving(true)
    try {
      const resp = await apiPut<{ decision: ReviewDecision }>(`/api/review-tasks/${taskId}/decision/submitted`, built.payload)
      setDecision(resp.decision)
      applyDecisionToForm(resp.decision)
      setFormError(null)
      setSuccess('修订已保存')
      await onTaskChanged()
      await loadDecision()
    } catch (err) {
      setSuccess(null)
      setFormError(err instanceof Error ? err.message : '修订保存失败')
    } finally {
      setSaving(false)
    }
  }, [applyDecisionToForm, buildPayload, loadDecision, onTaskChanged, taskId])

  return (
    <section className="review-section decision-dock">
      <div className="section-title">审读裁决 Dock</div>
      <div className="small" style={{ marginBottom: 8 }}>{hint.badge} · {hint.message}</div>
      {task?.status === 'AUTO_APPROVED' && (
        <div className="alert alert-info" style={{ marginBottom: 8 }}>
          <div style={{ fontWeight: 600 }}>本次审读因历史裁决免审</div>
          <div className="small" style={{ marginTop: 4 }}>
            裁决：{formatDecisionType(task.autoApprovedDecision?.decisionType)} · 作用域：{formatScopeType(task.autoApprovedDecision?.scopeType)}
          </div>
          <div className="small">
            提交时间：{formatDateTime(task.autoApprovedDecision?.decidedAt)} · 提交人：{task.autoApprovedDecision?.decidedBy ?? '-'}
          </div>
        </div>
      )}
      {task?.autoApproved && task?.status !== 'AUTO_APPROVED' && (
        <div className="alert alert-info" style={{ marginBottom: 8 }}>因历史裁决命中 PASS_FOREVER，任务已自动免审。</div>
      )}
      {(loading || saving) && <div className="small">处理中…</div>}
      {error && <div className="small page-error">{error}</div>}
      {formError && <div className="small page-error">{formError}</div>}
      {success && <div className="small" style={{ color: '#0a7a0a' }}>{success}</div>}

      <div className="decision-form-grid">
        <label className="decision-field">
          <span className="meta-label">裁决类型</span>
          <select
            className="select"
            value={form.decisionType}
            disabled={!editable}
            onChange={(e) => setForm((prev) => ({ ...prev, decisionType: e.target.value as DecisionFormState['decisionType'] }))}
          >
            {DECISION_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>

        <label className="decision-field">
          <span className="meta-label">作用域</span>
          <select
            className="select"
            value={form.scopeType}
            disabled={!editable}
            onChange={(e) => setForm((prev) => ({ ...prev, scopeType: e.target.value as DecisionFormState['scopeType'] }))}
          >
            {SCOPE_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>
      </div>

      {form.scopeType === 'CUSTOMER' && (
        <label className="decision-field" style={{ marginTop: 8 }}>
          <span className="meta-label">客户 ID（逗号分隔）</span>
          <input
            className="input"
            value={form.scopeCustomerIdsText}
            disabled={!editable}
            placeholder="例如：101,102"
            onChange={(e) => setForm((prev) => ({ ...prev, scopeCustomerIdsText: e.target.value }))}
          />
        </label>
      )}

      {form.decisionType === 'PASS_WITH_ACTION' && (
        <label className="decision-field" style={{ marginTop: 8 }}>
          <span className="meta-label">actionDetails（JSON）</span>
          <textarea
            className="textarea"
            rows={5}
            value={form.actionDetailsText}
            disabled={!editable}
            placeholder='例如：{\"action\":\"remove_page\",\"page\":12}'
            onChange={(e) => setForm((prev) => ({ ...prev, actionDetailsText: e.target.value }))}
          />
        </label>
      )}

      <label className="decision-field" style={{ marginTop: 8 }}>
        <span className="meta-label">备注</span>
        <textarea
          className="textarea"
          rows={3}
          value={form.remark}
          disabled={!editable}
          placeholder="补充说明（可选）"
          onChange={(e) => setForm((prev) => ({ ...prev, remark: e.target.value }))}
        />
      </label>

      {!decision && <div className="small" style={{ marginTop: 8 }}>请选择裁决并暂存/提交。</div>}

      <div className="row" style={{ marginTop: 12, gap: 8 }}>
        {(isDraft || !decision) && (
          <>
            <button className={`btn btn-secondary ${saving ? 'is-loading' : ''}`} disabled={saving || !editable} onClick={handleDraft}>
              暂存
            </button>
            <button className={`btn btn-primary ${saving ? 'is-loading' : ''}`} disabled={saving || !editable} onClick={handleSubmit}>
              提交裁决
            </button>
          </>
        )}
        {isSubmitted && !isLocked && (
          <button className={`btn btn-primary ${saving ? 'is-loading' : ''}`} disabled={saving || !editable} onClick={handleRevise}>
            保存修订
          </button>
        )}
        {isSubmitted && isLocked && <div className="small">已锁定</div>}
      </div>

      <div className="decision-history" style={{ marginTop: 12 }}>
        <button className="btn btn-ghost" type="button" onClick={() => setHistoryOpen((prev) => !prev)}>
          历史裁决记录 {historyOpen ? '▲' : '▼'}
        </button>
        {historyOpen && (
          <div className="decision-history-list">
            {history.length === 0 && <div className="small muted">暂无历史记录</div>}
            {history.map((item) => (
              <details key={item.id} className="decision-history-item">
                <summary>
                  <span>{formatDateTime(item.operatedAt)}</span>
                  <span style={{ marginLeft: 8 }}>
                    {item.operation === 'SUBMIT' ? '提交' : item.operation === 'UPDATE' ? '修订' : '创建'}
                  </span>
                  <span style={{ marginLeft: 8 }}>操作人：{item.operatedBy}</span>
                  <span style={{ marginLeft: 8 }}>裁决：{formatDecisionType(item.decisionType)}</span>
                </summary>
                <div className="small" style={{ marginTop: 6 }}>
                  作用域：{formatScopeType(item.scopeType)}
                  {item.scopeType === 'CUSTOMER' && item.scopeCustomerIds.length > 0 && (
                    <> · 客户：{item.scopeCustomerIds.join(',')}</>
                  )}
                </div>
                {item.actionDetails && (
                  <pre className="decision-history-json">{JSON.stringify(item.actionDetails, null, 2)}</pre>
                )}
                {item.remark && <div className="small">备注：{item.remark}</div>}
              </details>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export function NewReviewPage() {
  const { taskId: rawTaskId } = useParams()
  const query = useQuery()
  const taskId = Number(rawTaskId)
  const [task, setTask] = useState<TaskItem | null>(null)
  const [taskErr, setTaskErr] = useState<string | null>(null)
  const [scanHits, setScanHits] = useState<ScanHit[]>([])
  const [scanConfigVersion, setScanConfigVersion] = useState<string | null>(null)
  const [scanErr, setScanErr] = useState<string | null>(null)
  const [ruleMetaMap, setRuleMetaMap] = useState<Map<string, RuleMetaItem>>(new Map())
  const [ruleMetaErr, setRuleMetaErr] = useState<string | null>(null)
  const [loadingRuleMeta, setLoadingRuleMeta] = useState(false)
  const [taskAssets, setTaskAssets] = useState<BookAsset[]>([])
  const [bookAssets, setBookAssets] = useState<BookAsset[]>([])
  const [assetsErr, setAssetsErr] = useState<string | null>(null)
  const [riskFacts, setRiskFacts] = useState<RiskFact[]>([])
  const [riskErr, setRiskErr] = useState<string | null>(null)
  const [viewer, setViewer] = useState<ViewerState | null>(null)
  const [loadingAssets, setLoadingAssets] = useState(false)

  const bookIdFromQuery = query.get('bookId')
  const bookId = task?.isbn || bookIdFromQuery || ''

  const reloadTask = useCallback(async () => {
    if (!Number.isFinite(taskId)) return
    try {
      const detail = await apiGet<TaskItem>(`/api/review-tasks/${taskId}`)
      setTask(detail)
      setTaskErr(null)
    } catch (error) {
      setTaskErr(error instanceof Error ? error.message : '任务加载失败')
    }
  }, [taskId])

  const reloadAssets = useCallback(async () => {
    if (!bookId || !Number.isFinite(taskId)) return
    setLoadingAssets(true)
    try {
      const taskResp = await apiGet<AssetsResponse>(`/api/books/${bookId}/assets?taskId=${taskId}`)
      setTaskAssets(taskResp.assets)
      setAssetsErr(null)
      if (taskResp.assets.length === 0) {
        const bookResp = await apiGet<AssetsResponse>(`/api/books/${bookId}/assets`)
        setBookAssets(bookResp.assets)
      } else {
        setBookAssets([])
      }
    } catch (error) {
      setAssetsErr(error instanceof Error ? error.message : '资产加载失败')
    } finally {
      setLoadingAssets(false)
    }
  }, [bookId, taskId])

  const reloadRiskFacts = useCallback(async () => {
    if (!bookId || !Number.isFinite(taskId)) return
    try {
      const resp = await apiGet<RiskFactsResponse>(`/api/books/${bookId}/risk-facts?taskId=${taskId}`)
      setRiskFacts(resp.riskFacts)
      setRiskErr(null)
    } catch (error) {
      setRiskErr(error instanceof Error ? error.message : '风险点加载失败')
    }
  }, [bookId, taskId])

  const reloadAll = useCallback(async () => {
    await reloadAssets()
    await reloadRiskFacts()
  }, [reloadAssets, reloadRiskFacts])

  useEffect(() => {
    reloadTask()
  }, [reloadTask])

  useEffect(() => {
    if (!task) return
    const runScan = async () => {
      try {
        const segments = buildMetadataSegments(task)
        const resp = await apiPost<ScanResponse>(`/api/machine-review/scan?dryRun=true`, {
          taskId: task.id,
          segments,
        })
        setScanHits(resp.scanResult.hits)
        setScanConfigVersion(resp.configVersion ?? resp.scanResult.configVersion ?? null)
        setScanErr(null)
      } catch (error) {
        setScanConfigVersion(null)
        setScanErr(error instanceof Error ? error.message : '机审加载失败')
      }
    }
    runScan()
  }, [task])

  const scanRuleIds = useMemo(() => normalizeStringArray(scanHits.map((hit) => getHitRuleId(hit))), [scanHits])
  const scanRuleVersions = useMemo(() => normalizeStringArray([scanConfigVersion]), [scanConfigVersion])

  useEffect(() => {
    if (scanRuleIds.length === 0 || scanRuleVersions.length === 0) {
      setRuleMetaMap(new Map())
      setRuleMetaErr(null)
      setLoadingRuleMeta(false)
      return
    }
    let cancelled = false
    const run = async () => {
      setLoadingRuleMeta(true)
      try {
        const url = buildMetaQuery(scanRuleIds, scanRuleVersions)
        const resp = await apiGet<RuleMetaResponse>(url)
        if (cancelled) return
        const next = new Map<string, RuleMetaItem>()
        resp.items.forEach((item) => {
          next.set(item.ruleId, item)
        })
        setRuleMetaMap(next)
        setRuleMetaErr(null)
      } catch (error) {
        if (cancelled) return
        setRuleMetaMap(new Map())
        setRuleMetaErr(error instanceof Error ? error.message : '规则元信息加载失败')
      } finally {
        if (!cancelled) setLoadingRuleMeta(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [scanRuleIds, scanRuleVersions])

  const scanHitsWithMeta = useMemo(
    () =>
      scanHits.map((hit) => {
        const ruleId = getHitRuleId(hit)
        const ruleMeta = ruleId ? ruleMetaMap.get(ruleId) || null : null
        return { hit, ruleId, ruleMeta }
      }),
    [ruleMetaMap, scanHits],
  )

  const deprecatedHitCount = useMemo(
    () => scanHitsWithMeta.filter((item) => item.ruleMeta?.status === 'DEPRECATED').length,
    [scanHitsWithMeta],
  )

  useEffect(() => {
    reloadAll()
  }, [reloadAll])

  const contentAssets = useMemo(() => filterContentAssets(taskAssets), [taskAssets])
  const bookContentAssets = useMemo(() => filterContentAssets(bookAssets), [bookAssets])
  const displayAssets = useMemo(() => (contentAssets.length > 0 ? contentAssets : bookContentAssets), [bookContentAssets, contentAssets])
  const mockAssets = useMemo(() => {
    if (!isDevEnv()) return []
    if (!bookId || !Number.isFinite(taskId)) return []
    const hasTaskContent = hasNonMetadataAssets(taskAssets)
    const hasBookContent = hasNonMetadataAssets(bookAssets)
    if (hasTaskContent || hasBookContent) return []
    return createMockAssets(bookId, taskId)
  }, [bookAssets, bookId, taskAssets, taskId])
  const coverAsset = useMemo(() => getCoverAsset(taskAssets, bookAssets, mockAssets), [bookAssets, mockAssets, taskAssets])
  const mockContentAssets = useMemo(() => filterContentAssets(mockAssets), [mockAssets])

  const profileFacts = useMemo(() => riskFacts.filter((fact) => fact.type === 'IMAGE'), [riskFacts])

  const openViewer = useCallback((asset: BookAsset, isMock?: boolean) => {
    setViewer({ asset, isMock })
  }, [])

  const handleViewerChanged = useCallback(async () => {
    await reloadAll()
  }, [reloadAll])

  return (
    <div className="review-new-page">
      <div className="review-new-header">
        <div>
          <div className="page-title">风险评估</div>
          <div className="small">任务 #{Number.isFinite(taskId) ? taskId : '未知'} / ISBN: {bookId || '未解析'}</div>
        </div>
        {taskErr && <div className="page-error small">{taskErr}</div>}
      </div>

      <div className="review-new-layout">
        <main className="review-new-main">
          <section className="review-section metadata-card">
            <div className="metadata-cover">
              {coverAsset ? (
                <button className="cover-thumb" onClick={() => openViewer(coverAsset)}>
                  <img src={resolveAssetUrl(coverAsset.url)} alt="封面" />
                </button>
              ) : (
                <div className="cover-placeholder">暂无封面</div>
              )}
            </div>
            <div className="metadata-info">
              <div className="section-title">图书基本信息</div>
              <div className="metadata-grid">
                <div>
                  <div className="meta-label">书名</div>
                  <div className="meta-value">{task?.book?.title || '—'}</div>
                </div>
                <div>
                  <div className="meta-label">作者</div>
                  <div className="meta-value">{task?.book?.author || '—'}</div>
                </div>
                <div>
                  <div className="meta-label">出版社</div>
                  <div className="meta-value">{task?.book?.publisher || '—'}</div>
                </div>
                <div>
                  <div className="meta-label">出版日期</div>
                  <div className="meta-value">{task?.book?.publishDate || '—'}</div>
                </div>
              </div>
              <div className="small metadata-tip">封面被视为元数据的一部分（role=METADATA,type=COVER）。</div>
            </div>
          </section>

          <section className="review-section">
            <div className="section-title">文本机审命中（ScanResult.hits）</div>
            <div className="small" style={{ marginBottom: 6 }}>
              configVersion：{scanConfigVersion || '未发布'}
            </div>
            {scanErr && <div className="small page-error">{scanErr}</div>}
            {deprecatedHitCount > 0 && (
              <div className="assessment-meta-tip">ℹ️ 本次审读结果包含基于历史规则的命中项，供审读参考。</div>
            )}
            {ruleMetaErr && <div className="small page-error">{ruleMetaErr}</div>}
            {loadingRuleMeta && scanRuleIds.length > 0 && <div className="small">规则元信息加载中…</div>}
            <div className="scan-hit-list">
              {scanHitsWithMeta.map(({ hit, ruleId, ruleMeta }, index) => {
                const displayTerm = hit.term || hit.termMain || '未命中词'
                const deprecated = ruleMeta?.status === 'DEPRECATED'
                const versionText = ruleMeta?.configVersion || scanConfigVersion || '未发布'
                return (
                  <div key={`${displayTerm}-${index}`} className="scan-hit-item">
                    <div className="scan-hit-term">{displayTerm}</div>
                    <div className="small">
                      {hit.category || '未知分类'} · 字段：{hit.field || 'metadata'}
                      {hit.level ? ` · 等级：${hit.level}` : ''}
                    </div>
                    {hit.snippet && <div className="scan-hit-snippet">{hit.snippet}</div>}
                    {deprecated && (
                      <div className="scan-hit-deprecated">
                        ⚠️ 该敏感元素已于 {formatDate(ruleMeta?.deprecatedAt)} 停用
                        <div className="scan-hit-deprecated-sub">命中基于历史规则（版本：{versionText}）</div>
                      </div>
                    )}
                    <details className="scan-hit-details">
                      <summary>规则详情</summary>
                      <div className="scan-hit-meta-grid">
                        {ruleId && (
                          <div className="scan-hit-meta-row">
                            <span className="meta-label">规则 ID</span>
                            <span className="meta-value">{ruleId}</span>
                          </div>
                        )}
                        <div className="scan-hit-meta-row">
                          <span className="meta-label">规则版本</span>
                          <span className="meta-value">{versionText}</span>
                        </div>
                        <div className="scan-hit-meta-row">
                          <span className="meta-label">发布时间</span>
                          <span className="meta-value">{formatDateTime(ruleMeta?.publishedAt)}</span>
                        </div>
                        {ruleMeta && (
                          <div className="scan-hit-meta-row">
                            <span className="meta-label">当前状态</span>
                            <span className="meta-value">{formatRuleStatus(ruleMeta.status)}</span>
                          </div>
                        )}
                      </div>
                      {hit.explain && (
                        <pre className="decision-history-json">{JSON.stringify(hit.explain, null, 2)}</pre>
                      )}
                    </details>
                  </div>
                )
              })}
              {scanHits.length === 0 && <div className="small">暂无文本命中。</div>}
            </div>
          </section>

          <section className="review-section">
            <div className="section-title">已确认风险点（Profile Preview）</div>
            {riskErr && <div className="small page-error">{riskErr}</div>}
            <div className="profile-list">
              {profileFacts.map((fact) => (
                <div key={fact.id} className="profile-item">
                  <div className="profile-item-title">IMAGE · {fact.termMain || '未命名风险点'}</div>
                  <div className="small">等级：{fact.level || '未标注'}</div>
                </div>
              ))}
              {scanHits.slice(0, 5).map((hit, index) => {
                const displayTerm = hit.term || hit.termMain || '机审命中'
                return (
                  <div key={`scan-${index}`} className="profile-item is-machine">
                    <div className="profile-item-title">TEXT · {displayTerm}</div>
                    <div className="small">来源：machine-review/scan</div>
                  </div>
                )
              })}
              {profileFacts.length === 0 && scanHits.length === 0 && <div className="small">暂无风险点。</div>}
            </div>
          </section>
        </main>

        <aside className="review-new-side">
          <section className="review-section">
            <div className="section-title">图片资产（CONTENT / EVIDENCE）</div>
            {displayAssets.length === 0 && mockContentAssets.length > 0 && (
              <div className="alert alert-info">Mock Data：当前环境注入了示例图片资产与标注。</div>
            )}
            {Number.isFinite(taskId) && bookId && (
              <UploadPanel taskId={taskId} bookId={bookId} onUploaded={reloadAll} />
            )}
            {assetsErr && <div className="small page-error">{assetsErr}</div>}
            {loadingAssets && <div className="small">加载中…</div>}
            <AssetsPanel assets={displayAssets} mockAssets={mockContentAssets} onOpen={openViewer} />
          </section>

          {Number.isFinite(taskId) && (
            <DecisionDock taskId={taskId} task={task} onTaskChanged={reloadTask} />
          )}
        </aside>
      </div>

      {viewer && (
        <AssetViewerModal state={viewer} onClose={() => setViewer(null)} onChanged={handleViewerChanged} />
      )}
    </div>
  )
}

export default NewReviewPage
