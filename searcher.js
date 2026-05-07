/**
 * 网络检索模块 - 多引擎搜索
 * 优先级: Baidu → Zhihu → Bing(中国版) → DuckDuckGo(兜底)
 * 改进：多角度查询、中文搜索友好、快速失败
 */
import axios from "axios";
import * as cheerio from "cheerio";

const DEFAULT_RESULTS = 20;
const SEARCH_TIMEOUT = 8000;

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timeout ${ms}ms`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export class WebSearcher {
  constructor(maxResults = DEFAULT_RESULTS) {
    this.maxResults = maxResults;
    this._aborted = false;
  }

  abort() {
    this._aborted = true;
  }

  /**
   * 主搜索入口：按优先级尝试各引擎
   */
  async search(query) {
    if (this._aborted || !query || query.length < 2) return [];

    // 1. 先试 Baidu（中文搜索首选）
    try {
      const results = await this._searchBaidu(query);
      if (results.length > 0) {
        console.log(`[Search] Baidu "${query.slice(0, 30)}": ${results.length} results`);
        return results;
      }
    } catch (e) {
      console.warn(`[Search] Baidu failed: ${e.message}`);
    }

    if (this._aborted) return [];

    // 2. 再试 Zhihu（中文问答社区，内容质量高）
    try {
      const results = await this._searchZhihu(query);
      if (results.length > 0) {
        console.log(`[Search] Zhihu "${query.slice(0, 30)}": ${results.length} results`);
        return results;
      }
    } catch (e) {
      console.warn(`[Search] Zhihu failed: ${e.message}`);
    }

    if (this._aborted) return [];

    // 3. 再试 Bing（中国版）
    try {
      const results = await this._searchBing(query);
      if (results.length > 0) {
        console.log(`[Search] Bing "${query.slice(0, 30)}": ${results.length} results`);
        return results;
      }
    } catch (e) {
      console.warn(`[Search] Bing failed: ${e.message}`);
    }

    if (this._aborted) return [];

    // 3. DuckDuckGo 兜底
    try {
      const results = await this._searchDuckDuckGo(query);
      if (results.length > 0) return results;
    } catch (e) {
      console.warn(`[Search] DuckDuckGo failed: ${e.message}`);
    }

    return [];
  }

  /**
   * Zhihu 搜索
   */
  async _searchZhihu(query) {
    const url = `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(query)}`;
    const resp = await withTimeout(
      axios.get(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept-Language": "zh-CN,zh;q=0.9",
          "Accept": "text/html,application/xhtml+xml",
          "Cookie": "z_c0=visit",
        },
      }),
      SEARCH_TIMEOUT
    );

    const $ = cheerio.load(resp.data);
    const results = [];

    // Zhihu 搜索结果选择器
    $(".SearchResult-item, .Card").each((i, el) => {
      if (results.length >= this.maxResults) return false;
      const titleEl = $(el).find(".ContentItem-title a, h2 a, .item-title a");
      const snippetEl = $(el).find(".RichText, .content");
      const title = titleEl.text().trim();
      const link = titleEl.attr("href") || "";
      const snippet = snippetEl.text().trim();
      if (title && link) {
        // 知乎返回的相对路径转绝对路径
        const fullLink = link.startsWith("http") ? link : `https://www.zhihu.com${link}`;
        results.push({ title, snippet: snippet || title, link: fullLink, source: "zhihu" });
      }
    });

    return results;
  }

  /**
   * Bing 中国版搜索
   */
  async _searchBing(query) {
    const url = `https://cn.bing.com/search?q=${encodeURIComponent(query)}&count=${this.maxResults}&mkt=zh-CN`;
    const resp = await withTimeout(
      axios.get(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
          "Accept": "text/html,application/xhtml+xml",
        },
      }),
      SEARCH_TIMEOUT
    );

    const $ = cheerio.load(resp.data);
    const results = [];

    // Bing 搜索结果选择器
    $(".b_algo").each((i, el) => {
      if (results.length >= this.maxResults) return false;
      const titleEl = $(el).find("h2 a");
      const snippetEl = $(el).find(".b_caption p");
      const title = titleEl.text().trim();
      const link = titleEl.attr("href") || "";
      const snippet = snippetEl.text().trim();
      if (title && link) {
        results.push({ title, snippet: snippet || title, link, source: "bing" });
      }
    });

    return results;
  }

  /**
   * 百度搜索
   */
  async _searchBaidu(query) {
    const url = `https://www.baidu.com/s?wd=${encodeURIComponent(query)}&rn=${this.maxResults}`;
    const resp = await withTimeout(
      axios.get(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept-Language": "zh-CN,zh;q=0.9",
          "Accept": "text/html,application/xhtml+xml",
        },
      }),
      SEARCH_TIMEOUT
    );

    const $ = cheerio.load(resp.data);
    const results = [];

    // 百度搜索结果选择器
    $(".result, .c-container").each((i, el) => {
      if (results.length >= this.maxResults) return false;
      const titleEl = $(el).find("h3 a, .t a");
      const snippetEl = $(el).find(".c-abstract, .content-right_8Zs40, .c-span-last");
      const title = titleEl.text().trim();
      const link = titleEl.attr("href") || "";
      const snippet = snippetEl.text().trim() || title;
      if (title && link) {
        results.push({ title, snippet, link, source: "baidu" });
      }
    });

    return results;
  }

  /**
   * DuckDuckGo 兜底搜索
   */
  async _searchDuckDuckGo(query) {
    let searchApi;
    try {
      const mod = await import("duckduckgo-search");
      searchApi = mod.default || mod;
      if (searchApi.logger && !searchApi.logger.warning) {
        searchApi.logger.warning = searchApi.logger.warn || console.warn;
      }
    } catch {
      return [];
    }

    const results = [];
    try {
      const generator = searchApi.text(query, "zh-cn", "moderate");
      const iterator = generator[Symbol.asyncIterator]();
      let done = false;
      while (!done && !this._aborted && results.length < this.maxResults) {
        const next = await withTimeout(iterator.next(), 6000);
        done = next.done;
        if (next.value) {
          results.push({
            title: next.value.title || "",
            snippet: next.value.body || "",
            link: next.value.href || "",
            source: "duckduckgo",
          });
        }
      }
    } catch {
      // silent fail
    }
    return results;
  }

  /**
   * 多角度搜索：根据分析生成的查询列表进行搜索
   */
  async searchRelated(queries = [], title = "") {
    if (this._aborted) return [];

    // 去重查询列表
    const allQueries = [...new Set([title, ...queries].filter(Boolean))];
    const allResults = [];
    const seenUrls = new Set();

    for (const q of allQueries) {
      if (this._aborted || allResults.length >= this.maxResults) break;
      await sleep(300); // 避免请求过快被限
      try {
        const results = await this.search(q);
        for (const r of results) {
          if (r.link && !seenUrls.has(r.link)) {
            seenUrls.add(r.link);
            allResults.push(r);
            if (allResults.length >= this.maxResults) break;
          }
        }
      } catch {
        // continue
      }
    }

    return allResults.slice(0, this.maxResults);
  }
}

export async function searchAndSummarize(queries = [], title = "", maxResults = DEFAULT_RESULTS) {
  const searcher = new WebSearcher(maxResults);
  return searcher.searchRelated(queries, title);
}
