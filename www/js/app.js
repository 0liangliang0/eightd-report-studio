/**
 * UI 交互逻辑（优化版）
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let currentResult = null;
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
    'signMaker','signChecker','signApprover','attachment'];
  function collectInput() {
    const o = {}; FIELDS.forEach(f => { o[f] = $(f) ? $(f).value : ''; }); return o;
  }
  function fillInput(data) {
    FIELDS.forEach(f => { if ($(f) && data[f] != null) $(f).value = data[f]; });
  }

  /* ---------- 生成 ---------- */
  $('btnAnalyze').addEventListener('click', function () {
    const input = collectInput();
    if (!input.problem.trim()) { toast('请先填写客户反馈问题', true); switchTab('input'); $('problem').focus(); return; }
    const result = Engine.analyze(input);
    if (!result) { toast('分析失败，请检查输入', true); return; }
    render(result);
    $('reviewResult').style.display = 'none'; $('reviewEmpty').style.display = 'block';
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

  /* ---------- 审查 ---------- */
  function renderReview(data, title, isAi) {
    const color = v => v == null ? '#6b7688' : v >= 85 ? '#2f9e6b' : v >= 60 ? '#d18b1a' : '#e8524a';
    const issues = (data.issues || []).map(i => {
      const lv = { error: ['严重', 'err'], warn: ['警告', 'warn'], info: ['提示', 'info'] }[i.level] || ['提示', 'info'];
      return `<div class="issue ${lv[1]}"><span class="issue-lv">${lv[0]}</span><span class="issue-field">${esc(i.field)}</span><span>${esc(i.msg)}</span>${i.source === 'ai' ? '<span class="ai-tag">AI</span>' : ''}</div>`;
    }).join('');
    $('reviewResult').innerHTML = `
      <div class="review-card">
        <div class="review-score">
          <div class="score-ring" style="border-color:${color(data.score)}">${data.score == null ? '—' : data.score}</div>
          <div><h3>${esc(title)}</h3><p>${esc(data.summary || '')}</p>
          ${isAi && data.model ? `<p class="hint">模型：${esc(data.model)} · ${esc(data.at || '')}</p>` : ''}
          ${data.counts ? `<p class="hint">严重 ${data.counts.error} · 警告 ${data.counts.warn} · 提示 ${data.counts.info}</p>` : ''}</div>
        </div>
        <div class="issue-list">${issues || '<p class="hint">未发现问题。</p>'}</div>
      </div>`;
    $('reviewResult').style.display = 'block'; $('reviewEmpty').style.display = 'none';
  }
  $('btnLocalReview').addEventListener('click', function () {
    if (!needResult()) { switchTab('report'); return; }
    renderReview(Review.localReview(currentResult), '本地规则审查', false);
  });
  $('btnAiReview').addEventListener('click', async function () {
    if (!needResult()) { switchTab('report'); return; }
    const btn = this; btn.disabled = true; btn.textContent = '🤖 AI 审查中…';
    try {
      const data = await Review.aiReview(currentResult);
      renderReview(data, '联网 AI 审查', true);
      toast('AI 审查完成');
    } catch (e) {
      toast(e.message || 'AI 审查失败', true);
    } finally { btn.disabled = false; btn.textContent = '🤖 联网 AI 审查'; }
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
  })();
})();
