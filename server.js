#!/usr/bin/env node
import express from "express";
import multer from "multer";
import cors from "cors";
import { readFileSync, unlinkSync } from "fs";
import { resolve } from "path";
import { ArticleAnalyzer, summarizeAnalysis } from "./analyzer.js";
import { WebSearcher } from "./searcher.js";
import { ArticleGenerator } from "./generator.js";
import { ARTICLE_TYPES, getArticleTypeNames } from "./config.js";

const app = express();
const PORT = process.env.PORT || 3456;
const upload = multer({ dest: "uploads/" });

app.use(cors());
app.use(express.json({ limit: "12mb" }));
app.use(express.static("public"));

function withTimeout(promise, ms, label = "operation") {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timeout after ${ms / 1000}s`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/* ========== API Routes ========== */

/** GET /api/types */
app.get("/api/types", (req, res) => {
  res.json({ types: ARTICLE_TYPES, names: getArticleTypeNames() });
});

/** POST /api/analyze - 分析文章 */
app.post("/api/analyze", (req, res) => {
  try {
    const { text } = req.body;
    if (!text || text.trim().length < 10) {
      return res.status(400).json({ error: "文章内容太短" });
    }
    const analyzer = new ArticleAnalyzer(text);
    const analysis = analyzer.analyze();
    const summary = summarizeAnalysis(analysis);
    res.json({ analysis, summary });
  } catch (err) {
    res.status(500).json({ error: `分析失败: ${err.message}` });
  }
});

/** POST /api/analyze-file */
app.post("/api/analyze-file", upload.single("file"), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "请上传文件" });
    const encodings = ["utf-8", "gbk", "gb2312", "gb18030"];
    let text = null;
    for (const enc of encodings) {
      try { text = readFileSync(req.file.path, enc); break; } catch (e) { /* try next */ }
    }
    if (!text) return res.status(400).json({ error: "无法识别文件编码" });
    try { unlinkSync(req.file.path); } catch (e) { /* ignore */ }

    const analyzer = new ArticleAnalyzer(text);
    const analysis = analyzer.analyze();
    const summary = summarizeAnalysis(analysis);
    res.json({ analysis, summary, filename: req.file.originalname || "未知文件", text });
  } catch (err) {
    res.status(500).json({ error: `文件分析失败: ${err.message}` });
  }
});

/**
 * POST /api/search
 * 接收 searchQueries（字符串数组）进行多角度搜索
 */
app.post("/api/search", async (req, res) => {
  try {
    const { searchQueries, title } = req.body;
    if (!searchQueries || !searchQueries.length) {
      return res.status(400).json({ error: "请提供搜索关键词" });
    }

    const searcher = new WebSearcher(20);
    const results = await withTimeout(
      searcher.searchRelated(searchQueries, title || ""),
      25000,
      "search"
    );
    res.json({ results, count: results.length });
  } catch (err) {
    console.warn(`[Server] Search error: ${err.message}`);
    res.json({ results: [], count: 0, error: err.message });
  }
});

/** POST /api/generate - 基于文章分析生成 */
app.post("/api/generate", async (req, res) => {
  try {
    const { analysis, searchResults, articleType, constraints, referenceText, apiKey } = req.body;
    if (!analysis) return res.status(400).json({ error: "请先提供文章分析结果" });

    const generator = new ArticleGenerator(apiKey);
    const article = await withTimeout(
      generator.generate(analysis, searchResults || [], articleType || "博客文章", constraints || {}, referenceText || ""),
      120000,
      "AI generation"
    );
    res.json({ article });
  } catch (err) {
    res.status(500).json({ error: `生成失败: ${err.message}` });
  }
});

/**
 * POST /api/generate-from-topic - 直接基于主题生成（无需上传文章）
 * body: { topic, articleType, constraints, apiKey }
 */
app.post("/api/generate-from-topic", async (req, res) => {
  try {
    const { topic, articleType, constraints, apiKey } = req.body;
    if (!topic || topic.trim().length < 2) {
      return res.status(400).json({ error: "请输入主题" });
    }

    // 1. 构建最小化的分析对象
    const analysis = {
      title: topic,
      keyTopics: topic.split(/[,，、\s]+/).filter(Boolean),
      coreSubject: topic,
      entities: [],
      searchQueries: [
        topic,
        `${topic} 最新 进展 2026`,
        `${topic} 发展趋势`,
        `${topic} 行业 分析`,
        `${topic} 现状`,
        `${topic} 前景`,
      ],
      basicStats: { chineseChars: 0, paragraphCount: 0, sentenceCount: 0 },
      paragraphAnalysis: {},
      sentenceAnalysis: {},
      styleIndicators: { persona: "第三人称", styleJudgment: "客观", formalScore: 50, informalScore: 30, firstPersonCount: 0, questionCount: 0, citationCount: 0, dataPointCount: 0, connectorCount: 0 },
      vocabularyAnalysis: { diversity: "N/A", keywords: [] },
      structure: { type: "自由创作", headingLevels: 0, hasHeadings: false },
      headings: [],
      analysisVersion: "topic-only",
    };

    // 2. 搜索
    let searchResults = [];
    try {
      const searcher = new WebSearcher(20);
      searchResults = await searcher.searchRelated(analysis.searchQueries, topic);
    } catch (e) {
      console.warn("Search failed:", e.message);
    }

    // 3. 生成
    const generator = new ArticleGenerator(apiKey);
    const article = await withTimeout(
      generator.generate(analysis, searchResults, articleType || "博客文章", constraints || {}, ""),
      120000,
      "AI generation"
    );

    res.json({ article, searchResults });
  } catch (err) {
    res.status(500).json({ error: `生成失败: ${err.message}` });
  }
});

/* ========== 启动 ========== */
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════╗
║       文章分析生成器 (Article Analyzer & Generator)   ║
║                                                    ║
║  本地访问: http://localhost:${PORT}                  ║
║  命令行: node index.js <文件> [选项]                 ║
╚══════════════════════════════════════════════════════╝
  `);
});
