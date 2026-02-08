import { getToken, clearAuth } from '../utils/auth'

type ApiErrorPayload = {
  code?: number
  message?: string
  error?: string
}

const AUTH_MESSAGE = '无权限/请登录'

function normalizeErrorMessage(error: unknown, fallback = '请求失败') {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string') return error
  return fallback
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function getPayloadMessage(payload: unknown, fallback: string) {
  if (isRecord(payload)) {
    const message = payload.message || payload.error
    if (typeof message === 'string' && message.trim()) return message
  }
  if (typeof payload === 'string' && payload.trim()) return payload
  return fallback
}

function notifyError(message: string) {
  if (typeof window === 'undefined') {
    console.error(message)
    return
  }
  window.alert(message)
}

function ensureUnhandledRejectionHandler() {
  if (typeof window === 'undefined') return
  const key = '__apiUnhandledRejectionHandler__'
  const win = window as typeof window & { [key: string]: boolean }
  if (win[key]) return
  win[key] = true
  window.addEventListener('unhandledrejection', (event) => {
    const message = normalizeErrorMessage(event.reason, '请求失败')
    notifyError(message)
    event.preventDefault()
  })
}

ensureUnhandledRejectionHandler()

async function rawRequest(url: string, init?: RequestInit): Promise<Response> {
  const token = getToken()
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  }

  if (token) headers['Authorization'] = `Bearer ${token}`

  try {
    return await fetch(url, { ...init, headers })
  } catch (error) {
    const message = normalizeErrorMessage(error, '网络异常，请检查后端服务是否可用')
    notifyError(message)
    throw new Error(message)
  }
}

async function parseResponseBody(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function handleAuthStatus(status: number, payload: unknown): string {
  const fallback = status === 401 ? '未登录或登录已过期' : AUTH_MESSAGE
  const message = getPayloadMessage(payload, fallback)
  notifyError(message)
  if (status === 401 && typeof window !== 'undefined') {
    clearAuth()
    if (window.location.pathname !== '/login') window.location.href = '/login'
  }
  return message
}

function shouldSkipRequest(url: string) {
  if (typeof window === 'undefined') return false
  const pathname = window.location.pathname
  if (!pathname.startsWith('/app/order')) return false
  return url.includes('/site_integration/') || url.includes('/generate/tone') || url.includes('/writing/')
}

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  if (shouldSkipRequest(url)) {
    return { handled: true, message: AUTH_MESSAGE } as unknown as T
  }
  const res = await rawRequest(url, init)
  const payload = await parseResponseBody(res)
  const bodyCode = isRecord(payload) ? Number(payload.code) : NaN
  const payloadOk = isRecord(payload) ? payload.ok : undefined
  const payloadErrorCode = isRecord(payload) && isRecord(payload.error) ? Number(payload.error.code) : NaN

  if (res.status === 401 || res.status === 403) {
    throw new Error(handleAuthStatus(res.status, payload))
  }

  if (bodyCode === 401 || bodyCode === 403) {
    throw new Error(handleAuthStatus(bodyCode, payload))
  }

  if (payloadOk === false) {
    if (payloadErrorCode === 401 || payloadErrorCode === 403) {
      throw new Error(handleAuthStatus(payloadErrorCode, isRecord(payload.error) ? payload.error : payload))
    }
    const message = getPayloadMessage(isRecord(payload.error) ? payload.error : payload, '请求失败')
    notifyError(message)
    throw new Error(message)
  }

  if (!res.ok) {
    const message = getPayloadMessage(payload, `HTTP ${res.status}`)
    notifyError(message)
    throw new Error(message)
  }

  return payload as T
}

export async function apiGet<T>(url: string): Promise<T> {
  return jsonRequest<T>(url)
}

export async function apiGetBlob(url: string): Promise<Blob> {
  const res = await rawRequest(url)
  if (res.status === 401 || res.status === 403) {
    const payload = await parseResponseBody(res)
    const err = new Error(handleAuthStatus(res.status, payload)) as Error & { status?: number }
    err.status = res.status
    throw err
  }
  if (!res.ok) {
    const payload = await parseResponseBody(res)
    const message = getPayloadMessage(payload, `HTTP ${res.status}`)
    notifyError(message)
    const err = new Error(message) as Error & { status?: number }
    err.status = res.status
    throw err
  }
  return res.blob()
}

export async function apiPost<T>(url: string, body: unknown): Promise<T> {
  return jsonRequest<T>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}


// 上传（Excel/CSV）
export async function apiUpload<T>(url: string, form: FormData): Promise<T> {
  return jsonRequest<T>(url, { method: 'POST', body: form })
}

// 下载（Excel）
export async function apiDownload(url: string, filename: string): Promise<void> {
  const res = await rawRequest(url)
  if (!res.ok) throw new Error(await res.text())
  const blob = await res.blob()
  const a = document.createElement('a')
  const objectUrl = URL.createObjectURL(blob)
  a.href = objectUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(objectUrl)
}


export async function apiPut<T>(url: string, body: unknown): Promise<T> {
  return jsonRequest<T>(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export async function apiPatch<T>(url: string, body: unknown): Promise<T> {
  return jsonRequest<T>(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export async function apiDelete<T>(url: string): Promise<T> {
  return jsonRequest<T>(url, { method: 'DELETE' })
}
