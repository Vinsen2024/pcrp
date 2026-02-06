import React from 'react'

export type HighlightRange = {
  start: number
  end: number
  term?: string
}

type HighlightedTextProps = {
  text: string
  highlights: HighlightRange[]
  className?: string
}

function normalizeHighlights(highlights: HighlightRange[], length: number) {
  return highlights
    .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end))
    .map((item) => ({
      start: Math.max(0, Math.min(item.start, length)),
      end: Math.max(0, Math.min(item.end, length)),
      term: item.term,
    }))
    .filter((item) => item.end > item.start)
    .sort((a, b) => a.start - b.start)
}

export function HighlightedText({ text, highlights, className }: HighlightedTextProps) {
  const normalized = normalizeHighlights(highlights, text.length)
  if (!normalized.length) return <span className={className}>{text}</span>

  const parts: Array<{ text: string; highlight: boolean; key: string }> = []
  let cursor = 0
  normalized.forEach((hit, index) => {
    if (hit.start > cursor) {
      parts.push({ text: text.slice(cursor, hit.start), highlight: false, key: `text-${index}-${cursor}` })
    }
    parts.push({ text: text.slice(hit.start, hit.end), highlight: true, key: `mark-${index}-${hit.start}` })
    cursor = Math.max(cursor, hit.end)
  })
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), highlight: false, key: `tail-${cursor}` })
  }

  return (
    <span className={className}>
      {parts.map((part) => (
        part.highlight ? <mark key={part.key} className="hit-mark">{part.text}</mark> : <span key={part.key}>{part.text}</span>
      ))}
    </span>
  )
}
