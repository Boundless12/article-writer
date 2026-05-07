# 文章分析生成器 (Article Analyzer & Generator)

基于 AI 的文章分析与生成工具。支持分析文章结构风格、网络检索同类主题、仿写或生成新文章。支持 Web 界面和命令行两种使用方式。

## 功能特性

- **文章深度分析** — 字数统计、段落特征、句式分析、风格判定、核心主题提取、关键词频率、标题结构
- **智能网络检索** — 自动从文章中提取核心搜索词，多引擎搜索（百度 → 知乎 → Bing），结果可达 20 条
- **多类型生成** — 支持 8 种文章类型：新闻评论、博客文章、科技报道、学术短文、产品评测、教程指南、行业分析、观点论述、仿写
- **仿写模式** — 「精读→解构→重构」三步法，保留段落骨架，内容完全原创
- **直接主题创作** — 无需范文，输入主题即可生成
- **搜索建议编辑** — 可查看、增删搜索词后再搜索，结果可控
- **自定义约束** — 字数、风格、关键词、格式等灵活配置

## 快速开始

### 前置要求

- Node.js 18+
- Anthropic API Key（[获取](https://console.anthropic.com/)）

### 安装

```bash
cd article_writer
npm install
```

### 配置 API Key

**方式一：环境变量（推荐）**

```bash
# Windows PowerShell
$env:ANTHROPIC_API_KEY = "sk-ant-..."

# Windows CMD
set ANTHROPIC_API_KEY=sk-ant-...

# macOS / Linux
export ANTHROPIC_API_KEY="sk-ant-..."
```

**方式二：网页中填写** — 启动后在页面上的 API Key 字段填写

### 启动 Web 服务

```bash
npm run server
```

浏览器访问 http://localhost:3456

### 命令行模式

```bash
# 分析文章
node index.js sample_article.txt

# 分析并生成
node index.js sample_article.txt -g -t 博客文章

# 指定更详细的参数
node index.js sample_article.txt -g -t 行业分析 -w 2000 -k "AI,大模型" -s "正式专业"

# 禁用网络搜索
node index.js sample_article.txt -g --no-search
```

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `ANTHROPIC_API_KEY` | — | Anthropic API Key |
| `ANTHROPIC_TEMPERATURE` | 0.7 | 生成温度，控制创造性 |
| `ANTHROPIC_TOP_P` | 0.95 | Top-P 采样参数 |
| `PORT` | 3456 | Web 服务端口 |

## 项目结构

```
article_writer/
├── server.js          # Web 服务器（Express + REST API）
├── index.js           # 命令行入口
├── analyzer.js        # 文章分析模块
├── searcher.js        # 网络检索模块（百度/知乎/Bing）
├── generator.js       # AI 生成模块（Anthropic SDK）
├── config.js          # 文章类型配置
├── public/
│   ├── index.html     # Web 界面
│   ├── app.js         # 前端交互逻辑
│   └── style.css      # 界面样式
├── sample_article.txt # 示例文章
├── package.json
└── README.md
```

## 技术栈

- **后端**: Node.js + Express
- **前端**: 原生 HTML/CSS/JS (ES Module)
- **AI 接口**: Anthropic Claude API (SDK v0.32)
- **搜索**: 多引擎爬虫（Baidu/Zhihu/Bing/DuckDuckGo）
- **词法分析**: 中文正则引擎 + 领域词库
