/**
 * 可视化质量工具
 *  - fishboneSVG: 鱼骨图（6M 人机料法测环）
 *  - whyLadderSVG: 5Why 阶梯图
 *  - paretoSVG: 柏拉图（缺陷分类统计）
 * 全部输出纯 SVG 字符串，可离线渲染并嵌入报告。
 */
const Viz = (function () {
  'use strict';
  const e = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /** 鱼骨图：cause groups = [{label, items:[str]}] */
  function fishboneSVG(problem, groups) {
    const W = 920, H = 460, spineY = 235, headX = 800;
    const top = groups.slice(0, 3), bottom = groups.slice(3, 6);
    const colors = ['#2f6df6', '#e8524a', '#2f9e6b', '#d18b1a', '#7c3aed', '#0891b2'];
    let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;background:#fff;font-family:'PingFang SC','Microsoft YaHei',sans-serif">`;
    s += `<text x="${W/2}" y="28" text-anchor="middle" font-size="17" font-weight="700" fill="#1f2733">鱼骨图 · 根因分析（6M）</text>`;
    // 主骨
    s += `<line x1="40" y1="${spineY}" x2="${headX}" y2="${spineY}" stroke="#333" stroke-width="4"/>`;
    // 鱼头
    s += `<polygon points="${headX},${spineY-46} ${W-30},${spineY} ${headX},${spineY+46}" fill="#2f6df6" opacity="0.12" stroke="#2f6df6" stroke-width="2"/>`;
    const words = String(problem || '问题').slice(0, 16);
    s += `<text x="${headX+52}" y="${spineY-4}" text-anchor="middle" font-size="12" font-weight="700" fill="#1f2733">${e(words.slice(0,8))}</text>`;
    s += `<text x="${headX+52}" y="${spineY+12}" text-anchor="middle" font-size="12" font-weight="700" fill="#1f2733">${e(words.slice(8))}</text>`;

    function branch(grp, idx, isTop) {
      const baseX = 180 + idx * 190;
      const color = colors[idx % colors.length];
      const endX = baseX + 90;
      const endY = isTop ? 95 : H - 95;
      const nearY = isTop ? spineY - 6 : spineY + 6;
      s += `<line x1="${baseX}" y1="${nearY}" x2="${endX}" y2="${endY}" stroke="${color}" stroke-width="2.5"/>`;
      s += `<rect x="${endX-52}" y="${isTop ? endY-26 : endY-4}" width="104" height="24" rx="6" fill="${color}"/>`;
      s += `<text x="${endX}" y="${isTop ? endY-10 : endY+12}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${e(grp.label)}</text>`;
      (grp.items || []).slice(0, 4).forEach((it, i) => {
        const ty = isTop ? endY + 8 + i * 17 : endY - 26 - (grp.items.length - 1 - i) * 17;
        const anchorX = baseX + (90 * (1 - (i + 1) / 5));
        s += `<line x1="${anchorX}" y1="${ty - (isTop ? -6 : 6)}" x2="${anchorX+26}" y2="${ty}" stroke="${color}" stroke-width="1" opacity="0.6"/>`;
        s += `<text x="${anchorX+30}" y="${ty+4}" font-size="10.5" fill="#444">${e(String(it).slice(0, 14))}</text>`;
      });
    }
    top.forEach((g, i) => branch(g, i, true));
    bottom.forEach((g, i) => branch(g, i + 3, false));
    s += '</svg>';
    return s;
  }

  /** 5Why 阶梯图 */
  function whyLadderSVG(chain) {
    const items = (chain || []).filter(Boolean);
    const n = Math.max(1, items.length);
    const W = 920, stepW = Math.floor((W - 80) / n), H = 300, baseY = 250;
    let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;background:#fff;font-family:'PingFang SC','Microsoft YaHei',sans-serif">`;
    s += `<text x="${W/2}" y="26" text-anchor="middle" font-size="17" font-weight="700" fill="#1f2733">5Why 追根究底 · 阶梯图</text>`;
    items.forEach((it, i) => {
      const x = 40 + i * stepW, y = baseY - (i + 1) * 34;
      const color = ['#2f6df6', '#2f9e6b', '#d18b1a', '#e8524a', '#7c3aed'][i % 5];
      s += `<rect x="${x}" y="${y}" width="${stepW - 14}" height="${baseY - y}" rx="8" fill="${color}" opacity="${0.10 + i * 0.03}"/>`;
      s += `<rect x="${x}" y="${y}" width="${stepW - 14}" height="26" rx="8" fill="${color}"/>`;
      s += `<text x="${x+10}" y="${y+18}" font-size="12" font-weight="700" fill="#fff">Why ${i + 1}</text>`;
      // 文本换行
      const txt = String(it).replace(/^为什么[^？]*？\s*/, '');
      const maxChars = Math.floor((stepW - 30) / 11);
      const lines = [];
      for (let k = 0; k < txt.length; k += maxChars) lines.push(txt.slice(k, k + maxChars));
      lines.slice(0, 5).forEach((ln, j) => {
        s += `<text x="${x+10}" y="${y+44+j*16}" font-size="10.5" fill="#334">${e(ln)}</text>`;
      });
      if (i < items.length - 1) {
        s += `<path d="M ${x+stepW-16} ${y+14} L ${x+stepW-2} ${y+14}" stroke="${color}" stroke-width="2"/>`;
      }
    });
    s += '</svg>';
    return s;
  }

  /** 柏拉图：data = [{label, value}] */
  function paretoSVG(data) {
    const rows = (data || []).filter(d => d.value > 0).sort((a, b) => b.value - a.value);
    if (!rows.length) return '<svg xmlns="http://www.w3.org/2000/svg" style="width:100%;height:120px"><text x="20" y="60" font-size="13" fill="#888">暂无统计数据</text></svg>';
    const W = 920, H = 380, padB = 90, padT = 50, padL = 50, padR = 50;
    const chartH = H - padB - padT, chartW = W - padL - padR;
    const total = rows.reduce((s, d) => s + d.value, 0);
    const maxV = Math.max(...rows.map(d => d.value));
    const bw = Math.min(80, chartW / rows.length * 0.6);
    let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;background:#fff;font-family:'PingFang SC','Microsoft YaHei',sans-serif">`;
    s += `<text x="${W/2}" y="26" text-anchor="middle" font-size="17" font-weight="700" fill="#1f2733">柏拉图 · 问题分类统计（帕累托）</text>`;
    // 网格
    for (let i = 0; i <= 4; i++) {
      const y = padT + chartH * i / 4;
      s += `<line x1="${padL}" y1="${y}" x2="${W-padR}" y2="${y}" stroke="#e5e9f2" stroke-width="1"/>`;
      s += `<text x="${padL-8}" y="${y+4}" text-anchor="end" font-size="10" fill="#888">${Math.round(maxV * (4-i)/4)}</text>`;
    }
    let cum = 0;
    const pts = [];
    rows.forEach((d, i) => {
      const cx = padL + chartW * (i + 0.5) / rows.length;
      const h = chartH * d.value / maxV;
      s += `<rect x="${cx-bw/2}" y="${padT+chartH-h}" width="${bw}" height="${h}" fill="#2f6df6" opacity="0.75" rx="4"/>`;
      s += `<text x="${cx}" y="${padT+chartH-h-6}" text-anchor="middle" font-size="11" fill="#2f6df6" font-weight="700">${d.value}</text>`;
      s += `<text x="${cx}" y="${H-padB+18}" text-anchor="middle" font-size="10" fill="#555">${e(d.label.slice(0,8))}</text>`;
      cum += d.value;
      pts.push([cx, padT + chartH * (1 - cum / total)]);
    });
    s += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#e8524a" stroke-width="2.5"/>`;
    pts.forEach((p, i) => { s += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#e8524a"/>`; });
    s += `<text x="${W-padR}" y="${padT-10}" text-anchor="end" font-size="11" fill="#e8524a">累计百分比 →</text>`;
    s += '</svg>';
    return s;
  }

  return { fishboneSVG, whyLadderSVG, paretoSVG };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Viz;
