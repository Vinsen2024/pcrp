# Hit（元素命中事件）与 Finding（规则命中）的概念模型（草稿）

## 0. 目标
- Hit：记录“事实证据”，用于高亮、解释证据、排查。
- Finding：记录“规则判定结果”，用于审读结论与可追溯锚点（effectiveAt / 规则指纹）。

核心边界：
- 规则层只依赖“元素是否命中”，不依赖命中细节。
- 高亮与证据展示依赖 Hit，不依赖规则层细节。

---

## 1. 定义

### 1.1 Hit（元素命中事件）
Hit 是对“某个敏感元素在文本中被识别到”的事实记录，不包含任何规则判断语义。

Hit 至少需要支持：
- 审读界面高亮（定位到原文片段）
- 解释证据（告诉用户命中依据是什么）
- 规则判断输入（告诉规则哪些元素命中过）

### 1.2 Finding（规则命中）
Finding 是对“某条过滤规则成立”的判定结果，不负责保存高亮定位所需的细节。

Finding 至少需要支持：
- 审读解释（命中来自哪条规则/哪类规则）
- 可追溯锚点（effectiveAt、规则指纹 rulesetHash）
- 与 Hit/证据关联（能追到这次判定引用了哪些元素命中）

---

## 2. 敏感元素（Element）能力边界
敏感元素负责“怎么识别”，包括但不限于：
- 别名（alias）
- 变体（variant）
- 同义（synonym）
- 多语/多写法（multi-language / script）
- 词条既可能是单词，也可能是短语（都属于元素内部形态）

规则不应感知以上细节；规则只接收“元素命中结果”。

---

## 3. Hit 的最小通用结构（概念字段）

### 3.1 元素身份
- elementId：命中的敏感元素唯一标识
- elementKind：元素类型（如 term/entity/theme 等，用于解释，不参与规则判断）

### 3.2 文本证据（用于高亮）
- surfaceText：命中的原文片段（用于展示）
- span：命中位置范围（startOffset, endOffset 等）
- sourceScope：命中所属的扫描域（如 sentence/paragraph/window），用于后续共现/距离判断

### 3.3 命中形态（三段式，避免概念混淆）
1) surfaceKind（表面形态）
- WORD / PHRASE

2) matchKind（归一到元素的匹配关系）
- EXACT：原词/原短语直接命中
- NORMALIZED：归一化后命中（大小写、全半角、简繁、去噪等）
- ALIAS：通过别名命中
- VARIANT：通过变体命中（形态变化、拼写变体等）
- SYNONYM：通过同义命中（人工确认或规则库内维护）
- （可选）SYNONYM_INFERRED：模型推断同义（不写入元素库，仅作为证据标签）

3) lang（语言/脚本属性）
- 推荐使用 BCP-47 语言标签（如 zh-Hans、en 等），仅用于证据展示与统计，不参与规则判断。

---

## 4. Finding 的最小结构（概念字段）
Finding 是规则判定结果，最小应包含：
- ruleId / ruleType：命中来源规则标识与类别（用于解释与定位）
- rulesetHash（规则指纹）与 effectiveAt：可追溯锚点
- jobId/taskId：归属关系
- evidenceRefs：可选，引用到相关 elementId（或 Hit 组），用于回溯证据

明确不放入 Finding 的内容：
- span/offset、surfaceText 等高亮信息（这些属于 Hit）

---

## 5. 关系与复用原则
- 同一个敏感元素可被多个规则复用。
- 规则生命周期独立于敏感元素。
- 规则创建时可以“顺手创建元素”，但元素创建后应独立存在、可复用；删除规则不应隐式删除元素。

---

## 6. 对高亮显示的保证
- 高亮只依赖 Hit 的 span + surfaceText。
- 规则判定只依赖 Hit 是否命中 elementId（以及 sourceScope 等范围信息）。
- 因此“规则不关心命中细节”不会影响界面高亮。

---

## 7. 后续待定点（允许变化）
- 共现/距离/顺序属于“多元素规则”的关系与条件建模，下一阶段单独抽象，不与 Hit/Finding 边界混写。

---

## 8. 面向未来语义/LLM 的兼容设计（概念扩展）

### 8.1 Detector 概念
- 引入 Detector（检测器）作为统一抽象：
  - 词法类检测器（如关键词/规则匹配）
  - 语义向量类检测器（如向量相似召回）
  - 大模型检测器（如语义判断/归因）
- 不同 Detector 的输出都统一收敛为 Hit。
- 规则层继续消费“统一 Hit 事件”，而不是直接对接某一类 Detector 的内部能力。

### 8.2 Hit 的可选概念字段（兼容语义/LLM）
在保留现有 Hit 核心语义基础上，可补充以下可选字段：
- evidenceKind：LEXICAL | VECTOR | LLM
- evidenceScore：number?（可选）
- evidencePayload：object?（可选，仅用于解释）

定位约束：
- span 可为空；
- 但无论是否有 span，必须存在 sourceScope（句/段/窗口级定位信息）。

### 8.3 规则边界（保持现有语义稳定）
- 现有规则默认不依赖 evidenceScore / evidencePayload。
- 规则默认仍只依赖“元素命中事件是否存在”。
- 若未来需要“分数阈值规则”，应作为新规则能力单独建模，不改变现有规则语义。

### 8.4 UI 展示策略（概念级）
- 强证据（可精确定位）优先高亮展示。
- 弱证据（定位较粗）以句/段/窗口级展示，不强制字符级高亮。

---

## 9. 面向语义向量与大模型的兼容设计（B：弱定位允许）

### 9.1 Hit 增加的概念字段
- evidenceKind：LEXICAL | VECTOR | LLM
- locatorLevel：SPAN | SENTENCE | PARAGRAPH | SECTION

定位要求：
- 当 locatorLevel = SPAN 时：可提供精确 span。
- 当 locatorLevel != SPAN 时：span 可为空，但必须提供：
  - scopeAnchor（范围锚点）
  - snippet（quote，用于展示原文片段）

解释辅助字段（可选）：
- score（可选）
- rationale（可选）

说明：以上字段仅用于解释展示，不参与现有规则判定。

### 9.2 规则边界声明
- 现有规则仅依赖“元素命中事件是否存在”。
- 分数阈值判定属于未来新规则能力，需单独建模，不改现有语义。

### 9.3 UI 展示策略
- SPAN：精确高亮。
- SENTENCE / PARAGRAPH / SECTION：展示定位范围 + snippet + rationale，不强制高亮。
