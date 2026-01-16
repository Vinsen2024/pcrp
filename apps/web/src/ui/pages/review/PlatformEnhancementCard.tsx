import React from 'react'
import type { PlatformBookResponse } from '../../../types/dto'
import type { PlatformField } from './types'

type PlatformEnhancementCardProps = {
  platformEnabled: boolean
  platformToggleLabel: string
  platformLoading: boolean
  platformErr: string
  platformInfo: PlatformBookResponse | null
  platformUpdatedAt: string
  platformCover: string
  platformFields: PlatformField[]
  platformImageIndex: number
  platformImageList: string[]
  onToggle: (nextValue: boolean) => void
  onChangeImageIndex: React.Dispatch<React.SetStateAction<number>>
}

export function PlatformEnhancementCard({
  platformEnabled,
  platformToggleLabel,
  platformLoading,
  platformErr,
  platformInfo,
  platformUpdatedAt,
  platformCover,
  platformFields,
  platformImageIndex,
  platformImageList,
  onToggle,
  onChangeImageIndex,
}: PlatformEnhancementCardProps) {
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="sectionTitle">关联平台数据</div>
        {!platformEnabled && (
          <button
            className="primary"
            disabled={platformLoading}
            onClick={() => onToggle(true)}
          >
            {platformToggleLabel}
          </button>
        )}
      </div>
      <div className="small" style={{ marginTop: 6 }}>
        启用后系统会在基础规则机审之上补充平台主库信息，不会覆盖用户导入数据，并生成可计费的调用记录。
      </div>
      {platformEnabled && platformUpdatedAt && (
        <div className="small" style={{ marginTop: 6 }}>
          最近一次数据更新时间：{new Date(platformUpdatedAt).toLocaleString()}
        </div>
      )}
      {platformErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{platformErr}</div>}
      {!platformEnabled && !platformErr && (
        <div className="small" style={{ marginTop: 8 }}>未启用平台增强，本次审读仅使用用户自带信息与基础规则机审结果。</div>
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
                            color: '#888',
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
