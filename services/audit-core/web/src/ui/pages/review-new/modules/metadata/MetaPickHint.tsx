import React, { useEffect } from 'react'

type MetaPickHintProps = {
  open: boolean
  rect: DOMRect | null
  selectionText: string
  onAddEvidence: () => void
  onAddPending: () => void
  onClose: () => void
}

const getHintPosition = (rect: DOMRect | null) => {
  if (!rect) return { top: 0, left: 0 }
  const padding = 8
  const top = rect.bottom + padding
  const left = Math.min(rect.right + padding, window.innerWidth - 260)
  return { top, left }
}

export function MetaPickHint({ open, rect, selectionText, onAddEvidence, onAddPending, onClose }: MetaPickHintProps) {
  useEffect(() => {
    if (!open) return
    const handleScroll = () => onClose()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [onClose, open])

  if (!open || !rect) return null
  const { top, left } = getHintPosition(rect)

  return (
    <div className="meta-pick-hint" style={{ position: 'fixed', top, left, zIndex: 50 }}>
      <div className="meta-pick-hint-card">
        <div className="meta-pick-hint-row">
          <span className="small">已选：{selectionText}（{selectionText.length}/20）</span>
          <button className="btn btn-ghost" type="button" onClick={onClose}>×</button>
        </div>
        <div className="meta-pick-hint-actions">
          <button className="btn btn-secondary" type="button" onClick={onAddEvidence}>加入证据</button>
          <button className="btn btn-primary" type="button" onClick={onAddPending}>加入敏感元素库</button>
        </div>
      </div>
    </div>
  )
}
