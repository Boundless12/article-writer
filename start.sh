#!/bin/bash
echo "===================================="
echo "  文章分析生成器 - 启动中..."
echo "===================================="
echo ""
if [ -z "$ANTHROPIC_API_KEY" ]; then
    echo "[提示] 未设置 ANTHROPIC_API_KEY 环境变量"
    echo "       可在网页中直接填写 API Key"
    echo ""
fi
npm run server
