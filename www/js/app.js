/**
 * UI 交互逻辑（优化版）
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let currentResult = null;
  let currentAiAnalysis = null;
  let chatHistory = [];          // 对话历史 [{role,content}]
  let chatAnalysis = null;       // 对话中最新一次结构化原因分析
  const HISTORY_KEY = 'eightd_history';
  const DRAFT_KEY = 'eightd_draft';

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function toast(msg, isError) {
    const t = $('toast'); t.textContent = msg;
    t.className = 'toast' + (isError ? ' error' : '');
    t.style.display = 'block';
    setTimeout(() => { t.style.display = 'none'; }, 2600);
  }
  function switchTab(name) {
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab-page').forEach(p => p.classList.toggle('active', p.id === 'page-' + name));
  }

  /* ---------- 报告渲染 ---------- */
  function sideBlockHtml(side, cls) {
    const items = side.items.map((it, i) => `
      <div class="cause-item ${it.source === 'user' ? 'user' : ''}">
        <span class="cause-idx">${i + 1}</span>
        <span class="cause-m">${esc(it.mName)}${it.source === 'user' ? '<span class="user-badge">用户</span>' : ''}</span>
        <span>${esc(it.cause)}</span>
      </div>`).join('');
    return `<div class="side ${cls}"><h4><span class="dot"></span>${esc(side.label)}</h4>${items}</div>`;
  }
  function actionListHtml(list) {
    return '<ul class="action-list">' + list.map((a, i) =>
      `<li><span class="n">${i + 1}</span><span>${esc(typeof a === 'string' ? a : a.text)}</span></li>`).join('') + '</ul>';
  }
  function render(result) {
    currentResult = result;
    const r = result.report, m = result.meta;
    const infoRows = [
      ['报告编号', m.reportNo, '公司', m.company],
      ['客户', m.customer, '责任部门', m.department],
      ['产品/型号', [m.product, m.model].filter(Boolean).join(' / '), '批次', m.batch],
      ['数量', m.quantity, '发现日期', m.date],
      ['严重度', m.severity, '完成期限', m.dueDate],
      ['组长', m.leader, '团队成员', m.team]
    ].map(row => `<tr><th>${esc(row[0])}</th><td>${esc(row[1] || '-')}</td><th>${esc(row[2])}</th><td>${esc(row[3] || '-')}</td></tr>`).join('');

    $('result').innerHTML = `
      <div class="summary-bar">
        <span class="tag cat">${esc(result.defect.category)}</span>
        ${result.aiSource ? `<span class="tag ai">🤖 AI 分析${esc(result.aiSource.model ? ' · ' + result.aiSource.model : '')}</span>` : ''}
        <span class="tag meta">编号：${esc(m.reportNo)}</span>
        <span class="tag time">${esc(result.generatedAt)}</span>
      </div>
      <table class="info-table"><tbody>${infoRows}</tbody></table>
      <div class="d-block">
        <div class="d-head"><span class="d-code">D0</span> 准备 &nbsp;|&nbsp; D1 团队</div>
        <div class="d-body"><p>${esc(r.d0)}</p><p>${esc(r.d1)}</p></div>
      </div>
      <div class="d-block">
        <div class="d-head"><span class="d-code">D2</span> 问题描述（5W2H）</div>
        <div class="d-body">${r.d2.map(x => `<p>• ${esc(x)}</p>`).join('')}</div>
      </div>
      <div class="d-block">
        <div class="d-head"><span class="d-code">D3</span> 临时遏制措施</div>
        <div class="d-body"><p>${esc(r.d3)}</p></div>
      </div>
      <div class="d-block">
        <div class="d-head"><span class="d-code">D4</span> 根本原因分析（发生面 / 流出面）</div>
        <div class="d-body">
          <div class="side-grid">${sideBlockHtml(r.d4.occurrence, 'occ')}${sideBlockHtml(r.d4.escape, 'esc')}</div>
          <p class="sub-title">5Why 追根究底</p>
          <ol class="why-list">${r.d4.whyChain.map(w => `<li>${esc(w)}</li>`).join('')}</ol>
          <div class="note">D4 是 8D 核心：未找到根本原因不得进入 D5。须以数据/事实验证每一层原因。</div>
        </div>
      </div>
      <div class="d-block">
        <div class="d-head"><span class="d-code">D5</span> 永久纠正措施（发生面对策 / 流出面对策）</div>
        <div class="d-body">
          <div class="side-grid">
            <div class="side occ"><h4><span class="dot"></span>发生面对策</h4>${actionListHtml(r.d5.occurrence)}</div>
            <div class="side esc"><h4><span class="dot"></span>流出面对策</h4>${actionListHtml(r.d5.escape)}</div>
          </div>
          ${m.dueDate ? `<p class="note">完成期限：${esc(m.dueDate)}</p>` : ''}
        </div>
      </div>
      <div class="d-block">
        <div class="d-head"><span class="d-code">D6</span> 实施与验证</div>
        <div class="d-body"><p>${esc(r.d6)}</p></div>
      </div>
      <div class="d-block">
        <div class="d-head"><span class="d-code">D7</span> 防止再发生（后续改善）</div>
        <div class="d-body">${actionListHtml(r.d7)}</div>
      </div>
      <div class="d-block">
        <div class="d-head"><span class="d-code">D8</span> 团队总结与表彰</div>
        <div class="d-body"><p>${esc(r.d8)}</p></div>
      </div>
      <div class="d-block viz-in-report">
        <div class="d-head"><span class="d-code">📊</span> 根因可视化（鱼骨图 / 5Why 阶梯）</div>
        <div class="d-body">
          <div class="report-viz">${Viz.fishboneSVG(result.problem, fishboneGroups(result))}</div>
          <div class="report-viz">${Viz.whyLadderSVG(result.report.d4.whyChain)}</div>
        </div>
      </div>
      ${result.evidence && result.evidence.length ? `<div class="d-block"><div class="d-head"><span class="d-code">📷</span> 证据图片（${result.evidence.length}）</div>
        <div class="d-body"><div class="evidence-report">${result.evidence.map((src,i) => `<img src="${src}" alt="证据${i+1}">`).join('')}</div></div></div>` : ''}
      <div class="sign-table">
        <div><span>编制</span><b>${esc(m.signMaker || '________')}</b></div>
        <div><span>审核</span><b>${esc(m.signChecker || '________')}</b></div>
        <div><span>批准</span><b>${esc(m.signApprover || '________')}</b></div>
      </div>
      ${m.attachment ? `<p class="note">附件：${esc(m.attachment)}</p>` : ''}
      <div class="note">本报告由规则引擎依据内置知识库生成，所有结论须由质量工程师结合现场数据核实、授权后生效。</div>
    `;
    $('result').style.display = 'block';
    $('empty').style.display = 'none';
  }

  /* ---------- 输入收集 ---------- */
  const FIELDS = ['reportNo','company','department','customer','date','severity','problem','product','model','batch',
    'quantity','leader','dueDate','team','causes','occActions','escActions','containment','verification',
    'signMaker','signChecker','signApprover','attachment',
    'w_what','w_where','w_when','w_who','w_why','w_how','w_howMuch'];
  let currentEvidence = [];
  function collectInput() {
    const o = {}; FIELDS.forEach(f => { o[f] = $(f) ? $(f).value : ''; });
    o.w2h = {
      what: $('w_what').value, where: $('w_where').value, when: $('w_when').value,
      who: $('w_who').value, why: $('w_why').value, how: $('w_how').value, howMuch: $('w_howMuch').value
    };
    o.evidence = currentEvidence.slice();
    // 保留 AI 分析结果与审批状态
    if (currentAiAnalysis) o.aiAnalysis = currentAiAnalysis;
    if (currentResult && currentResult.approval) o.approval = currentResult.approval;
    return o;
  }
  function fillInput(data) {
    FIELDS.forEach(f => { if ($(f) && data[f] != null) $(f).value = data[f]; });
    const w = data.w2h || {};
    const map = { w_what:'what', w_where:'where', w_when:'when', w_who:'who', w_why:'why', w_how:'how', w_howMuch:'howMuch' };
    Object.keys(map).forEach(id => { if ($(id) && w[map[id]] != null) $(id).value = w[map[id]]; });
    if (Array.isArray(data.evidence)) { currentEvidence = data.evidence.slice(); renderEvidence(); }
  }

  /* ---------- 生成 ---------- */
  $('btnAnalyze').addEventListener('click', function () {
    const input = collectInput();
    if (!input.problem.trim()) { toast('请先填写客户反馈问题', true); switchTab('input'); $('problem').focus(); return; }
    const result = Engine.analyze(input);
    if (!result) { toast('分析失败，请检查输入', true); return; }
    render(result);
    $('reviewResult').style.display = 'none'; $('reviewEmpty').style.display = 'block';
    renderProgress(); renderApproval(); renderTools(); renderSimilar();
    switchTab('report');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast('8D 分析已生成');
  });

  $('btnSample').addEventListener('click', function () {
    fillInput({
      company: 'XX 精密制造有限公司', department: '质量部', customer: 'XX 客户 IQC',
      date: '2026-12-01', severity: '严重',
      problem: '客户反馈：ABS 外壳表面出现多条划伤，长度约 20mm，位于装配线转运后，客户 IQC 开箱检查时发现 3 台不良。',
      product: 'ABS 外壳 / 装配一线', model: 'X100-A', batch: 'LOT-20261128-02', quantity: '3 台 / 抽检 50 台',
      leader: '张工', dueDate: '2026-12-15', team: '李生产, 王工艺, 陈检验, 刘设备',
      causes: '设备定位块磨损产生毛刺\n外观检验缺少限度样品且抽检比例不足',
      verification: '改善后连续生产 3 批共 1500 件，划伤不良由 2.1% 降至 0，Cpk=1.67',
      signMaker: '张工', signChecker: '质量经理', signApprover: '总经理'
    });
    toast('示例已载入');
  });

  $('btnClear').addEventListener('click', function () {
    FIELDS.forEach(f => { if ($(f)) $(f).value = ''; });
    $('result').style.display = 'none'; $('empty').style.display = 'block';
    $('reviewResult').style.display = 'none'; $('reviewEmpty').style.display = 'block';
    $('aiResultPanel').style.display = 'none'; currentAiAnalysis = null;
    chatHistory = []; if (chatAnalysis) chatAnalysis = null; renderChat();
    currentResult = null; toast('已清空');
  });

  $('btnSaveDraft').addEventListener('click', function () {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(collectInput()));
    toast('草稿已保存到本机');
  });

  /* ---------- 导出 ---------- */
  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function needResult() { if (!currentResult) { toast('请先生成 8D 分析', true); return false; } return true; }
  $('btnCopy').addEventListener('click', function () {
    if (!needResult()) return;
    const text = Engine.toText(currentResult);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('报告文本已复制')).catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  });
  function fallbackCopy(text) {
    const ta = document.createElement('textarea'); ta.value = text;
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('报告文本已复制'); }
    catch (e) { toast('复制失败，请手动选择', true); }
    document.body.removeChild(ta);
  }
  $('btnMd').addEventListener('click', function () {
    if (!needResult()) return;
    download((currentResult.meta.reportNo || '8D') + '.md', Engine.toMarkdown(currentResult), 'text/markdown;charset=utf-8');
    toast('Markdown 已导出');
  });
  $('btnWord').addEventListener('click', function () {
    if (!needResult()) return;
    download((currentResult.meta.reportNo || '8D') + '.doc', Engine.toHtml(currentResult), 'application/msword;charset=utf-8');
    toast('Word 文档已导出');
  });
  $('btnPrint').addEventListener('click', function () { if (needResult()) window.print(); });
  $('btnGoReview').addEventListener('click', function () { if (needResult()) switchTab('review'); });

  /* ---------- AI 内容分析：问题 → 原因与对策 ---------- */
  function aiListHtml(arr, withM) {
    if (!arr || !arr.length) return '<p class="hint">（AI 未返回此项）</p>';
    if (withM) {
      return '<ol>' + arr.map(x => `<li><span class="m-tag">${esc(SIX_M[x.m] ? SIX_M[x.m].name : (x.m || '6M'))}</span>${esc(x.cause)}</li>`).join('') + '</ol>';
    }
    return '<ol>' + arr.map(x => `<li>${esc(x)}</li>`).join('') + '</ol>';
  }
  function renderAiResult(ai, ids) {
    ids = ids || {};
    const metaId = ids.meta || 'aiResultMeta', bodyId = ids.body || 'aiResultBody', panelId = ids.panel || 'aiResultPanel';
    $(metaId).textContent = (ai.category ? ai.category + ' · ' : '') + (ai.model || 'AI 模型');
    $(bodyId).innerHTML = `
      <div class="ai-result-grid">
        <div class="ai-box occ"><h4><span class="dot"></span>发生面原因（为什么发生）</h4>${aiListHtml(ai.occurrence, true)}</div>
        <div class="ai-box esc"><h4><span class="dot"></span>流出面原因（为什么流出）</h4>${aiListHtml(ai.escape, true)}</div>
        <div class="ai-box occ"><h4><span class="dot"></span>发生面对策</h4>${aiListHtml(ai.occActions, false)}</div>
        <div class="ai-box esc"><h4><span class="dot"></span>流出面对策</h4>${aiListHtml(ai.escActions, false)}</div>
      </div>
      <div class="ai-box ai-full"><h4>5Why 追根究底</h4>${aiListHtml(ai.whyChain, false)}</div>
      <div class="ai-box ai-full"><h4>后续改善（D7）</h4>${aiListHtml(ai.improvement, false)}</div>
      <div class="ai-result-grid">
        <div class="ai-box"><h4>D3 临时遏制措施</h4><p>${esc(ai.containment || '（无）')}</p></div>
        <div class="ai-box"><h4>D6 实施与验证</h4><p>${esc(ai.verification || '（无）')}</p></div>
      </div>
      <p class="ai-source-note">由 ${esc(ai.model || 'AI 模型')} 于 ${esc(ai.at || '')} 生成，仅作工程参考，须结合现场数据核实后生效。</p>`;
    $(panelId).style.display = 'block';
  }
  $('btnAiAnalyze').addEventListener('click', async function () {
    const input = collectInput();
    if (!input.problem || !input.problem.trim()) { toast('请先填写客户反馈问题', true); switchTab('input'); $('problem').focus(); return; }
    const cfg = Review.getConfig();
    if (!cfg.apiKey || !cfg.endpoint) { toast('请先在右上角「AI 设置」配置接口与密钥', true); $('btnAiSettings').click(); return; }
    const btn = this; btn.disabled = true; btn.textContent = '🤖 AI 分析中…';
    try {
      const ai = await Review.aiAnalyze(input);
      currentAiAnalysis = ai;
      renderAiResult(ai);
      $('aiResultPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast('AI 分析完成，请查看结果');
    } catch (e) {
      toast(e.message || 'AI 分析失败', true);
    } finally { btn.disabled = false; btn.textContent = '🤖 AI 分析：自动给出原因与对策'; }
  });
  $('btnAiDiscard').addEventListener('click', function () {
    currentAiAnalysis = null; $('aiResultPanel').style.display = 'none';
    toast('已放弃 AI 分析结果');
  });
  function applyAiAnalysis(sourceText) {
    if (!currentAiAnalysis) { toast('请先进行 AI 分析', true); return; }
    const ai = currentAiAnalysis;
    // 第⑥页直接输入的内容：若表单未填问题，自动带入
    if (sourceText && !$('problem').value.trim()) $('problem').value = sourceText;
    // 回填表单，用户可在生成前继续编辑（用户填写优先于 AI）
    const causes = (ai.occurrence || []).map(x => x.cause).concat((ai.escape || []).map(x => x.cause));
    $('causes').value = causes.join('\n');
    $('occActions').value = (ai.occActions || []).join('\n');
    $('escActions').value = (ai.escActions || []).join('\n');
    $('containment').value = ai.containment || '';
    $('verification').value = ai.verification || '';
    if (!$('w_why').value.trim()) $('w_why').value = (ai.whyChain && ai.whyChain[0]) || '';
    const result = Engine.analyze(collectInput());
    if (!result) { toast('生成失败，请检查输入', true); return; }
    render(result); renderProgress(); renderApproval(); renderTools(); renderSimilar();
    $('reviewResult').style.display = 'none'; $('reviewEmpty').style.display = 'block';
    switchTab('report'); window.scrollTo({ top: 0, behavior: 'smooth' });
    toast('已应用 AI 分析并生成 8D 报告');
  }
  $('btnAiApply').addEventListener('click', function () { applyAiAnalysis(); });

  /* ---------- 审查 ---------- */
  function renderReview(data, title, isAi, targetId, emptyId) {
    const color = v => v == null ? '#6b7688' : v >= 85 ? '#2f9e6b' : v >= 60 ? '#d18b1a' : '#e8524a';
    const issues = (data.issues || []).map(i => {
      const lv = { error: ['严重', 'err'], warn: ['警告', 'warn'], info: ['提示', 'info'] }[i.level] || ['提示', 'info'];
      return `<div class="issue ${lv[1]}"><span class="issue-lv">${lv[0]}</span><span class="issue-field">${esc(i.field)}</span><span>${esc(i.msg)}</span>${i.source === 'ai' ? '<span class="ai-tag">AI</span>' : ''}</div>`;
    }).join('');
    const target = $(targetId || 'reviewResult'), empty = $(emptyId || 'reviewEmpty');
    target.innerHTML = `
      <div class="review-card">
        <div class="review-score">
          <div class="score-ring" style="border-color:${color(data.score)}">${data.score == null ? '—' : data.score}</div>
          <div><h3>${esc(title)}</h3><p>${esc(data.summary || '')}</p>
          ${isAi && data.model ? `<p class="hint">模型：${esc(data.model)} · ${esc(data.at || '')}</p>` : ''}
          ${data.counts ? `<p class="hint">严重 ${data.counts.error} · 警告 ${data.counts.warn} · 提示 ${data.counts.info}</p>` : ''}</div>
        </div>
        <div class="issue-list">${issues || '<p class="hint">未发现问题。</p>'}</div>
      </div>`;
    target.style.display = 'block'; if (empty) empty.style.display = 'none';
  }
  $('btnLocalReview').addEventListener('click', function () {
    if (!needResult()) { switchTab('report'); return; }
    renderReview(Review.localReview(currentResult), '本地规则审查', false);
  });
  /* ---------- ⑥ AI 自由对话 ---------- */
  function renderChat() {
    const box = $('chatMessages'), welcome = $('chatWelcome');
    if (!chatHistory.length) { box.innerHTML = ''; welcome.style.display = 'block'; return; }
    welcome.style.display = 'none';
    box.innerHTML = chatHistory.map(m => {
      const isUser = m.role === 'user';
      return `<div class="chat-msg ${isUser ? 'user' : 'ai'}">
        <div class="chat-avatar">${isUser ? '我' : '🤖'}</div>
        <div class="chat-bubble">${isUser ? esc(m.content) : '<span class="chat-tag">AI · ' + esc(m.model || '质量工程师') + '</span><br>' + esc(m.content)}</div>
      </div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
  }
  async function sendChatMessage() {
    const input = $('chatInput'), text = (input.value || '').trim();
    if (!text) { toast('请输入内容', true); input.focus(); return; }
    const cfg = Review.getConfig();
    if (!cfg.apiKey || !cfg.endpoint) { toast('请先在右上角「AI 设置」配置接口与密钥', true); $('btnAiSettings').click(); return; }
    const btn = $('btnChatSend'); btn.disabled = true; btn.textContent = '思考中…';
    chatHistory.push({ role: 'user', content: text });
    renderChat(); input.value = '';
    try {
      const reply = await Review.aiChat(chatHistory.slice(0, -1), text);
      chatHistory.push({ role: 'assistant', content: reply.display, model: reply.model });
      if (reply.analysis) {
        chatAnalysis = reply.analysis;
        chatAnalysis.model = reply.model; chatAnalysis.at = reply.at;
        $('btnChatApply').style.display = 'inline-block';
      }
      renderChat();
    } catch (e) {
      chatHistory.pop();
      renderChat(); input.value = text;
      toast(e.message || 'AI 对话失败', true);
    } finally { btn.disabled = false; btn.textContent = '发送'; }
  }
  $('btnChatSend').addEventListener('click', sendChatMessage);
  $('chatInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
  });
  document.querySelectorAll('.chat-quick .chip').forEach(c => c.addEventListener('click', function () {
    $('chatInput').value = this.getAttribute('data-q') || ''; $('chatInput').focus();
  }));
  $('btnChatReset').addEventListener('click', function () {
    chatHistory = []; chatAnalysis = null;
    $('btnChatApply').style.display = 'none'; renderChat(); toast('已开启新对话');
  });
  $('btnChatApply').addEventListener('click', function () {
    if (!chatAnalysis) { toast('AI 尚未返回结构化分析结果', true); return; }
    const firstUser = (chatHistory.find(m => m.role === 'user') || {}).content || '';
    currentAiAnalysis = chatAnalysis;
    applyAiAnalysis(firstUser);
  });

  /* ---------- 存档 / 历史 ---------- */
  function getHistory() { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { return []; } }
  $('btnSaveReport').addEventListener('click', function () {
    if (!needResult()) return;
    const h = getHistory();
    h.unshift({ id: Date.now(), no: currentResult.meta.reportNo, problem: currentResult.problem,
      category: currentResult.defect.category, at: currentResult.generatedAt,
      input: collectInput(), result: currentResult });
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 50)));
    toast('报告已存档到本机（最多 50 份）');
  });
  $('btnHistory').addEventListener('click', function () {
    const h = getHistory();
    $('historyList').innerHTML = h.length ? h.map(r => `
      <div class="history-item">
        <div><b>${esc(r.no)}</b> <span class="tag cat">${esc(r.category)}</span></div>
        <p>${esc(r.problem.slice(0, 60))}${r.problem.length > 60 ? '…' : ''}</p>
        <small class="hint">${esc(r.at)}</small>
        <div class="history-btns">
          <button class="btn small" data-load="${r.id}" type="button">载入</button>
          <button class="btn small" data-del="${r.id}" type="button">删除</button>
        </div>
      </div>`).join('') : '<p class="hint">暂无历史报告。在「报告审查」页点击「存档此报告」。</p>';
    $('historyModal').style.display = 'flex';
  });
  $('historyList').addEventListener('click', function (e) {
    const load = e.target.getAttribute('data-load'), del = e.target.getAttribute('data-del');
    const h = getHistory();
    if (load) {
      const item = h.find(x => x.id == load);
      if (item) { fillInput(item.input || {}); render(item.result); $('historyModal').style.display = 'none'; switchTab('report'); toast('报告已载入'); }
    } else if (del) {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(h.filter(x => x.id != del)));
      e.target.closest('.history-item').remove(); toast('已删除');
    }
  });

  /* ---------- AI 设置弹窗 ---------- */
  function openAiModal() {
    const cfg = Review.getConfig();
    $('aiPreset').value = cfg.preset || 'openai';
    $('aiEndpoint').value = cfg.endpoint || (Review.PRESETS[cfg.preset || 'openai'] || {}).endpoint || '';
    $('aiModel').value = cfg.model || (Review.PRESETS[cfg.preset || 'openai'] || {}).model || '';
    $('aiKey').value = cfg.apiKey || '';
    $('aiModal').style.display = 'flex';
  }
  $('btnAiSettings').addEventListener('click', openAiModal);
  $('aiModalClose').addEventListener('click', () => $('aiModal').style.display = 'none');
  $('historyModalClose').addEventListener('click', () => $('historyModal').style.display = 'none');
  $('aiPreset').addEventListener('change', function () {
    const p = Review.PRESETS[this.value];
    if (p) { $('aiEndpoint').value = p.endpoint; $('aiModel').value = p.model; }
  });
  function currentCfg() {
    return { preset: $('aiPreset').value, endpoint: $('aiEndpoint').value.trim(), model: $('aiModel').value.trim(), apiKey: $('aiKey').value.trim() };
  }
  $('btnAiSave').addEventListener('click', function () {
    Review.saveConfig(currentCfg()); $('aiModal').style.display = 'none'; toast('AI 设置已保存到本机');
  });
  $('btnAiTest').addEventListener('click', async function () {
    const btn = this; Review.saveConfig(currentCfg());
    btn.disabled = true; btn.textContent = '测试中…';
    try { await Review.testConnection(); toast('连接成功', false); }
    catch (e) { toast(e.message || '连接失败', true); }
    finally { btn.disabled = false; btn.textContent = '测试连接'; }
  });

  /* ================= V3 新增功能 ================= */

  /* ---- 进度看板 ---- */
  const STEPS = [
    { d:'D1', name:'建立团队', desc:'成员/分工/审核人' },
    { d:'D2', name:'描述问题', desc:'5W2H 结构化' },
    { d:'D3', name:'临时遏制', desc:'止损动作/验证' },
    { d:'D4', name:'根因分析', desc:'发生面/流出面/5Why' },
    { d:'D5', name:'永久措施', desc:'对策/责任人/期限' },
    { d:'D6', name:'实施验证', desc:'效果数据/CPK' },
    { d:'D7', name:'预防再发', desc:'标准化/横展' },
    { d:'D8', name:'总结表彰', desc:'经验/关闭' }
  ];
  const PROGRESS_KEY = 'eightd_progress';
  function getProgress() { try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}'); } catch (e) { return {}; } }
  function saveProgress(p) { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); }
  function renderProgress() {
    const p = getProgress();
    const doneCount = STEPS.filter(s => p[s.d]).length;
    $('progressBar').innerHTML = `<span style="width:${doneCount / 8 * 100}%"></span>`;
    $('progressText').textContent = doneCount + ' / 8 完成';
    $('stepCards').innerHTML = STEPS.map(s => {
      const done = !!p[s.d];
      const cls = done ? 'done' : '';
      const state = done ? '已完成' : '未开始';
      return `<div class="step-card ${cls}" data-step="${s.d}">
        <span class="d-badge">${s.d}</span><h4>${s.name}</h4><p>${s.desc}</p>
        <span class="state">${state}</span></div>`;
    }).join('');
    renderDeadline();
  }
  $('stepCards').addEventListener('click', function (e) {
    const card = e.target.closest('.step-card'); if (!card) return;
    const d = card.dataset.step, p = getProgress();
    p[d] = !p[d]; saveProgress(p); renderProgress();
    toast(d + (p[d] ? ' 已标记完成' : ' 已取消完成'));
  });
  function renderDeadline() {
    const el = $('deadlineBanner');
    const due = currentResult && currentResult.meta.dueDate ? currentResult.meta.dueDate : ($('dueDate') ? $('dueDate').value : '');
    if (!due) { el.className = 'deadline-banner none'; el.textContent = '未设置完成期限——设置后将自动显示倒计时与超期预警。'; return; }
    const m = String(due).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) { el.className = 'deadline-banner none'; el.textContent = '完成期限：' + due; return; }
    const target = new Date(+m[1], +m[2] - 1, +m[3]);
    const days = Math.ceil((target - new Date()) / 86400000);
    if (days < 0) { el.className = 'deadline-banner danger'; el.textContent = `⚠ 已超期 ${Math.abs(days)} 天（期限 ${due}）——请立即推进整改闭环。`; }
    else if (days <= 3) { el.className = 'deadline-banner warn'; el.textContent = `⏰ 距期限仅剩 ${days} 天（${due}）——请加快进度。`; }
    else { el.className = 'deadline-banner safe'; el.textContent = `✓ 距完成期限还有 ${days} 天（${due}）。`; }
  }

  /* ---- 质量工具 ---- */
  let currentTool = 'fishbone';
  function fishboneGroups(result) {
    const groups = [];
    const push = (mKey, label) => {
      const items = result.report.d4.occurrence.items.filter(x => x.m === mKey).map(x => x.cause);
      groups.push({ label, items: items.length ? items : ['—'] });
    };
    push('man','人 Man'); push('machine','机 Machine'); push('material','料 Material');
    push('method','法 Method'); push('measurement','测 Measurement'); push('environment','环 Environment');
    return groups;
  }
  function renderTools() {
    const stage = $('toolStage');
    if (!currentResult) { stage.innerHTML = '<p class="hint">请先生成 8D 分析报告</p>'; return; }
    if (currentTool === 'fishbone') {
      stage.innerHTML = Viz.fishboneSVG(currentResult.problem, fishboneGroups(currentResult));
    } else if (currentTool === 'why') {
      stage.innerHTML = Viz.whyLadderSVG(currentResult.report.d4.whyChain);
    } else if (currentTool === 'pareto') {
      const h = getHistory(), counts = {};
      h.forEach(r => { const c = r.category || '未分类'; counts[c] = (counts[c] || 0) + 1; });
      const data = Object.keys(counts).map(k => ({ label:k, value:counts[k] }));
      stage.innerHTML = Viz.paretoSVG(data);
    }
  }
  document.querySelectorAll('.tool-tab').forEach(b => b.addEventListener('click', function () {
    document.querySelectorAll('.tool-tab').forEach(x => x.classList.toggle('active', x === this));
    currentTool = this.dataset.tool; renderTools();
  }));

  /* ---- 审核闭环 ---- */
  function renderApproval() {
    const box = $('approvalBox');
    if (!currentResult) { box.innerHTML = '<p class="hint">请先生成报告</p>'; return; }
    const a = currentResult.approval || { status:'draft', history:[] };
    const label = { draft:'草稿', submitted:'待审核', approved:'已批准', rejected:'已驳回' }[a.status] || '草稿';
    const log = (a.history || []).map(h => `<div>· ${esc(h.time)} — ${esc(h.action)}${h.note ? '：' + esc(h.note) : ''}</div>`).join('');
    box.innerHTML = `<span class="badge ${a.status}">${label}</span>
      <p>${a.status === 'approved' ? '报告已批准，可归档交付。' : a.status === 'rejected' ? '报告被驳回，请按意见修改后重新提交。' : a.status === 'submitted' ? '报告已提交，等待审核。' : '报告为草稿状态，可提交审核。'}</p>
      <div class="approval-log">${log || '<div>暂无审核记录</div>'}</div>`;
    $('btnSubmitApproval').disabled = a.status === 'submitted' || a.status === 'approved';
    $('btnApprove').disabled = a.status !== 'submitted';
    $('btnReject').disabled = a.status !== 'submitted';
  }
  function updateApproval(action, note) {
    if (!currentResult) { toast('请先生成报告', true); return; }
    const a = currentResult.approval || { status:'draft', history:[] };
    a.history = a.history || [];
    a.history.push({ time:new Date().toLocaleString('zh-CN'), action, note:note || '' });
    a.status = action === '提交审核' ? 'submitted' : action === '批准' ? 'approved' : 'rejected';
    currentResult.approval = a;
    renderApproval(); toast('已' + action);
  }
  $('btnSubmitApproval').addEventListener('click', () => updateApproval('提交审核'));
  $('btnApprove').addEventListener('click', () => updateApproval('批准'));
  $('btnReject').addEventListener('click', () => { $('rejectBox').style.display = 'block'; });
  $('btnConfirmReject').addEventListener('click', () => {
    const reason = $('rejectReason').value, note = $('rejectNote').value.trim();
    const full = [reason, note].filter(Boolean).join('：');
    if (!full) { toast('请填写驳回原因', true); return; }
    updateApproval('驳回', full); $('rejectBox').style.display = 'none';
    $('rejectReason').value = ''; $('rejectNote').value = '';
  });

  /* ---- 示范案例库 & 相似推荐 ---- */
  function renderDemos() {
    $('demoList').innerHTML = DEMOS.map(d => `
      <div class="demo-item"><div><h4>${esc(d.title)}</h4><p>${esc(d.category)} · ${esc(d.note)}</p></div>
      <button class="btn small" data-demo="${d.id}" type="button">载入</button></div>`).join('');
  }
  $('demoList').addEventListener('click', function (e) {
    const id = e.target.getAttribute('data-demo'); if (!id) return;
    const d = DEMOS.find(x => x.id === id); if (!d) return;
    fillInput(d.input);
    const result = Engine.analyze(collectInput());
    render(result); renderProgress(); renderApproval(); renderTools(); renderSimilar();
    switchTab('input'); window.scrollTo({ top:0, behavior:'smooth' }); toast('示范案例已载入');
  });
  function renderSimilar() {
    const el = $('similarList'), h = getHistory();
    if (!h.length || !currentResult) { el.innerHTML = '<p class="hint">存档报告后，在此按缺陷类型推荐相似案例。</p>'; return; }
    const cat = currentResult.defect.category;
    const sim = h.filter(r => r.category === cat && r.no !== currentResult.meta.reportNo).slice(0, 5);
    el.innerHTML = sim.length ? sim.map(r => `
      <div class="demo-item"><div><h4>${esc(r.no)}</h4><p>${esc(r.problem.slice(0,50))}…</p></div>
      <button class="btn small" data-sim="${r.id}" type="button">查看</button></div>`).join('')
      : '<p class="hint">暂无相同类型的历史案例。</p>';
  }
  $('similarList').addEventListener('click', function (e) {
    const id = e.target.getAttribute('data-sim'); if (!id) return;
    const h = getHistory(), r = h.find(x => x.id == id);
    if (r) { fillInput(r.input || {}); render(r.result); renderProgress(); renderApproval(); renderTools(); switchTab('report'); toast('历史案例已载入'); }
  });

  /* ---- 多媒体证据 ---- */
  function renderEvidence() {
    $('evidenceList').innerHTML = currentEvidence.map((src, i) => `
      <div class="evidence-item"><img src="${src}" alt="证据${i+1}"><button class="del" data-del-ev="${i}" type="button">×</button></div>`).join('');
  }
  $('btnAddEvidence').addEventListener('click', () => $('evidenceInput').click());
  $('evidenceInput').addEventListener('change', function () {
    const files = Array.from(this.files || []).filter(f => /^image\//.test(f.type));
    if (!files.length) return;
    let pending = files.length;
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const max = 720, scale = Math.min(1, max / Math.max(img.width, img.height));
          const cv = document.createElement('canvas');
          cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          currentEvidence.push(cv.toDataURL('image/jpeg', 0.7));
          if (--pending === 0) { renderEvidence(); toast('已添加 ' + files.length + ' 张证据图片'); }
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
    this.value = '';
  });
  $('evidenceList').addEventListener('click', function (e) {
    const i = e.target.getAttribute('data-del-ev'); if (i == null) return;
    currentEvidence.splice(+i, 1); renderEvidence(); toast('已删除证据');
  });

  /* ---- 保存报告时也存审批与进度 ---- */
  const origSave = $('btnSaveReport');
  // 存档逻辑已存在，这里在存档后刷新相似列表
  origSave.addEventListener('click', () => setTimeout(() => { renderSimilar(); renderTools(); }, 100));

  /* ---------- Tabs ---------- */
  document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => {
    if (e.target === m) m.style.display = 'none';
  }));

  /* ---------- 恢复草稿 ---------- */
  (function restoreDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (d) fillInput(d);
    } catch (e) { /* ignore */ }
    renderProgress(); renderDemos(); renderApproval(); renderTools(); renderSimilar();
    renderDeadline(); renderChat();
    const _cfg = Review.getConfig();
    $('aiAnalyzeHint').textContent = (_cfg.apiKey && _cfg.endpoint)
      ? '已配置 AI 接口，点击即可分析当前填写内容'
      : '需先在右上角「AI 设置」配置接口与密钥';
  })();
})();
