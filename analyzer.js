/**
 * 文章分析模块 - 深度分析文章的结构、风格、主题和核心意义
 * 改进：基于语义的主题提取和搜索词生成
 */

export class ArticleAnalyzer {
  constructor(text) {
    this.rawText = text;
    this.lines = text.trim().split("\n");
    this._analysis = null;
  }

  analyze() {
    if (this._analysis) return this._analysis;

    const paragraphs = this._extractParagraphs();
    const sentences = this._extractSentences();
    const title = this._extractTitle();
    const headings = this._extractHeadings();

    this._analysis = {
      title,
      headings,
      basicStats: this._basicStats(paragraphs, sentences),
      paragraphAnalysis: this._paragraphAnalysis(paragraphs),
      sentenceAnalysis: this._sentenceAnalysis(sentences),
      vocabularyAnalysis: this._vocabularyAnalysis(),
      styleIndicators: this._detectStyle(paragraphs, sentences),
      keyTopics: this._extractTopics(),
      coreSubject: this._extractCoreSubject(title),
      entities: this._extractEntities(),
      structure: this._analyzeStructure(headings, paragraphs),
      searchQueries: [],
    };

    // 基于核心意义生成搜索查询
    this._analysis.searchQueries = this._generateSearchQueries(
      this._analysis.coreSubject,
      this._analysis.keyTopics,
      this._analysis.entities,
      title
    );

    return this._analysis;
  }

  // === 原有分析方法保持不变 ===

  _extractParagraphs() {
    const raw = this.rawText.trim();
    const blocks = raw.split(/\n\s*\n/);
    return blocks.filter((b) => b.trim().length > 20).map((b) => b.trim());
  }

  _extractSentences() {
    const text = this.rawText.replace(/\n/g, " ");
    const parts = text.split(/(?<=[。！？.!?])\s*/);
    return parts.filter((s) => s.trim().length > 5).map((s) => s.trim());
  }

