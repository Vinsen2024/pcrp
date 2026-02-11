import React, { useEffect, useRef } from 'react'

type MetaPickHintProps = {
  open: boolean
  rect: DOMRect | null
  selectionText: string
  onAddEvidence: () => void
  onAddPending: () => void
  onClose: () => void
}

const getHintPosition = (rect: DOMRect | null) => {
  if (!rect || typeof window === 'undefined') return { top: 0, left: 0 }
  const padding = 8
  const cardWidth = 260
  const cardHeight = 120
  const rawTop = rect.bottom + padding
  const rawLeft = rect.left
  const maxLeft = Math.max(padding, window.innerWidth - cardWidth - padding)
  const maxTop = Math.max(padding, window.innerHeight - cardHeight - padding)
  const left = Math.min(Math.max(rawLeft, padding), maxLeft)
  const top = Math.min(Math.max(rawTop, padding), maxTop)
  return { top, left }
}

export function MetaPickHint({ open, rect, selectionText, onAddEvidence, onAddPending, onClose }: MetaPickHintProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (!target || !cardRef.current) return
      if (cardRef.current.contains(target)) return
      onClose()
    }
    const handleWindowChange = () => onClose()
    document.addEventListener('mousedown', handleMouseDown)
    window.addEventListener('scroll', handleWindowChange, { passive: true })
    window.addEventListener('resize', handleWindowChange)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      window.removeEventListener('scroll', handleWindowChange)
      window.removeEventListener('resize', handleWindowChange)
    }
  }, [onClose, open])

  if (!open || !rect) return null
  const { top, left } = getHintPosition(rect)

  return (
    <div className="meta-pick-hint" style={{ position: 'fixed', top, left, zIndex: 50 }}>
      <div className="meta-pick-hint-card" ref={cardRef}>
        <div className="meta-pick-hint-row">
          <span className="small">已选：{selectionText}（{selectionText.length}/20）</span>
          <button className="btn btn-ghost" type="button" onClick={onClose}>×</button>
        </div>
        <div className="meta-pick-hint-actions">
          <button className="btn btn-secondary" type="button" onClick={onAddEvidence}>加入证据</button>
          <button className="btn btn-primary" type="button" onClick={onAddPending} title="不会立即影响机审，需在规则库中发布后生效。">加入识别元素（草稿）</button>
        </div>
      </div>
    </div>
  )
}
