# Machine Review Field Normalization

该文档定义机审 `segments.field` 的**规范字段名**与**别名映射规则**，对应实现位于：
- `services/audit-core/src/domain/machineReview/scanCore.js` 中的 `normalizeFieldName`。

## 规范字段列表（canonical fields）

建议前端与调用方优先使用以下字段名：

- `title`
- `summary_content`
- `author_bio`
- `author`
- `publisher`
- `keywords`

## 别名映射表（alias map）

以下字段会被自动规范化为 canonical 字段：

| 输入（alias） | 规范化结果（canonical） |
| --- | --- |
| `title` | `title` |
| `book_title` | `title` |
| `summary` | `summary_content` |
| `summary_content` | `summary_content` |
| `content_summary` | `summary_content` |
| `summarycontent` | `summary_content` |
| `summary_author` | `author_bio` |
| `author_intro` | `author_bio` |
| `author_bio` | `author_bio` |
| `publisher` | `publisher` |
| `author` | `author` |
| `keywords` | `keywords` |

规范化规则还包括：
- 自动 `trim`
- 自动 `toLowerCase`

因此例如：
- `SUMMARYContent` → `summary_content`
- `  Book_Title  ` → `title`

## 未识别字段的处理策略

当 `field` 不在别名映射表中时：

1) 会先做安全清洗：
- 非 `[a-z0-9_:-]` 的字符会被替换为 `_`
- 首尾 `_` 会被移除

2) 然后：
- 若清洗后为空：返回 `unknown`
- 否则返回：`custom:<safeKey>`

示例：
- `field = "Summary-Marketing"` → `custom:summary-marketing`
- `field = "@@@"` → `unknown`

> 建议：前端展示与策略矩阵尽量避免依赖 `custom:*`，只在确有业务需要时使用。

## 请求体示例（segments.field）

```json
{
  "taskId": 123,
  "segments": [
    {
      "field": "SUMMARYContent",
      "source": "TEXT",
      "text": "这是简介文本片段"
    }
  ]
}
```

规范化后：
- `segments[0].field === "summary_content"`
- `ScanHit.field === "summary_content"`
- `MachineReviewFinding.field === "summary_content"`
