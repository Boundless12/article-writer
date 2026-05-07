/**
 * 文章分析生成器 - 前端逻辑
 * 支持：粘贴文章 / 上传文件 / 直接输入主题
 * 搜索建议框：用户可查看、修改搜索关键词后再搜索
 */
const API = {
  async analyze(text) {
    const r = await fetch("/api/analyze", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({text}) });
    if (!r.ok) throw new Error((await r.json()).error);
    return r.json();
  },
  async generate(body, signal) {
    const r = await fetch("/api/generate", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body), signal });
    if (!r.ok) throw new Error((await r.json()).error);
    return r.json();
  },
  async generateFromTopic(body, signal) {
    const r = await fetch("/api/generate-from-topic", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body), signal });
    if (!r.ok) throw new Error((await r.json()).error);
    return r.json();
  },
  async search(queries, signal) {
    const r = await fetch("/api/search", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({searchQueries:queries}), signal });
    if (!r.ok) throw new Error((await r.json()).error);
    return r.json();
  },
  async getTypes() {
    const r = await fetch("/api/types");
    return r.json();
  },
};

const state = {
  mode:"paste", analysis:null, originalText:"", topic:"",
  searchQueries:[], searchResults:[],
  articleTypes:{}, articleTypeNames:[],
  waitingTimer:null, abortController:null, waitingDialogActive:false
};

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

/* ======= Init ======= */
(async function init() {
  try {
    const {types,names} = await API.getTypes();
    state.articleTypes = types; state.articleTypeNames = names;
    renderTypeSelect(); renderHelpTypes();
  } catch(e) { console.warn("init:",e); }
  bindEvents();
})();

/* ======= Render helpers ======= */
function esc(s) { const d=document.createElement("div"); d.textContent=s; return d.innerHTML; }
function setText(sel, val) { const el=$(sel); if(el) el.textContent=val; }

function renderTypeSelect() {
  const sel=$("#articleType");
  if(!sel) return;
  sel.innerHTML = state.articleTypeNames.map(t => `<option value="${t}">${t} — ${state.articleTypes[t]?.description||""}</option>`).join("");
}
function renderHelpTypes() {
  const c=$("#helpTypes");
  if(!c) return;
  c.innerHTML = Object.entries(state.articleTypes).map(([n,i]) => `<p><strong>${n}</strong>：${i.description}（${i.typical_length}，${i.style}）</p>`).join("");
}

function renderAnalysis(a) {
  const s=a.basicStats||{}, p=a.paragraphAnalysis||{}, sen=a.sentenceAnalysis||{}, st=a.styleIndicators||{}, struct=a.structure||{};
  setText("#statChars", s.totalChars??"-");
  setText("#statChinese", s.chineseChars??"-");
  setText("#statParas", s.paragraphCount??"-");
  setText("#statSentences", s.sentenceCount??"-");
  setText("#paraAvg", p.avgLength?`${p.avgLength}字`:"-");
  setText("#paraMax", p.maxLength?`${p.maxLength}字`:"-");
  setText("#paraMin", p.minLength?`${p.minLength}字`:"-");
  setText("#sentenceAvg", sen.avgLength?`${sen.avgLength}字`:"-");
  setText("#stylePersona", st.persona??"-");
  setText("#styleJudgment", st.styleJudgment??"-");
  setText("#styleFormal", st?`${st.formalScore}/100`:"-");
  setText("#styleInformal", st?`${st.informalScore}/100`:"-");
  const tc=$("#topicsContainer");
  if(tc) {
    const topics=a.keyTopics||[];
    tc.innerHTML = topics.length ? topics.map(t=>`<span class="topic-tag">${esc(t)}</span>`).join("") : '<span class="no-data">未识别</span>';
  }
  setText("#structType", struct.type??"-");
  setText("#structHeadings", struct.headingLevels?`${struct.headingLevels}级${struct.hasHeadings?"（有小标题）":""}`:"无标题层级");
  const hl=$("#headingsList");
  if(hl) {
    const hd=a.headings||[];
    hl.innerHTML = hd.length ? hd.map(h=>`<div class="heading-item"><span class="level-indent" style="width:${(h.level-1)*16}px"></span>${"#".repeat(h.level)} ${esc(h.text)}</div>`).join("") : '<span class="no-data">未检测到标题</span>';
  }
  const kc=$("#keywordsContainer");
  if(kc) {
    const kw=a.vocabularyAnalysis?.keywords||[];
    kc.innerHTML = kw.length ? kw.map(k=>`<span class="keyword-tag">${esc(k.word)}<span class="keyword-count">${k.count}次</span></span>`).join("") : '<span class="no-data">-</span>';
  }
}

