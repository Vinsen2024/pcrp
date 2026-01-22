import React, { useEffect, useState } from 'react'
import { apiGet, apiPost } from '../../api/client'
import type { AiConfig } from '../../types/dto'

const emptyConfig: AiConfig = {
  apiUrl: '',
  apiKey: '',
  model: '',
  prompt: '',
  temperature: 0.2,
  maxTokens: 512,
}

export function AdminAiConfigPage() {
  const [config, setConfig] = useState<AiConfig>(emptyConfig)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setErr('')
      try {
        const resp = await apiGet<AiConfig>('/api/ai/config')
        if (!cancelled) setConfig({ ...emptyConfig, ...resp })
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  async function save() {
    setSaving(true)
    setErr('')
    setOk('')
    try {
      await apiPost('/api/ai/config', config)
      setOk('配置已保存')
    } catch (e: any) {
      setErr(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">AI配置</div>
          <div className="small">配置大模型接口参数，用于生成审读语义分析。</div>
        </div>
        <div className="row">
          <button className="primary" disabled={saving || loading} onClick={save}>{saving ? '保存中…' : '保存配置'}</button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}

      <div className="card">
        {loading ? (
          <div className="small">加载中…</div>
        ) : (
          <div className="configGrid">
            <div>
              <div className="small">API地址</div>
              <input
                value={config.apiUrl}
                onChange={(e) => setConfig((prev) => ({ ...prev, apiUrl: e.target.value }))}
                placeholder="https://api.example.com/v1/chat/completions"
              />
            </div>
            <div>
              <div className="small">模型</div>
              <input
                value={config.model}
                onChange={(e) => setConfig((prev) => ({ ...prev, model: e.target.value }))}
                placeholder="gpt-4o-mini"
              />
            </div>
            <div>
              <div className="small">API Key</div>
              <input
                value={config.apiKey}
                onChange={(e) => setConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                placeholder="sk-xxxxxxxx"
              />
            </div>
            <div>
              <div className="small">temperature</div>
              <input
                type="number"
                step="0.1"
                value={config.temperature}
                onChange={(e) => setConfig((prev) => ({ ...prev, temperature: Number(e.target.value) }))}
              />
            </div>
            <div>
              <div className="small">maxTokens</div>
              <input
                type="number"
                value={config.maxTokens}
                onChange={(e) => setConfig((prev) => ({ ...prev, maxTokens: Number(e.target.value) }))}
              />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div className="small">提示词</div>
              <textarea
                rows={4}
                value={config.prompt}
                onChange={(e) => setConfig((prev) => ({ ...prev, prompt: e.target.value }))}
                placeholder="输入提示词"
                style={{ width: '100%' }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
