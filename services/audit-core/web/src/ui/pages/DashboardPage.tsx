import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../../api/client'
import { getStoredUser } from '../../utils/auth'

/**
 * 注意：后端 /api/dashboard 返回结构：
 * {
 *   global: { orderPending, orderDoneMonth, physicalPending, physicalDoneMonth, passMonth, passTotal, blockMonth, blockTotal },
 *   mine:   { orderMonth, orderTotal, physicalMonth, physicalTotal }
 * }
 */
type DashboardResp = {
  global?: {
    orderPending?: number
    orderDoneMonth?: number
    physicalPending?: number
    physicalDoneMonth?: number
    passMonth?: number
    passTotal?: number
    blockMonth?: number
    blockTotal?: number
  }
  mine?: {
    orderMonth?: number
    orderTotal?: number
    physicalMonth?: number
    physicalTotal?: number
  }
}

function Stat(props: { label: string; value: number; to?: string }) {
  const body = (
    <div className="stat">
      <div className="statLabel">{props.label}</div>
      <div className="statValue">{Number.isFinite(props.value) ? props.value : 0}</div>
    </div>
  )
  return props.to ? (
    <Link className="statLink" to={props.to} style={{ textDecoration: 'none' }}>
      {body}
    </Link>
  ) : (
    body
  )
}

export function DashboardPage() {
  const me = getStoredUser()
  const [data, setData] = useState<DashboardResp | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string>('')

  const monthStartText = useMemo(() => {
    const d = new Date()
    d.setDate(1)
    d.setHours(0, 0, 0, 0)
    // 简单展示：YYYY-MM-01
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    return `${yyyy}-${mm}-01`
  }, [])

  useEffect(() => {
    ;(async () => {
      try {
        setLoading(true)
        const resp = await apiGet<DashboardResp>('/api/dashboard')
        setData(resp || {})
        setErr('')
      } catch (e: any) {
        // 如果 api/client.ts 里有 401 自动跳登录，这里只需要兜底提示
        setErr(e?.message || '加载失败')
        setData(null)
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const g = data?.global || {}
  const m = data?.mine || {}

  // 统一兜底，防止 undefined 导致白屏
  const n = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

  if (loading) {
    return <div style={{ padding: 16 }}>加载中...</div>
  }

  if (err) {
    return (
      <div style={{ padding: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>仪表盘加载失败</div>
        <div style={{ opacity: 0.85 }}>{err}</div>
        <div style={{ marginTop: 12, opacity: 0.8 }}>
          提示：若刚登录仍失败，请刷新一次页面；或重新登录后再进入仪表盘。
        </div>
      </div>
    )
  }

  return (
    <div style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <div style={{ fontSize: 18, fontWeight: 900 }}>数据仪表盘</div>
        <div style={{ opacity: 0.7, fontSize: 12 }}>本月起始：{monthStartText}</div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>全局数据</div>
        <div className="statGrid">
          <Stat label="订单审读：待处理" value={n(g.orderPending)} to="/app/order?tab=PENDING" />
          <Stat label="订单审读：本月已完成" value={n(g.orderDoneMonth)} to="/app/order?tab=DONE&scope=month" />

          <Stat label="实物审读：待处理" value={n(g.physicalPending)} to="/app/order?tab=PENDING&source=PHYSICAL" />
          <Stat label="实物审读：本月已完成" value={n(g.physicalDoneMonth)} to="/app/order?tab=DONE&scope=month&source=PHYSICAL" />

          <Stat label="审读通过：本月通过" value={n(g.passMonth)} to="/app/order?tab=DONE&scope=month&result=PASS" />
          <Stat label="审读通过：累积通过" value={n(g.passTotal)} to="/app/order?tab=DONE&result=PASS" />

          <Stat label="审读拦截：本月拦截" value={n(g.blockMonth)} to="/app/order?tab=DONE&scope=month&result=BLOCK" />
          <Stat label="审读拦截：累积拦截" value={n(g.blockTotal)} to="/app/order?tab=DONE&result=BLOCK" />
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>用户数据（{me?.username || '-'}）</div>
        <div className="statGrid">
          <Stat label="订单审读：本月已审读" value={n(m.orderMonth)} to="/app/order?tab=DONE&scope=month&mine=1" />
          <Stat label="订单审读：累积已审读" value={n(m.orderTotal)} to="/app/order?tab=DONE&mine=1" />
          <Stat label="实物审读：本月已审读" value={n(m.physicalMonth)} to="/app/order?tab=DONE&scope=month&mine=1&source=PHYSICAL" />
          <Stat label="实物审读：累积已审读" value={n(m.physicalTotal)} to="/app/order?tab=DONE&mine=1&source=PHYSICAL" />
        </div>
      </div>
    </div>
  )
}
