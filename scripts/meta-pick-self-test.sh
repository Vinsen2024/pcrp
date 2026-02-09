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
   - 快速鼠标抬起+键盘选择：不应重复弹层或重复触发

4) 组合词伴随词限制
   - 进入 COOCCURRENCE 伴随词模式，选词 >20 字提示错误且不加入 chips

5) 入库强绑定
   - 直接点“添加为敏感元素（入库）”，确保创建证据后再提交 pending
   - pending payload 含 taskId/bookId/riskFactId/fieldKey/selectionText/context

6) TextNode 兼容
   - 在简介/目录等长文本中双击选词，无报错
EOF
