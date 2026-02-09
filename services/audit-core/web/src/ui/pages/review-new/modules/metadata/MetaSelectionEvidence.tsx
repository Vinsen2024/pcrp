import React, { useEffect, useMemo, useRef, useState } from 'react'

type SelectionContext = {
  field: string
  selectionText: string
  context: {
    before: string
    selected: string
    after: string
  }
}

type MetaSelectionEvidenceProps = {
  label: string
  value: string
  isActive: boolean
  onActivate: () => void
  onCancel: () => void
  onGenerateEvidence: (selection: SelectionContext) => void
  onAddComposite: (selection: SelectionContext) => void
  onSelectionError: (message: string) => void
}

function buildSelectionContext(
  container: HTMLElement,
  fullText: string,
): { selectionText: string; context: SelectionContext['context'] } | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  if (!container.contains(range.commonAncestorContainer)) return null
  const raw = range.toString()
  const trimmed = raw.trim()
  if (!trimmed) return null
  const preRange = range.cloneRange()
  preRange.selectNodeContents(container)
  preRange.setEnd(range.startContainer, range.startOffset)
  const rawPrefixLength = raw.indexOf(trimmed)
  const startIndex = preRange.toString().length + Math.max(0, rawPrefixLength)
  const endIndex = startIndex + trimmed.length
  const before = fullText.slice(Math.max(0, startIndex - 50), startIndex)
  const after = fullText.slice(endIndex, endIndex + 50)
  return {
    selectionText: trimmed,
    context: {
      before,
      selected: trimmed,
      after,
    },
  }
}

export function MetaSelectionEvidence({
  label,
  value,
  isActive,
  onActivate,
  onCancel,
  onGenerateEvidence,
  onAddComposite,
  onSelectionError,
}: MetaSelectionEvidenceProps) {
  const [expanded, setExpanded] = useState(false)
  const [canExpand, setCanExpand] = useState(false)
  const [selection, setSelection] = useState<SelectionContext | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const hasValue = Boolean(value)

  useEffect(() => {
    if (!isActive) {
      setSelection(null)
    }
  }, [isActive])

  useEffect(() => {
    const el = contentRef.current
    if (!el || expanded) return
    const isOverflowing = el.scrollHeight > el.clientHeight + 1
    setCanExpand(isOverflowing)
  }, [expanded, value])

  const handleSelection = () => {
    if (!isActive) return
    const container = contentRef.current
    if (!container) return
    const selectionContext = buildSelectionContext(container, value)
    if (!selectionContext) {
      setSelection(null)
      return
    }
    if (selectionContext.selectionText.length > 20) {
      onSelectionError('选词请控制在20字以内')
      window.getSelection()?.removeAllRanges()
      setSelection(null)
      return
    }
    setSelection({
      field: label,
      selectionText: selectionContext.selectionText,
      context: selectionContext.context,
    })
  }

  const selectionSummary = useMemo(() => selection?.selectionText || '', [selection])

  return (
    <div className="metadata-text-block meta-selection-block">
      <div className="meta-row">
        <span className="meta-label">{label}</span>
        <button
          className={`meta-select-btn ${isActive ? 'active' : ''}`}
          type="button"
          onClick={isActive ? onCancel : onActivate}
          disabled={!hasValue}
        >
          {isActive ? '退出选词' : '选词'}
        </button>
      </div>
      <div className="meta-clamp">
        <div
          ref={contentRef}
          className={`meta-value meta-clamp-content ${expanded ? 'is-expanded' : 'is-clamped'}`}
          style={{ whiteSpace: 'pre-wrap' }}
          onMouseUp={handleSelection}
          onKeyUp={handleSelection}
        >
          {value || '—'}
        </div>
        {hasValue && canExpand && (
          <button
            className="meta-clamp-toggle"
            type="button"
            aria-label={expanded ? `收起${label}` : `展开${label}`}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? '▴ 收起' : '▾ 展开'}
          </button>
        )}
        {isActive && selection && (
          <div className="meta-selection-toolbar">
            <div className="small muted">已选：{selectionSummary}</div>
            <div className="meta-selection-actions">
              <button type="button" className="btn btn-secondary" onClick={() => onGenerateEvidence(selection)}>
                生成敏感证据
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => onAddComposite(selection)}>
                加入组合词
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  window.getSelection()?.removeAllRanges()
                  setSelection(null)
                  onCancel()
                }}
              >
                取消
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
