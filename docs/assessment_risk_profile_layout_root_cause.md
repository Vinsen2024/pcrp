# /assessment 风险画像模块“左右变上下”定位（mac Chrome）

> 仅聚焦风险画像模块左右布局容器。

## A. 布局容器定位

### A1) 最外层容器组件与 JSX

- React 组件名：`NewReviewPage`
- 文件：`services/audit-core/web/src/ui/pages/review-new/NewReviewPage.tsx`
- 负责风险画像左右布局的关键 JSX（节选）

```tsx
<section className="review-section">
  ...
  <div className="row" style={{ gap: 12, alignItems: 'stretch', flexWrap: 'wrap' }}>
    <div className="softPanel" style={{ flex: '1 1 300px', maxWidth: 360 }}>
      {/* 左列：维度导航 */}
    </div>

    <div style={{ flex: '2 1 560px', minWidth: 320 }}>
      {/* 右列：命中列表 */}
    </div>
  </div>
</section>
```

### A2) 左列/右列直接父容器 className

- 直接父容器：`div.row`
- 左列容器 className：`softPanel`（同时有 inline `flex: '1 1 300px', maxWidth: 360`）
- 右列容器：无 className（纯 inline `flex: '2 1 560px', minWidth: 320`）

## B. CSS / 样式规则盘点

### B1) 父容器布局模型

- `div.row` 使用 `display:flex`。
- `div.row` 默认 `flex-wrap: wrap`（全局样式）。
- 风险画像容器上又通过 inline style 再次声明 `flexWrap: 'wrap'`。

### B2) 可能导致左右→上下变化的全部相关样式

1. `.row { display:flex; gap:10px; flex-wrap:wrap; align-items:center }`
   - 来源：`services/audit-core/web/src/style.css`
   - media query：否

2. 风险画像容器 inline：`style={{ gap:12, alignItems:'stretch', flexWrap:'wrap' }}`
   - 来源：`NewReviewPage.tsx` JSX inline
   - media query：否

3. 左列 inline：`style={{ flex:'1 1 300px', maxWidth:360 }}`
   - 来源：`NewReviewPage.tsx` JSX inline
   - media query：否

4. 右列 inline：`style={{ flex:'2 1 560px', minWidth:320 }}`
   - 来源：`NewReviewPage.tsx` JSX inline
   - media query：否

5. `.review-section { ... padding:12px; display:flex; flex-direction:column; ... }`
   - 来源：`services/audit-core/web/src/style.css`
   - 影响：会减少内部可用宽度（左右各 12px）
   - media query：否

6. 页面外层：`.review-new-layout{display:grid; grid-template-columns:minmax(0,2.1fr) minmax(320px,1fr); ...}`
   - 来源：`services/audit-core/web/src/style.css`
   - 影响：主列不是全屏宽度；风险画像容器可用宽度受主列网格约束
   - media query：是（见下一条）

7. `@media (max-width: 1100px){ .review-new-layout{ grid-template-columns:1fr } ... }`
   - 来源：`services/audit-core/web/src/style.css`
   - 影响：小于 1100px 时侧栏下移，主列变宽，反而更不容易触发该模块内部换行

### B3) 核心结论（样式层面）

- 该模块“左右变上下”**不是由专门的风险画像 media query 触发**。
- 直接触发器是：**父容器 flex-wrap: wrap + 两列较大的 flex-basis（300 + 560）+ gap + 外层主列宽度不足**。

## C. 响应式断点分析

1. 风险画像模块本身没有 `@media` 断点控制“左右/上下”。
2. 实际触发条件是容器宽度条件（不是固定 viewport 值）：
   - 左列 basis 300 + 右列 basis 560 + gap 12 ≈ **872px**（未计入 section padding）
   - 当风险画像那一行可用宽度低于该水平时，`flex-wrap` 会把右列挤到下一行。
3. 由于该行在 `review-section` 内（左右 padding 各 12），且位于 `review-new-layout` 主列中，最终对应的浏览器窗口阈值会因侧栏/滚动条/缩放而不同；mac Chrome 下更容易到达该临界宽度。

## D. 可复现验证方式

1. Chrome DevTools 复现：
   - 选中风险画像 `div.row`（`gap:12; flex-wrap:wrap` 那个）。
   - 在 Device Toolbar 或拖动窗口，逐步缩小到该容器宽度 < ~872px，可稳定出现上下堆叠。

2. 一键验证“根因”规则：
   - 在 DevTools 临时禁用该容器 `flex-wrap: wrap`（或改为 `nowrap`）。
   - 若立即恢复左右同排（哪怕压缩），则可确认“wrap + basis”是直接触发器。

## E. 修复建议（最小改动）

### 方案 1（更稳妥、局部）：仅对该容器增加专用 class + 局部媒体断点

- 改动点：给风险画像容器加 class（例如 `risk-split-row`），不要复用全局 `.row` 的 wrap。
- 样式建议：
  - 默认：`display:flex; gap:12px; flex-wrap:nowrap; align-items:stretch;`
  - 小屏断点再降级：`@media (max-width: 900px){ .risk-split-row{ flex-wrap:wrap; } }`
- 原因：
  - 只影响风险画像模块，不影响其它使用 `.row` 的页面。
  - Windows/mac 都会在足够宽时保持左右；仅在明确小屏时上下。

### 方案 2（最小代码量）：保留 wrap，但降低触发阈值

- 改动点：右列从 `flex:'2 1 560px'` 改为 `flex:'2 1 420px'`（或更小）；左列 `flex-basis` 也可由 `300` 降到 `260`。
- 原因：
  - 同样结构下，换行临界宽度下降，不易在 mac Chrome 下提前换行。
- 副作用：
  - 右列内容更容易拥挤，需要观察长 snippet 或按钮是否压行。

## 结论（一句话）

- 当前“左右->上下”由**风险画像容器自身的 flex-wrap + 两列 basis（300/560）**触发；不是独立的 risk 模块 media query。最推荐“加局部 class 控制 nowrap，并在小屏再 wrap”的局部修复。
