import React, { useMemo, useState } from 'react'

const userSubjectFactors = [
  { name: '张某某', subjectType: '作者', role: '作者', riskLevel: '高', reasons: ['涉恐历史背景', '极端言论记录'] },
  { name: '李某某', subjectType: '作者', role: '编者', riskLevel: '中', reasons: ['敏感历史叙述', '争议性观点'] },
  { name: '某海外出版机构', subjectType: '出版机构', riskLevel: '高', reasons: ['违规出版记录', '涉政内容集中'] },
  { name: '某高校出版社', subjectType: '出版机构', riskLevel: '低', reasons: ['可控合规'] },
]

const platformSubjectFactors = [
  { name: '某高风险组织', subjectType: '机构', role: '关联组织', riskLevel: '高', reasons: ['制裁名单收录', '涉恐关联'] },
  { name: '某敏感人物', subjectType: '人物', role: '关键人物', riskLevel: '中', reasons: ['历史争议发言', '关联敏感事件'] },
  { name: '某敏感事件', subjectType: '事件', role: '高风险事件', riskLevel: '高', reasons: ['涉政舆情', '风险等级高'] },
]

const userContentFactors = [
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

const platformContentFactors = [
  {
    word: '涉政人物正则组合',
    ruleType: '正则 + 组合模式',
    matchStrategy: '文本/目录/OCR',
    riskLevel: '高',
    category: '政治',
    reasons: ['命中平台基线规则'],
    status: '启用',
  },
  {
    word: '极端组织别名扩展',
    ruleType: '同义名扩展',
    matchStrategy: '文本/语义',
    riskLevel: '高',
    category: '安全',
    reasons: ['平台高危实体库'],
    status: '启用',
  },
  {
    word: '争议事件变体模板',
    ruleType: '变体模板',
    matchStrategy: '文本/语义',
    riskLevel: '中',
    category: '社会',
    reasons: ['平台公共风险规则'],
    status: '启用',
  },
]

const userTopicFactors = [
  { topic: '宗教主题', description: '宗教叙事、宗教活动、宗教人物相关内容', riskLevel: '高', linkedRules: '需强制人工审读' },
  { topic: 'LGBT主题', description: '涉及性取向或性别认同讨论', riskLevel: '中', linkedRules: '命中敏感词需人工确认' },
  { topic: '暴力主题', description: '战争、暴力叙事或极端行为描写', riskLevel: '中', linkedRules: '需二次复核' },
]

const platformTopicFactors = [
  { topic: '宗教语义分类', description: '宗教语义标签与语境识别', riskLevel: '高', linkedRules: '置信度 ≥ 0.82 触发人工审读' },
  { topic: '政治语义分类', description: '政治敏感语义判别', riskLevel: '高', linkedRules: '置信度 ≥ 0.88 触发人工审读' },
  { topic: '医疗健康语义分类', description: '医疗健康主题识别与规避', riskLevel: '中', linkedRules: '置信度 ≥ 0.78 提升风险等级' },
]

const userTriggerFields = [
  { field: '书名/副标题', reason: '直接影响主题与敏感词匹配', impact: '触发敏感词重跑' },
  { field: '作者/编者', reason: '关联主体风险画像', impact: '触发主体要素重算' },
  { field: '出版机构', reason: '关联机构风险等级', impact: '触发主体要素重算' },
  { field: '目录/内容简介', reason: '内容变化会影响敏感词命中', impact: '触发敏感词重跑' },
  { field: '主题标签', reason: '主题要素与规则依赖字段', impact: '触发规则重评估' },
]

const platformServiceConfigs = [
  { field: 'OCR识别', reason: '用于图片文字抽取', impact: '补充平台增强机审命中' },
  { field: '语义识别模型', reason: '用于主题/实体语义判别', impact: '输出置信度与标签' },
  { field: '抓取与主库同步', reason: '更新平台敏感资产', impact: '支撑平台基线规则' },
]

const userRiskRules = [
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

const platformRiskRules = [
  {
    rule: '平台增强机审已开通',
    action: '叠加平台敏感库与语义识别',
    scope: '基础规则机审执行后',
  },
  {
    rule: '平台命中高危实体/主题',
    action: '提升风险等级并建议阻断',
    scope: '所有审读任务',
  },
  {
    rule: '命中来源为平台规则',
    action: '标记为可计费调用记录',
    scope: '机审命中列表',
  },
]

const userReviewsBinding = [
  '审读任务的书目信息会绑定主体要素（作者/编者、出版机构）与主题要素，形成风险画像。',
  '内容要素（敏感词）命中记录与审读结果关联，作为“触发人工审读/复核”的依据。',
  '要素配置会在任务生成/重跑时自动加载，确保风险规则与审读流程一致。',
]

const platformReviewsBinding = [
  '平台风险要素属于平台资产，仅在开通平台增强机审后参与检测。',
  '平台命中会标注来源与证据定位，和用户数据结果并行展示。',
  '平台策略配置用于增强识别，不会覆盖用户自定义要素。',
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

const platformTabLabels: Record<TabKey, string> = {
  subject: '敏感实体/知识库',
  content: '敏感词/模式',
  topic: '主题/语义规则',
  config: '平台策略配置',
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
  const [scope, setScope] = useState<'user' | 'platform'>('user')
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

  const subjectFactors = scope === 'user' ? userSubjectFactors : platformSubjectFactors
  const contentFactors = scope === 'user' ? userContentFactors : platformContentFactors
  const topicFactors = scope === 'user' ? userTopicFactors : platformTopicFactors
  const triggerFields = scope === 'user' ? userTriggerFields : platformServiceConfigs
  const riskRules = scope === 'user' ? userRiskRules : platformRiskRules
  const reviewsBinding = scope === 'user' ? userReviewsBinding : platformReviewsBinding
  const currentTabLabels = scope === 'user' ? tabLabels : platformTabLabels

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
  }, [subjectQuery, subjectTypeFilter, subjectFactors])

  const filteredContentFactors = useMemo(() => {
    if (!contentQuery) return contentFactors
    return contentFactors.filter((item) => (
      includesSearch(item.word, contentQuery)
      || includesSearch(item.category, contentQuery)
      || includesSearch(item.status, contentQuery)
      || ('addedBy' in item && includesSearch(item.addedBy, contentQuery))
      || ('ruleType' in item && includesSearch(item.ruleType, contentQuery))
      || ('matchStrategy' in item && includesSearch(item.matchStrategy, contentQuery))
      || item.reasons.some((reason) => includesSearch(reason, contentQuery))
    ))
  }, [contentQuery, contentFactors])

  const filteredTopicFactors = useMemo(() => {
    if (!topicQuery) return topicFactors
    return topicFactors.filter((item) => (
      includesSearch(item.topic, topicQuery)
      || includesSearch(item.description, topicQuery)
      || includesSearch(item.linkedRules, topicQuery)
    ))
  }, [topicQuery, topicFactors])

  const filteredTriggerFields = useMemo(() => {
    if (!configQuery) return triggerFields
    return triggerFields.filter((item) => (
      includesSearch(item.field, configQuery)
      || includesSearch(item.reason, configQuery)
      || includesSearch(item.impact, configQuery)
    ))
  }, [configQuery, triggerFields])

  const filteredRiskRules = useMemo(() => {
    if (!configQuery) return riskRules
    return riskRules.filter((item) => (
      includesSearch(item.rule, configQuery)
      || includesSearch(item.action, configQuery)
      || includesSearch(item.scope, configQuery)
    ))
  }, [configQuery, riskRules])

  const subjectRows = filteredSubjects.slice((subjectPage - 1) * pageSize, subjectPage * pageSize)
  const contentRows = filteredContentFactors.slice((contentPage - 1) * pageSize, contentPage * pageSize)
  const topicRows = filteredTopicFactors.slice((topicPage - 1) * pageSize, topicPage * pageSize)
  const triggerRows = filteredTriggerFields.slice((triggerPage - 1) * pageSize, triggerPage * pageSize)
  const ruleRows = filteredRiskRules.slice((rulePage - 1) * pageSize, rulePage * pageSize)

  const handleAddFactor = (label: string) => {
    alert(`进入${label}新增流程（示意）`)
  }

  const handleScopeChange = (nextScope: 'user' | 'platform') => {
    setScope(nextScope)
    setTab('subject')
    setSubjectTypeFilter('全部')
    setSubjectQuery('')
    setContentQuery('')
    setTopicQuery('')
    setConfigQuery('')
    setSubjectPage(1)
    setContentPage(1)
    setTopicPage(1)
    setTriggerPage(1)
    setRulePage(1)
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">风险要素管理</div>
          <div className="small">区分用户自定义要素与平台风险资产，驱动基础规则机审与平台增强机审的统一判断。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className={scope === 'user' ? 'primary' : ''} onClick={() => handleScopeChange('user')}>用户敏感要素</button>
          <button className={scope === 'platform' ? 'primary' : ''} onClick={() => handleScopeChange('platform')}>平台风险要素</button>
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
            {currentTabLabels[item]}
          </button>
        ))}
      </div>

      {tab === 'subject' && (
        <div className="card">
          <div className="sectionTitle">{scope === 'user' ? '主体要素' : '平台敏感实体/知识库'}</div>
          <div className="small" style={{ marginBottom: 8 }}>
            {scope === 'user'
              ? '作者/编者、出版机构的风险画像将随审读任务自动绑定。'
              : '平台高风险人物、组织、事件作为增强识别基线，仅在平台机审启用后参与检测。'}
          </div>
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            <button className="primary" onClick={() => handleAddFactor(scope === 'user' ? '主体要素' : '平台敏感实体')}>新增要素</button>
            <select
              value={subjectTypeFilter}
              onChange={(e) => {
                setSubjectTypeFilter(e.target.value)
                setSubjectPage(1)
              }}
            >
              <option value="全部">主体类型：全部</option>
              {scope === 'user' ? (
                <>
                  <option value="作者">主体类型：作者</option>
                  <option value="出版机构">主体类型：出版机构</option>
                </>
              ) : (
                <>
                  <option value="人物">主体类型：人物</option>
                  <option value="机构">主体类型：机构</option>
                  <option value="事件">主体类型：事件</option>
                </>
              )}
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
          {scope === 'user' ? (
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
          ) : (
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增平台敏感实体</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <select>
                  <option>主体类型：人物</option>
                  <option>主体类型：机构</option>
                  <option>主体类型：事件</option>
                </select>
                <input placeholder="实体名称" />
                <input placeholder="别名/历史名（逗号分隔）" />
                <select>
                  <option>风险等级：高</option>
                  <option>风险等级：中</option>
                  <option>风险等级：低</option>
                </select>
                <input placeholder="关联标签/严重度" />
                <button onClick={() => handleAddFactor('平台敏感实体')}>提交新增</button>
              </div>
            </div>
          )}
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
          <div className="sectionTitle">{scope === 'user' ? '内容要素（敏感词）' : '平台敏感词/模式'}</div>
          <div className="small" style={{ marginBottom: 8 }}>
            {scope === 'user'
              ? '敏感词命中结果会记录在审读日志，并作为规则触发依据。'
              : '平台基线规则支持正则、变体与组合模式，命中后会标注来源。'}
          </div>
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            <button className="primary" onClick={() => handleAddFactor(scope === 'user' ? '内容要素' : '平台敏感词/模式')}>新增要素</button>
            <input
              placeholder="搜索敏感词、类别、状态"
              value={contentQuery}
              onChange={(e) => {
                setContentQuery(e.target.value)
                setContentPage(1)
              }}
            />
          </div>
          {scope === 'user' ? (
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
          ) : (
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增平台敏感词/模式</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <input placeholder="规则名称/模式" />
                <select>
                  <option>规则类型：正则/组合模式</option>
                  <option>规则类型：同义名扩展</option>
                  <option>规则类型：变体模板</option>
                </select>
                <input placeholder="匹配策略（文本/OCR/语义）" />
                <select>
                  <option>风险等级：高</option>
                  <option>风险等级：中</option>
                  <option>风险等级：低</option>
                </select>
                <input placeholder="风险类别" />
                <select>
                  <option>状态：启用</option>
                  <option>状态：停用</option>
                </select>
                <button onClick={() => handleAddFactor('平台敏感词/模式')}>提交新增</button>
              </div>
            </div>
          )}
          <table>
            <thead>
              <tr>
                <th>{scope === 'user' ? '敏感词' : '规则名称/模式'}</th>
                {scope === 'platform' && <th>规则类型</th>}
                {scope === 'platform' && <th>匹配策略</th>}
                <th>风险等级</th>
                <th>风险类别</th>
                <th>风险原因标签</th>
                {scope === 'user' && <th>添加时间</th>}
                {scope === 'user' && <th>添加人</th>}
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {contentRows.map((item) => (
                <tr key={item.word}>
                  <td>{item.word}</td>
                  {'ruleType' in item && <td>{item.ruleType}</td>}
                  {'matchStrategy' in item && <td>{item.matchStrategy}</td>}
                  <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                  <td>{item.category}</td>
                  <td>{item.reasons.map((reason) => (<span key={reason} className="badge" style={{ marginRight: 6 }}>{reason}</span>))}</td>
                  {'addedAt' in item && <td>{item.addedAt}</td>}
                  {'addedBy' in item && <td>{item.addedBy}</td>}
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
          <div className="sectionTitle">{scope === 'user' ? '主题要素' : '平台主题/语义规则'}</div>
          <div className="small" style={{ marginBottom: 8 }}>
            {scope === 'user'
              ? '主题要素与审读任务绑定，用于快速识别高风险主题内容。'
              : '平台主题规则用于语义分类与阈值判断，仅在平台机审开通后生效。'}
          </div>
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            <button className="primary" onClick={() => handleAddFactor(scope === 'user' ? '主题要素' : '平台主题规则')}>新增要素</button>
            <input
              placeholder="搜索主题、描述、规则"
              value={topicQuery}
              onChange={(e) => {
                setTopicQuery(e.target.value)
                setTopicPage(1)
              }}
            />
          </div>
          {scope === 'user' ? (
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
          ) : (
            <div className="card" style={{ background: '#F7F8FA', marginBottom: 16 }}>
              <div className="subTitle">新增平台主题规则</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
                <input placeholder="主题/语义标签" />
                <input placeholder="语义描述" />
                <select>
                  <option>风险等级：高</option>
                  <option>风险等级：中</option>
                  <option>风险等级：低</option>
                </select>
                <input placeholder="阈值/置信度策略" />
                <button onClick={() => handleAddFactor('平台主题规则')}>提交新增</button>
              </div>
            </div>
          )}
          <table>
            <thead>
              <tr>
                <th>主题</th>
                <th>描述</th>
                <th>风险等级</th>
                <th>{scope === 'user' ? '关联规则' : '阈值/策略'}</th>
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
            <div className="sectionTitle">{scope === 'user' ? '要素配置' : '平台策略配置'}</div>
            <div className="small" style={{ marginBottom: 8 }}>
              {scope === 'user'
                ? '配置字段变化触发机制与风险规则，保证审读策略一致性。'
                : '配置平台增强机审策略与服务接入项，确保叠加能力透明可控。'}
            </div>
            <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
              <button className="primary" onClick={() => handleAddFactor(scope === 'user' ? '要素配置' : '平台策略')}>新增配置</button>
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
            <div className="subTitle">{scope === 'user' ? '触发敏感词重跑的字段' : '平台服务配置项'}</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
              <input placeholder={scope === 'user' ? '字段名称' : '服务名称'} />
              <input placeholder={scope === 'user' ? '触发原因' : '作用说明'} />
              <input placeholder={scope === 'user' ? '影响说明' : '输出范围'} />
              <button onClick={() => handleAddFactor(scope === 'user' ? '触发字段配置' : '平台服务配置')}>提交新增</button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>{scope === 'user' ? '字段' : '服务项'}</th>
                  <th>{scope === 'user' ? '原因' : '作用'}</th>
                  <th>{scope === 'user' ? '影响' : '输出'}</th>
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
            <div className="subTitle">{scope === 'user' ? '风险规则' : '平台机审策略'}</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
              <input placeholder="规则条件" />
              <input placeholder="触发动作" />
              <input placeholder="作用范围" />
              <button onClick={() => handleAddFactor(scope === 'user' ? '风险规则配置' : '平台机审策略')}>提交新增</button>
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
