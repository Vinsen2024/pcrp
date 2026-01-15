import React, { useMemo, useState } from 'react'

const subjectFactors = [
  { name: '张某某', subjectType: '作者', role: '作者', riskLevel: '高', reasons: ['涉恐历史背景', '极端言论记录'] },
  { name: '李某某', subjectType: '作者', role: '编者', riskLevel: '中', reasons: ['敏感历史叙述', '争议性观点'] },
  { name: '某海外出版机构', subjectType: '出版机构', riskLevel: '高', reasons: ['违规出版记录', '涉政内容集中'] },
  { name: '某高校出版社', subjectType: '出版机构', riskLevel: '低', reasons: ['可控合规'] },
]

const contentFactors = [
  {
    word: '某敏感词A',
    riskLevel: '高',
    category: '政治',
    reasons: ['触发政治敏感规则'],
    addedAt: '2024-07-20 14:32',
    addedBy: '审读管理员',
    status: '启用',
  },
  {
    word: '某敏感词B',
    riskLevel: '中',
    category: '宗教',
    reasons: ['涉及敏感宗教事件'],
    addedAt: '2024-07-19 09:10',
    addedBy: '审读专员',
    status: '启用',
  },
  {
    word: '某敏感词C',
    riskLevel: '低',
    category: '其它',
    reasons: ['不确定性主题'],
    addedAt: '2024-07-18 16:05',
    addedBy: '审读专员',
    status: '停用',
  },
]

const topicFactors = [
  { topic: '宗教主题', description: '宗教叙事、宗教活动、宗教人物相关内容', riskLevel: '高', linkedRules: '需强制人工审读' },
  { topic: 'LGBT主题', description: '涉及性取向或性别认同讨论', riskLevel: '中', linkedRules: '命中敏感词需人工确认' },
  { topic: '暴力主题', description: '战争、暴力叙事或极端行为描写', riskLevel: '中', linkedRules: '需二次复核' },
]

const triggerFields = [
  { field: '书名/副标题', reason: '直接影响主题与敏感词匹配', impact: '触发敏感词重跑' },
  { field: '作者/编者', reason: '关联主体风险画像', impact: '触发主体要素重算' },
  { field: '出版机构', reason: '关联机构风险等级', impact: '触发主体要素重算' },
  { field: '目录/内容简介', reason: '内容变化会影响敏感词命中', impact: '触发敏感词重跑' },
  { field: '主题标签', reason: '主题要素与规则依赖字段', impact: '触发规则重评估' },
]

const riskRules = [
  {
    rule: '敏感词等级为高',
    action: '强制触发人工审读',
    scope: '内容要素与主题要素关联的审读任务',
  },
  {
    rule: '主体要素风险等级为高',
    action: '进入二次复核队列',
    scope: '所有关联该主体的书目',
  },
  {
    rule: '主题要素为宗教/LGBT且命中敏感词',
    action: '自动标记需人工确认',
    scope: '内容审读与结果审核',
  },
  {
    rule: '敏感词等级为低且状态停用',
    action: '不触发人工审读，仅保留记录',
    scope: '可追溯审读日志',
  },
]

const reviewsBinding = [
  '审读任务的书目信息会绑定主体要素（作者/编者、出版机构）与主题要素，形成风险画像。',
  '内容要素（敏感词）命中记录与审读结果关联，作为“触发人工审读/复核”的依据。',
  '要素配置会在任务生成/重跑时自动加载，确保风险规则与审读流程一致。',
]

const riskLevelStyle: Record<string, React.CSSProperties> = {
  高: { background: '#FFEBE6', color: '#BF2600', borderColor: '#FFBDAD' },
  中: { background: '#FFF7E6', color: '#B65D00', borderColor: '#FFE2BD' },
  低: { background: '#E3FCEF', color: '#216E4E', borderColor: '#ABF5D1' },
}

const statusStyle: Record<string, React.CSSProperties> = {
  启用: { background: '#E3FCEF', color: '#216E4E', borderColor: '#ABF5D1' },
  停用: { background: '#DFE1E6', color: '#42526E', borderColor: '#C1C7D0' },
}

