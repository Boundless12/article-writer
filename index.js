#!/usr/bin/env node
/**
 * 文章分析器与生成器 (Article Analyzer & Generator)
 * ===============================================
 * 功能:
 *   1. 读取上传的文章文件
 *   2. 深入分析文章的结构、风格、主题
 *   3. 从网络检索同类主题内容
 *   4. 根据限制条件生成全新的同类主题文章
 *
 * 用法:
 *   node index.js <文章文件> [选项]
 *
 * 示例:
 *   node index.js article.txt                                     # 仅分析
 *   node index.js article.txt --generate                          # 分析+生成
 *   node index.js article.txt -g -t 新闻评论                       # 生成新闻评论
 *   node index.js article.txt -g --word-count 2000                # 生成2000字文章
 *   node index.js article.txt -g --keywords "AI,大模型"           # 包含指定关键词
 *   node index.js article.txt -g --style "正式专业"               # 指定风格
 */
import { readFileSync, existsSync } from "fs";
import { resolve, extname, basename } from "path";
import { ArticleAnalyzer, summarizeAnalysis } from "./analyzer.js";
import { WebSearcher } from "./searcher.js";
import { ArticleGenerator } from "./generator.js";
import { getArticleTypeNames } from "./config.js";

// ======== 工具函数 ========

function readArticle(filepath) {
  const abs = resolve(filepath);
  if (!existsSync(abs)) {
    console.error(`\n错误: 文件 '${filepath}' 不存在`);
    process.exit(1);
  }

  const encodings = ["utf-8", "gbk", "gb2312", "gb18030"];
  for (const enc of encodings) {
    try {
      return readFileSync(abs, enc);
    } catch (e) {
      if (e.code === "ENOENT") {
        console.error(`\n错误: 文件 '${filepath}' 不存在`);
        process.exit(1);
      }
      // try next encoding
    }
  }
  console.error(`\n错误: 无法识别文件编码`);
  process.exit(1);
}

function printSeparator(title = "") {
  const width = 56;
  if (title) {
    const side = Math.floor((width - title.length - 2) / 2);
    console.log(`\n${"=".repeat(side)} ${title} ${"=".repeat(width - side - title.length - 2)}`);
  } else {
    console.log("=".repeat(width));
  }
}

function printAnalysis(analysis) {
  printSeparator("文章分析报告");

  if (analysis.title) console.log(`\n  标题: ${analysis.title}`);
  if (analysis.keyTopics?.length) {
    console.log(`  主题词: ${analysis.keyTopics.slice(0, 6).join(", ")}`);
  }

  printSeparator("基本统计");
  const s = analysis.basicStats;
  if (s) {
    console.log(`  总字符数: ${s.totalChars}`);
    console.log(`  中文字数: ${s.chineseChars}`);
    console.log(`  段落数: ${s.paragraphCount}`);
    console.log(`  句子数: ${s.sentenceCount}`);
  }

  printSeparator("段落分析");
  const p = analysis.paragraphAnalysis;
  if (p) {
    console.log(`  平均段落长度: ${p.avgLength} 字`);
    console.log(`  最长段落: ${p.maxLength} 字`);
    console.log(`  最短段落: ${p.minLength} 字`);
  }

  printSeparator("句子分析");
  const sen = analysis.sentenceAnalysis;
  if (sen) {
    console.log(`  平均句长: ${sen.avgLength} 字`);
    console.log(`  短句(≤20字)占比: ${sen.shortRatio}`);
    console.log(`  长句(≥50字)占比: ${sen.longRatio}`);
  }

  printSeparator("风格判定");
  const st = analysis.styleIndicators;
  if (st) {
    console.log(`  叙法人称: ${st.persona}`);
    console.log(`  风格判定: ${st.styleJudgment}`);
    console.log(`  正式度: ${st.formalScore} | 口语化: ${st.informalScore}`);
    console.log(`  引用数: ${st.citationCount} | 数据指标: ${st.dataPointCount} | 连接词: ${st.connectorCount}`);
  }

  printSeparator("结构分析");
  const struct = analysis.structure;
  if (struct) {
    console.log(`  结构类型: ${struct.type}`);
    console.log(`  标题层级: ${struct.headingLevels}`);
  }

  printSeparator("词汇分析");
  const v = analysis.vocabularyAnalysis;
  if (v) {
    console.log(`  多样性: ${v.diversity}`);
    if (v.keywords?.length) {
      const kw = v.keywords.slice(0, 8).map((k) => `${k.word}(${k.count}次)`).join(" | ");
      console.log(`  高频词: ${kw}`);
    }
  }

  if (analysis.headings?.length) {
    printSeparator("标题结构");
    for (const h of analysis.headings) {
      const indent = "  ".repeat(h.level - 1);
      console.log(`  ${indent}${"#".repeat(h.level)} ${h.text}`);
    }
  }
}

function printSearchResults(results) {
  if (!results?.length) {
    console.log("\n  （未获取到搜索结果）");
    return;
  }
  printSeparator(`网络检索结果 (${results.length}条)`);
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    console.log(`\n  ${i + 1}. ${r.title || "无标题"}`);
    if (r.snippet) console.log(`     ${r.snippet.slice(0, 120)}...`);
    if (r.link) console.log(`     链接: ${r.link}`);
  }
}

