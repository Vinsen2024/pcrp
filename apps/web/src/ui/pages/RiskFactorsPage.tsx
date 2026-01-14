import React from 'react'

const subjectFactors = {
  authors: [
    { name: '张某某', role: '作者', riskLevel: '高', reasons: ['涉恐历史背景', '极端言论记录'] },
    { name: '李某某', role: '编者', riskLevel: '中', reasons: ['敏感历史叙述', '争议性观点'] },
  ],
  publishers: [
    { name: '某海外出版机构', riskLevel: '高', reasons: ['违规出版记录', '涉政内容集中'] },
    { name: '某高校出版社', riskLevel: '低', reasons: ['可控合规'] },
  ],
}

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

export function RiskFactorsPage() {
  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">风险要素管理</div>
          <div className="small">集中维护主体、内容、主题要素与规则配置，统一驱动审读风险判定。</div>
        </div>
        <div className="row">
          <button className="primary">新增要素</button>
          <button>导出配置</button>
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

      <div className="card">
        <div className="sectionTitle">主体要素</div>
        <div className="small" style={{ marginBottom: 8 }}>作者/编者、出版机构的风险画像将随审读任务自动绑定。</div>
        <div className="subTitle">作者/编者</div>
        <table>
          <thead>
            <tr>
              <th>姓名</th>
              <th>角色</th>
              <th>风险等级</th>
              <th>风险原因标签</th>
            </tr>
          </thead>
          <tbody>
            {subjectFactors.authors.map((item) => (
              <tr key={`${item.name}-${item.role}`}>
                <td>{item.name}</td>
                <td>{item.role}</td>
                <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                <td>{item.reasons.map((reason) => (<span key={reason} className="badge" style={{ marginRight: 6 }}>{reason}</span>))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="divider" />
        <div className="subTitle">出版机构</div>
        <table>
          <thead>
            <tr>
              <th>机构名称</th>
              <th>风险等级</th>
              <th>风险原因标签</th>
            </tr>
          </thead>
          <tbody>
            {subjectFactors.publishers.map((item) => (
              <tr key={item.name}>
                <td>{item.name}</td>
                <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                <td>{item.reasons.map((reason) => (<span key={reason} className="badge" style={{ marginRight: 6 }}>{reason}</span>))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="sectionTitle">内容要素（敏感词）</div>
        <div className="small" style={{ marginBottom: 8 }}>敏感词命中结果会记录在审读日志，并作为规则触发依据。</div>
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
            {contentFactors.map((item) => (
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
      </div>

      <div className="card">
        <div className="sectionTitle">主题要素</div>
        <div className="small" style={{ marginBottom: 8 }}>主题要素与审读任务绑定，用于快速识别高风险主题内容。</div>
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
            {topicFactors.map((item) => (
              <tr key={item.topic}>
                <td>{item.topic}</td>
                <td>{item.description}</td>
                <td><span className="badge" style={riskLevelStyle[item.riskLevel]}>{item.riskLevel}</span></td>
                <td>{item.linkedRules}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="sectionTitle">要素配置</div>
        <div className="small" style={{ marginBottom: 8 }}>配置字段变化触发机制与风险规则，保证审读策略一致性。</div>
        <div className="subTitle">触发敏感词重跑的字段</div>
        <table>
          <thead>
            <tr>
              <th>字段</th>
              <th>原因</th>
              <th>影响</th>
            </tr>
          </thead>
          <tbody>
            {triggerFields.map((item) => (
              <tr key={item.field}>
                <td>{item.field}</td>
                <td>{item.reason}</td>
                <td>{item.impact}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="divider" />

        <div className="subTitle">风险规则</div>
        <table>
          <thead>
            <tr>
              <th>规则条件</th>
              <th>触发动作</th>
              <th>作用范围</th>
            </tr>
          </thead>
          <tbody>
            {riskRules.map((item, index) => (
              <tr key={`${item.rule}-${index}`}>
                <td>{item.rule}</td>
                <td>{item.action}</td>
                <td>{item.scope}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
