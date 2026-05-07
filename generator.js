/**
 * 文章生成模块 - 调用 Anthropic API 生成同类主题新文章
 */
import { ARTICLE_TYPES } from "./config.js";

export class ArticleGenerator {
  constructor(apiKey, model = "claude-sonnet-4-20250514") {
    this.apiKey = apiKey || process.env.ANTHROPIC_API_KEY || "";
    this.model = model;
    this.temperature = parseFloat(process.env.ANTHROPIC_TEMPERATURE) || 0.7;
    this.topP = parseFloat(process.env.ANTHROPIC_TOP_P) || 0.95;
  }

  async generate(analysis, searchResults, articleType, constraints, referenceText = "") {
    if (!this.apiKey) {
      throw new Error(
        "未设置 API Key。请通过环境变量 ANTHROPIC_API_KEY 设置，或在运行参数中指定 --api-key"
      );
    }

    const prompt = this._buildPrompt(
      analysis,
      searchResults,
      articleType,
      constraints,
      referenceText
    );

    const { Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({ apiKey: this.apiKey });

    const response = await client.messages.create({
      model: this.model,
      max_tokens: 4096,
      temperature: this.temperature,
      top_p: this.topP,
      system:
        articleType === "仿写"
          ? "你是一位专业的中文文章仿写专家。采用「精读→解构→重构」三步法进行仿写。\n\n" +
            "【精读】先深入理解原文的核心主旨、核心观点、行文逻辑、关键信息点，确保不遗漏重点。\n" +
            "【解构】拆解原文的段落结构、论证脉络、情感基调、句式节奏。\n" +
            "【重构】保留原文段落骨架，融入网络检索到的新信息，语义完全重构，重组语言、优化语序，使文风自然流畅。\n\n" +
            "严禁逐句对应仿写，严禁近义词简单替换。必须先理解整体立意，再重新组织语言。"
          : "你是一位专业的中文文章写作助手。请根据用户提供的分析结果和检索内容，" +
            "撰写一篇高质量、原创、不抄袭的同类主题文章。文章必须全新创作，不得照搬原文。",
      messages: [{ role: "user", content: prompt }],
    });

    return response.content[0].text;
  }

  _buildPrompt(analysis, searchResults, articleType, constraints, referenceText) {
    const title = analysis.title || "（未识别标题）";
    const topics = analysis.keyTopics || [];
    const stats = analysis.basicStats || {};
    const style = analysis.styleIndicators || {};
    const struct = analysis.structure || {};

    // 类型信息
    const typeInfo = ARTICLE_TYPES[articleType];
    let typeDesc = "";
    if (typeInfo) {
      typeDesc = `- 类型描述: ${typeInfo.description}\n- 推荐风格: ${typeInfo.style}\n- 推荐结构: ${typeInfo.structure}\n- 推荐长度: ${typeInfo.typical_length}`;
    }

    // 搜索结果（按来源分类，提取关键信息）
    let searchText = "";
    if (searchResults && searchResults.length) {
      // 按来源分组
      const bySource = {};
      for (const r of searchResults) {
        const src = r.source || "web";
        if (!bySource[src]) bySource[src] = [];
        bySource[src].push(r);
      }
      // 优先展示知乎结果，然后百度，最后其他
      const srcOrder = ["zhihu", "baidu", "bing", "duckduckgo", "web"];
      let idx = 1;
      searchText += "\n";
      for (const src of srcOrder) {
        const items = bySource[src] || [];
        if (!items.length) continue;
        const srcLabel = { zhihu: "知乎", baidu: "百度", bing: "Bing", duckduckgo: "DuckDuckGo", web: "网络" }[src] || src;
        searchText += `\n【${srcLabel}搜索结果】\n`;
        for (const r of items.slice(0, 4)) {
          if (idx > 12) break;
          searchText += `\n${idx}. 【${r.title || "无标题"}】\n   摘要: ${(r.snippet || "").slice(0, 250)}\n`;
          idx++;
        }
        if (idx > 12) break;
      }
    }

    // 限制条件
    let constraintsText = "- 无特殊限制\n";
    if (constraints && Object.keys(constraints).length) {
      constraintsText = "";
      if (constraints.wordCount) constraintsText += `- 字数要求: 约${constraints.wordCount}字\n`;
      if (constraints.styleReq) constraintsText += `- 风格要求: ${constraints.styleReq}\n`;
      if (constraints.keywords) constraintsText += `- 必须包含的关键词: ${constraints.keywords}\n`;
      if (constraints.formatReq) constraintsText += `- 格式要求: ${constraints.formatReq}\n`;
      if (constraints.custom) constraintsText += `- 其他要求: ${constraints.custom}\n`;
    }

    const isFangxie = articleType === "仿写";

    return `# 任务：${isFangxie ? "仿写" : "撰写"}新文章

## 原文信息
- 原文标题: ${title}
- 核心主题: ${topics.slice(0, 5).join(", ") || "未识别"}
- 原文长度: ${stats.chineseChars || "?"}字 / ${stats.paragraphCount || "?"}段 / ${stats.sentenceCount || "?"}句
- 原文风格: ${style.styleJudgment || "?"} (${style.persona || "?"})
- 原文结构: ${struct.type || "?"}
- 句式特征: 平均句长${analysis.sentenceAnalysis?.avgLength || "?"}字，短句占比${analysis.sentenceAnalysis?.shortRatio || "?"}，长句占比${analysis.sentenceAnalysis?.longRatio || "?"}
- 段落特征: 平均段长${analysis.paragraphAnalysis?.avgLength || "?"}字
${isFangxie ? "- 叙法人称: " + (style.persona || "?") + "\n- 正式度: " + (style.formalScore || "?") + "/100  口语化: " + (style.informalScore || "?") + "/100" : ""}

## 目标文章类型
${articleType}
${typeDesc}

## 内容限制条件
${constraintsText}

## 网络搜索结果（同类主题参考，请勿复制，仅作信息参考）
${searchText || "（未获取到搜索结果）"}

## 写作要求
${isFangxie ? `
### ⭐ 仿写专用要求（三步骤，严格按此流程执行）

【第一步：精读原文】
1. 提炼原文核心主旨、核心观点，明确文章要解决什么问题
2. 梳理行文逻辑链条：作者如何引出话题→如何论证→如何总结
3. 提取关键信息点：核心论据、数据支撑、案例引用
4. 识别情感基调：客观中立、热情推荐、批判反思、冷静分析

【第二步：解构结构】
5. 拆解段落结构：原文共${stats.paragraphCount || "?"}段，各段的角色和功能
6. 分析论证脉络：总分总、递进式、对比式、问题解决式
7. 把握句式节奏：短句比例${analysis.sentenceAnalysis?.shortRatio || "?"}、长句比例${analysis.sentenceAnalysis?.longRatio || "?"}，平均句长${analysis.sentenceAnalysis?.avgLength || "?"}字
8. 锁定风格基调：叙法人称（${style.persona || "?"}）、正式度（${style.formalScore || "?"}/100）、口语化（${style.informalScore || "?"}/100）

【第三步：原创重构】
9. 【段骨意新】只保留段落数量和大致长度比例，每段的具体内容、论据、案例必须全新
10. 【语义重构】理解每段要表达的核心意思，用自己的语言重新组织，而不是逐句改写
11. 【禁止逐句对应】不得对照原文逐句仿写，不得做近义词简单替换
12. 【融入新知】积极融入网络搜索结果中的新信息、新数据、新观点
13. 【自然流畅】重组句式、优化语序，确保文风自然流畅，不套用原文句式
14. 【标题独创】标题句式全新创作，表达原文标题的核心意思即可
` : `
1. 【原创性】必须生成全新内容，不得照搬原文句子或抄袭搜索结果
2. 【主题一致】保持与原文相同的主题方向，但可以采用不同的切入角度
3. 【结构参考】参考原文的段落结构和篇幅分配比例，但内容和论据必须全新
4. 【风格参考】参考原文的写作风格（句式长短、正式程度、人称视角）
`}

### ⭐ 网络搜索结果使用要求（必须遵守）
5. 【利用搜索】新文章必须积极利用上方「网络搜索结果」中的信息、数据、观点来充实内容
6. 【多源融合】综合多个来源的信息（知乎观点、百度结果、新闻报道等），形成更全面的论述
7. 【引用最新】优先使用搜索结果中最新（2025-2026年）的数据和案例，保持文章的时效性
8. 【引用自然】将搜索到的信息自然融入文章，用自己的话重述，不要生硬罗列
9. 【知乎优先】如果有知乎搜索结果，优先参考其中的深度分析和专业观点
10. 【中文写作】全文使用中文撰写
${isFangxie ? "11. 【标题仿写】标题风格模仿原标题，但内容完全不同" : "11. 【标题】给出一个吸引人的新标题（不要照搬原标题）"}
12. 【段落清晰】段落分明，逻辑连贯

## ${isFangxie ? "原文全文（严格仿写的蓝本，请仔细分析其段落、句式、风格）" : "原文全文（仅供风格参考，请勿抄袭）"}
---
${referenceText ? referenceText.slice(0, 10000) : "（无原文参考，请基于主题信息和网络搜索结果进行创作）"}
---

请开始${isFangxie ? "仿写" : "撰写"}。`;
  }

  async generateWithFallback(analysis, searchResults, articleType, constraints, referenceText = "") {
    try {
      return await this.generate(
        analysis,
        searchResults,
        articleType,
        constraints,
        referenceText
      );
    } catch (err) {
      return `\n[生成失败] ${err.message}\n\n请检查 API Key 是否正确设置，以及网络连接是否正常。`;
    }
  }
}
