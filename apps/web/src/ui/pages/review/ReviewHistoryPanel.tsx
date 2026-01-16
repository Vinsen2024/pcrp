import React from 'react'
import type { RecordHistoryItem } from './types'

type ReviewHistoryPanelProps = {
  history: RecordHistoryItem[]
  historyErr: string
}

export function ReviewHistoryPanel({ history, historyErr }: ReviewHistoryPanelProps) {
  if (history.length === 0 && !historyErr) {
    return null
  }

  return (
    <div className="card">
      <div className="sectionTitle">历史审读记录</div>
      {historyErr && <div className="small" style={{ color: '#c00', marginTop: 6 }}>{historyErr}</div>}
      {history.length > 0 && (
        <div style={{ marginTop: 6, border: '1px solid #eee', borderRadius: 12, overflow: 'hidden' }}>
          <table className="table" style={{ margin: 0 }}>
            <thead>
              <tr>
                <th style={{ width: 140 }}>时间</th>
                <th style={{ width: 140 }}>审读结果</th>
                <th style={{ width: 160 }}>审读人</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="small">{String(h.createdAt).slice(0, 19).replace('T', ' ')}</td>
                  <td><span className="badge">{h.humanResult}</span></td>
                  <td>{h.reviewer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
