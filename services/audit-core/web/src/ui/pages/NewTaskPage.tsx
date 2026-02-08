import React, { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiDownload, apiPost, apiUpload } from '../../api/client'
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
  const [publisher, setPublisher] = useState('')
  const [publishDate, setPublishDate] = useState('')
  const [publishDateInput, setPublishDateInput] = useState('')
  const [publishYear, setPublishYear] = useState('')
  const [binding, setBinding] = useState('')
  const [coverUrlInput, setCoverUrlInput] = useState('')
  const [coverUrls, setCoverUrls] = useState<string[]>([])
  const [coverPreviewIndex, setCoverPreviewIndex] = useState<number | null>(null)
  const [language, setLanguage] = useState('')
  const [publishCountry, setPublishCountry] = useState('')
  const [dimension, setCategory] = useState('')
  const [subject, setSubject] = useState('')
  const [audience, setAudience] = useState('')
  const [summary, setSummary] = useState('')
  const [authorIntro, setAuthorIntro] = useState('')
  const [catalog, setCatalog] = useState('')
  const [otherIntro, setOtherIntro] = useState('')
  const [contributors, setContributors] = useState<Array<{ role: 'AUTHOR' | 'EDITOR' | 'TRANSLATOR', name: string }>>([])
  const [contributorRole, setContributorRole] = useState<'AUTHOR' | 'EDITOR' | 'TRANSLATOR'>('AUTHOR')
  const [contributorName, setContributorName] = useState('')

  const resolvedTaskType = useMemo(() => taskType || resolveTaskType(source), [source, taskType])

  const toast = (message: string, variant: 'success' | 'error' | 'info' = 'info') => {
    window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant } }))
  }

  const closeCoverPreview = () => {
    setCoverPreviewIndex(null)
  }

  const activePreviewUrl = coverPreviewIndex != null ? coverUrls[coverPreviewIndex] : ''

  function removeCoverAt(index: number) {
    setCoverUrls((prev) => prev.filter((_, idx) => idx !== index))
    setCoverPreviewIndex((prev) => {
      if (prev == null) return prev
      if (index === prev) return null
      if (index < prev) return prev - 1
      return prev
    })
  }

  const languageOptions = ['中文', '英文', '日文', '韩文', '法文', '德文', '俄文', '西班牙文', '其他']
  const countryOptions = ['中国', '中国香港', '中国台湾', '美国', '英国', '日本', '韩国', '德国', '法国', '俄罗斯', '西班牙', '其他']
  const yearOptions = Array.from({ length: 51 }, (_, index) => String(new Date().getFullYear() - index))

  function addContributor() {
    const name = contributorName.trim()
    if (!name) {
      toast('请先填写人员姓名', 'error')
      return
    }
    setContributors((prev) => [...prev, { role: contributorRole, name }])
    setContributorName('')
  }

  function removeContributor(index: number) {
    setContributors((prev) => prev.filter((_, idx) => idx !== index))
  }

  function normalizeIsbn(value: string) {
    return value.replace(/-/g, '')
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
    if (resolvedTaskType === 'ORDER' && (source !== 'RBS' && source !== 'ERP')) {
      toast('订单任务请先选择来源（RBS/ERP）', 'error')
      return
    }
    if (resolvedTaskType === 'PHYSICAL' && source !== 'PHYSICAL') {
      toast('实物任务请先选择来源为实物', 'error')
      return
    }
    if (!isbn.trim() || !title.trim()) {
      toast('请填写 ISBN 与书名', 'error')
      return
    }
    if (!/^[0-9Xx]{10,20}$/.test(normalizeIsbn(isbn.trim()))) {
      toast('ISBN 格式不正确，请检查后再提交', 'error')
      return
    }
    setLoading(true)
    try {
      const normalizedIsbn = normalizeIsbn(isbn.trim())
      const authorNames = contributors.filter((item) => item.role === 'AUTHOR').map((item) => item.name).join('、')
      const editorNames = contributors.filter((item) => item.role === 'EDITOR').map((item) => item.name).join('、')
      const translatorNames = contributors.filter((item) => item.role === 'TRANSLATOR').map((item) => item.name).join('、')
      await apiPost('/api/review-tasks/manual', {
        taskType: resolvedTaskType,
        source,
        isbn: normalizedIsbn,
        title: title.trim(),
        author: authorNames,
        editor: editorNames,
        translator: translatorNames,
        publisher: publisher.trim(),
        publishDate: publishDate.trim(),
        binding: binding.trim(),
        coverUrls,
        language: language.trim(),
        publishCountry: publishCountry.trim(),
        dimension: dimension.trim(),
        subject: subject.trim(),
        audience: audience.trim(),
        summary: summary.trim(),
        authorIntro: authorIntro.trim(),
        catalog: catalog.trim(),
        otherInfo: otherIntro.trim(),
      })
      toast('新增完成：任务已进入待审读列表', 'success')
      navigate('/app/order/pending')
    } catch (error) {
      const message = error instanceof Error ? error.message : '新增任务失败'
      toast(message, 'error')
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
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="sectionTitle">手动新增任务</div>
          <div className="small muted">任务来源/类型与图书基本信息一起填写，新增后进入待审读列表</div>
        </div>
        <div className="card-body">
          <div className="book-metadata-detail">
            <div className="book-metadata-detail-media">
              {coverUrls[0] ? (
                <button
                  type="button"
                  className="book-metadata-preview"
                  onClick={() => setCoverPreviewIndex(0)}
                >
                  <img src={coverUrls[0]} alt="封面预览" />
                </button>
              ) : (
                <div className="book-metadata-detail-placeholder">暂无封面</div>
              )}
              <div className="book-metadata-upload-row">
                <label className="btn btn-ghost">
                  上传图片
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={async (event) => {
                      const files = Array.from(event.target.files || [])
                      event.target.value = ''
                      if (!files.length) return
                      const readers = files.map((file) => new Promise<string>((resolve, reject) => {
                        const reader = new FileReader()
                        reader.onload = () => resolve(String(reader.result || ''))
                        reader.onerror = () => reject(new Error('图片读取失败'))
                        reader.readAsDataURL(file)
                      }))
                      try {
                        const results = await Promise.all(readers)
                        setCoverUrls((prev) => [...prev, ...results.filter(Boolean)])
                      } catch (error) {
                        const message = error instanceof Error ? error.message : '图片读取失败'
                        toast(message, 'error')
                      }
                    }}
                  />
                </label>
                <div className="book-metadata-url-input">
                  <input
                    className="input"
                    placeholder="输入图片地址并添加"
                    value={coverUrlInput}
                    onChange={(e) => setCoverUrlInput(e.target.value)}
                  />
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() => {
                      const next = coverUrlInput.trim()
                      if (!next) {
                        toast('请先输入图片地址', 'error')
                        return
                      }
                      setCoverUrls((prev) => [...prev, next])
                      setCoverUrlInput('')
                    }}
                  >
                    添加
                  </button>
                </div>
              </div>
              {coverUrls.length > 0 && (
                <div className="book-metadata-image-list">
                  {coverUrls.map((url, index) => (
                    <div key={`${url}-${index}`} className="book-metadata-thumb-item">
                      <button
                        type="button"
                        className={`book-metadata-thumb ${index === 0 ? 'active' : ''}`}
                        onClick={() => setCoverUrls((prev) => {
                          const next = [...prev]
                          const [picked] = next.splice(index, 1)
                          return [picked, ...next]
                        })}
                        title="设为主封面"
                      >
                        <img src={url} alt={`封面${index + 1}`} />
                      </button>
                      <div className="book-metadata-thumb-actions">
                        <button
                          type="button"
                          className="thumb-action-button"
                          onClick={() => setCoverPreviewIndex(index)}
                          title="查看大图"
                        >
                          🔍
                        </button>
                        <button
                          type="button"
                          className="thumb-action-button is-danger"
                          onClick={() => removeCoverAt(index)}
                          title="删除图片"
                        >
                          🗑
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="book-metadata-detail-body">
              <div className="book-metadata-detail-grid">
                <label className="book-metadata-detail-field">
                  <div className="small muted">任务类型</div>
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
                </label>
                <label className="book-metadata-detail-field">
                  <div className="small muted">任务来源</div>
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
                </label>
              </div>

              <div className="book-metadata-detail-grid">
                <label className="book-metadata-detail-field">
                  <div className="small muted">ISBN(必填)</div>
                  <input
                    className="input"
                    value={isbn}
                    onChange={(e) => setIsbn(normalizeIsbn(e.target.value))}
                    placeholder="仅数字或X，自动去除-"
                  />
                </label>
              </div>

              <div className="book-metadata-detail-grid">
                <label className="book-metadata-detail-field">
                  <div className="small muted">书名(必填)</div>
                  <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label className="book-metadata-detail-field">
                  <div className="small muted">出版社</div>
                  <input className="input" value={publisher} onChange={(e) => setPublisher(e.target.value)} />
                </label>
                <label className="book-metadata-detail-field">
                  <div className="small muted">出版时间</div>
                  <div className="book-metadata-date-field">
                    <select
                      className="select"
                      value={publishYear}
                      onChange={(e) => {
                        const value = e.target.value
                        setPublishYear(value)
                        if (!publishDateInput) {
                          setPublishDate(value)
                        }
                      }}
                    >
                      <option value="">选择年份</option>
                      {yearOptions.map((year) => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                    <input
                      className="input"
                      type="date"
                      value={publishDateInput}
                      onChange={(e) => {
                        const value = e.target.value
                        setPublishDateInput(value)
                        setPublishDate(value || publishYear)
                      }}
                    />
                  </div>
                </label>
                <label className="book-metadata-detail-field">
                  <div className="small muted">语种</div>
                  <input
                    className="input"
                    list="language-options"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    placeholder="选择或输入语种"
                  />
                  <datalist id="language-options">
                    {languageOptions.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                </label>
                <label className="book-metadata-detail-field">
                  <div className="small muted">出版国别/地区</div>
                  <input
                    className="input"
                    list="country-options"
                    value={publishCountry}
                    onChange={(e) => setPublishCountry(e.target.value)}
                    placeholder="选择或输入地区"
                  />
                  <datalist id="country-options">
                    {countryOptions.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                </label>
                <label className="book-metadata-detail-field">
                  <div className="small muted">分类</div>
                  <input className="input" value={dimension} onChange={(e) => setCategory(e.target.value)} />
                </label>
                <label className="book-metadata-detail-field">
                  <div className="small muted">主题词</div>
                  <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
                </label>
                <label className="book-metadata-detail-field">
                  <div className="small muted">目标读者/年龄段</div>
                  <input className="input" value={audience} onChange={(e) => setAudience(e.target.value)} />
                </label>
                <label className="book-metadata-detail-field">
                  <div className="small muted">装帧</div>
                  <input className="input" value={binding} onChange={(e) => setBinding(e.target.value)} />
                </label>
              </div>

              <div className="book-metadata-contributors">
                <div className="small muted">作者/编者/译者</div>
                <div className="book-metadata-contributors-row">
                  <select className="select" value={contributorRole} onChange={(e) => setContributorRole(e.target.value as typeof contributorRole)}>
                    <option value="AUTHOR">作者</option>
                    <option value="EDITOR">编者</option>
                    <option value="TRANSLATOR">译者</option>
                  </select>
                  <input
                    className="input"
                    value={contributorName}
                    onChange={(e) => setContributorName(e.target.value)}
                    placeholder="填写姓名"
                  />
                  <button className="btn btn-secondary" type="button" onClick={addContributor}>添加</button>
                </div>
                {contributors.length > 0 && (
                  <div className="book-metadata-contributors-list">
                    {contributors.map((item, index) => (
                      <div key={`${item.role}-${item.name}-${index}`} className="book-metadata-contributors-item">
                        <span className="badge badge-muted">{item.role === 'AUTHOR' ? '作者' : item.role === 'EDITOR' ? '编者' : '译者'}</span>
                        <span>{item.name}</span>
                        <button className="btn btn-ghost" type="button" onClick={() => removeContributor(index)}>删除</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="book-metadata-detail-field">
                <div className="small muted">内容简介</div>
                <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
              </label>
              <label className="book-metadata-detail-field">
                <div className="small muted">作者简介</div>
                <textarea rows={3} value={authorIntro} onChange={(e) => setAuthorIntro(e.target.value)} />
              </label>
              <label className="book-metadata-detail-field">
                <div className="small muted">目录/摘要</div>
                <textarea rows={3} value={catalog} onChange={(e) => setCatalog(e.target.value)} />
              </label>
              <label className="book-metadata-detail-field">
                <div className="small muted">其他</div>
                <textarea rows={3} value={otherIntro} onChange={(e) => setOtherIntro(e.target.value)} />
              </label>

              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className={`btn btn-primary ${loading ? 'is-loading' : ''}`} onClick={createSingleTask} disabled={loading}>
                  新增任务
                </button>
              </div>
            </div>
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            提交后任务将进入“待审读”列表，可在评估页继续审读。
          </div>
        </div>
      </div>

      {activePreviewUrl && coverPreviewIndex != null && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="image-viewer-card">
            <div className="image-viewer-header">
              <span>封面预览</span>
              <button type="button" className="btn btn-ghost" onClick={closeCoverPreview}>关闭</button>
            </div>
            <img className="image-viewer-image" src={activePreviewUrl} alt={`封面${coverPreviewIndex + 1}`} />
            {coverUrls.length > 1 && (
              <div className="image-viewer-controls">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={coverPreviewIndex === 0}
                  onClick={() => setCoverPreviewIndex((prev) => (prev == null ? 0 : Math.max(0, prev - 1)))}
                >
                  上一张
                </button>
                <div className="small muted">第 {coverPreviewIndex + 1} / {coverUrls.length} 张</div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={coverPreviewIndex >= coverUrls.length - 1}
                  onClick={() => setCoverPreviewIndex((prev) => (prev == null ? 0 : Math.min(coverUrls.length - 1, prev + 1)))}
                >
                  下一张
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
