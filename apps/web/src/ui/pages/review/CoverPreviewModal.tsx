import React from 'react'

type CoverPreviewModalProps = {
  isOpen: boolean
  coverUrl: string
  title?: string
  onClose: () => void
}

export function CoverPreviewModal({ isOpen, coverUrl, title = '封面预览', onClose }: CoverPreviewModalProps) {
  if (!isOpen || !coverUrl) return null

  return (
    <div className="modalMask" onMouseDown={onClose}>
      <div className="modal" style={{ width: 'min(880px, 100%)', padding: 10 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHeader">
          <div style={{ fontWeight: 800 }}>{title}</div>
          <button onClick={onClose}>关闭</button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <img src={coverUrl} alt="封面大图" style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 12, border: '1px solid #eee' }} />
        </div>
      </div>
    </div>
  )
}
