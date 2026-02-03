import React, { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiDownload, apiUpload } from '../../api/client'
import { getStoredUser } from '../../utils/auth'

type TaskSource = '' | 'RBS' | 'ERP' | 'PHYSICAL'
type TaskType = '' | 'ORDER' | 'PHYSICAL'

function resolveTaskType(selectedSource: TaskSource) {
  if (selectedSource === 'PHYSICAL') return 'PHYSICAL'
  if (selectedSource === 'RBS' || selectedSource === 'ERP') return 'ORDER'
  return ''
}

export function NewTaskPage() {
  const me = getStoredUser()
  const navigate = useNavigate()
  const canImport = me?.role === 'ADMIN' || me?.role === 'TENANT_ADMIN'
  const fileRef = useRef<HTMLInputElement | null>(null)

  const [source, setSource] = useState<TaskSource>('')
  const [taskType, setTaskType] = useState<TaskType>('')
  const [loading, setLoading] = useState(false)

  const [isbn, setIsbn] = useState('')
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [publisher, setPublisher] = useState('')
  const [machineResult, setMachineResult] = useState('')
  const [publishDate, setPublishDate] = useState('')
  const [binding, setBinding] = useState('')
  const [coverUrl, setCoverUrl] = useState('')
  const [editor, setEditor] = useState('')
  const [translator, setTranslator] = useState('')
  const [language, setLanguage] = useState('')
  const [publishCountry, setPublishCountry] = useState('')
  const [category, setCategory] = useState('')
  const [subject, setSubject] = useState('')
  const [audience, setAudience] = useState('')

  const resolvedTaskType = useMemo(() => taskType || resolveTaskType(source), [source, taskType])

  const toast = (message: string, variant: 'success' | 'error' | 'info' = 'info') => {
    window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant } }))
  }

  async function downloadTemplate() {
    if (!source) {
      toast('请先选择任务来源', 'error')
      return
    }
    const type = resolveTaskType(source)
    const name = source === 'PHYSICAL' ? '实物-导入模板.xlsx' : `订单-${source}-导入模板.xlsx`
    await apiDownload(`/api/import/template?taskType=${type}&source=${source}`, name)
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!source) {
      toast('请先选择任务来源', 'error')
      return
    }
    setLoading(true)
    try {
      const type = resolveTaskType(source)
      const form = new FormData()
      form.append('file', f)
      const resp = await apiUpload<any>(`/api/import/tasks?taskType=${type}&source=${source}`, form)
      toast(`导入完成：新增 ${resp.created}，跳过 ${resp.skipped}，错误 ${resp.errorCount}`, 'success')
      navigate('/app/order/pending')
    } finally {
      setLoading(false)
    }
  }

  async function createSingleTask() {
    if (!source || !resolvedTaskType) {
      toast('请先选择任务来源与类型', 'error')
      return
    }
    if (!isbn.trim() || !title.trim()) {
      toast('请填写 ISBN 与书名', 'error')
      return
    }
    if (!/^[0-9Xx-]{10,20}$/.test(isbn.trim())) {
      toast('ISBN 格式不正确，请检查后再提交', 'error')
      return
    }
    setLoading(true)
    try {
      const headers = [
        'ISBN(必填)',
        '书名',
        '作者',
        '编者',
        '译者',
        '出版社',
        '机审结果',
        '出版时间',
        '装帧',
        '封面图',
        '语种',
        '出版国别/地区',
        '分类',
        '主题词',
        '目标读者/年龄段',
      ]
      const values = [
        isbn.trim(),
        title.trim(),
        author.trim(),
        editor.trim(),
        translator.trim(),
        publisher.trim(),
        machineResult.trim(),
        publishDate.trim(),
        binding.trim(),
        coverUrl.trim(),
        language.trim(),
        publishCountry.trim(),
        category.trim(),
        subject.trim(),
        audience.trim(),
      ]
      const content = [headers.join(','), values.join(',')].join('\n')
      const file = new File([content], 'manual-task.csv', { type: 'text/csv;charset=utf-8' })
      const form = new FormData()
      form.append('file', file)
      const resp = await apiUpload<any>(`/api/import/tasks?taskType=${resolvedTaskType}&source=${source}`, form)
      toast(`新增完成：新增 ${resp.created}，跳过 ${resp.skipped}，错误 ${resp.errorCount}`, 'success')
      navigate('/app/order/pending')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title">新增审读任务</div>
          <div className="small muted">通过导入或手动新增任务进入待审读列表</div>
        </div>
        <div className="page-actions">
          {canImport ? (
            <>
              <button className="btn btn-secondary" onClick={downloadTemplate} disabled={loading}>下载导入模板</button>
              <button className={`btn btn-primary ${loading ? 'is-loading' : ''}`} onClick={() => fileRef.current?.click()} disabled={loading}>
                导入审读任务（支持csv/excel格式）
              </button>
              <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={onPickFile} />
            </>
          ) : (
            <span className="small muted">仅管理员可导入任务。</span>
          )}
          <button className="btn btn-ghost" onClick={() => navigate('/app/order/pending')}>返回列表</button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="sectionTitle">手动新增任务</div>
          <div className="small muted">任务来源/类型与图书基本信息一起填写，新增后进入待审读列表</div>
        </div>
        <div className="card-body">
          <div className="table-filter-bar">
            <select
              className="select"
              value={taskType}
              onChange={(e) => {
                const next = e.target.value as TaskType
                setTaskType(next)
                if (next === 'PHYSICAL') {
                  setSource('PHYSICAL')
                } else if (source === 'PHYSICAL') {
                  setSource('')
                }
              }}
            >
              <option value="">请选择任务类型</option>
              <option value="ORDER">订单</option>
              <option value="PHYSICAL">实物</option>
            </select>
            <select
              className="select"
              value={source}
              onChange={(e) => setSource(e.target.value as TaskSource)}
              disabled={taskType === 'PHYSICAL'}
            >
              <option value="">请选择任务来源</option>
              <option value="RBS">RBS</option>
              <option value="ERP">ERP</option>
              <option value="PHYSICAL">实物</option>
            </select>
            <input className="input" placeholder="ISBN(必填)" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
            <input className="input" placeholder="书名(必填)" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input className="input" placeholder="作者" value={author} onChange={(e) => setAuthor(e.target.value)} />
            <input className="input" placeholder="编者" value={editor} onChange={(e) => setEditor(e.target.value)} />
            <input className="input" placeholder="译者" value={translator} onChange={(e) => setTranslator(e.target.value)} />
            <input className="input" placeholder="出版社" value={publisher} onChange={(e) => setPublisher(e.target.value)} />
            <input className="input" placeholder="出版时间" value={publishDate} onChange={(e) => setPublishDate(e.target.value)} />
            <input className="input" placeholder="语种" value={language} onChange={(e) => setLanguage(e.target.value)} />
            <input className="input" placeholder="出版国别/地区" value={publishCountry} onChange={(e) => setPublishCountry(e.target.value)} />
            <input className="input" placeholder="分类" value={category} onChange={(e) => setCategory(e.target.value)} />
            <input className="input" placeholder="主题词" value={subject} onChange={(e) => setSubject(e.target.value)} />
            <input className="input" placeholder="目标读者/年龄段" value={audience} onChange={(e) => setAudience(e.target.value)} />
            <input className="input" placeholder="机审结果" value={machineResult} onChange={(e) => setMachineResult(e.target.value)} />
            <input className="input" placeholder="装帧" value={binding} onChange={(e) => setBinding(e.target.value)} />
            <input className="input" placeholder="封面图URL" value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} />
            <button className={`btn btn-primary ${loading ? 'is-loading' : ''}`} onClick={createSingleTask} disabled={loading}>
              新增任务
            </button>
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            提交后任务将进入“待审读”列表，可在评估页继续审读。
          </div>
        </div>
      </div>
    </div>
  )
}
