import React, { useEffect, useRef, useState } from 'react'

type MetaPickTextBlockProps = {
  label: string
  fieldKey: string
  value: string
}

export function MetaPickTextBlock({ label, fieldKey, value }: MetaPickTextBlockProps) {
  const [expanded, setExpanded] = useState(false)
  const [canExpand, setCanExpand] = useState(false)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const displayValue = value || '—'
  const hasValue = Boolean(value)

  useEffect(() => {
    const el = contentRef.current
    if (!el || expanded) return
    const isOverflowing = el.scrollHeight > el.clientHeight + 1
    setCanExpand(isOverflowing)
  }, [expanded, value])

  return (
    <div className="metadata-text-block">
      <div className="meta-row">
        <span className="meta-label">{label}</span>
      </div>
      <div className="meta-clamp">
        <div
          ref={contentRef}
          className={`meta-value meta-clamp-content ${expanded ? 'is-expanded' : 'is-clamped'}`}
          style={{ whiteSpace: 'pre-wrap' }}
          data-meta-field={fieldKey}
          data-meta-label={label}
        >
          {displayValue}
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
      </div>
    </div>
  )
}
