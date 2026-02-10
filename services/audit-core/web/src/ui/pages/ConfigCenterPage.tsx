import React, { useEffect, useState } from 'react'
import { apiGet, apiPost, apiPut } from '../../api/client'
import type { AiConfig, EntitlementsResponse, MachineReviewConfig, TenantEntitlement } from '../../types/dto'

type PlatformMachineReviewConfig = {
  enabled: boolean
  defaultSlop: number
  publishedOnly: boolean
  featureName: string
  activeVersion?: string | null
  lastPublishedAt?: string | null
  lastDistributedAt?: string | null
}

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
  textStandardizeEnableNFKC: false,
  textStandardizeEnableHansConversion: false,
  textStandardizeEnablePunctGapFold: false,
  updatedAt: '',
}

export function ConfigCenterPage() {
  const [tab, setTab] = useState<'ai' | 'machine'>('ai')
  const [aiConfig, setAiConfig] = useState<AiConfig>(emptyAiConfig)
  const [machineConfig, setMachineConfig] = useState<MachineReviewConfig>(defaultMachineConfig)
  const [platformConfig, setPlatformConfig] = useState<PlatformMachineReviewConfig | null>(null)
  const [platformEntitlement, setPlatformEntitlement] = useState<TenantEntitlement | null>(null)
  const [loadingAi, setLoadingAi] = useState(true)
  const [loadingMachine, setLoadingMachine] = useState(true)
  const [loadingPlatform, setLoadingPlatform] = useState(true)
  const [loadingPlatformEntitlement, setLoadingPlatformEntitlement] = useState(true)
  const [savingAi, setSavingAi] = useState(false)
  const [savingMachine, setSavingMachine] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  useEffect(() => {
    let cancelled = false
    async function loadAi() {
      setLoadingAi(true)
      setErr('')
      try {
        const resp = await apiGet<AiConfig>('/api/ai/config')
        if (!cancelled) setAiConfig({ ...emptyAiConfig, ...resp })
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载AI配置失败')
      } finally {
        if (!cancelled) setLoadingAi(false)
      }
    }
    loadAi()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadMachine() {
      setLoadingMachine(true)
      setErr('')
      try {
        const resp = await apiGet<MachineReviewConfig>('/api/machine-review/config')
        if (!cancelled) setMachineConfig({ ...defaultMachineConfig, ...resp })
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载机审配置失败')
      } finally {
        if (!cancelled) setLoadingMachine(false)
      }
    }
    loadMachine()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadPlatformConfig() {
      setLoadingPlatform(true)
      try {
        const resp = await apiGet<PlatformMachineReviewConfig>('/api/platform-machine-review/config')
        if (!cancelled) setPlatformConfig(resp)
      } catch {
        if (!cancelled) setPlatformConfig(null)
      } finally {
        if (!cancelled) setLoadingPlatform(false)
      }
    }
    loadPlatformConfig()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadPlatformEntitlement() {
      setLoadingPlatformEntitlement(true)
      try {
        const resp = await apiGet<EntitlementsResponse>('/api/entitlements')
        if (!cancelled) {
          const match = resp.entitlements.find((item) => item.feature === 'PLATFORM_MACHINE_REVIEW') || null
          setPlatformEntitlement(match)
        }
      } catch {
        if (!cancelled) setPlatformEntitlement(null)
      } finally {
        if (!cancelled) setLoadingPlatformEntitlement(false)
      }
    }
    loadPlatformEntitlement()
    return () => {
      cancelled = true
    }
  }, [])

  async function saveAi() {
    setSavingAi(true)
    setErr('')
    setOk('')
    try {
      await apiPost('/api/ai/config', aiConfig)
      setOk('AI配置已保存')
    } catch (e: any) {
      setErr(e?.message || '保存失败')
    } finally {
      setSavingAi(false)
    }
  }

  async function saveMachine() {
    setSavingMachine(true)
    setErr('')
    setOk('')
    try {
      const resp = await apiPut<MachineReviewConfig>('/api/machine-review/config', {
        enabled: machineConfig.enabled,
        autoRun: machineConfig.autoRun,
        quota: machineConfig.quota,
        textStandardizeEnableNFKC: machineConfig.textStandardizeEnableNFKC === true,
        textStandardizeEnableHansConversion: machineConfig.textStandardizeEnableHansConversion === true,
        textStandardizeEnablePunctGapFold: machineConfig.textStandardizeEnablePunctGapFold === true,
      })
      setMachineConfig({ ...defaultMachineConfig, ...resp })
      setOk('机审配置已保存')
    } catch (e: any) {
      setErr(e?.message || '保存失败')
    } finally {
      setSavingMachine(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">配置中心</div>
          <div className="small">管理大模型、机审等微服务参数配置。</div>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}

      <div className="row" style={{ gap: 8 }}>
        <button className={tab === 'ai' ? 'primary' : ''} onClick={() => setTab('ai')}>
          大模型配置
        </button>
        <button className={tab === 'machine' ? 'primary' : ''} onClick={() => setTab('machine')}>
          机审配置
        </button>
      </div>

      {tab === 'ai' && (
        <div className="card">
          <div className="sectionTitle">AI配置</div>
          <div className="small" style={{ marginTop: 6 }}>配置大模型接口参数，用于生成审读语义分析。</div>
          <div style={{ marginTop: 12 }}>
            {loadingAi ? (
              <div className="small">加载中…</div>
            ) : (
              <div className="configGrid">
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
                <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="primary" disabled={savingAi || loadingAi} onClick={saveAi}>
                    {savingAi ? '保存中…' : '保存配置'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'machine' && (
        <div className="card">
          <div className="sectionTitle">机审策略配置</div>
          <div className="small" style={{ marginTop: 6 }}>控制基础规则机审是否启用、自动触发与使用额度。</div>
          <div style={{ marginTop: 12 }}>
            {loadingMachine ? (
              <div className="small">加载中…</div>
            ) : (
              <div className="configGrid">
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
                <div style={{ gridColumn: '1 / -1', marginTop: 4 }}>
                  <div className="small" style={{ fontWeight: 700 }}>标准化配置（S2灰度）</div>
                </div>
                <div>
                  <div className="small">textStandardizeEnableNFKC</div>
                  <label className="row" style={{ marginTop: 6 }}>
                    <input
                      type="checkbox"
                      checked={machineConfig.textStandardizeEnableNFKC === true}
                      onChange={(e) => setMachineConfig((prev) => ({ ...prev, textStandardizeEnableNFKC: e.target.checked }))}
                    />
                    <span>启用 NFKC 归一化（A2）</span>
                  </label>
                </div>
                <div>
                  <div className="small">textStandardizeEnableHansConversion</div>
                  <label className="row" style={{ marginTop: 6 }}>
                    <input
                      type="checkbox"
                      checked={machineConfig.textStandardizeEnableHansConversion === true}
                      onChange={(e) => setMachineConfig((prev) => ({ ...prev, textStandardizeEnableHansConversion: e.target.checked }))}
                    />
                    <span>启用简繁归一（A3）</span>
                  </label>
                </div>
                <div>
                  <div className="small">textStandardizeEnablePunctGapFold</div>
                  <label className="row" style={{ marginTop: 6 }}>
                    <input
                      type="checkbox"
                      checked={machineConfig.textStandardizeEnablePunctGapFold === true}
                      onChange={(e) => setMachineConfig((prev) => ({ ...prev, textStandardizeEnablePunctGapFold: e.target.checked }))}
                    />
                    <span>启用符号/间隔折叠（gapfold）</span>
                  </label>
                </div>
                <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="primary" disabled={savingMachine || loadingMachine} onClick={saveMachine}>
                    {savingMachine ? '保存中…' : '保存配置'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'machine' && (
        <div className="card">
          <div className="sectionTitle">平台机审配置（Platform Machine Review）</div>
          <div className="small" style={{ marginTop: 6 }}>
            平台机审依赖平台风险要素矩阵与租户 entitlement 控制，结果不与租户机审合并。
          </div>
          {loadingPlatform && <div className="small" style={{ marginTop: 8 }}>加载中…</div>}
          {!loadingPlatform && (
            <div className="configGrid" style={{ marginTop: 12 }}>
              {platformEntitlement && (
                <div>
                  <div className="small">租户开通</div>
                  <input value={platformEntitlement.enabled ? '已开通' : '未开通'} readOnly />
                </div>
              )}
              <div>
                <div className="small">接口启用</div>
                <input value={platformConfig ? (platformConfig.enabled ? '启用' : '停用') : '-'} readOnly />
              </div>
              {platformEntitlement && (
                <div>
                  <div className="small">配额 / 已用</div>
                  <input value={`${platformEntitlement.quota} / ${platformEntitlement.usedCount}`} readOnly />
                </div>
              )}
              <div>
                <div className="small">默认 Slop</div>
                <input value={platformConfig?.defaultSlop ?? '-'} readOnly />
              </div>
              <div>
                <div className="small">仅使用已发布版本</div>
                <input value={platformConfig ? (platformConfig.publishedOnly ? '是' : '否') : '-'} readOnly />
              </div>
              <div>
                <div className="small">Entitlement Feature</div>
                <input value={platformConfig?.featureName || 'PLATFORM_MACHINE_REVIEW'} readOnly />
              </div>
              <div>
                <div className="small">当前规则版本</div>
                <input value={platformConfig?.activeVersion || '-'} readOnly />
              </div>
              <div>
                <div className="small">最近发布</div>
                <input value={platformConfig?.lastPublishedAt ? new Date(platformConfig.lastPublishedAt).toLocaleString() : '-'} readOnly />
              </div>
              <div>
                <div className="small">最近分发</div>
                <input value={platformConfig?.lastDistributedAt ? new Date(platformConfig.lastDistributedAt).toLocaleString() : '-'} readOnly />
              </div>
            </div>
          )}
          {!loadingPlatformEntitlement && !platformEntitlement && (
            <div className="small" style={{ marginTop: 8 }}>
              当前页面未加载租户 entitlement（可能为运营后台视图）。
            </div>
          )}
        </div>
      )}
    </div>
  )
}
