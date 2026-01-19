import React from 'react'

type Props = {
  children: React.ReactNode
}

type State = {
  error: Error | null
}

export class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('[AppErrorBoundary]', error)
  }

  render() {
    const { error } = this.state
    if (error) {
      return (
        <div style={{ padding: 24 }}>
          <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>页面加载失败</div>
            <div className="small">请刷新页面或联系管理员处理。</div>
            <div className="small" style={{ marginTop: 8 }}>{error.message}</div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
