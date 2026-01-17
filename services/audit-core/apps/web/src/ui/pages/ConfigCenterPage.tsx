import React, { useEffect, useState } from 'react'
import { apiGet, apiPost, apiPut } from '../../api/client'
import type { AiConfig, MachineReviewConfig } from '../../types/dto'

const emptyAiConfig: AiConfig = {
  apiUrl: '',
  apiKey: '',
  model: '',
  prompt: '',
  temperature: 0.2,
  maxTokens: 512,
}

const defaultMachineConfig: MachineReviewConfig = {
  id: 0,
  enabled: true,
  autoRun: true,
  quota: 9999,
  usedCount: 0,
  updatedAt: '',
}

type CrawlConfig = {
  enabled: boolean
  endpoint: string
  token: string
  concurrency: number
  timeout: number
}

const defaultCrawlConfig: CrawlConfig = {
  enabled: false,
  endpoint: '',
  token: '',
  concurrency: 3,
  timeout: 20,
}

export function ConfigCenterPage() {
  const [aiConfig, setAiConfig] = useState<AiConfig>(emptyAiConfig)
  const [machineConfig, setMachineConfig] = useState<MachineReviewConfig>(defaultMachineConfig)
  const [crawlConfig, setCrawlConfig] = useState<CrawlConfig>(defaultCrawlConfig)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setErr('')
      try {
        const [aiResp, machineResp] = await Promise.all([
          apiGet<AiConfig>('/api/ai/config'),
          apiGet<MachineReviewConfig>('/api/machine-review/config'),
        ])
        if (!cancelled) {
          setAiConfig({ ...emptyAiConfig, ...aiResp })
          setMachineConfig({ ...defaultMachineConfig, ...machineResp })
        }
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

  async function saveAll() {
    setSaving(true)
    setErr('')
    setOk('')
    try {
      await Promise.all([
        apiPost('/api/ai/config', aiConfig),
        apiPut('/api/machine-review/config', {
          enabled: machineConfig.enabled,
          autoRun: machineConfig.autoRun,
          quota: machineConfig.quota,
        }),
      ])
      setOk('配置已保存（AI / 机审）')
    } catch (e: any) {
      setErr(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  function saveCrawlConfig(e: React.FormEvent) {
    e.preventDefault()
    setOk('抓取接口配置已保存（预留）')
    setErr('')
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">配置中心</div>
          <div className="small">统一管理 AI 配置、机审策略与网络抓取接口配置。</div>
        </div>
        <div className="row">
          <button className="primary" disabled={saving || loading} onClick={saveAll}>
            {saving ? '保存中…' : '保存 AI/机审配置'}
          </button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}

      <div className="card">
        <div className="sectionTitle">AI 配置</div>
        {loading ? (
          <div className="small" style={{ marginTop: 8 }}>加载中…</div>
        ) : (
          <div className="configGrid" style={{ marginTop: 10 }}>
            <div>
              <div className="small">API地址</div>
              <input
                value={aiConfig.apiUrl}
                onChange={(e) => setAiConfig((prev) => ({ ...prev, apiUrl: e.target.value }))}
                placeholder="https://api.example.com/v1/chat/completions"
              />
            </div>
            <div>
              <div className="small">模型</div>
              <input
                value={aiConfig.model}
                onChange={(e) => setAiConfig((prev) => ({ ...prev, model: e.target.value }))}
                placeholder="gpt-4o-mini"
              />
            </div>
            <div>
              <div className="small">API Key</div>
              <input
                value={aiConfig.apiKey}
                onChange={(e) => setAiConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                placeholder="sk-xxxxxxxx"
              />
            </div>
            <div>
              <div className="small">temperature</div>
              <input
                type="number"
                step="0.1"
                value={aiConfig.temperature}
                onChange={(e) => setAiConfig((prev) => ({ ...prev, temperature: Number(e.target.value) }))}
              />
            </div>
            <div>
              <div className="small">maxTokens</div>
              <input
                type="number"
                value={aiConfig.maxTokens}
                onChange={(e) => setAiConfig((prev) => ({ ...prev, maxTokens: Number(e.target.value) }))}
              />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div className="small">提示词</div>
              <textarea
                rows={4}
                value={aiConfig.prompt}
                onChange={(e) => setAiConfig((prev) => ({ ...prev, prompt: e.target.value }))}
                placeholder="输入提示词"
                style={{ width: '100%' }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="sectionTitle">机审策略配置</div>
        {loading ? (
          <div className="small" style={{ marginTop: 8 }}>加载中…</div>
        ) : (
          <div className="configGrid" style={{ marginTop: 10 }}>
            <div>
              <div className="small">机审启用</div>
              <label className="row" style={{ marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={machineConfig.enabled}
                  onChange={(e) => setMachineConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                />
                <span>启用机审能力</span>
              </label>
            </div>
            <div>
              <div className="small">自动触发</div>
              <label className="row" style={{ marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={machineConfig.autoRun}
                  onChange={(e) => setMachineConfig((prev) => ({ ...prev, autoRun: e.target.checked }))}
                />
                <span>任务创建后自动机审</span>
              </label>
            </div>
            <div>
              <div className="small">使用额度</div>
              <input
                type="number"
                min={0}
                value={machineConfig.quota}
                onChange={(e) => setMachineConfig((prev) => ({ ...prev, quota: Number(e.target.value) }))}
              />
            </div>
            <div>
              <div className="small">已使用</div>
              <div style={{ marginTop: 8, fontWeight: 700 }}>{machineConfig.usedCount}</div>
            </div>
            <div>
              <div className="small">最近更新</div>
              <div style={{ marginTop: 8 }}>
                {machineConfig.updatedAt ? String(machineConfig.updatedAt).slice(0, 19).replace('T', ' ') : '-'}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="sectionTitle">网络抓取接口配置（预留）</div>
        <div className="small" style={{ marginTop: 6 }}>
          供未来接入第三方抓取服务，用于平台数据增强与用户数据补齐。
        </div>
        <form onSubmit={saveCrawlConfig} className="configGrid" style={{ marginTop: 12 }}>
          <div>
            <div className="small">抓取接口地址</div>
            <input
              value={crawlConfig.endpoint}
              onChange={(e) => setCrawlConfig((prev) => ({ ...prev, endpoint: e.target.value }))}
              placeholder="https://crawl.example.com/api/v1/fetch"
            />
          </div>
          <div>
            <div className="small">访问令牌</div>
            <input
              value={crawlConfig.token}
              onChange={(e) => setCrawlConfig((prev) => ({ ...prev, token: e.target.value }))}
              placeholder="token-xxxxxx"
            />
          </div>
          <div>
            <div className="small">并发数</div>
            <input
              type="number"
              min={1}
              value={crawlConfig.concurrency}
              onChange={(e) => setCrawlConfig((prev) => ({ ...prev, concurrency: Number(e.target.value) }))}
            />
          </div>
          <div>
            <div className="small">超时（秒）</div>
            <input
              type="number"
              min={1}
              value={crawlConfig.timeout}
              onChange={(e) => setCrawlConfig((prev) => ({ ...prev, timeout: Number(e.target.value) }))}
            />
          </div>
          <div>
            <div className="small">启用状态</div>
            <label className="row" style={{ marginTop: 6 }}>
              <input
                type="checkbox"
                checked={crawlConfig.enabled}
                onChange={(e) => setCrawlConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
              />
              <span>启用抓取接口</span>
            </label>
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button className="primary" type="submit">保存抓取接口配置</button>
          </div>
        </form>
      </div>
    </div>
  )
}
