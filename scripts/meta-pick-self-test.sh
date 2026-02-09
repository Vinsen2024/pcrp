#!/usr/bin/env bash
set -euo pipefail

cat <<'EOF'
MetaPick 自测清单（手动执行）

1) 选词范围限制（metadataRef）
   - 在元数据卡片外选词：不应弹出浮层
   - 在元数据卡片内选词：应弹出浮层

2) 字段识别与强绑定
   - 书名/作者/出版社/ISBN/内容简介/作者简介/目录/其他 选词
   - 浮层展示来源字段 label 正确，创建证据时 locationJson.fieldKey/fieldLabel 正确

3) 去重/节流防护
   - 快速鼠标抬起+键盘选择：轻提示不应重复弹出

4) 组合词伴随词限制
   - 选择 COOCCURRENCE，手填 companions >20 字提示错误并阻止提交

5) 入库强绑定
   - 直接点“加入敏感元素库”，先进入证据抽屉确认创建，再提交 pending
   - pending payload 含 taskId/bookId/riskFactId/fieldKey/selectionText/context

6) TextNode 兼容
   - 在简介/目录等长文本中双击选词，轻提示正常且无报错
EOF
