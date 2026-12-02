/**
 * 8D 报告推理引擎（优化版）
 * 1) 依据客户反馈问题文本，匹配缺陷类型，自动生成 发生面/流出面/对策/后续改善
 * 2) 融合用户输入的调查原因，重新归类与完善
 * 3) 扩展报告要素：报告编号、公司、团队、责任人/期限、验证数据、签核栏、历史记录
 * 4) 多格式输出：纯文本 / Markdown / HTML(可存Word)
 */

const Engine = (function () {
  'use strict';

  function tokenize(text) {
    if (!text) return [];
    const normalized = String(text).toLowerCase();
    return normalized.match(/[\u4e00-\u9fa5]{1,4}|[a-z0-9]+/g) || [];
  }

  function classifyProblem(problemText) {
    const text = String(problemText).toLowerCase();
    let best = { id: 'general', score: 0, matched: [] };
    KB.forEach(defect => {
      let score = 0; const matched = [];
      defect.keywords.forEach(kw => {
        if (text.indexOf(kw.toLowerCase()) !== -1) {
          score += kw.length >= 3 ? 3 : 2; matched.push(kw);
        }
      });
      if (score > best.score) best = { id: defect.id, score, matched };
    });
    return best;
  }

  function analyzeCause(causeText) {
    const text = String(causeText || '').toLowerCase();
    const mScores = {};
    Object.keys(CAUSE_SIGNALS).forEach(m => {
      mScores[m] = 0;
      CAUSE_SIGNALS[m].forEach(sig => { if (text.indexOf(sig.toLowerCase()) !== -1) mScores[m] += 1; });
    });
    let primaryM = 'method', max = -1;
    Object.keys(mScores).forEach(m => { if (mScores[m] > max) { max = mScores[m]; primaryM = m; } });
    let occScore = 0, escScore = 0;
    OCCURRENCE_SIGNALS.forEach(s => { if (text.indexOf(s.toLowerCase()) !== -1) occScore++; });
    ESCAPE_SIGNALS.forEach(s => { if (text.indexOf(s.toLowerCase()) !== -1) escScore++; });
    let side = 'occurrence';
    if (escScore > occScore) side = 'escape';
    return { primaryM, mScores, side, text: String(causeText || '').trim() };
  }

  function buildSideBlock(list, sideLabel, userCauseObj) {
    const items = [];
    if (userCauseObj && userCauseObj.side === (sideLabel === '发生面' ? 'occurrence' : 'escape') && userCauseObj.text) {
      items.push({
        m: userCauseObj.primaryM,
        mName: SIX_M[userCauseObj.primaryM].name + ' · 用户调查',
        cause: userCauseObj.text, source: 'user'
      });
    }
    (list || []).forEach(x => items.push({
      m: x.m, mName: SIX_M[x.m] ? SIX_M[x.m].name : x.m, cause: x.cause, source: 'kb'
    }));
    return { label: sideLabel, items };
  }

  /** 拆分多行文本为数组 */
  function lines(value) {
    return String(value || '').split(/\n|；|;/).map(s => s.trim()).filter(Boolean);
  }

  /** 生成报告编号 */
  function genReportNo() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return '8D-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }

  /**
   * 主分析函数
   */
  function analyze(input) {
    const problem = String(input.problem || '').trim();
    if (!problem) return null;
    const cls = classifyProblem(problem);
    const defect = KB.find(d => d.id === cls.id) || KB[KB.length - 1];
    const causeObjs = lines(input.causes).map(analyzeCause);

    const meta = {
      reportNo: String(input.reportNo || '').trim() || genReportNo(),
      company: String(input.company || '').trim(),
      department: String(input.department || '').trim(),
      customer: String(input.customer || '').trim(),
      product: String(input.product || '').trim(),
      model: String(input.model || '').trim(),
      batch: String(input.batch || '').trim(),
      quantity: String(input.quantity || '').trim(),
      date: String(input.date || '').trim(),
      severity: String(input.severity || '').trim(),
      leader: String(input.leader || '').trim(),
      team: String(input.team || '').trim(),
      dueDate: String(input.dueDate || '').trim(),
      attachment: String(input.attachment || '').trim(),
      signMaker: String(input.signMaker || '').trim(),
      signChecker: String(input.signChecker || '').trim(),
      signApprover: String(input.signApprover || '').trim()
    };

    // 5W2H 结构化字段（用户填写优先，否则从 meta 推导）
    const w = input.w2h || {};
    const w2h = {
      what: String(w.what || '').trim() || problem,
      where: String(w.where || '').trim() || [meta.product, meta.model, meta.batch].filter(Boolean).join(' / '),
      when: String(w.when || '').trim() || meta.date,
      who: String(w.who || '').trim() || meta.customer,
      why: String(w.why || '').trim() || '待 D4 根因分析确认',
      how: String(w.how || '').trim() || '客户反馈 / 检验发现',
      howMuch: String(w.howMuch || '').trim() || meta.quantity
    };

    // 多媒体证据（base64 图片）
    const evidence = Array.isArray(input.evidence) ? input.evidence.slice(0, 9) : [];

    // 审批状态
    const approval = input.approval || { status: 'draft', history: [] };

    // AI 分析结果（若用户点击过「AI 分析」）：优先用于 D4/D5/D6/D7
    const ai = input.aiAnalysis || null;
    const aiSide = (list, label) => ({
      label, items: (list || []).map(x => {
        const mk = SIX_M[x.m] ? x.m : 'method';
        return { m: mk, mName: (SIX_M[mk] ? SIX_M[mk].name : '6M') + ' · AI', cause: x.cause, source: 'ai' };
      })
    });
    const occurrence = (ai && ai.occurrence && ai.occurrence.length)
      ? aiSide(ai.occurrence, '发生面') : buildSideBlock(defect.occurrence, '发生面', causeObjs[0]);
    const escape = (ai && ai.escape && ai.escape.length)
      ? aiSide(ai.escape, '流出面') : buildSideBlock(defect.escape, '流出面', causeObjs.find(c => c.side === 'escape'));

    // D5 措施：用户填写优先，其次 AI 分析，最后知识库
    const userOccActions = lines(input.occActions);
    const userEscActions = lines(input.escActions);
    const aiOccActions = (ai && ai.occActions) || [];
    const aiEscActions = (ai && ai.escActions) || [];
    const occActionList = userOccActions.length ? userOccActions : (aiOccActions.length ? aiOccActions : defect.occActions);
    const escActionList = userEscActions.length ? userEscActions : (aiEscActions.length ? aiEscActions : defect.escActions);
    const whyChain = (ai && ai.whyChain && ai.whyChain.length) ? ai.whyChain : defect.whyChain;
    const improvement = (ai && ai.improvement && ai.improvement.length) ? ai.improvement : defect.improvement;
    const d3Text = String(input.containment || '').trim() || (ai && ai.containment) ||
      '对在制品、库存品、在途品进行隔离与100%筛选；追溯同批次产品并暂停可疑批次出货，直到永久措施验证通过。';
    const d6Text = String(input.verification || '').trim() || (ai && ai.verification) ||
      '实施上述措施并记录责任人/期限；通过数据(不良率、Cpk、检出率)验证措施有效性，确认达标后解除遏制。';
    const category = (ai && ai.category) || defect.category;

    const report = {
      d0: '组建 8D 小组，明确组长与各职能(质量/生产/工程/采购)职责；确认问题影响范围并启动遏制。',
      d1: meta.leader
        ? '组长：' + meta.leader + '；成员：' + (meta.team || '质量/生产/工程/采购代表') + '。'
        : '小组：质量工程师(组长)、生产主管、工艺工程师、设备工程师、检验员，必要时供应商代表。',
      d2: describeProblem(problem, meta, w2h),
      d3: d3Text,
      d4: { occurrence, escape, whyChain },
      d5: { occurrence: occActionList, escape: escActionList, dueDate: meta.dueDate },
      d6: d6Text,
      d7: improvement,
      d8: '总结改善成果，量化收益(不良率下降、成本节约)，对团队成员予以认可，并将经验纳入组织知识库。'
    };

    return {
      cls, defect: { id: defect.id, category }, meta, problem,
      userCauses: causeObjs, occurrence, escape,
      occActions: occActionList, escActions: escActionList,
      improvement, whyChain,
      aiSource: ai ? { model: ai.model || '', at: ai.at || '' } : null,
      w2h, evidence, approval,
      report, generatedAt: new Date().toLocaleString('zh-CN')
    };
  }

  function describeProblem(problem, meta, w2h) {
    w2h = w2h || {};
    return [
      'What（什么）：' + (w2h.what || problem),
      'Who（谁/客户）：' + (w2h.who || meta.customer || '待补充'),
      'When（何时）：' + (w2h.when || meta.date || '待补充'),
      'Where（何处）：' + (w2h.where || [meta.product, meta.model, meta.batch].filter(Boolean).join(' / ') || '待补充'),
      'Why（为何）：' + (w2h.why || '待 D4 根因分析确认'),
      'How（如何发现）：' + (w2h.how || '客户反馈 / 检验发现'),
      'How many（数量）：' + (w2h.howMuch || meta.quantity || '待补充'),
      'Why（影响）：' + (meta.severity ? '严重度：' + meta.severity : '影响客户使用/满意度，需启动 8D 纠正。')
    ];
  }

  /** 纯文本报告 */
  function toText(result) {
    if (!result) return '';
    const L = [], r = result.report, m = result.meta;
    L.push('8D 报告 · ' + m.reportNo);
    L.push('公司：' + (m.company || '-') + '   责任部门：' + (m.department || '-'));
    L.push('客户：' + (m.customer || '-') + '   产品：' + (m.product || '-') + '   型号：' + (m.model || '-'));
    L.push('批次：' + (m.batch || '-') + '   数量：' + (m.quantity || '-') + '   发现日期：' + (m.date || '-'));
    L.push('组长：' + (m.leader || '-') + '   期限：' + (m.dueDate || '-') + '   生成：' + result.generatedAt);
    L.push('缺陷分类：' + result.defect.category);
    L.push('================================================');
    L.push('D0 准备：' + r.d0);
    L.push('D1 团队：' + r.d1);
    L.push('D2 问题描述：'); r.d2.forEach(x => L.push('  - ' + x));
    L.push('D3 遏制：' + r.d3);
    L.push('D4 根因分析：');
    L.push('  【发生面】'); r.d4.occurrence.items.forEach((it, i) => L.push('   ' + (i + 1) + '. [' + it.mName + '] ' + it.cause));
    L.push('  【流出面】'); r.d4.escape.items.forEach((it, i) => L.push('   ' + (i + 1) + '. [' + it.mName + '] ' + it.cause));
    L.push('  5Why 链：'); r.d4.whyChain.forEach(w => L.push('   ' + w));
    L.push('D5 永久纠正措施：');
    L.push('  【发生面对策】'); r.d5.occurrence.forEach((a, i) => L.push('   ' + (i + 1) + '. ' + a));
    L.push('  【流出面对策】'); r.d5.escape.forEach((a, i) => L.push('   ' + (i + 1) + '. ' + a));
    L.push('D6 实施与验证：' + r.d6);
    L.push('D7 防止再发生：'); r.d7.forEach((a, i) => L.push('   ' + (i + 1) + '. ' + a));
    L.push('D8 团队总结：' + r.d8);
    L.push('签核：编制 ' + (m.signMaker || '____') + ' / 审核 ' + (m.signChecker || '____') + ' / 批准 ' + (m.signApprover || '____'));
    if (m.attachment) L.push('附件：' + m.attachment);
    L.push('================================================');
    L.push('注：本报告由规则引擎依据内置知识库生成，所有结论须由质量工程师结合现场数据核实、授权后生效。');
    return L.join('\n');
  }

  /** Markdown 报告 */
  function toMarkdown(result) {
    if (!result) return '';
    const r = result.report, m = result.meta;
    const L = [];
    L.push('# 8D 报告 · ' + m.reportNo);
    L.push('');
    L.push('> 工程参考模板，须经质量工程师结合现场数据核实、授权后生效。');
    L.push('');
    L.push('| 项目 | 内容 | 项目 | 内容 |');
    L.push('|---|---|---|---|');
    L.push('| 公司 | ' + (m.company || '-') + ' | 责任部门 | ' + (m.department || '-') + ' |');
    L.push('| 客户 | ' + (m.customer || '-') + ' | 产品/型号 | ' + ([m.product, m.model].filter(Boolean).join(' / ') || '-') + ' |');
    L.push('| 批次 | ' + (m.batch || '-') + ' | 数量 | ' + (m.quantity || '-') + ' |');
    L.push('| 发现日期 | ' + (m.date || '-') + ' | 严重度 | ' + (m.severity || '-') + ' |');
    L.push('| 组长 | ' + (m.leader || '-') + ' | 完成期限 | ' + (m.dueDate || '-') + ' |');
    L.push('');
    L.push('## D0 准备 / D1 团队');
    L.push(''); L.push(r.d0); L.push(''); L.push(r.d1); L.push('');
    L.push('## D2 问题描述（5W2H）'); L.push('');
    r.d2.forEach(x => L.push('- ' + x)); L.push('');
    L.push('## D3 临时遏制措施'); L.push(''); L.push(r.d3); L.push('');
    L.push('## D4 根本原因分析'); L.push('');
    L.push('### 发生面'); L.push('');
    r.d4.occurrence.items.forEach((it, i) => L.push((i + 1) + '. [' + it.mName + '] ' + it.cause)); L.push('');
    L.push('### 流出面'); L.push('');
    r.d4.escape.items.forEach((it, i) => L.push((i + 1) + '. [' + it.mName + '] ' + it.cause)); L.push('');
    L.push('### 5Why 追根究底'); L.push('');
    r.d4.whyChain.forEach((w, i) => L.push((i + 1) + '. ' + w)); L.push('');
    L.push('## D5 永久纠正措施'); L.push('');
    L.push('### 发生面对策'); L.push('');
    r.d5.occurrence.forEach((a, i) => L.push((i + 1) + '. ' + a)); L.push('');
    L.push('### 流出面对策'); L.push('');
    r.d5.escape.forEach((a, i) => L.push((i + 1) + '. ' + a)); L.push('');
    L.push('## D6 实施与验证'); L.push(''); L.push(r.d6); L.push('');
    L.push('## D7 防止再发生'); L.push('');
    r.d7.forEach((a, i) => L.push((i + 1) + '. ' + a)); L.push('');
    L.push('## D8 团队总结'); L.push(''); L.push(r.d8); L.push('');
    L.push('## 签核'); L.push('');
    L.push('编制：' + (m.signMaker || '____') + '　审核：' + (m.signChecker || '____') + '　批准：' + (m.signApprover || '____'));
    L.push('');
    if (m.attachment) { L.push('附件：' + m.attachment); L.push(''); }
    L.push('---');
    L.push('生成时间：' + result.generatedAt);
    return L.join('\n');
  }

  /** HTML 报告（可用于 Word 打开 / 打印） */
  function toHtml(result) {
    if (!result) return '';
    const r = result.report, m = result.meta;
    const e = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const ol = arr => '<ol>' + arr.map(x => '<li>' + e(typeof x === 'string' ? x : x.text) + '</li>').join('') + '</ol>';
    const causes = side => side.items.map(it => '<li>[' + e(it.mName) + '] ' + e(it.cause) + '</li>').join('');
    return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>8D报告 ${e(m.reportNo)}</title>
<style>
body{font-family:"Microsoft YaHei","PingFang SC",sans-serif;font-size:13px;line-height:1.6;color:#222;margin:32px;max-width:900px}
h1{font-size:22px;text-align:center;border-bottom:2px solid #2f6df6;padding-bottom:10px}
h2{font-size:15px;background:#eef3ff;border-left:4px solid #2f6df6;padding:6px 10px;margin-top:22px}
h3{font-size:13px;margin:12px 0 4px}
table{border-collapse:collapse;width:100%;margin:12px 0}
td,th{border:1px solid #bbb;padding:6px 8px;font-size:12px}
th{background:#f2f5fa;width:15%}
.note{color:#777;font-size:11px;margin-top:24px;border-top:1px dashed #ccc;padding-top:8px}
.two{display:flex;gap:16px}.two>div{flex:1}
</style></head><body>
<h1>8D 报告 · ${e(m.reportNo)}</h1>
<table>
<tr><th>公司</th><td>${e(m.company || '-')}</td><th>责任部门</th><td>${e(m.department || '-')}</td></tr>
<tr><th>客户</th><td>${e(m.customer || '-')}</td><th>产品/型号</th><td>${e([m.product, m.model].filter(Boolean).join(' / ') || '-')}</td></tr>
<tr><th>批次</th><td>${e(m.batch || '-')}</td><th>数量</th><td>${e(m.quantity || '-')}</td></tr>
<tr><th>发现日期</th><td>${e(m.date || '-')}</td><th>严重度</th><td>${e(m.severity || '-')}</td></tr>
<tr><th>组长</th><td>${e(m.leader || '-')}</td><th>完成期限</th><td>${e(m.dueDate || '-')}</td></tr>
<tr><th>缺陷分类</th><td colspan="3">${e(result.defect.category)}</td></tr>
</table>
<h2>D0 准备 / D1 团队</h2><p>${e(r.d0)}</p><p>${e(r.d1)}</p>
<h2>D2 问题描述（5W2H）</h2>${ol(r.d2)}
<h2>D3 临时遏制措施</h2><p>${e(r.d3)}</p>
<h2>D4 根本原因分析</h2>
<div class="two"><div><h3>发生面</h3><ol>${causes(r.d4.occurrence)}</ol></div><div><h3>流出面</h3><ol>${causes(r.d4.escape)}</ol></div></div>
<h3>5Why 追根究底</h3>${ol(r.d4.whyChain)}
<h2>D5 永久纠正措施</h2>
<div class="two"><div><h3>发生面对策</h3>${ol(r.d5.occurrence)}</div><div><h3>流出面对策</h3>${ol(r.d5.escape)}</div></div>
<h2>D6 实施与验证</h2><p>${e(r.d6)}</p>
<h2>D7 防止再发生</h2>${ol(r.d7)}
<h2>D8 团队总结</h2><p>${e(r.d8)}</p>
<h2>签核</h2>
<table><tr><th>编制</th><td>${e(m.signMaker || '________')}</td><th>审核</th><td>${e(m.signChecker || '________')}</td><th>批准</th><td>${e(m.signApprover || '________')}</td></tr></table>
${m.attachment ? '<p>附件：' + e(m.attachment) + '</p>' : ''}
<div class="note">本报告由规则引擎依据内置知识库生成，所有结论须由质量工程师结合现场数据核实、授权后生效。生成时间：${e(result.generatedAt)}</div>
</body></html>`;
  }

  return { analyze, classifyProblem, analyzeCause, toText, toMarkdown, toHtml, genReportNo };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
