import React, { useEffect, useState } from 'react'
import { apiGet, apiPut } from '../../api/client'
import type { MachineReviewConfig } from '../../types/dto'

const defaultConfig: MachineReviewConfig = {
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

export function AdminMachineReviewConfigPage() {
  const [config, setConfig] = useState<MachineReviewConfig>(defaultConfig)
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
        const resp = await apiGet<MachineReviewConfig>('/api/machine-review/config')
        if (!cancelled) setConfig({ ...defaultConfig, ...resp })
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
      const resp = await apiPut<MachineReviewConfig>('/api/machine-review/config', {
        enabled: config.enabled,
        autoRun: config.autoRun,
        quota: config.quota,
        textStandardizeEnableNFKC: config.textStandardizeEnableNFKC === true,
        textStandardizeEnableHansConversion: config.textStandardizeEnableHansConversion === true,
        textStandardizeEnablePunctGapFold: config.textStandardizeEnablePunctGapFold === true,
      })
      setConfig({ ...defaultConfig, ...resp })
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
          <div className="title">机审策略配置</div>
          <div className="small">控制基础规则机审是否启用、自动触发与使用额度；平台增强机审在服务开通后叠加执行。</div>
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
              <div className="small">机审启用</div>
              <label className="row" style={{ marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                />
                <span>启用机审能力</span>
              </label>
            </div>
            <div>
              <div className="small">自动触发</div>
              <label className="row" style={{ marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={config.autoRun}
                  onChange={(e) => setConfig((prev) => ({ ...prev, autoRun: e.target.checked }))}
                />
                <span>任务创建后自动机审</span>
              </label>
            </div>
            <div>
              <div className="small">使用额度</div>
              <input
                type="number"
                min={0}
                value={config.quota}
                onChange={(e) => setConfig((prev) => ({ ...prev, quota: Number(e.target.value) }))}
              />
            </div>
            <div>
              <div className="small">已使用</div>
              <div style={{ marginTop: 8, fontWeight: 700 }}>{config.usedCount}</div>
            </div>
            <div>
              <div className="small">最近更新</div>
              <div style={{ marginTop: 8 }}>{config.updatedAt ? String(config.updatedAt).slice(0, 19).replace('T', ' ') : '-'}</div>
            </div>
            <div style={{ gridColumn: '1 / -1', marginTop: 4 }}>
              <div className="small" style={{ fontWeight: 700 }}>标准化配置（S2灰度）</div>
            </div>
            <div>
              <div className="small">textStandardizeEnableNFKC</div>
              <label className="row" style={{ marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={config.textStandardizeEnableNFKC === true}
                  onChange={(e) => setConfig((prev) => ({ ...prev, textStandardizeEnableNFKC: e.target.checked }))}
                />
                <span>启用 NFKC 归一化（A2）</span>
              </label>
            </div>
            <div>
              <div className="small">textStandardizeEnableHansConversion</div>
              <label className="row" style={{ marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={config.textStandardizeEnableHansConversion === true}
                  onChange={(e) => setConfig((prev) => ({ ...prev, textStandardizeEnableHansConversion: e.target.checked }))}
                />
                <span>启用简繁归一（A3）</span>
              </label>
            </div>
            <div>
              <div className="small">textStandardizeEnablePunctGapFold</div>
              <label className="row" style={{ marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={config.textStandardizeEnablePunctGapFold === true}
                  onChange={(e) => setConfig((prev) => ({ ...prev, textStandardizeEnablePunctGapFold: e.target.checked }))}
                />
                <span>启用符号/间隔折叠（gapfold）</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