/* ======= Step nav ======= */
function goToStep(n) {
  $$(".step-section").forEach(s=>s.classList.remove("active"));
  const sec=$(`#step-${n}`);
  if(sec) sec.classList.add("active");
  $$(".step").forEach(s=>s.classList.remove("active"));
  const se=document.querySelector(`.step[data-step="${n}"]`);
  if(se) se.classList.add("active");
}

/* ======= Toast ======= */
function showToast(msg, dur=2500) {
  $$(".toast").forEach(t=>t.remove());
  const t=document.createElement("div"); t.className="toast"; t.textContent=msg;
  document.body.appendChild(t);
  setTimeout(()=>{if(t.parentNode)t.remove();}, dur);
}

/* ======= Waiting Dialog ======= */
function showWaitingDialog(onAbort) {
  if(state.waitingDialogActive) return;
  state.waitingDialogActive=true;
  const ov=document.createElement("div"); ov.className="modal"; ov.style.display="flex";
  ov.innerHTML=`
    <div class="modal-overlay"></div>
    <div class="modal-content" style="width:420px;text-align:center">
      <div class="modal-body" style="padding:32px 24px">
        <div style="font-size:40px;margin-bottom:12px;color:#f59e0b">&#9200;</div>
        <h3 style="margin-bottom:8px;font-size:16px">操作已执行超过 1 分钟</h3>
        <p style="color:#64748b;font-size:13px;margin-bottom:20px">网络搜索或 AI 生成可能需要更长时间，<br>是否继续等待？</p>
        <div style="display:flex;gap:12px;justify-content:center">
          <button class="btn btn-secondary" id="waitContinueBtn" style="padding:10px 24px">继续等待</button>
          <button class="btn btn-primary" id="waitAbortBtn" style="padding:10px 24px;background:#ef4444;color:#fff">中止操作</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(ov);
  ov.querySelector("#waitAbortBtn").addEventListener("click", ()=>{ cleanup(); onAbort(); });
  ov.querySelector("#waitContinueBtn").addEventListener("click", cleanup);
  ov.querySelector(".modal-overlay").addEventListener("click", cleanup);
  function cleanup() { state.waitingDialogActive=false; if(ov.parentNode) ov.remove(); }
}
function hideWaitingDialog() {
  state.waitingDialogActive=false;
  $$(".modal").forEach(m=>{ if(m.querySelector("#waitContinueBtn")) m.remove(); });
}

/* ======= Cancel button ======= */
function showCancelBtn(onCancel) {
  let btn=$("#cancelGenBtn");
  if(!btn) {
    btn=document.createElement("button"); btn.id="cancelGenBtn"; btn.className="btn";
    btn.style.cssText="background:#ef4444;color:#fff"; btn.textContent="取消";
    const p=$("#generateBtn")?.parentElement;
    if(p) p.appendChild(btn);
  }
  btn.style.display="inline-flex"; btn.onclick=onCancel;
}
function hideCancelBtn() { const b=$("#cancelGenBtn"); if(b) b.style.display="none"; }

/* ======= Progress ======= */
function showProgress(id, text) {
  const el=$(id);
  if(!el) return;
  el.style.display="flex";
  const span=el.querySelector("span");
  if(span&&text) span.textContent=text;
}
function hideProgress(id) { const el=$(id); if(el) el.style.display="none"; }

function showError(msg) {
  const box=$("#generationError");
  if(box){ box.textContent=msg; box.style.display="block"; box.scrollIntoView({behavior:"smooth",block:"center"}); }
}
function hideError() { const b=$("#generationError"); if(b) b.style.display="none"; }

/* ======= Search Suggestion Box ======= */
function renderSearchSuggestions(queries) {
  state.searchQueries = [...queries];
  const container = $("#suggestionTags");
  if (!container) return;
  container.innerHTML = queries.map((q, i) =>
    `<span class="suggestion-tag">
      ${esc(q)}
      <button class="suggestion-tag-remove" data-index="${i}">&times;</button>
    </span>`
  ).join("");

  // Toggle clear button
  const clearBtn = $("#suggestionClearBtn");
  if (clearBtn) clearBtn.style.display = queries.length > 0 ? "inline-flex" : "none";

  // Bind remove buttons
  container.querySelectorAll(".suggestion-tag-remove").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.index);
      state.searchQueries.splice(idx, 1);
      renderSearchSuggestions(state.searchQueries);
    });
  });
}

function addSearchQuery(query) {
  const q = query.trim();
  if (!q || q.length < 2 || state.searchQueries.includes(q)) return;
  state.searchQueries.push(q);
  renderSearchSuggestions(state.searchQueries);
  $("#suggestionInput").value = "";
}

async function runSearch() {
  if (!state.searchQueries.length) {
    showToast("请至少添加一个搜索词");
    return;
  }

  const btn = $("#suggestionSearchBtn");
  const origText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = "搜索中...";

  // Show progress in the search results area
  const resultsContainer = $("#suggestionResults");
  const resultsList = $("#suggestionResultsList");
  resultsContainer.style.display = "block";
  resultsList.innerHTML = '<div class="search-result-item" style="color:#94a3b8">正在搜索...</div>';
  $("#suggestionResultsCount").textContent = "搜索中...";

  try {
    const res = await API.search(state.searchQueries);
    state.searchResults = res.results || [];

    if (state.searchResults.length) {
      resultsList.innerHTML = state.searchResults.map((r, i) =>
        `<div class="search-result-item">
          <div class="sr-title">${i+1}. ${esc(r.title||"无标题")}</div>
          <div class="sr-snippet">${esc((r.snippet||"").slice(0, 250))}</div>
          ${r.source ? `<div style="font-size:11px;color:#94a3b8;margin-top:2px">来源: ${r.source}</div>` : ""}
        </div>`
      ).join("");
      $("#suggestionResultsCount").textContent = `搜索结果 (${state.searchResults.length}条)`;
      showToast(`搜索完成，找到 ${state.searchResults.length} 条结果`);
    } else {
      resultsList.innerHTML = '<div class="search-result-item" style="color:#94a3b8">未找到相关结果，可尝试修改搜索词重新搜索</div>';
      $("#suggestionResultsCount").textContent = "搜索结果 (0条)";
    }
  } catch (err) {
    resultsList.innerHTML = `<div class="search-result-item" style="color:#ef4444">搜索失败: ${esc(err.message)}</div>`;
    $("#suggestionResultsCount").textContent = "搜索失败";
  } finally {
    btn.disabled = false;
    btn.innerHTML = origText;
  }
}

/* ======= Render Article ======= */
function renderArticle(article, articleType) {
  const c=$("#articleContent");
  if(!c) return;
  let html=article
    .replace(/^### (.+)$/gm,"<h3>$1</h3>")
    .replace(/^## (.+)$/gm,"<h2>$1</h2>")
    .replace(/^# (.+)$/gm,"<h1>$1</h1>")
    .replace(/^- (.+)$/gm,"<li>$1</li>")
    .replace(/(<li>.*(?:\n.*)*<\/li>)/g,m=>`<ul>${m.replace(/\n/g,"")}</ul>`)
    .replace(/^(\d+)\. (.+)$/gm,"<li>$2</li>")
    .replace(/\n\n/g,"</p><p>")
    .replace(/\n/g,"<br>");
  html=`<p>${html}</p>`.replace(/<p><\/p>/g,"");
  c.innerHTML=html;
  setText("#articleMetaType", `类型: ${articleType}`);
  setText("#articleMetaWords", `约 ${article.replace(/[\s\n]/g,"").length} 字`);
  setText("#articleMetaTime", `生成于 ${new Date().toLocaleString("zh-CN")}`);
  c.dataset.raw=article;
}

/* ======= Finish/Cleanup ======= */
function finishGeneration(msg, isFinal) {
  if(state.waitingTimer) { clearTimeout(state.waitingTimer); state.waitingTimer=null; }
  hideWaitingDialog(); state.abortController=null;
  hideProgress("generationProgress"); hideProgress("searchProgress");
  const btn=$("#generateBtn");
  if(btn) { btn.disabled=false; btn.textContent="生成新文章"; }
  hideCancelBtn();
  if(msg&&!isFinal) showToast(msg,3000);
}

/* ======================================================
 *   主流程
 * ====================================================== */

/* --- 分析文章 --- */
async function startAnalysis() {
  const text = $("#articleInput").value;
  if(text.trim().length<10) { showToast("请至少输入10个字符"); return; }
  const btn=$("#analyzeBtn"); btn.disabled=true; btn.textContent="分析中...";
  try {
    const {analysis}=await API.analyze(text);
    state.analysis=analysis; state.originalText=text; state.mode="paste";

    // 显示分析结果
    renderAnalysis(analysis);
    $("#analysisResults").style.display="block";

    // 显示搜索建议框
    const queries = analysis.searchQueries || analysis.keyTopics || [];
    if (queries.length > 0) {
      renderSearchSuggestions(queries);
      $("#searchSuggestionBox").style.display = "block";
      // 勾选了自动搜索则自动执行
      if ($("#autoSearchCheckbox").checked) {
        setTimeout(() => runSearch(), 300);
      }
    }

    goToStep(2);
  } catch(e) { showToast(`分析失败: ${e.message}`); }
  finally { btn.disabled=false; btn.textContent="开始分析"; }
}

/* --- 主题模式 --- */
function startTopicMode() {
  const topic = $("#topicInput").value.trim();
  if(topic.length < 2) { showToast("请输入主题"); return; }
  state.mode = "topic"; state.topic = topic;
  state.analysis = null; state.originalText = "";

  // 为主题生成搜索建议
  const queries = [topic, `${topic} 2026`, `${topic} 趋势`].filter(Boolean);
  renderSearchSuggestions(queries);
  $("#searchSuggestionBox").style.display = "block";
  $("#analysisResults").style.display = "none";

  goToStep(2);
  showToast(`主题已设定："${topic.slice(0,40)}..."`, 2000);
}

/* --- 生成文章 --- */
async function startGeneration() {
  const apiKey = ($("#apiKey").value||"").trim()||undefined;
  const articleType = $("#articleType").value;
  const wordCount = parseInt($("#wordCount").value)||0;
  const constraints = {};
  if(wordCount>0) constraints.wordCount=wordCount;
  if($("#styleReq").value.trim()) constraints.styleReq=$("#styleReq").value.trim();
  if($("#keywords").value.trim()) constraints.keywords=$("#keywords").value.trim();
  if($("#formatReq").value.trim()) constraints.formatReq=$("#formatReq").value.trim();
  if($("#customReq").value.trim()) constraints.custom=$("#customReq").value.trim();

  if(state.mode !== "topic" && !state.analysis) { showToast("请先分析文章"); return; }

  hideError(); hideWaitingDialog();
  if(state.waitingTimer) { clearTimeout(state.waitingTimer); state.waitingTimer=null; }
  $("#generatedArticle").style.display="none";
  const pa=$("#processingArea"); if(pa) pa.style.display="block";
  hideProgress("generationProgress"); hideProgress("searchProgress");
  $("#searchResults").style.display="none";
  const btn=$("#generateBtn");
  if(btn) { btn.disabled=true; btn.textContent="处理中..."; }

  if(state.abortController) state.abortController.abort();
  state.abortController=new AbortController();
  const signal=state.abortController.signal;
  let aborted=false;

  showCancelBtn(()=>{ aborted=true; state.abortController?.abort(); finishGeneration("操作已取消"); });

  state.waitingTimer=setTimeout(()=>{
    if(!aborted&&!state.waitingDialogActive){
      showWaitingDialog(()=>{ aborted=true; state.abortController?.abort(); finishGeneration("操作已中止"); });
    }
  },60000);

  try {
    if (state.mode === "topic") {
      showProgress("generationProgress", `正在基于主题创作...`);
      if(state.waitingTimer) clearTimeout(state.waitingTimer);
      state.waitingTimer=setTimeout(()=>{
        if(!aborted&&!state.waitingDialogActive) showWaitingDialog(()=>{ aborted=true; state.abortController?.abort(); finishGeneration("操作已中止"); });
      },60000);

      const result = await API.generateFromTopic({ topic:state.topic, articleType, constraints:Object.keys(constraints).length?constraints:undefined, apiKey }, signal);

      if(aborted||signal.aborted) return;
      renderArticle(result.article, articleType);
      $("#generatedArticle").style.display="block";
      if(pa) pa.style.display="none";
      goToStep(3);
      showToast("文章生成完成！");
      return;
    }

    // 文章模式：使用用户确认过的搜索词进行搜索
    if (state.searchQueries.length > 0) {
      showProgress("searchProgress","正在网络检索...");
      try {
        const res = await API.search(state.searchQueries, signal);
        state.searchResults = res.results || [];
        // Show search results in the main area too
        const list=$("#searchResultsList");
        if(list) {
          if(state.searchResults.length) {
            list.innerHTML = state.searchResults.map((r,i)=>`<div class="search-result-item"><div class="sr-title">${i+1}. ${esc(r.title||"无标题")}</div><div class="sr-snippet">${esc((r.snippet||"").slice(0,200))}</div></div>`).join("");
          } else {
            list.innerHTML = '<div class="search-result-item" style="color:#94a3b8">未检索到网络内容</div>';
          }
          $("#searchResults").style.display="block";
        }
      } catch(e) {
        if(e.name==="AbortError") return;
      }
    }

    if(aborted||signal.aborted) return;
    showProgress("generationProgress","AI 正在创作新文章...");
    if(state.waitingTimer) clearTimeout(state.waitingTimer);
    state.waitingTimer=setTimeout(()=>{
      if(!aborted&&!state.waitingDialogActive) showWaitingDialog(()=>{ aborted=true; state.abortController?.abort(); finishGeneration("操作已中止"); });
    },60000);

    const result = await API.generate({
      analysis:state.analysis,
      searchResults:state.searchResults,
      articleType,
      constraints:Object.keys(constraints).length?constraints:undefined,
      referenceText:state.originalText,
      apiKey,
    }, signal);

    if(aborted||signal.aborted) return;
    renderArticle(result.article, articleType);
    $("#generatedArticle").style.display="block";
    if(pa) pa.style.display="none";
    goToStep(3);
    showToast("文章生成完成！");

  } catch(err) {
    if(err.name==="AbortError") return;
    showError(err.message.includes("timeout") ? `生成超时。可尝试减少字数或简化主题。` : `生成失败: ${err.message}`);
  } finally {
    finishGeneration(null, true);
  }
}

/* ======= Events ======= */
function bindEvents() {
  // Input method tabs
  $$(".method-btn").forEach(btn=>{
    btn.addEventListener("click",()=>{
      $$(".method-btn").forEach(b=>b.classList.remove("active"));
      btn.classList.add("active");
      $$(".input-mode").forEach(m=>m.classList.remove("active"));
      const m=$(`#${btn.dataset.method}-mode`);
      if(m) m.classList.add("active");
      state.mode = btn.dataset.method;
    });
  });

  // Char count
  const inp=$("#articleInput");
  if(inp) inp.addEventListener("input",()=>{
    const len=inp.value.replace(/\s/g,"").length;
    setText("#charCount",`${len} 字`);
    const btn=$("#analyzeBtn");
    if(btn) btn.disabled=len<10;
  });

  // Topic input
  const topicInput=$("#topicInput");
  if(topicInput) topicInput.addEventListener("input",()=>{
    const btn=$("#topicStartBtn");
    if(btn) btn.disabled=topicInput.value.trim().length<2;
  });

  // File inputs
  $("#fileInput")?.addEventListener("change",e=>{if(e.target.files[0])readFile(e.target.files[0]);});
  const dz=$("#dropZone"), dfi=$("#dropFileInput");
  if(dz&&dfi){
    dz.addEventListener("click",()=>dfi.click());
    dz.addEventListener("dragover",e=>{e.preventDefault();dz.classList.add("drag-over");});
    dz.addEventListener("dragleave",()=>dz.classList.remove("drag-over"));
    dz.addEventListener("drop",e=>{e.preventDefault();dz.classList.remove("drag-over");if(e.dataTransfer.files[0])readFile(e.dataTransfer.files[0]);});
    dfi.addEventListener("change",e=>{if(e.target.files[0])readFile(e.target.files[0]);});
  }

  // Analyze
  $("#analyzeBtn")?.addEventListener("click",startAnalysis);
  if(inp) inp.addEventListener("keydown",e=>{
    const btn=$("#analyzeBtn");
    if(e.ctrlKey&&e.key==="Enter"&&btn&&!btn.disabled){ e.preventDefault(); startAnalysis(); }
  });

  // Topic start
  $("#topicStartBtn")?.addEventListener("click", startTopicMode);

  // Navigation
  $("#backToStep1Btn")?.addEventListener("click",()=>goToStep(1));
  $("#backToStep2Btn")?.addEventListener("click",()=>goToStep(2));

  // Search suggestion box
  $("#suggestionAddBtn")?.addEventListener("click", () => addSearchQuery($("#suggestionInput").value));
  $("#suggestionInput")?.addEventListener("keydown", e => { if(e.key==="Enter") addSearchQuery(e.target.value); });
  $("#suggestionSearchBtn")?.addEventListener("click", runSearch);
  $("#suggestionReseekBtn")?.addEventListener("click", runSearch);
  $("#suggestionClearBtn")?.addEventListener("click", () => { state.searchQueries = []; renderSearchSuggestions([]); });

  // Generate
  $("#generateBtn")?.addEventListener("click", startGeneration);

  // Regenerate
  $("#regenerateBtn")?.addEventListener("click",()=>{
    $("#generatedArticle").style.display="none"; hideError();
    if(state.mode==="topic") goToStep(2); else startGeneration();
  });

  // Copy / Download
  $("#copyBtn")?.addEventListener("click",()=>{
    const raw=$("#articleContent")?.dataset?.raw||$("#articleContent")?.textContent||"";
    navigator.clipboard.writeText(raw).then(()=>showToast("已复制到剪贴板")).catch(()=>showToast("复制失败"));
  });
  $("#downloadBtn")?.addEventListener("click",()=>{
    const c=$("#articleContent"); const raw=c?.dataset?.raw||c?.textContent||"";
    const d=$("#articleType")?.value||"文章";
    const b=new Blob([raw],{type:"text/markdown;charset=utf-8"}); const u=URL.createObjectURL(b);
    const a=document.createElement("a"); a.href=u; a.download=`生成文章_${d}_${Date.now()}.md`; a.click();
    URL.revokeObjectURL(u); showToast("下载完成");
  });

  // Help modal
  const hm=$("#helpModal");
  $("#showHelpBtn")?.addEventListener("click",()=>{if(hm)hm.style.display="flex";});
  hm?.querySelector(".modal-close")?.addEventListener("click",()=>hm.style.display="none");
  hm?.querySelector(".modal-overlay")?.addEventListener("click",()=>hm.style.display="none");
  $("#showShortcutsBtn")?.addEventListener("click",()=>showToast("快捷键: Ctrl+Enter 开始分析"));
}

function readFile(file) {
  const reader=new FileReader();
  reader.onload=e=>{
    const text=e.target.result;
    $$(".method-btn").forEach(b=>b.classList.remove("active"));
    document.querySelector('[data-method="paste"]')?.classList.add("active");
    $$(".input-mode").forEach(m=>m.classList.remove("active"));
    $("#paste-mode")?.classList.add("active");
    const inp=$("#articleInput");
    if(inp){
      inp.value=text;
      const len=text.replace(/\s/g,"").length;
      setText("#charCount",`${len} 字`);
      const btn=$("#analyzeBtn");
      if(btn) btn.disabled=len<10;
    }
    const fi=$("#fileInfo"), fn=$("#fileName"), fs=$("#fileSize");
    if(fi&&fn&&fs){ fn.textContent=file.name; fs.textContent=`${(file.size/1024).toFixed(1)} KB`; fi.style.display="flex"; }
  };
  reader.readAsText(file,"UTF-8");
}
