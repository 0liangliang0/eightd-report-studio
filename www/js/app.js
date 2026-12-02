/**
 * UI 交互逻辑
 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  let currentResult = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function sideBlockHtml(side, cls) {
    const items = side.items.map((it, i) => `
      <div class="cause-item ${it.source === 'user' ? 'user' : ''}">
        <span class="cause-idx">${i + 1}</span>
        <span class="cause-m">${esc(it.mName)}${it.source === 'user' ? '<span class="user-badge">用户</span>' : ''}</span>
        <span>${esc(it.cause)}</span>
      </div>`).join('');
    return `<div class="side ${cls}">
      <h4><span class="dot"></span>${esc(side.label)}</h4>
      ${items}
    </div>`;
  }

  function actionListHtml(list) {
    return `<ul class="action-list">` + list.map((a, i) =>
      `<li><span class="n">${i + 1}</span><span>${esc(typeof a === 'string' ? a : a.text)}</span></li>`
    ).join('') + `</ul>`;
  }

  function render(result) {
    currentResult = result;
    const r = result.report;
    const metaTags = [];
    if (result.meta.product) metaTags.push(`<span class="tag meta">产品：${esc(result.meta.product)}</span>`);
    if (result.meta.customer) metaTags.push(`<span class="tag meta">客户：${esc(result.meta.customer)}</span>`);
    if (result.meta.quantity) metaTags.push(`<span class="tag meta">数量：${esc(result.meta.quantity)}</span>`);
    if (result.meta.date) metaTags.push(`<span class="tag meta">日期：${esc(result.meta.date)}</span>`);

    const html = `
      <div class="summary-bar">
        <span class="tag cat">${esc(result.defect.category)}</span>
        ${metaTags.join('')}
        <span class="tag time">${esc(result.generatedAt)}</span>
      </div>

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
          <div class="side-grid">
            ${sideBlockHtml(r.d4.occurrence, 'occ')}
            ${sideBlockHtml(r.d4.escape, 'esc')}
          </div>
          <p style="font-weight:600;margin:14px 0 8px;">5Why 追根究底</p>
          <ol class="why-list">${r.d4.whyChain.map(w => `<li>${esc(w)}</li>`).join('')}</ol>
          <div class="note">D4 是 8D 核心：未找到根本原因不得进入 D5。以上为规则引擎参考，须以数据/事实验证每一层原因。</div>
        </div>
      </div>

      <div class="d-block">
        <div class="d-head"><span class="d-code">D5</span> 永久纠正措施（发生面对策 / 流出面对策）</div>
        <div class="d-body">
          <div class="side-grid">
            <div class="side occ"><h4><span class="dot"></span>发生面对策</h4>${actionListHtml(r.d5.occurrence)}</div>
            <div class="side esc"><h4><span class="dot"></span>流出面对策</h4>${actionListHtml(r.d5.escape)}</div>
          </div>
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

      <div class="note">本报告由规则引擎依据内置质量管理知识库生成，所有结论须由质量工程师结合现场数据核实、授权后生效。</div>
    `;
    $('result').innerHTML = html;
    $('result').style.display = 'block';
    $('empty').style.display = 'none';
  }

  function collectInput() {
    return {
      problem: $('problem').value,
      product: $('product').value,
      customer: $('customer').value,
      quantity: $('quantity').value,
      date: $('date').value,
      causes: $('causes').value
    };
  }

  $('btnAnalyze').addEventListener('click', function () {
    const input = collectInput();
    if (!input.problem.trim()) { alert('请先填写客户反馈问题'); $('problem').focus(); return; }
    const result = Engine.analyze(input);
    if (!result) { alert('分析失败，请检查输入'); return; }
    render(result);
    $('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('btnSample').addEventListener('click', function () {
    $('problem').value = '客户反馈：ABS 外壳表面出现多条划伤，长度约 20mm，位于装配线转运后，客户 IQC 开箱检查时发现 3 台不良。';
    $('product').value = 'ABS 外壳 / 装配一线';
    $('customer').value = 'XX 客户 IQC';
    $('quantity').value = '3 台 / 抽检 50 台';
    $('date').value = '2026-12-01';
    $('causes').value = '设备定位块磨损产生毛刺\n外观检验缺少限度样品且抽检比例不足';
  });

  $('btnClear').addEventListener('click', function () {
    ['problem','product','customer','quantity','date','causes'].forEach(id => $(id).value = '');
    $('result').style.display = 'none';
    $('empty').style.display = 'block';
    currentResult = null;
  });

  $('btnCopy').addEventListener('click', function () {
    if (!currentResult) { alert('请先生成分析'); return; }
    const text = Engine.toText(currentResult);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => alert('报告文本已复制')).catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  });

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); alert('报告文本已复制'); }
    catch (e) { alert('复制失败，请手动选择文本'); }
    document.body.removeChild(ta);
  }

  $('btnPrint').addEventListener('click', function () {
    if (!currentResult) { alert('请先生成分析'); return; }
    window.print();
  });
})();
