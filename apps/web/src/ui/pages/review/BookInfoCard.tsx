import React from 'react'
import type { TaskItem } from '../../../types/dto'

type BookInfoCardProps = {
  task: TaskItem | null
  coverNode: React.ReactNode
}

export function BookInfoCard({ task, coverNode }: BookInfoCardProps) {
  return (
    <div className="card" style={{ position: 'relative' }}>
      <span className="badge" style={{ position: 'absolute', top: 12, right: 12 }}>来源：{task?.source || '-'}</span>
      <div className="sectionTitle">图书基本信息</div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>{coverNode}</div>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="grid2">
            <div>
              <div className="small">书名</div>
              <div style={{ fontWeight: 700 }}>{task?.book?.title || '-'}</div>
            </div>
            <div>
              <div className="small">ISBN</div>
              <div style={{ fontWeight: 700 }}>{task?.isbn || '-'}</div>
            </div>
            <div>
              <div className="small">作者</div>
              <div>{task?.book?.author || '-'}</div>
            </div>
            <div>
              <div className="small">出版社</div>
              <div>{task?.book?.publisher || '-'}</div>
            </div>
            <div>
              <div className="small">出版时间</div>
              <div>{task?.book?.publishDate || '-'}</div>
            </div>
            <div>
              <div className="small">装帧</div>
              <div>{task?.book?.binding || '-'}</div>
            </div>
          </div>

          <div className="row" style={{ marginTop: 10 }}>
            <span className="badge">机审：{task?.machineResult || '-'}</span>
            <span className="badge">状态：{task?.status || '-'}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