function printHelp() {
  console.log(`
文章分析器与生成器 (Article Analyzer & Generator)
===============================================

用法:
  node index.js <文章文件> [选项]

必选参数:
  文章文件              要分析的文章文件路径 (.txt / .md)

选项:
  -g, --generate        启用文章生成（需要 ANTHROPIC_API_KEY）
  -a, --analyze-only    仅分析文章，不生成

文章类型:
  -t, --type <类型>     目标文章类型（默认: 博客文章）
                         支持: ${getArticleTypeNames().join("、")}

内容限制:
  -w, --word-count <字>   目标字数
  -s, --style <要求>      风格要求，如: 正式专业、轻松幽默
  -k, --keywords <词>     必须包含的关键词，逗号分隔
  -f, --format <要求>     格式要求，如: 分章节、含列表
  -c, --custom <要求>     其他自定义要求

API 配置:
  --api-key <key>       Anthropic API Key
  --model <模型>         模型名称（默认: claude-sonnet-4-20250514）

输出控制:
  -o, --output <文件>    输出文件路径
  --no-search            禁用网络搜索

示例:
  node index.js my_article.txt                          # 仅分析
  node index.js my_article.txt -g                       # 分析+生成
  node index.js my_article.txt -g -t 新闻评论           # 生成新闻评论
  node index.js my_article.txt -g -t 行业分析 -w 2000 -k "AI,人工智能" -s "正式专业"
  `);
}

// ======== 主逻辑 ========

async function main() {
  const args = process.argv.slice(2);

  if (args.includes("--help") || args.includes("-h") || !args.length) {
    printHelp();
    return;
  }

  // 解析参数
  const filepath = args.find((a) => !a.startsWith("-")) || "";
  const generate = args.includes("-g") || args.includes("--generate");
  const analyzeOnly = args.includes("-a") || args.includes("--analyze-only");
  const noSearch = args.includes("--no-search");

  const typeIdx = args.findIndex((a) => a === "-t" || a === "--type");
  const articleType = typeIdx >= 0 && args[typeIdx + 1] ? args[typeIdx + 1] : "博客文章";

  const wcIdx = args.findIndex((a) => a === "-w" || a === "--word-count");
  const styleIdx = args.findIndex((a) => a === "-s" || a === "--style");
  const kwIdx = args.findIndex((a) => a === "-k" || a === "--keywords");
  const fmtIdx = args.findIndex((a) => a === "-f" || a === "--format");
  const custIdx = args.findIndex((a) => a === "-c" || a === "--custom");
  const keyIdx = args.findIndex((a) => a === "--api-key");
  const modelIdx = args.findIndex((a) => a === "--model");
  const outIdx = args.findIndex((a) => a === "-o" || a === "--output");

  const apiKey = keyIdx >= 0 ? args[keyIdx + 1] : undefined;
  const model = modelIdx >= 0 ? args[modelIdx + 1] : "claude-sonnet-4-20250514";
  const outputPath = outIdx >= 0 ? args[outIdx + 1] : undefined;

  const constraints = {};
  if (wcIdx >= 0) constraints.wordCount = parseInt(args[wcIdx + 1]) || 0;
  if (styleIdx >= 0) constraints.styleReq = args[styleIdx + 1];
  if (kwIdx >= 0) constraints.keywords = args[kwIdx + 1];
  if (fmtIdx >= 0) constraints.formatReq = args[fmtIdx + 1];
  if (custIdx >= 0) constraints.custom = args[custIdx + 1];

  const validTypes = getArticleTypeNames();
  if (!validTypes.includes(articleType)) {
    console.error(`\n错误: 不支持的文章类型 '${articleType}'`);
    console.error(`支持的类型: ${validTypes.join("、")}`);
    process.exit(1);
  }

  // 1. 读取文章
  console.log(`\n📖 正在读取文章: ${filepath}`);
  const rawText = readArticle(filepath);
  console.log(`   读取完成: ${rawText.length} 字符`);

  // 2. 分析
  console.log("🔍 正在分析文章结构和风格...");
  const analyzer = new ArticleAnalyzer(rawText);
  const analysis = analyzer.analyze();
  printAnalysis(analysis);

  if (analyzeOnly || !generate) {
    console.log("\n✅ 分析完成！（使用 --generate / -g 参数可进一步生成新文章）\n");
    return;
  }

  // 3. 搜索
  let searchResults = [];
  if (!noSearch) {
    console.log("\n🌐 正在从网络检索同类主题内容...");
    try {
      const searcher = new WebSearcher(5);
      searchResults = await searcher.searchRelated(analysis.keyTopics, analysis.title);
      printSearchResults(searchResults);
    } catch (e) {
      console.log(`   搜索服务不可用: ${e.message}`);
      console.log("   将继续使用原文分析结果进行生成（不含网络信息）");
    }
  }

  // 4. 生成
  console.log(`\n✍️  正在生成新文章...`);
  console.log(`   目标类型: ${articleType}`);

  const generator = new ArticleGenerator(apiKey, model);
  const generated = await generator.generateWithFallback(
    analysis,
    searchResults,
    articleType,
    constraints,
    rawText
  );

  if (generated.startsWith("\n[生成失败]") || generated.startsWith("\n[生成出错]")) {
    console.log(generated);
    return;
  }

  printSeparator(`生成的新文章（${articleType}）`);
  console.log("\n" + generated);

  // 5. 保存
  let savePath = outputPath;
  if (!savePath) {
    const base = basename(filepath, extname(filepath));
    savePath = `${base}_生成_${articleType}.md`;
  }
  // 使用同步写入，因为 ESM 中 __dirname 不可用
  const { writeFileSync } = await import("fs");
  writeFileSync(resolve(savePath), generated, "utf-8");
  console.log(`\n💾 文章已保存到: ${savePath}`);
  console.log("✅ 完成！\n");
}

main().catch((err) => {
  console.error(`\n错误: ${err.message}`);
  process.exit(1);
});
