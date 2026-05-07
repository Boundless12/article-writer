/**
 * 文章类型与内容限制配置
 */

export const ARTICLE_TYPES = {
  "新闻评论": {
    description: "对近期新闻事件进行评论分析",
    style: "客观理性，观点鲜明，论据充分",
    structure: "事件概述 → 多角度分析 → 观点总结",
    typical_length: "800-1500字",
  },
  "博客文章": {
    description: "个人或企业博客，分享观点和经验",
    style: "亲切自然，有个人色彩，易读性强",
    structure: "引入话题 → 展开论述 → 总结建议",
    typical_length: "1000-2500字",
  },
  "科技报道": {
    description: "科技领域的新产品、新技术报道",
    style: "专业准确，数据支撑，通俗易懂",
    structure: "背景介绍 → 技术/产品亮点 → 影响分析",
    typical_length: "1200-2000字",
  },
  "学术短文": {
    description: "学术风格的短篇论述文章",
    style: "严谨规范，引用权威，逻辑严密",
    structure: "摘要 → 引言 → 论证 → 结论",
    typical_length: "1500-3000字",
  },
  "产品评测": {
    description: "对产品或服务的体验评测",
    style: "客观公正，细节丰富，体验导向",
    structure: "产品简介 → 外观/功能 → 使用体验 → 优缺点总结",
    typical_length: "1000-2000字",
  },
  "教程指南": {
    description: "手把手教学的操作指南",
    style: "步骤清晰，目标明确",
    structure: "目标说明 → 前置条件 → 步骤分解 → 常见问题",
    typical_length: "800-3000字",
  },
  "行业分析": {
    description: "深入分析行业趋势和竞争格局",
    style: "数据驱动，框架清晰，洞察深刻",
    structure: "行业背景 → 现状分析 → 趋势预测 → 建议",
    typical_length: "2000-4000字",
  },
  "观点论述": {
    description: "针对特定话题阐述观点和立场",
    style: "论点明确，论证有力，有说服力",
    structure: "提出论点 → 正反论证 → 重申观点",
    typical_length: "800-1500字",
  },
  "仿写": {
    description: "严格仿照原文的写作风格、段落结构、句式节奏进行同类主题创作",
    style: "贴近原文风格，保持句式节奏、段落分布、语气口吻一致",
    structure: "严格参照原文结构比例和段落分配",
    typical_length: "参照原文长度",
  },
};

export function getArticleTypeNames() {
  return Object.keys(ARTICLE_TYPES);
}
