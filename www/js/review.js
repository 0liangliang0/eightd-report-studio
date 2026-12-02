/**
 * 审查模块
 *  - localReview: 本地规则审查（离线，无需 API）
 *  - aiReview: 联网 AI 审查（OpenAI 兼容 Chat Completions API，密钥仅存本地）
 */

const Review = (function () {
  'use strict';

  const STORE_KEY = 'eightd_ai_config';

  /** 本地规则审查 */
  function localReview(result) {
    if (!result) return { score: 0, issues: [], summary: '尚未生成报告' };
    const issues = [];
    const m = result.meta, r = result.report;
    let score = 100;
    const add = (level, field, msg, deduct) => {
      issues.push({ level, field, msg, source: 'local' });
      score -= deduct;
    };

    // 1) 必填要素完整性
    const required = {
      reportNo: ['报告编号', 6], customer: ['客户', 6], product: ['产品/工序', 8],
      quantity: ['涉及数量', 5], date: ['发现日期', 5], severity: ['严重度', 4],
      leader: ['组长', 5], dueDate: ['完成期限', 5]
    };
    Object.keys(required).forEach(k => {
      if (!m[k] || !String(m[k]).trim()) add('error', k, '缺少「' + required[k][0] + '」，请补充后再提交', required[k][1]);
    });
    if (!result.problem || result.problem.length < 8) add('error', 'problem', '问题描述过于简略，建议用 5W2H 描述清楚现象/数量/场景', 8);

    // 2) 根因分析充分性
    if (result.userCauses.length === 0) {
      add('warn', 'causes', '未录入任何现场调查原因，D4 目前仅为知识库参考项，须以数据/事实验证', 8);
    }
    if (r.d4.occurrence.items.length < 3) add('warn', 'd4', '发生面原因条目偏少（<3），建议从 6M 多维度展开', 4);
    if (r.d4.escape.items.length < 2) add('warn', 'd4', '流出面原因偏少（<2），需说明为何未能检出而流出', 4);
    const whyMissing = r.d4.whyChain.filter(w => /待|（.*）|\(.*\)/.test(w)).length;
    if (whyMissing > 0) add('warn', 'whyChain', '5Why 链中有 ' + whyMissing + ' 层仍是占位内容，须结合现场事实填写', 6);

    // 3) 对策闭环
    if (!r.d5.occurrence.length) add('error', 'd5', '发生面对策为空，必须给出消除根因的永久措施', 10);
    if (!r.d5.escape.length) add('error', 'd5', '流出面对策为空，必须给出防止流出的探测/防错措施', 10);
    if (!m.dueDate) add('warn', 'd5', '未填写完成期限，措施无法跟踪闭环', 5);

    // 4) 验证与签核
    if (!/数据|Cpk|不良率|检出率|验证|确认/.test(r.d6)) add('warn', 'd6', 'D6 缺少可量化的验证方法，建议明确不良率/Cpk/检出率等指标', 5);
    ['signMaker', 'signChecker', 'signApprover'].forEach(k => {
      if (!m[k]) add('info', k, '签核栏「' + ({ signMaker: '编制', signChecker: '审核', signApprover: '批准' }[k]) + '」未填写', 2);
    });

    score = Math.max(0, Math.round(score));
    const errors = issues.filter(i => i.level === 'error').length;
    const warns = issues.filter(i => i.level === 'warn').length;
    const summary = score >= 90 && errors === 0
      ? '报告要素完整，逻辑基本闭环，可提交审核。'
      : errors > 0
        ? '存在 ' + errors + ' 项必填/关键缺失，须补全后再提交。'
        : '存在 ' + warns + ' 项待完善建议，建议核实后提交。';
    return { score, issues, summary, counts: { error: errors, warn: warns, info: issues.filter(i => i.level === 'info').length } };
  }

  /** 读取 AI 配置 */
  function getConfig() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); }
    catch (e) { return {}; }
  }
  function saveConfig(cfg) {
    localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
  }

  const PRESETS = {
    openai:   { endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
    deepseek: { endpoint: 'https://api.deepseek.com/v1/chat/completions', model: 'deepseek-chat' },
    zhipu:    { endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions', model: 'glm-4-flash' },
    moonshot: { endpoint: 'https://api.moonshot.cn/v1/chat/completions', model: 'moonshot-v1-8k' },
    custom:   { endpoint: '', model: '' }
  };

  function buildPrompt(result) {
    const text = Engine.toText(result);
    return '你是一名资深质量工程师，正在审核一份 8D 报告。请从专业角度审查其完整性、逻辑性与可操作性。\n'
      + '重点检查：\n'
      + '1) D2 问题描述是否清晰（5W2H）；\n'
      + '2) D4 是否真正区分发生面（为什么发生）与流出面（为什么没检出而流出），5Why 是否有事实支撑；\n'
      + '3) D5 对策是否与根因一一对应、是否可落地；\n'
      + '4) D6 验证方法是否可量化；\n'
      + '5) 是否遗漏横向展开、责任人与期限。\n\n'
      + '请严格只返回 JSON，不要任何多余文字，格式如下：\n'
      + '{"score": 0-100 的整数, "summary": "总体评价（一句话）", "issues": [{"level":"error|warn|info","field":"D2|D4|D5|D6|...","msg":"具体问题与建议"}]}\n\n'
      + '以下是待审查的报告：\n---\n' + text + '\n---';
  }

  /** 从模型输出中稳健解析 JSON */
  function parseJson(text) {
    if (!text) throw new Error('空响应');
    let s = String(text).trim();
    const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) s = fence[1].trim();
    const start = s.indexOf('{'); const end = s.lastIndexOf('}');
    if (start === -1 || end === -1) throw new Error('未找到 JSON 内容');
    return JSON.parse(s.slice(start, end + 1));
  }

  /**
   * 联网 AI 审查
   * @returns {Promise<{score,summary,issues}>}
   */
  async function aiReview(result) {
    const cfg = getConfig();
    if (!cfg.apiKey) throw new Error('尚未配置 API Key，请先在「AI 设置」中填写');
    if (!cfg.endpoint) throw new Error('尚未配置 API 地址');
    const resp = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + cfg.apiKey
      },
      body: JSON.stringify({
        model: cfg.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: '你是严谨的质量工程师评审专家，只输出用户要求的 JSON。' },
          { role: 'user', content: buildPrompt(result) }
        ],
        temperature: 0.3
      })
    });
    if (!resp.ok) {
      const t = await resp.text().catch(() => '');
      throw new Error('API 请求失败（HTTP ' + resp.status + '）：' + t.slice(0, 160));
    }
    const data = await resp.json();
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const parsed = parseJson(content);
    const issues = Array.isArray(parsed.issues) ? parsed.issues.map(i => ({
      level: i.level || 'info', field: i.field || '综合', msg: i.msg || String(i), source: 'ai'
    })) : [];
    return {
      score: typeof parsed.score === 'number' ? Math.max(0, Math.min(100, parsed.score)) : null,
      summary: parsed.summary || 'AI 审查完成',
      issues,
      model: cfg.model,
      at: new Date().toLocaleString('zh-CN')
    };
  }

  /* ============ AI 内容分析：根据用户输入自动给出原因与对策 ============ */
  const M_ALIAS = {
    man:'man', machine:'machine', material:'material', method:'method', measurement:'measurement', environment:'environment',
    '人':'man','人员':'man','人力':'man','机':'machine','设备':'machine','机器':'machine','机械':'machine',
    '料':'material','物料':'material','材料':'material','原材料':'material',
    '法':'method','方法':'method','工艺':'method','作业':'method',
    '测':'measurement','测量':'measurement','检测':'measurement','检验':'measurement','量测':'measurement',
    '环':'environment','环境':'environment','环境/其他':'environment'
  };
  function normM(v) {
    const s = String(v == null ? '' : v).trim().toLowerCase();
    return M_ALIAS[s] || 'method';
  }
  function asArr(v) { return Array.isArray(v) ? v : []; }
  function cleanLines(v) {
    return asArr(v).map(x => String(x == null ? '' : x).trim()).filter(Boolean);
  }

  function buildAnalyzePrompt(input) {
    const L = [];
    L.push('客户反馈问题：' + String(input.problem || '').trim());
    [['产品/工序','product'],['型号','model'],['批次','batch'],['涉及数量','quantity'],
     ['客户/发现方','customer'],['严重度','severity'],['发现日期','date']].forEach(pair => {
      if (input[pair[1]]) L.push(pair[0] + '：' + input[pair[1]]);
    });
    if (input.causes && String(input.causes).trim()) {
      L.push('现场已调查到的原因（每行一条）：\n' + String(input.causes).trim());
    }
    const w = input.w2h || {}, wm = {
      what:'什么', where:'何处', when:'何时', who:'谁', why:'为何', how:'如何发现', howMuch:'多少/不良率'
    };
    const wparts = Object.keys(wm).filter(k => w[k] && String(w[k]).trim()).map(k => wm[k] + '：' + w[k]);
    if (wparts.length) L.push('5W2H 描述：\n' + wparts.join('\n'));

    return '你是一名资深质量工程师，精通 8D 报告、5Why 根因分析与 6M（人/机/料/法/测/环）分析方法。'
      + '请根据以下问题信息进行专业分析，给出根本原因与对策。\n\n' + L.join('\n') + '\n\n'
      + '分析要求：\n'
      + '1) 发生面原因：为什么会产生此缺陷，从人机料法测环展开，至少 3 条，须具体可验证；\n'
      + '2) 流出面原因：为什么缺陷未被检出而流到客户，至少 2 条（检验标准/抽样/防错/能力等）；\n'
      + '3) 每条原因标注 6M 类别，m 只能取 man/machine/material/method/measurement/environment；\n'
      + '4) 发生面对策：消除发生面根因的永久措施，与原因一一对应，具体可落地；\n'
      + '5) 流出面对策：防止缺陷流出的探测或防错措施，与原因一一对应；\n'
      + '6) whyChain：5 层递进的 5Why 追根究底链，每层一句；\n'
      + '7) improvement：防止再发生的标准化/横向展开措施；\n'
      + '8) containment：D3 临时遏制措施（止损、隔离、筛选）；verification：D6 可量化的验证方法（不良率/Cpk/检出率）；\n'
      + '9) 语言简体中文、简洁专业，对策须体现责任部门与期限意识。\n\n'
      + '严格只返回 JSON，不要任何多余文字，格式如下：\n'
      + '{"category":"缺陷类别","occurrence":[{"m":"method","cause":"发生面原因"}],"escape":[{"m":"measurement","cause":"流出面原因"}],'
      + '"occActions":["发生面对策1","发生面对策2"],"escActions":["流出面对策1","流出面对策2"],'
      + '"whyChain":["为什么1","为什么2","为什么3","为什么4","为什么5"],'
      + '"improvement":["改善措施1","改善措施2"],"containment":"临时遏制措施","verification":"验证方法"}';
  }

  function normalizeAnalysis(p) {
    return {
      category: String(p.category || '').trim(),
      occurrence: asArr(p.occurrence).map(x => {
        const cause = String((x && x.cause) || (typeof x === 'string' ? x : '')).trim();
        return cause ? { m: normM(x && x.m), cause } : null;
      }).filter(Boolean),
      escape: asArr(p.escape).map(x => {
        const cause = String((x && x.cause) || (typeof x === 'string' ? x : '')).trim();
        return cause ? { m: normM(x && x.m), cause } : null;
      }).filter(Boolean),
      occActions: cleanLines(p.occActions),
      escActions: cleanLines(p.escActions),
      whyChain: cleanLines(p.whyChain),
      improvement: cleanLines(p.improvement),
      containment: String(p.containment || '').trim(),
      verification: String(p.verification || '').trim()
    };
  }

  /**
   * 联网 AI 内容分析：用户输入 → 发生面/流出面原因与对策
   * @returns {Promise<对象>} 归一化后的结构化分析结果
   */
  async function aiAnalyze(input) {
    const cfg = getConfig();
    if (!cfg.apiKey) throw new Error('尚未配置 API Key，请点右上角「AI 设置」填写');
    if (!cfg.endpoint) throw new Error('尚未配置 API 地址，请点右上角「AI 设置」填写');
    if (!input.problem || !String(input.problem).trim()) throw new Error('请先填写客户反馈问题');
    const resp = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
      body: JSON.stringify({
        model: cfg.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: '你是资深质量工程师，精通 8D/5Why/6M 根因分析，只输出用户要求的 JSON。' },
          { role: 'user', content: buildAnalyzePrompt(input) }
        ],
        temperature: 0.4
      })
    });
    if (!resp.ok) {
      const t = await resp.text().catch(() => '');
      throw new Error('API 请求失败（HTTP ' + resp.status + '）：' + t.slice(0, 160));
    }
    const data = await resp.json();
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const parsed = normalizeAnalysis(parseJson(content));
    if (!parsed.occurrence.length && !parsed.escape.length) throw new Error('AI 未返回有效的根因分析，请重试或检查模型');
    parsed.model = cfg.model || '';
    parsed.at = new Date().toLocaleString('zh-CN');
    return parsed;
  }

  /** 测试 AI 连接 */
  async function testConnection() {
    const cfg = getConfig();
    if (!cfg.apiKey || !cfg.endpoint) throw new Error('请先填写 API 地址与密钥');
    const resp = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
      body: JSON.stringify({ model: cfg.model || 'gpt-4o-mini', messages: [{ role: 'user', content: '回复 OK' }], max_tokens: 10 })
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status + '：' + (await resp.text()).slice(0, 120));
    return true;
  }

  return { localReview, aiReview, aiAnalyze, testConnection, getConfig, saveConfig, PRESETS };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Review;
