/* 药理学六格卡训练器 -- 文本规范化与判分（无 AI，纯本地） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PharmEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PUNCT = /[\s\u3000，。；、：,.!?！？（）()【】\[\]<>《》"“”'‘’\-—_−–—/\\·•;:→⇒➜]/g;
  const GREEK = [
    [/alpha/gi, 'α'],
    [/beta/gi, 'β'],
    [/gamma/gi, 'γ'],
    [/Α/g, 'α'],
    [/Β/g, 'β'],
    [/Γ/g, 'γ']
  ];

  function normalize(text) {
    if (text === null || text === undefined) return '';
    let s = String(text).normalize('NFKC').toLowerCase();
    s = s.replace(/↑/g, '增加').replace(/↓/g, '降低');
    s = s.replace(/升高|上升|增高|增强|增多/g, '增加');
    s = s.replace(/下降|减少|减低|减弱|降低/g, '降低');
    for (const [re, rep] of GREEK) s = s.replace(re, rep);
    s = s.replace(PUNCT, '');
    return s;
  }

  const NEGATION_PREFIX = /(不能|不可|不会|不是|并非|并未|没有|无|不|非)$/;

  function isNegatedAt(norm, index) {
    const before = norm.slice(Math.max(0, index - 5), index);
    // “静坐不能”是症状名，末尾的“不能”不是对下一词的否定。
    if (/静坐不能$/.test(before)) return false;
    return NEGATION_PREFIX.test(before);
  }

  function hasPositivePhrase(norm, phrase) {
    const n = normalize(phrase);
    if (!n) return false;
    // 单字匹配只接受整格就是该字，避免“强”命中“中枢作用强”之类的无关词。
    if (n.length <= 1) return norm === n;
    let from = 0;
    while (true) {
      const idx = norm.indexOf(n, from);
      if (idx === -1) return false;
      if (!isNegatedAt(norm, idx)) return true;
      from = idx + 1;
    }
  }

  function isHit(norm, aliases) {
    for (const a of aliases || []) {
      if (hasPositivePhrase(norm, a)) return true;
    }
    return false;
  }

  function trapPatterns(pattern) {
    const s = String(pattern);
    const out = [s, s.replace(/[：:]/g, '')];
    ['是', '为', '等于', '代表'].forEach(function (link) { out.push(s.replace(/[：:]/g, link)); });
    return out;
  }

  function gradeField(text, field) {
    const norm = normalize(text || '');
    const concepts = field.concepts || [];
    const core = concepts.filter(c => c.core !== false);
    const hits = concepts.filter(c => isHit(norm, c.aliases || [c.label]));
    const coreHits = core.filter(c => isHit(norm, c.aliases || [c.label]));
    const misses = core.filter(c => !isHit(norm, c.aliases || [c.label]));
    const trapsHit = (field.traps || []).filter(t => isHit(norm, trapPatterns(t.pattern)));
    const blank = norm.length === 0;
    const required = field.required !== false;
    let status = required ? 'miss' : 'optional';
    if (required) {
      if (blank) status = 'blank';
      else if (trapsHit.length) status = 'error';
      else if (core.length > 0 && coreHits.length === core.length) status = 'complete';
      else if (coreHits.length > 0) status = 'partial';
    }
    let score = !required ? null : (core.length > 0 ? coreHits.length / core.length : 1);
    if (required && trapsHit.length) score = 0;
    return { fieldId: field.id, norm, blank, hits, coreHits, misses, trapsHit, status, score };
  }

  function clampStars(value, fallback) {
    const n = Number(value);
    if (!isFinite(n)) return fallback;
    return Math.max(1, Math.min(3, Math.round(n)));
  }

  function getCardFields(card) {
    const cardStars = clampStars(card && card.stars, 3);
    if (card.type === 'comparison') {
      const out = [];
      for (const row of card.rows) {
        const rowStars = clampStars(row.stars, cardStars);
        for (const col of card.columns) {
          const cell = row.cells[col.id];
          out.push(Object.assign({}, cell, {
            label: row.label + ' · ' + col.label,
            rowLabel: row.label,
            colLabel: col.label,
            stars: clampStars(cell.stars, cell.required === false ? 1 : rowStars)
          }));
        }
      }
      return out;
    }
    const fields = card.fields || [];
    return fields.map(function (field) {
      return Object.assign({}, field, {
        stars: clampStars(field.stars, field.required === false ? 1 : cardStars)
      });
    });
  }

  function gradeCard(card, answers, options) {
    const minStars = clampStars(options && options.minStars, 1);
    const fields = getCardFields(card).filter(f => f.stars >= minStars);
    const results = fields.map(f => gradeField((answers || {})[f.id] || '', f));
    const requiredResults = results.filter((r, i) => fields[i].required !== false);
    let total = 0;
    for (const r of requiredResults) total += (r.score || 0);
    const rawScore = requiredResults.length ? total / requiredResults.length : 1;
    const error = requiredResults.some(r => r.status === 'error');
    // 触发常见错误时不把分数展示成“92% 已通过”；分数上限压到 79%，与错题本判定一致。
    const score = error ? Math.min(rawScore, 0.79) : rawScore;
    const wrong = score < 0.8 || error;
    return { results, score, wrong, error, total: requiredResults.length, minStars };
  }

  return {
    normalize,
    gradeField,
    gradeCard,
    getCardFields,
    clampStars
  };
});
