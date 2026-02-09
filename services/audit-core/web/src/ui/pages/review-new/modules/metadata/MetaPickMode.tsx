import React, { useEffect, useMemo, useRef } from 'react'

type SelectionContext = {
  selectionText: string
  context: {
    before: string
    selected: string
    after: string
  }
}

export type MetaPickSelection = {
  fieldKey: string
  fieldLabel: string
  selectionText: string
  context: SelectionContext['context']
}

type MetaPickModeProps = {
  enabled: boolean
  flow: 'NONE' | 'EVIDENCE' | 'PENDING_COOCCURRENCE_COMPANION'
  metadataRef: React.RefObject<HTMLElement>
  onToggle: () => void
  onSelection: (selection: MetaPickSelection) => void
  onCompanionSelection: (text: string) => void
  onSelectionError: (message: string) => void
  disabled?: boolean
}

const clampSelectionLength = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return { ok: false, error: '选词不能为空' }
  if (trimmed.length > 20) return { ok: false, error: '选词请控制在20字以内' }
  return { ok: true, value: trimmed }
}

const buildSelectionContext = (
  container: HTMLElement,
  range: Range,
): { selectionText: string; context: SelectionContext['context'] } | null => {
  const raw = range.toString()
  const trimmed = raw.trim()
  if (!trimmed) return null
  const preRange = range.cloneRange()
  preRange.selectNodeContents(container)
  preRange.setEnd(range.startContainer, range.startOffset)
  const rawPrefixLength = raw.indexOf(trimmed)
  const startIndex = preRange.toString().length + Math.max(0, rawPrefixLength)
  const endIndex = startIndex + trimmed.length
  const fullText = container.textContent || ''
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

const resolveFieldElement = (node: Node | null) => {
  if (!node) return null
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentElement
    return parent ? parent.closest('[data-meta-field]') : null
  }
  if (node instanceof Element) {
    return node.closest('[data-meta-field]')
  }
  const parent = (node as { parentElement?: Element | null }).parentElement
  return parent ? parent.closest('[data-meta-field]') : null
}

export function MetaPickMode({
  enabled,
  flow,
  metadataRef,
  onToggle,
  onSelection,
  onCompanionSelection,
  onSelectionError,
  disabled = false,
}: MetaPickModeProps) {
  const buttonLabel = enabled ? '退出选词' : '开启选词'
  const lastSelectionRef = useRef<{ fingerprint: string; ts: number }>({ fingerprint: '', ts: 0 })

  const handleSelection = useMemo(
    () => () => {
      if (!enabled) return
      if (flow === 'NONE') return
      const selection = window.getSelection()
      if (!selection || selection.rangeCount === 0) return
      const range = selection.getRangeAt(0)
      if (range.collapsed) return
      const container = metadataRef.current
      const anchorNode = selection.anchorNode
      const focusNode = selection.focusNode
      if (!container || !anchorNode || !focusNode) return
      if (!container.contains(anchorNode) || !container.contains(focusNode)) return
      const fieldElement = resolveFieldElement(range.commonAncestorContainer)
      if (!fieldElement) {
        onSelectionError('无法识别来源字段')
        selection.removeAllRanges()
        return
      }
      if (!container.contains(fieldElement)) return
      const selectionContext = buildSelectionContext(fieldElement as HTMLElement, range)
      if (!selectionContext) return
      const lengthCheck = clampSelectionLength(selectionContext.selectionText)
      if (!lengthCheck.ok) {
        onSelectionError(lengthCheck.error)
        selection.removeAllRanges()
        return
      }
      if (flow === 'PENDING_COOCCURRENCE_COMPANION') {
        const fingerprint = `companion|${lengthCheck.value}|${range.startOffset}|${range.endOffset}`
        if (lastSelectionRef.current.fingerprint === fingerprint && Date.now() - lastSelectionRef.current.ts < 300) return
        lastSelectionRef.current = { fingerprint, ts: Date.now() }
        onCompanionSelection(lengthCheck.value)
        selection.removeAllRanges()
        return
      }
      const fieldKey = fieldElement.getAttribute('data-meta-field')
      const fieldLabel = fieldElement.getAttribute('data-meta-label')
      if (!fieldKey || !fieldLabel) {
        onSelectionError('无法识别来源字段')
        selection.removeAllRanges()
        return
      }
      const fingerprint = `${fieldKey}|${lengthCheck.value}|${range.startOffset}|${range.endOffset}`
      if (lastSelectionRef.current.fingerprint === fingerprint && Date.now() - lastSelectionRef.current.ts < 300) return
      lastSelectionRef.current = { fingerprint, ts: Date.now() }
      // 使用 data-meta-field/data-meta-label 绑定来源字段，避免文本区域缺失上下文。
      onSelection({
        fieldKey,
        fieldLabel,
        selectionText: lengthCheck.value,
        context: selectionContext.context,
      })
    },
    [enabled, flow, metadataRef, onCompanionSelection, onSelection, onSelectionError],
  )

  useEffect(() => {
    if (!enabled) return
    document.addEventListener('mouseup', handleSelection)
    document.addEventListener('keyup', handleSelection)
    return () => {
      document.removeEventListener('mouseup', handleSelection)
      document.removeEventListener('keyup', handleSelection)
    }
  }, [enabled, handleSelection])

  return (
    <button className="btn btn-secondary" type="button" onClick={onToggle} disabled={disabled}>
      {buttonLabel}
    </button>
  )
}