const pageSize = 5

type TabKey = 'subject' | 'content' | 'topic' | 'config'

const tabLabels: Record<TabKey, string> = {
  subject: '主体要素',
  content: '内容要素',
  topic: '主题要素',
  config: '要素配置',
}

const includesSearch = (value: string, keyword: string) => value.toLowerCase().includes(keyword.toLowerCase())

function Pager(props: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const maxPage = Math.max(1, Math.ceil(props.total / props.pageSize))

  return (
    <div className="row" style={{ marginTop: 10 }}>
      <button disabled={props.page <= 1} onClick={() => props.onPage(props.page - 1)}>上一页</button>
      <div className="small">{props.page} / {maxPage}</div>
      <button disabled={props.page >= maxPage} onClick={() => props.onPage(props.page + 1)}>下一页</button>
    </div>
  )
}

export function RiskFactorsPage() {
  const [tab, setTab] = useState<TabKey>('subject')
  const [subjectQuery, setSubjectQuery] = useState('')
  const [subjectTypeFilter, setSubjectTypeFilter] = useState('全部')
  const [contentQuery, setContentQuery] = useState('')
  const [topicQuery, setTopicQuery] = useState('')
  const [configQuery, setConfigQuery] = useState('')
  const [subjectPage, setSubjectPage] = useState(1)
  const [contentPage, setContentPage] = useState(1)
  const [topicPage, setTopicPage] = useState(1)
  const [triggerPage, setTriggerPage] = useState(1)
  const [rulePage, setRulePage] = useState(1)

  const filteredSubjects = useMemo(() => {
    return subjectFactors.filter((item) => (
      (subjectTypeFilter === '全部' || item.subjectType === subjectTypeFilter)
      && (
        !subjectQuery
        || includesSearch(item.name, subjectQuery)
        || includesSearch(item.subjectType, subjectQuery)
        || (item.role ? includesSearch(item.role, subjectQuery) : false)
        || item.reasons.some((reason) => includesSearch(reason, subjectQuery))
      )
    ))
  }, [subjectQuery, subjectTypeFilter])

  const filteredContentFactors = useMemo(() => {
    if (!contentQuery) return contentFactors
    return contentFactors.filter((item) => (
      includesSearch(item.word, contentQuery)
      || includesSearch(item.category, contentQuery)
      || includesSearch(item.status, contentQuery)
      || includesSearch(item.addedBy, contentQuery)
      || item.reasons.some((reason) => includesSearch(reason, contentQuery))
    ))
  }, [contentQuery])

  const filteredTopicFactors = useMemo(() => {
    if (!topicQuery) return topicFactors
    return topicFactors.filter((item) => (
      includesSearch(item.topic, topicQuery)
      || includesSearch(item.description, topicQuery)
      || includesSearch(item.linkedRules, topicQuery)
    ))
  }, [topicQuery])

  const filteredTriggerFields = useMemo(() => {
    if (!configQuery) return triggerFields
    return triggerFields.filter((item) => (
      includesSearch(item.field, configQuery)
      || includesSearch(item.reason, configQuery)
      || includesSearch(item.impact, configQuery)
    ))
  }, [configQuery])

  const filteredRiskRules = useMemo(() => {
    if (!configQuery) return riskRules
    return riskRules.filter((item) => (
      includesSearch(item.rule, configQuery)
      || includesSearch(item.action, configQuery)
      || includesSearch(item.scope, configQuery)
    ))
  }, [configQuery])

  const subjectRows = filteredSubjects.slice((subjectPage - 1) * pageSize, subjectPage * pageSize)
  const contentRows = filteredContentFactors.slice((contentPage - 1) * pageSize, contentPage * pageSize)
  const topicRows = filteredTopicFactors.slice((topicPage - 1) * pageSize, topicPage * pageSize)
  const triggerRows = filteredTriggerFields.slice((triggerPage - 1) * pageSize, triggerPage * pageSize)
  const ruleRows = filteredRiskRules.slice((rulePage - 1) * pageSize, rulePage * pageSize)

  const handleAddFactor = (label: string) => {
    alert(`进入${label}新增流程（示意）`)
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">风险要素管理</div>
          <div className="small">集中维护主体、内容、主题要素与规则配置，统一驱动审读风险判定。</div>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">与审读操作的关联逻辑</div>
        <ul className="small" style={{ marginTop: 6, paddingLeft: 18 }}>
          {reviewsBinding.map((item) => (
            <li key={item} style={{ marginBottom: 4 }}>{item}</li>
          ))}
        </ul>
      </div>

      <div className="tabs" style={{ marginTop: 12 }}>
        {(['subject', 'content', 'topic', 'config'] as TabKey[]).map((item) => (
          <button key={item} className={`tab ${tab === item ? 'active' : ''}`} onClick={() => setTab(item)}>
            {tabLabels[item]}
          </button>
        ))}
      </div>

      {tab === 'subject' && (
        <div className="card">
          <div className="sectionTitle">主体要素</div>
          <div className="small" style={{ marginBottom: 8 }}>作者/编者、出版机构的风险画像将随审读任务自动绑定。</div>
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            <button className="primary" onClick={() => handleAddFactor('主体要素')}>新增要素</button>
            <select
              value={subjectTypeFilter}
              onChange={(e) => {
                setSubjectTypeFilter(e.target.value)
                setSubjectPage(1)
              }}
            >
              <option value="全部">主体类型：全部</option>
              <option value="作者">主体类型：作者</option>
              <option value="出版机构">主体类型：出版机构</option>
            </select>
            <input
              placeholder="搜索主体名称、类型、风险原因"
              value={subjectQuery}
              onChange={(e) => {
                setSubjectQuery(e.target.value)
                setSubjectPage(1)
              }}
            />
          </div>
          <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
            <div className="subTitle">新增主体要素</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
              <select>
                <option>主体类型：作者</option>
                <option>主体类型：出版机构</option>
              </select>
              <input placeholder="主体名称" />
              <input placeholder="角色/岗位（作者/编者）" />
              <select>
                <option>风险等级：高</option>
                <option>风险等级：中</option>
                <option>风险等级：低</option>
              </select>
              <input placeholder="风险原因标签（逗号分隔）" />
              <button onClick={() => handleAddFactor('主体要素')}>提交新增</button>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>主体名称</th>
                <th>主体类型</th>
                <th>角色</th>
                <th>风险等级</th>
                <th>风险原因标签</th>
              </tr>
            </thead>
            <tbody>
              {subjectRows.map((item) => (
                <tr key={`${item.name}-${item.subjectType}`}>
                  <td>{item.name}</td>
                  <td>{item.subjectType}</td>
                  <td>{item.role ?? '-'}</td>
                  <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                  <td>{item.reasons.map((reason) => (<span key={reason} className="badge" style={{ marginRight: 6 }}>{reason}</span>))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={subjectPage} pageSize={pageSize} total={filteredSubjects.length} onPage={setSubjectPage} />
        </div>
      )}

      {tab === 'content' && (
        <div className="card">
          <div className="sectionTitle">内容要素（敏感词）</div>
          <div className="small" style={{ marginBottom: 8 }}>敏感词命中结果会记录在审读日志，并作为规则触发依据。</div>
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            <button className="primary" onClick={() => handleAddFactor('内容要素')}>新增要素</button>
            <input
              placeholder="搜索敏感词、类别、状态"
              value={contentQuery}
              onChange={(e) => {
                setContentQuery(e.target.value)
                setContentPage(1)
              }}
            />
          </div>
          <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
            <div className="subTitle">新增内容要素</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
              <input placeholder="敏感词" />
              <select>
                <option>风险等级：高</option>
                <option>风险等级：中</option>
                <option>风险等级：低</option>
              </select>
              <input placeholder="风险类别" />
              <input placeholder="风险原因标签（逗号分隔）" />
              <select>
                <option>状态：启用</option>
                <option>状态：停用</option>
              </select>
              <button onClick={() => handleAddFactor('内容要素')}>提交新增</button>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>敏感词</th>
                <th>风险等级</th>
                <th>风险类别</th>
                <th>风险原因标签</th>
                <th>添加时间</th>
                <th>添加人</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {contentRows.map((item) => (
                <tr key={item.word}>
                  <td>{item.word}</td>
                  <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                  <td>{item.category}</td>
                  <td>{item.reasons.map((reason) => (<span key={reason} className="badge" style={{ marginRight: 6 }}>{reason}</span>))}</td>
                  <td>{item.addedAt}</td>
                  <td>{item.addedBy}</td>
                  <td><span className="badge" style={statusStyle[item.status]}>{item.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={contentPage} pageSize={pageSize} total={filteredContentFactors.length} onPage={setContentPage} />
        </div>
      )}

      {tab === 'topic' && (
        <div className="card">
          <div className="sectionTitle">主题要素</div>
          <div className="small" style={{ marginBottom: 8 }}>主题要素与审读任务绑定，用于快速识别高风险主题内容。</div>
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            <button className="primary" onClick={() => handleAddFactor('主题要素')}>新增要素</button>
            <input
              placeholder="搜索主题、描述、规则"
              value={topicQuery}
              onChange={(e) => {
                setTopicQuery(e.target.value)
                setTopicPage(1)
              }}
            />
          </div>
          <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
            <div className="subTitle">新增主题要素</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
              <input placeholder="主题名称" />
              <input placeholder="主题描述" />
              <select>
                <option>风险等级：高</option>
                <option>风险等级：中</option>
                <option>风险等级：低</option>
              </select>
              <input placeholder="关联规则说明" />
              <button onClick={() => handleAddFactor('主题要素')}>提交新增</button>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>主题</th>
                <th>描述</th>
                <th>风险等级</th>
                <th>关联规则</th>
              </tr>
            </thead>
            <tbody>
              {topicRows.map((item) => (
                <tr key={item.topic}>
                  <td>{item.topic}</td>
                  <td>{item.description}</td>
                  <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                  <td>{item.linkedRules}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={topicPage} pageSize={pageSize} total={filteredTopicFactors.length} onPage={setTopicPage} />
        </div>
      )}

      {tab === 'config' && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="sectionTitle">要素配置</div>
            <div className="small" style={{ marginBottom: 8 }}>配置字段变化触发机制与风险规则，保证审读策略一致性。</div>
            <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
              <button className="primary" onClick={() => handleAddFactor('要素配置')}>新增配置</button>
              <input
                placeholder="搜索字段、原因、规则"
                value={configQuery}
                onChange={(e) => {
                  setConfigQuery(e.target.value)
                  setTriggerPage(1)
                  setRulePage(1)
                }}
              />
            </div>
          </div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="subTitle">触发敏感词重跑的字段</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
              <input placeholder="字段名称" />
              <input placeholder="触发原因" />
              <input placeholder="影响说明" />
              <button onClick={() => handleAddFactor('触发字段配置')}>提交新增</button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>字段</th>
                  <th>原因</th>
                  <th>影响</th>
                </tr>
              </thead>
              <tbody>
                {triggerRows.map((item) => (
                  <tr key={item.field}>
                    <td>{item.field}</td>
                    <td>{item.reason}</td>
                    <td>{item.impact}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={triggerPage} pageSize={pageSize} total={filteredTriggerFields.length} onPage={setTriggerPage} />
          </div>

          <div className="card">
            <div className="subTitle">风险规则</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
              <input placeholder="规则条件" />
              <input placeholder="触发动作" />
              <input placeholder="作用范围" />
              <button onClick={() => handleAddFactor('风险规则配置')}>提交新增</button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>规则条件</th>
                  <th>触发动作</th>
                  <th>作用范围</th>
                </tr>
              </thead>
              <tbody>
                {ruleRows.map((item, index) => (
                  <tr key={`${item.rule}-${index}`}>
                    <td>{item.rule}</td>
                    <td>{item.action}</td>
                    <td>{item.scope}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={rulePage} pageSize={pageSize} total={filteredRiskRules.length} onPage={setRulePage} />
          </div>
        </div>
      )}
    </div>
  )
}
