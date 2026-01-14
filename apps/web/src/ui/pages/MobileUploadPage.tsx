import React, { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { apiGet, apiPost } from '../../api/client'
import type { Attachment } from '../../types/dto'

export function MobileUploadPage() {
  const [sp] = useSearchParams()
  const sessionId = sp.get('sessionId') || ''
  const [files, setFiles] = useState<Attachment[]>([])
  const [msg, setMsg] = useState('')

  async function load() {
    if (!sessionId) return
    const list = await apiGet<Attachment[]>(`/api/upload-sessions/${sessionId}/files`)
    setFiles(list)
  }

  useEffect(() => { load() }, [sessionId])

  async function onPick(file: File | null) {
    if (!file) return
    setMsg('上传中…')
    const base64 = await fileToDataUrl(file)
    await apiPost(`/api/upload-sessions/${sessionId}/files`, {
      fileBase64: base64,
      fileName: file.name,
      mime: file.type || 'image/jpeg',
    })
    setMsg('上传成功')
    await load()
  }

  if (!sessionId) return <div style={{ padding: 16 }}>缺少 sessionId</div>

  return (
    <div style={{ padding: 16, maxWidth: 520, margin: '0 auto' }}>
      <div style={{ fontWeight: 800, fontSize: 18 }}>扫码上传图片</div>
      <div className="small" style={{ marginTop: 6 }}>会话：{sessionId}</div>

      <div style={{ marginTop: 14 }}>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => onPick(e.target.files?.[0] || null)}
        />
        <div className="small" style={{ marginTop: 8 }}>{msg}</div>
      </div>

      <div style={{ marginTop: 16, fontWeight: 700 }}>已上传</div>
      <div className="row" style={{ marginTop: 10 }}>
        {files.map((f) => (
          <a key={f.id} href={f.url} target="_blank" rel="noreferrer">
            <img className="thumb" src={f.url} />
          </a>
        ))}
      </div>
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
