import React, { useEffect, useMemo, useState } from 'react'
import { apiGet } from '../../api/client'

type Item = {
  isbn: string
  book: {
    title: string
    author?: string | null
    publisher?: string | null
    publishDate?: string | null
    binding?: string | null
    coverUrl?: string | null
  } | null
  latestDecision: {
    id: number
    decision: string
    passType: string
    reviewer: string
    createdAt: string
    remark?: string | null
  }
}

export function PermanentPassPage() {
  const [isbn, setIsbn] = useState('')
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [publisher, setPublisher] = useState('')

  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [total, setTotal] = useState(0)
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')

  const qs = useMemo(() => {
    const p = new URLSearchParams()
    if (isbn) p.set('isbn', isbn)
    if (title) p.set('title', title)
    if (author) p.set('author', author)
    if (publisher) p.set('publisher', publisher)
    p.set('page', String(page))
    p.set('pageSize', String(pageSize))
    return p.toString()
  }, [isbn, title, author, publisher, page, pageSize])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setErr('')
      try {
        const resp = await apiGet<{ page: number; pageSize: number; total: number; items: Item[] }>(
          `/api/books/permanent-pass?${qs}`
        )
        if (cancelled) return
        setTotal(resp.total)
        setItems(resp.items || [])
      } catch (e: any) {
        if (cancelled) return
        setErr(e?.message || '加载失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [qs])

  const pages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">永久通过书目</div>
          <div className="small">这些书的最新“结果应用”为：通过 + 永久通过，原则上无需再次审读（系统会自动放行）。</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <div style={{ width: 180 }}>
            <div className="small">ISBN</div>
            <input value={isbn} onChange={(e) => { setPage(1); setIsbn(e.target.value) }} />
          </div>
          <div style={{ width: 220 }}>
            <div className="small">书名</div>
            <input value={title} onChange={(e) => { setPage(1); setTitle(e.target.value) }} />
          </div>
          <div style={{ width: 180 }}>
            <div className="small">作者</div>
            <input value={author} onChange={(e) => { setPage(1); setAuthor(e.target.value) }} />
          </div>
          <div style={{ width: 200 }}>
            <div className="small">出版社</div>
            <input value={publisher} onChange={(e) => { setPage(1); setPublisher(e.target.value) }} />
          </div>
          <div style={{ flex: 1 }} />
          <button onClick={() => { setIsbn(''); setTitle(''); setAuthor(''); setPublisher(''); setPage(1) }}>清空</button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="small">共 {total} 本</div>
          <div className="small">第 {page} / {pages} 页</div>
        </div>

        <div style={{ marginTop: 10, overflow: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 140 }}>ISBN</th>
                <th>书名</th>
                <th style={{ width: 140 }}>作者</th>
                <th style={{ width: 160 }}>出版社</th>
                <th style={{ width: 120 }}>结果应用</th>
                <th style={{ width: 120 }}>通过方式</th>
                <th style={{ width: 140 }}>审读人</th>
                <th style={{ width: 160 }}>时间</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="small">加载中…</td>
                </tr>
              )}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={8} className="small">暂无数据</td>
                </tr>
              )}
              {!loading && items.map((it) => (
                <tr key={it.isbn}>
                  <td style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' }}>{it.isbn}</td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{it.book?.title || '-'}</div>
                    <div className="small">{it.book?.publisher || '-'}</div>
                  </td>
                  <td>{it.book?.author || '-'}</td>
                  <td>{it.book?.publisher || '-'}</td>
                  <td><span className="badge">{it.latestDecision.decision}</span></td>
                  <td><span className="badge">{it.latestDecision.passType}</span></td>
                  <td>{it.latestDecision.reviewer}</td>
                  <td className="small">{String(it.latestDecision.createdAt).slice(0, 19).replace('T', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>上一页</button>
          <button disabled={page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))}>下一页</button>
        </div>
      </div>
    </div>
  )
}
