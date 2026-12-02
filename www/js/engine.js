/**
 * 8D 报告推理引擎
 * 1) 依据客户反馈问题文本，匹配缺陷类型，自动生成 发生面/流出面/对策/后续改善
 * 2) 融合用户输入的调查原因，重新归类与完善，输出更贴合现场的分析
 */

const Engine = (function () {
  'use strict';

  /** 分词/归一化：简单中英文切分并小写化 */
  function tokenize(text) {
    if (!text) return [];
    const normalized = String(text).toLowerCase();
    const tokens = normalized.match(/[\u4e00-\u9fa5]{1,4}|[a-z0-9]+/g) || [];
    return tokens;
  }

  /** 计算问题文本与各缺陷类型的匹配得分 */
  function classifyProblem(problemText) {
    const tokens = tokenize(problemText);
    const text = String(problemText).toLowerCase();
    let best = { id: 'general', score: 0, matched: [] };
    KB.forEach(defect => {
      let score = 0;
      const matched = [];
      defect.keywords.forEach(kw => {
        if (text.indexOf(kw.toLowerCase()) !== -1) {
          score += kw.length >= 3 ? 3 : 2;
          matched.push(kw);
        }
      });
      if (score > best.score) best = { id: defect.id, score, matched };
    });
    return best;
  }

  /** 判断用户输入的调查原因属于哪个 6M，以及倾向发生面还是流出面 */
  function analyzeCause(causeText) {
    const text = String(causeText || '').toLowerCase();
    const mScores = {};
    Object.keys(CAUSE_SIGNALS).forEach(m => {
      mScores[m] = 0;
      CAUSE_SIGNALS[m].forEach(sig => {
        if (text.indexOf(sig.toLowerCase()) !== -1) mScores[m] += 1;
      });
    });
    let primaryM = 'method', max = -1;
    Object.keys(mScores).forEach(m => {
      if (mScores[m] > max) { max = mScores[m]; primaryM = m; }
    });

    let occScore = 0, escScore = 0;
    OCCURRENCE_SIGNALS.forEach(s => { if (text.indexOf(s.toLowerCase()) !== -1) occScore++; });
    ESCAPE_SIGNALS.forEach(s => { if (text.indexOf(s.toLowerCase()) !== -1) escScore++; });
    let side = 'occurrence';
    if (escScore > occScore) side = 'escape';
    else if (occScore === 0 && escScore === 0) side = 'occurrence';

    return { primaryM, mScores, side, text: String(causeText || '').trim() };
  }

  /** 生成一个分析块（发生面或流出面） */
  function buildSideBlock(list, sideLabel, userCauseObj) {
    const items = [];
    // 若用户输入了原因，且倾向该侧面，则优先置顶
    if (userCauseObj && userCauseObj.side === (sideLabel === '发生面' ? 'occurrence' : 'escape') && userCauseObj.text) {
      const mName = SIX_M[userCauseObj.primaryM].name;
      items.push({
        m: userCauseObj.primaryM,
        mName: mName + ' · 用户调查',
        cause: userCauseObj.text,
        source: 'user'
      });
    }
    (list || []).forEach(x => {
      items.push({
        m: x.m,
        mName: SIX_M[x.m] ? SIX_M[x.m].name : x.m,
        cause: x.cause,
        source: 'kb'
      });
    });
    return { label: sideLabel, items };
  }

  /**
   * 主分析函数
   * @param {object} input { problem, product, quantity, date, causes[] }
   * @returns {object} 结构化分析结果
   */
  function analyze(input) {
    const problem = String(input.problem || '').trim();
    if (!problem) return null;
    const cls = classifyProblem(problem);
    const defect = KB.find(d => d.id === cls.id) || KB[KB.length - 1];

    // 用户输入的调查原因（支持多行，每行一条）
    const rawCauses = (input.causes || '')
      .split(/\n|；|;/).map(s => s.trim()).filter(Boolean);
    const causeObjs = rawCauses.map(analyzeCause);

    // 辅助字段
    const meta = {
      product: String(input.product || '').trim(),
      quantity: String(input.quantity || '').trim(),
      date: String(input.date || '').trim(),
      customer: String(input.customer || '').trim()
    };

    const occurrence = buildSideBlock(defect.occurrence, '发生面', causeObjs[0]);
    const escape = buildSideBlock(defect.escape, '流出面', causeObjs.find(c => c.side === 'escape'));

    // 若用户原因倾向发生面，把发生面对策中与用户 6M 相关的置顶标注
    const occActions = defect.occActions.map((a, i) => ({ text: a, index: i + 1 }));
    const escActions = defect.escActions.map((a, i) => ({ text: a, index: i + 1 }));

    // 生成 D0-D8 报告骨架
    const report = {
      d0: '组建 8D 小组，明确组长与各职能(质量/生产/工程/采购)职责；确认问题影响范围并启动遏制。',
      d1: '小组成员：质量工程师(组长)、生产主管、工艺工程师、设备工程师、检验员、必要时供应商代表。',
      d2: describeProblem(problem, meta),
      d3: '对在制品、库存品、在途品进行隔离与100%筛选；追溯同批次产品并暂停可疑批次出货，直到永久措施验证通过。',
      d4: { occurrence, escape, whyChain: defect.whyChain },
      d5: { occurrence: defect.occActions, escape: defect.escActions },
      d6: '实施上述措施并记录责任人/期限；通过数据(不良率、Cpk、检出率)验证措施有效性，确认达标后解除遏制。',
      d7: defect.improvement,
      d8: '总结改善成果，量化收益(不良率下降、成本节约)，对团队成员予以认可，并将经验纳入组织知识库。'
    };

    return {
      cls,
      defect: { id: defect.id, category: defect.category },
      meta,
      problem,
      userCauses: causeObjs,
      occurrence,
      escape,
      occActions,
      escActions,
      improvement: defect.improvement,
      whyChain: defect.whyChain,
      report,
      generatedAt: new Date().toLocaleString('zh-CN')
    };
  }

  /** D2 问题描述（5W2H） */
  function describeProblem(problem, meta) {
    const lines = [
      'What（什么）：' + problem,
      'Who（客户/发现）：' + (meta.customer || '客户反馈'),
      'When（何时）：' + (meta.date || '待补充'),
      'Where（何处）：' + (meta.product || '涉及产品/工序待补充'),
      'How many（数量）：' + (meta.quantity || '涉及数量待补充'),
      'Why（影响）：影响客户使用/满意度，需启动 8D 纠正。'
    ];
    return lines;
  }

  /** 将分析结果导出为纯文本报告 */
  function toText(result) {
    if (!result) return '';
    const L = [];
    L.push('8D 报告（自动生成 · 工程参考，须经质量工程师审核）');
    L.push('生成时间：' + result.generatedAt);
    L.push('缺陷分类：' + result.defect.category);
    L.push('================================================');
    const r = result.report;
    L.push('D0 准备：' + r.d0);
    L.push('D1 团队：' + r.d1);
    L.push('D2 问题描述：'); r.d2.forEach(x => L.push('  - ' + x));
    L.push('D3 遏制：' + r.d3);
    L.push('D4 根因分析：');
    L.push('  【发生面】');
    r.d4.occurrence.items.forEach((it, i) => L.push('   ' + (i+1) + '. [' + it.mName + '] ' + it.cause));
    L.push('  【流出面】');
    r.d4.escape.items.forEach((it, i) => L.push('   ' + (i+1) + '. [' + it.mName + '] ' + it.cause));
    L.push('  5Why 链：'); r.d4.whyChain.forEach((w, i) => L.push('   ' + w));
    L.push('D5 永久纠正措施：');
    L.push('  【发生面对策】'); r.d5.occurrence.forEach((a, i) => L.push('   ' + (i+1) + '. ' + a));
    L.push('  【流出面对策】'); r.d5.escape.forEach((a, i) => L.push('   ' + (i+1) + '. ' + a));
    L.push('D6 实施与验证：' + r.d6);
    L.push('D7 防止再发生（后续改善）：'); r.d7.forEach((a, i) => L.push('   ' + (i+1) + '. ' + a));
    L.push('D8 团队总结：' + r.d8);
    L.push('================================================');
    L.push('注：本报告由规则引擎依据内置知识库生成，所有结论须由质量工程师结合现场数据核实、授权后生效。');
    return L.join('\n');
  }

  return { analyze, classifyProblem, analyzeCause, toText };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Engine;
}
