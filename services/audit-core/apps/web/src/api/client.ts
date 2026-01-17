import { getToken, clearAuth } from '../utils/auth'

async function rawRequest(url: string, init?: RequestInit): Promise<Response> {
  const token = getToken()
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  }

  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(url, { ...init, headers })
  if (res.status === 401) {
    clearAuth()
    window.location.href = '/login'
    throw new Error('UNAUTHORIZED')
  }
  return res
}

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await rawRequest(url, init)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function apiGet<T>(url: string): Promise<T> {
  return jsonRequest<T>(url)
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