  _extractTitle() {
    for (const line of this.lines) {
      const s = line.trim();
      const m = s.match(/^#\s+(.+)/);
      if (m) return m[1];
    }
    const first = this.lines[0]?.trim();
    if (first && first.length < 80) return first;
    return "";
  }

  _extractHeadings() {
    const headings = [];
    for (const line of this.lines) {
      const s = line.trim();
      const m = s.match(/^(#{1,4})\s+(.+)/);
      if (m) headings.push({ level: m[1].length, text: m[2] });
    }
    return headings;
  }

  _basicStats(paragraphs, sentences) {
    const chineseChars = (this.rawText.match(/[一-鿿]/g) || []).length;
    const words = (this.rawText.match(/[\w]+/g) || []).length;
    return {
      totalChars: this.rawText.trim().length,
      chineseChars,
      wordCount: words,
      paragraphCount: paragraphs.length,
      sentenceCount: sentences.length,
    };
  }

  _paragraphAnalysis(paragraphs) {
    if (!paragraphs.length) return {};
    const lengths = paragraphs.map((p) => p.length);
    const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    return {
      avgLength: Math.round(avg * 10) / 10,
      maxLength: Math.max(...lengths),
      minLength: Math.min(...lengths),
    };
  }

  _sentenceAnalysis(sentences) {
    if (!sentences.length) return {};
    const lengths = sentences.map((s) => s.length);
    const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    return {
      avgLength: Math.round(avg * 10) / 10,
      maxLength: Math.max(...lengths),
      minLength: Math.min(...lengths),
      shortRatio: `${Math.round((lengths.filter((l) => l <= 20).length / lengths.length) * 100)}%`,
      longRatio: `${Math.round((lengths.filter((l) => l >= 50).length / lengths.length) * 100)}%`,
    };
  }

  _vocabularyAnalysis() {
    const matches = this.rawText.match(/[一-鿿]{2,4}/g) || [];
    const freq = {};
    for (const w of matches) freq[w] = (freq[w] || 0) + 1;
    const common = new Set(["一个","可以","这个","那个","我们","他们","它们","因为","所以","但是","而且","如果","虽然","没有","不是","非常","什么","如何","通过","进行","以及","用于","就是","还是","或者","关于","这些","那些","一些","已经","可能","需要","应该","能够","其中","之后","之后","之间"]);
    const keywords = Object.entries(freq).filter(([w, c]) => c > 2 && !common.has(w)).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([word, count]) => ({ word, count }));
    return { keywords, diversity: `${Object.keys(freq).length}个不同词组（2-4字）` };
  }

  _detectStyle(paragraphs, sentences) {
    const text = this.rawText;
    const firstPerson = (text.match(/我[们]?|笔者|本文/g) || []).length;
    const secondPerson = (text.match(/你[们]?|您/g) || []).length;
    const questions = (text.match(/[吗么呢？?]/g) || []).length;
    const exclamations = (text.match(/[！!]/g) || []).length;
    const citations = (text.match(/[""](.+?)[""]|「(.+?)」|据(.+?)称|研究(.+?)表明|专家(.+?)表示/g) || []).length;
    const dataPoints = (text.match(/\d+[%％成]|\d+\.\d+|[百千万亿]\d*/g) || []).length;
    const connectors = (text.match(/然而|但是|因此|此外|另外|一方面|另一方面|首先|其次|最后|总之|综上所述/g) || []).length;

    const totalPara = paragraphs.length || 1;
    let persona;
    if (firstPerson / totalPara > 0.5) persona = "第一人称(个人视角)";
    else if (secondPerson / totalPara > 0.3) persona = "第二人称(对话式)";
    else persona = "第三人称(客观叙述)";

    const formal = Math.min(100, citations * 5 + dataPoints * 3 + connectors * 3);
    const informal = Math.min(100, firstPerson * 2 + questions + exclamations * 3);

    return {
      persona,
      firstPersonCount: firstPerson,
      questionCount: questions,
      citationCount: citations,
      dataPointCount: dataPoints,
      connectorCount: connectors,
      formalScore: formal,
      informalScore: informal,
      styleJudgment: formal > informal ? "正式/专业" : "通俗/口语化",
    };
  }

  _extractTopics() {
    const text = this.rawText;
    const results = [];
    const seen = new Set();

    function isFragment(k) {
      // 包含"的"且"的"不在末尾（正常的"的"字短语如"的目的"除外）
      if (k.includes("的") && !k.endsWith("的")) return true;
      // 以"了"、"着"、"过"结尾的动词短语
      if (/[了着过]$/.test(k) && k.length < 6) return true;
      // 纯连词组合
      if (/^[与和以及或但是而况且]$/.test(k)) return true;
      // 包含非内容词的内部结构
      if (/[与和以及或但是]$/.test(k)) return true;
      return false;
    }

    function add(w) {
      let k = w.replace(/\s/g, "");
      if (/^[的与和在以及其这那于而或是但所被把让给对从到由将之]/.test(k)) return;
      if (k.endsWith("的") && k.length > 4) k = k.slice(0, -1);
      if (/[和与以及]$/.test(k) && k.length > 5) k = k.slice(0, -1);
      if (k.length < 3) return;
      if (isFragment(k)) return;
      if (!seen.has(k)) { seen.add(k); results.push(k); }
    }

    // 1. 从标题提取（最可靠）
    const hd = this._extractHeadings();
    for (const h of hd) {
      const words = h.text.match(/[一-鿿]{2,6}/g) || [];
      for (const w of words) if (w.length >= 3) add(w);
    }

    // 2. 领域特定词：匹配常见的技术/行业/学术词汇模式
    const domainPatterns = [
      /[一-鿿]{2,6}(?:技术|系统|平台|模型|算法|引擎|工具|框架|方案|产品)/g,
      /[一-鿿]{2,6}(?:产业|行业|市场|经济|趋势|模式|领域|方向)|(?:趋势|模式|方向)[一-鿿]{2,4}/g,
      /(?:人工|智能|数字|数据|网络| Cloud|AI|GPT|大模型|算法)[一-鿿]{0,4}/g,
      /[一-鿿]{2,4}(?:发展|创新|应用|突破|变革|升级|优化|提升)/g,
      /[一-鿿]{2,6}(?:分析|研究|报告|方案|策略|管理|服务|运营)/g,
    ];
    for (const pattern of domainPatterns) {
      const matches = text.match(pattern) || [];
      for (const m of matches) {
        // Clean up: ensure it starts and ends with Chinese
        const clean = m.replace(/^[^\一-鿿]+|[^\一-鿿]+$/g, "");
        if (clean.length >= 3) add(clean);
      }
    }

    // 3. 中文引号/书名号内的内容（通常是重要概念）
    const quoted = text.match(/[「」『』《》""](.+?)[「」『』《》""]/g) || [];
    for (const q of quoted) {
      const inner = q.replace(/[「」『』《》""]/g, "");
      if (inner.length >= 3 && inner.length <= 20) add(inner);
    }

    // 4. 高频2字词组合 (仅当在足够长的文本中)
    if (text.length > 100) {
      const bigrams = text.match(/[一-鿿]{2}/g) || [];
      const freq = {};
      for (const w of bigrams) freq[w] = (freq[w] || 0) + 1;
      const common = new Set(["一个","可以","这个","那个","我们","他们","它们","因为","所以","但是","而且","如果","虽然","没有","不是","非常","什么","如何","通过","进行","以及","用于","就是","还是","或者","关于","这些","那些","一些","已经","可能","需要","应该","能够","其中","之后","之间","同时","此外","总之","因此","并且","不仅","只有","只是"]);
      const topBi = Object.entries(freq).filter(([w, c]) => c >= 3 && !common.has(w)).sort((a, b) => b[1] - a[1]).slice(0, 5);
      for (const [w] of topBi) add(w);
    }

    return results.slice(0, 8);
  }

  // === 新增：核心意义分析 ===

  /**
   * 提取文章的核心主题/领域
   * 改进：综合标题、首段、标题结构、高频词分析
   */
  _extractCoreSubject(title) {
    // 优先级1：标题
    if (title && title.length >= 4 && title.length <= 60) {
      // 去除标题中的修饰词，保留核心
      return title.replace(/^(?:关于|浅谈|论|从|以).{0,4}(?:看|说起|出发|角度)/, "").trim();
    }

    // 优先级2：第一个段落的开头（通常点明主题），截取前30字
    const firstPara = this._extractParagraphs()[0] || "";
    const firstSentence = firstPara.split(/[。！？]/)[0] || "";
    if (firstSentence.length >= 8 && firstSentence.length <= 80) {
      return firstSentence.slice(0, 30);
    }

    // 优先级3：从高频名词中提取核心主题
    const words = this.rawText.match(/[一-鿿]{4,6}/g) || [];
    const freq = {};
    for (const w of words) freq[w] = (freq[w] || 0) + 1;

    // 领域/行业词优先（这些通常是核心主题词）
    const domainWords = words.filter(w =>
      /模型|技术|系统|平台|产业|行业|市场|经济|医疗|金融|教育|能源|制造|智能|数字|数据|网络|安全|科技|创新|应用|发展|趋势|管理|服务|产品|模式|战略/g.test(w)
    );
    const domainFreq = {};
    for (const w of domainWords) domainFreq[w] = (domainFreq[w] || 0) + 1;

    const sorted = Object.entries(domainFreq).sort((a, b) => b[1] - a[1]);
    if (sorted.length >= 2) {
      return sorted.slice(0, 2).map(([w]) => w).join("与");
    }
    if (sorted.length === 1) return sorted[0][0];

    // 兜底：从首段提取有意义的前几个词
    const firstWords = firstPara.match(/[一-鿿]{4,6}/g) || [];
    return firstWords.slice(0, 2).join("与") || "未识别";
  }

  /**
   * 提取文中提到的实体（专有名词、产品名、人名、机构名等）
   */
  _extractEntities() {
    const text = this.rawText;

    // 匹配英文专有名词（如 GPT, Claude, ChatGPT等）
    const engWords = text.match(/\b[A-Z][a-zA-Z0-9]{1,20}\b/g) || [];

    // 匹配中文引号内的专有名词
    const quotedCN = text.match(/「(.+?)」|『(.+?)』|《(.+?)》/g) || [];

    // 匹配常见中文实体模式
    const orgPattern = text.match(/[一-鿿]{2,6}(?:公司|集团|研究院|大学|学院|实验室|组织|机构|平台)/g) || [];
    const techPattern = text.match(/[一-鿿]{2,6}(?:系统|模型|技术|工具|算法|框架|软件|平台|方案)/g) || [];
    const namePattern = text.match(/[一-鿿]{2,4}(?:表示|指出|强调|认为|提出|发布)/g) || [];

    // 去重合并
    const all = [...new Set([...engWords, ...orgPattern, ...techPattern, ...namePattern, ...quotedCN])];
    return all.slice(0, 15);
  }

  /**
   * 基于核心意义生成搜索词
   * 直接使用核心主题词和实体，不拆分词组
   */
  _generateSearchQueries(coreSubject, topics, entities, title) {
    const queries = [];
    const added = new Set();

    function addQuery(q) {
      const cleaned = q.replace(/[\s,，、。！？：；]+/g, "").trim();
      if (!cleaned || cleaned.length < 4 || cleaned.length > 20) return;
      if (!added.has(cleaned)) { added.add(cleaned); queries.push(cleaned); }
    }

    // 1. 标题或核心主题
    if (title && title.length >= 4) {
      addQuery(title);
    } else if (coreSubject && coreSubject !== "未识别") {
      addQuery(coreSubject);
    }

    // 2. 核心主题 + 关键修饰（整体词组，不拆分）
    if (coreSubject && coreSubject !== "未识别") {
      const subjectClean = coreSubject.replace(/[\s,，、。！？：；]+/g, "");
      if (subjectClean.length >= 4 && subjectClean.length <= 20) {
        addQuery(subjectClean);
      }
    }

    // 3. 实体关键词（GPT、Claude 等专有名词）
    const cleanEntities = entities
      .map(e => e.replace(/[「」『』《》""]/g, ""))
      .filter(e => /[A-Z]/.test(e) || (e.length >= 4 && e.length <= 15));
    for (const e of cleanEntities.slice(0, 3)) {
      addQuery(e);
    }

    // 4. 质量好的主题词（直接使用，不拆分）
    const qualityTopics = topics.filter(t => t.length >= 4 && t.length <= 15);
    for (const topic of qualityTopics.slice(0, 3)) {
      addQuery(topic);
    }

    // 5. 补充带年份的查询
    const bestQuery = queries[0] || "";
    if (bestQuery && bestQuery.length <= 12) {
      addQuery(`${bestQuery} 2026`);
    }

    return queries.slice(0, 8);
  }

  _analyzeStructure(headings, paragraphs) {
    let structureType;
    if (headings.length >= 2) structureType = "总分总(带小标题)";
    else if (paragraphs.length <= 3) structureType = "短篇/三段式";
    else if (paragraphs.length <= 6) structureType = "中篇多段式";
    else structureType = "长篇/深度文章";

    return {
      type: structureType,
      headingLevels: headings.length,
      hasHeadings: headings.length > 0,
    };
  }
}

export function summarizeAnalysis(analysis) {
  const s = analysis.basicStats;
  const p = analysis.paragraphAnalysis;
  const sen = analysis.sentenceAnalysis;
  const style = analysis.styleIndicators;
  const topics = analysis.keyTopics;
  const queries = analysis.searchQueries;

  return `
【原文分析摘要】
- 字数: ${s.chineseChars}字 | 段落: ${s.paragraphCount}段 | 句子: ${s.sentenceCount}句
- 段落特征: 平均${p.avgLength || "?"}字/段
- 句式特征: 平均${sen.avgLength || "?"}字/句, 短句${sen.shortRatio || "?"}, 长句${sen.longRatio || "?"}
- 风格判定: ${style.styleJudgment} (${style.persona})
- 结构类型: ${analysis.structure.type}
- 核心主题: ${analysis.coreSubject || "未识别"}
- 核心主题词: ${topics.slice(0, 5).join(", ") || "未识别"}
- 搜索查询: ${queries.slice(0, 4).join(" | ") || "未生成"}
`;
}
