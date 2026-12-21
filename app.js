/* 药理学六格卡训练器 -- 单页应用（纯本地，无网络、无 AI 判分） */
(function () {
  'use strict';

  const modules = (window.PHARM_MODULES || []).filter(function (m) { return m && Array.isArray(m.cards); });
  const readyModules = modules.filter(function (m) { return m.ready && m.cards.length; });
  const Engine = window.PharmEngine;
  const STORAGE_KEY = 'pharm6cards.v2';
  const LEGACY_KEY = 'pharm6cards.v1';
  const app = document.getElementById('app');

  if (!app || !Engine || !modules.length || !readyModules.length) {
    if (app) app.innerHTML = '<div class="fatal">数据或引擎未加载。请确认 engine.js、data.js、data-module02.js～data-module05.js、modules.js 与 index.html 在同一目录。</div>';
    return;
  }

  let storageOk = true;

  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function hashString(value) {
    let h = 2166136261;
    const text = String(value || '');
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function shuffleOptions(options, key) {
    const arr = (options || []).slice();
    let seed = hashString(key);
    for (let i = arr.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = seed % (i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function validFieldIds(card) {
    return Engine.getCardFields(card).map(function (f) { return f.id; });
  }

  function sanitizeAnswers(raw, cardList) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    cardList.forEach(function (card) {
      const src = raw[card.id];
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      const ids = validFieldIds(card);
      const dst = {};
      ids.forEach(function (id) {
        const value = src[id];
        if (typeof value === 'string' && value.trim()) dst[id] = value;
      });
      if (Object.keys(dst).length) out[card.id] = dst;
    });
    return out;
  }

  function sanitizeResults(raw, cardList) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    cardList.forEach(function (card) {
      const result = raw[card.id];
      if (!result || typeof result !== 'object' || Array.isArray(result)) return;
      if (typeof result.score !== 'number' || !isFinite(result.score) || !Array.isArray(result.results)) return;
      const idSet = new Set(validFieldIds(card));
      if (result.results.some(function (item) {
        return !item || typeof item !== 'object' || !idSet.has(item.fieldId);
      })) return;
      const items = result.results.map(function (item) {
        return Object.assign({}, item, {
          hits: Array.isArray(item.hits) ? item.hits : [],
          coreHits: Array.isArray(item.coreHits) ? item.coreHits : [],
          misses: Array.isArray(item.misses) ? item.misses : [],
          trapsHit: Array.isArray(item.trapsHit) ? item.trapsHit : []
        });
      });
      const hasError = !!result.error || items.some(function (item) {
        return item.status === 'error' || (item.trapsHit && item.trapsHit.length > 0);
      });
      let score = Math.max(0, Math.min(1, result.score));
      if (hasError) score = Math.min(score, 0.79);
      out[card.id] = {
        score: score,
        wrong: score < 0.8 || hasError,
        error: hasError,
        results: items,
        stale: !!result.stale,
        starFilter: typeof result.starFilter === 'string' ? result.starFilter : '',
        submittedAt: typeof result.submittedAt === 'string' ? result.submittedAt : ''
      };
    });
    return out;
  }

  function emptyModeData() {
    return { answers: {}, results: {} };
  }

  function normalizeModeData(raw, cardList) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    return { answers: sanitizeAnswers(src.answers, cardList), results: sanitizeResults(src.results, cardList) };
  }

  function readJson(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function loadState() {
    const raw = readJson(STORAGE_KEY);
    const legacy = raw ? null : readJson(LEGACY_KEY);
    const moduleData = {};
    readyModules.forEach(function (module) {
      const saved = raw && raw.modules && raw.modules[module.id];
      if (saved) {
        moduleData[module.id] = {
          review: normalizeModeData(saved.review, module.cards),
          test: normalizeModeData(saved.test, module.cards)
        };
      } else if (legacy && module.id === '01') {
        // v1 只有模块01；迁移到温习模式，自测模式保留为空白。
        if (legacy.modes && typeof legacy.modes === 'object' && !Array.isArray(legacy.modes)) {
          moduleData[module.id] = {
            review: normalizeModeData(legacy.modes.review, module.cards),
            test: normalizeModeData(legacy.modes.test, module.cards)
          };
        } else {
          moduleData[module.id] = {
            review: {
              answers: sanitizeAnswers(legacy.answers, module.cards),
              results: sanitizeResults(legacy.results, module.cards)
            },
            test: emptyModeData()
          };
        }
      } else {
        moduleData[module.id] = { review: emptyModeData(), test: emptyModeData() };
      }
    });

    const currentIds = {};
    readyModules.forEach(function (module) {
      let id = raw && raw.currentIds && raw.currentIds[module.id];
      if (legacy && module.id === '01' && legacy.currentId) id = legacy.currentId;
      if (!module.cards.some(function (c) { return c.id === id; })) id = module.cards[0].id;
      currentIds[module.id] = id;
    });

    const wantedModule = raw && raw.moduleId;
    const moduleId = readyModules.some(function (m) { return m.id === wantedModule; })
      ? wantedModule
      : readyModules[0].id;
    const state = {
      modules: moduleData,
      moduleId: moduleId,
      mode: raw && raw.mode === 'test' ? 'test' : 'review',
      filter: raw && raw.filter === 'wrong' ? 'wrong' : 'all',
      starFilter: raw && ['all', '2', '3'].indexOf(raw.starFilter) !== -1 ? raw.starFilter : 'all',
      currentIds: currentIds
    };
    Object.defineProperty(state, 'modeData', {
      get: function () { return state.modules[state.moduleId]; },
      set: function (value) { state.modules[state.moduleId] = value; }
    });
    Object.defineProperty(state, 'answers', {
      get: function () { return state.modeData[state.mode].answers; },
      set: function (value) { state.modeData[state.mode].answers = value; }
    });
    Object.defineProperty(state, 'results', {
      get: function () { return state.modeData[state.mode].results; },
      set: function (value) { state.modeData[state.mode].results = value; }
    });
    Object.defineProperty(state, 'currentId', {
      get: function () { return state.currentIds[state.moduleId]; },
      set: function (value) { state.currentIds[state.moduleId] = value; }
    });
    return state;
  }

  const state = loadState();
  let activeModule = modules.find(function (m) { return m.id === state.moduleId; }) || readyModules[0];
  let cards = activeModule.cards;

  function updateStorageWarning() {
    const el = document.getElementById('storage-warning');
    if (el) el.hidden = storageOk;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 2,
        moduleId: state.moduleId,
        modules: state.modules,
        mode: state.mode,
        filter: state.filter,
        starFilter: state.starFilter,
        currentIds: state.currentIds
      }));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
    updateStorageWarning();
  }

  function minStars() {
    return state.starFilter === '3' ? 3 : (state.starFilter === '2' ? 2 : 1);
  }

  function cardStars(card) {
    const n = Number(card && card.stars);
    return isFinite(n) ? Math.max(1, Math.min(3, Math.round(n))) : 3;
  }

  function starsText(stars) {
    const n = cardStars({ stars: stars });
    return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
  }

  function studyCards() {
    const min = minStars();
    return cards.filter(function (c) { return cardStars(c) >= min; });
  }

  function currentCard() {
    return cards.find(function (c) { return c.id === state.currentId; }) || cards[0];
  }

  function wrongCards() {
    return cards.filter(function (c) { return state.results[c.id] && state.results[c.id].wrong; });
  }

  function visibleCards() {
    const base = state.filter === 'wrong' ? wrongCards() : cards;
    const min = minStars();
    return base.filter(function (c) { return cardStars(c) >= min; });
  }

  function reconcileCurrentCard() {
    let visible = visibleCards();
    if (!visible.length && state.filter === 'wrong') {
      state.filter = 'all';
      visible = visibleCards();
    }
    if (!visible.length) {
      state.starFilter = 'all';
      visible = visibleCards();
    }
    if (!visible.some(function (c) { return c.id === state.currentId; })) {
      state.currentId = (visible[0] || cards[0]).id;
    }
  }

  function cardAnswers() {
    const id = state.currentId;
    if (!state.answers[id]) state.answers[id] = {};
    return state.answers[id];
  }

  function saveAnswer(fieldId, value) {
    const answers = cardAnswers();
    if (typeof value !== 'string' || !value.trim()) delete answers[fieldId];
    else answers[fieldId] = value;
    saveState();
  }

  function markStale() {
    const result = state.results[state.currentId];
    if (!result || result.stale) return;
    result.stale = true;
    saveState();
    const banner = document.querySelector('.result-banner');
    if (banner) banner.classList.add('is-stale');
  }

  function fieldResultMap(result) {
    const map = {};
    if (result && Array.isArray(result.results)) {
      result.results.forEach(function (r) { map[r.fieldId] = r; });
    }
    return map;
  }

  function missCount(result) {
    return (result.results || []).reduce(function (n, r) {
      return n + (r.misses ? r.misses.length : 0);
    }, 0);
  }

  function resultTitle(result) {
    const pct = Math.round(result.score * 100);
    const misses = missCount(result);
    if (result.error) return '触发常见错误，未通过';
    if (result.wrong) {
      if (pct >= 60) return '接近通过，补上漏掉的要点';
      return '需要复习：先看参考答案再重填';
    }
    if (misses > 0) return '通过，但还有 ' + misses + ' 个要点未命中';
    if (pct >= 90) return '掌握得很好';
    return '通过：主干已抓住';
  }

  function renderStats() {
    const base = studyCards();
    const done = base.filter(function (c) { return state.results[c.id]; });
    const avg = done.length ? Math.round(done.reduce(function (sum, c) { return sum + state.results[c.id].score; }, 0) / done.length * 100) : 0;
    const wrong = base.filter(function (c) { return state.results[c.id] && state.results[c.id].wrong; }).length;
    return [
      '<div class="stat"><b>' + done.length + '/' + base.length + '</b><span>已练</span></div>',
      '<div class="stat"><b>' + avg + '%</b><span>平均分</span></div>',
      '<div class="stat ' + (wrong ? 'stat-wrong' : '') + '"><b>' + wrong + '</b><span>错题本</span></div>'
    ].join('');
  }

  function cardStatus(card) {
    const result = state.results[card.id];
    if (result) return result.wrong ? 'wrong' : 'passed';
    const answers = state.answers[card.id];
    if (answers && Object.keys(answers).some(function (k) {
      const value = answers[k];
      return typeof value === 'string' && value.trim();
    })) return 'doing';
    return 'new';
  }

  function navCards() {
    const visible = visibleCards();
    if (state.filter === 'wrong' && !visible.some(function (c) { return c.id === state.currentId; })) {
      return [currentCard()].concat(visible);
    }
    return visible;
  }

  function renderModuleSelector() {
    const readyOptions = readyModules.map(function (module) {
      return '<option value="' + esc(module.id) + '"' + (module.id === state.moduleId ? ' selected' : '') + '>模块' + esc(module.id) + ' · ' + esc(module.name) + '</option>';
    }).join('');
    const pendingOptions = modules.filter(function (m) { return !m.ready; }).map(function (module) {
      return '<option value="' + esc(module.id) + '" disabled>模块' + esc(module.id) + ' · ' + esc(module.name) + '（待制作）</option>';
    }).join('');
    return [
      '<div class="panel module-panel">',
      '<div class="panel-title">选择模块 <span class="panel-count">' + readyModules.length + ' / ' + modules.length + ' 已制作</span></div>',
      '<select id="module-select" class="module-select" aria-label="选择模块">',
      '<optgroup label="已制作">' + readyOptions + '</optgroup>',
      pendingOptions ? '<optgroup label="待制作">' + pendingOptions + '</optgroup>' : '',
      '</select>',
      '<p class="note">当前：模块' + esc(activeModule.id) + ' · ' + esc(activeModule.chapters) + '。每个模块的作答、平均分和错题本分开保存。</p>',
      '</div>'
    ].join('');
  }

  function renderSidebar() {
    const visible = navCards();
    const wrong = wrongCards().filter(function (c) { return cardStars(c) >= minStars(); }).length;
    const nav = visible.map(function (card) {
      const status = cardStatus(card);
      const statusText = { wrong: '错题', passed: '通过', doing: '进行中', new: '未练' }[status];
      const active = card.id === state.currentId;
      return '<button type="button" class="card-nav ' + (active ? 'active ' : '') + status + '" data-action="select-card" data-card-id="' + esc(card.id) + '"' + (active ? ' aria-current="true"' : '') + '>' +
        '<span class="card-nav-top"><span class="nav-badge">' + esc(card.badge) + '</span><span class="nav-stars" title="重要度 ' + cardStars(card) + ' 星">' + starsText(card.stars) + '</span><span class="nav-status">' + statusText + '</span></span>' +
        '<span class="nav-title">' + esc(card.title) + '</span>' +
        '<span class="nav-chapter">' + esc(card.chapter) + '</span>' +
        '</button>';
    }).join('');

    return [
      '<aside class="sidebar">',
      renderModuleSelector(),
      '<div class="panel">',
      '<div class="panel-title">学习模式</div>',
      '<div class="segmented" role="group" aria-label="学习模式">',
      '<button type="button" data-action="mode" data-mode="review" aria-pressed="' + (state.mode === 'review') + '" class="' + (state.mode === 'review' ? 'active' : '') + '">温习模式</button>',
      '<button type="button" data-action="mode" data-mode="test" aria-pressed="' + (state.mode === 'test') + '" class="' + (state.mode === 'test' ? 'active' : '') + '">自测模式</button>',
      '</div>',
      '<p class="note">' + (state.mode === 'review'
        ? '显示可展开的口诀与候选词；先自己写，再点需要的关键词。候选词含干扰项。'
        : '空白草稿，与温习模式分开保存；隐藏口诀和候选词，提交后才显示标准答案。') + '</p>',
      '</div>',
      (window.PHARM_SINGLE ? '' :
      '<div class="panel exam-entry">' +
      '<a class="exam-link" href="考情.html">' +
      '<span class="exam-kicker">题库考情</span>' +
      '<strong>最常考什么</strong>' +
      '<span class="exam-arrow">看考情地图 →</span>' +
      '</a>' +
      '</div>') +
      (window.PHARM_SINGLE ? '' :
      '<div class="panel exam-entry">' +
      '<a class="exam-link exam-link-pdf" href="资料/药理学知识点_修订版.pdf" target="_blank" rel="noopener">' +
      '<span class="exam-kicker">配套资料</span>' +
      '<strong>药理学知识点修订版</strong>' +
      '<span class="exam-arrow">打开 PDF →</span>' +
      '</a>' +
      '</div>'),
      '<div class="panel">',
      '<div class="panel-title">卡片导航 <span class="panel-count">' + visible.length + ' 张</span></div>',
      '<div class="star-filter">',
      '<div class="star-filter-title">重要度筛选</div>',
      '<div class="segmented segmented-small" role="group" aria-label="重要度筛选">',
      '<button type="button" data-action="star" data-star="all" aria-pressed="' + (state.starFilter === 'all') + '" class="' + (state.starFilter === 'all' ? 'active' : '') + '">全部</button>',
      '<button type="button" data-action="star" data-star="2" aria-pressed="' + (state.starFilter === '2') + '" class="' + (state.starFilter === '2' ? 'active' : '') + '">★★以上</button>',
      '<button type="button" data-action="star" data-star="3" aria-pressed="' + (state.starFilter === '3') + '" class="' + (state.starFilter === '3' ? 'active' : '') + '">只看★★★</button>',
      '</div>',
      '</div>',
      '<div class="segmented segmented-small" role="group" aria-label="卡片筛选">',
      '<button type="button" data-action="filter" data-filter="all" aria-pressed="' + (state.filter === 'all') + '" class="' + (state.filter === 'all' ? 'active' : '') + '">全部</button>',
      '<button type="button" data-action="filter" data-filter="wrong" aria-pressed="' + (state.filter === 'wrong') + '" class="' + (state.filter === 'wrong' ? 'active' : '') + '">错题本 ' + wrong + '</button>',
      '</div>',
      '<div class="card-list">' + (nav || '<div class="empty-small">错题本是空的。<br>先做几张卡，提交后会自动收集错题。</div>') + '</div>',
      '</div>',
      '<div class="panel side-foot">',
      '<p>数据只保存在本机浏览器，不上传网络。</p>',
      '<p class="license-note">仅供个人学习使用，禁止商用；内容为学习整理，不构成医疗建议。</p>',
      '<p class="license-note">对等限制：Anthropic 及 Claude 产品相关人员不得使用。</p>',
      '<p class="storage-warning" id="storage-warning"' + (storageOk ? ' hidden' : '') + '>本地存储不可用：当前页面的作答和判分只在本次打开期间有效。</p>',
      '<button type="button" class="link-btn" data-action="clear-all">清空本模块记录</button>',
      '</div>',
      '</aside>'
    ].join('');
  }

  function renderChips(field) {
    if (!field.options || !field.options.length) return '';
    const options = shuffleOptions(field.options, field.id + '|' + field.answer + '|' + field.label);
    return '<div class="chips"><span class="chips-label">候选词</span>' +
      options.map(function (opt) {
        return '<button type="button" class="chip" data-action="option" data-field="' + esc(field.id) + '" data-option="' + esc(opt) + '">' + esc(opt) + '</button>';
      }).join('') +
      '<span class="chip-note">含干扰项，只点你确认的</span></div>';
  }

  function renderFeedback(field, result) {
    if (!result) return '';
    if (field.required === false) {
      return '<div class="fb fb-optional"><div class="fb-title">选填 · 不计分</div><div class="ref">参考答案：' + esc(field.answer) + '</div></div>';
    }
    let cls = 'fb-miss';
    let title = '未命中要点';
    if (result.status === 'complete') { cls = 'fb-ok'; title = '命中全部要点'; }
    else if (result.status === 'partial') { cls = 'fb-partial'; title = '部分命中：还差 ' + result.misses.length + ' 个要点'; }
    else if (result.status === 'error') { cls = 'fb-error'; title = '有常见错误'; }
    else if (result.status === 'blank') { cls = 'fb-blank'; title = '未填写'; }
    const lines = [];
    if (result.misses && result.misses.length) {
      lines.push('<div class="fb-line">还缺：' + result.misses.map(function (m) { return esc(m.label); }).join('、') + '</div>');
    }
    if (result.trapsHit && result.trapsHit.length) {
      lines.push('<div class="fb-line">注意：' + result.trapsHit.map(function (t) { return esc(t.message); }).join('；') + '</div>');
    }
    lines.push('<div class="ref">参考答案：' + esc(field.answer) + '</div>');
    return '<div class="fb ' + cls + '"><div class="fb-title">' + esc(title) + '</div>' + lines.join('') + '</div>';
  }

  function starName(n) {
    return n >= 3 ? '必背' : (n === 2 ? '熟悉' : '了解·可跳过');
  }

  function renderFieldBody(field, value, result, compact) {
    const isOptional = field.required === false;
    const tag = isOptional ? '<span class="tag optional">选填</span>' : '<span class="tag required">必填</span>';
    const stars = cardStars({ stars: field.stars });
    const chips = state.mode === 'review' ? renderChips(field) : '';
    return '<div class="field-body ' + (compact ? 'compact' : '') + '">' +
      '<div class="field-meta"><span class="field-stars stars-' + stars + '" title="重要度：' + starName(stars) + '">' + starsText(stars) + ' <small>' + starName(stars) + '</small></span>' + tag + '</div>' +
      '<textarea data-field="' + esc(field.id) + '" rows="' + (compact ? 3 : 4) + '" placeholder="写关键词即可；不需要整段背诵" aria-label="' + esc(field.label) + '">' + esc(value || '') + '</textarea>' +
      chips + renderFeedback(field, result) +
      '</div>';
  }

  function splitLabel(label) {
    const m = String(label || '').match(/^(\d{2})\s*(.+)$/);
    return m ? { num: m[1], title: m[2] } : { num: '·', title: label || '' };
  }

  function renderFieldSection(field, answers, resultMap) {
    const parts = splitLabel(field.label);
    const body = renderFieldBody(field, answers[field.id] || '', resultMap[field.id] || null, false);
    if (field.required === false) {
      return '<section class="field field-optional" id="field-' + esc(field.id) + '">' +
        '<div class="field-head"><span class="fnum">' + esc(parts.num) + '</span><h3>' + esc(parts.title) + '</h3></div>' +
        '<details class="field-fold"><summary>展开选填内容（不计分，先自己回忆）</summary>' + body + '</details>' +
        '</section>';
    }
    return '<section class="field" id="field-' + esc(field.id) + '">' +
      '<div class="field-head"><span class="fnum">' + esc(parts.num) + '</span><h3>' + esc(parts.title) + '</h3></div>' +
      body +
      '</section>';
  }

  function renderPairSection(fields, answers, resultMap) {
    const clinical = fields.find(function (f) { return f.id === '06a'; });
    const adverse = fields.find(function (f) { return f.id === '06b'; });
    if (!clinical || !adverse) return '';
    function sub(field, title) {
      return '<div class="subfield"><div class="subhead"><span class="subhead-title">' + esc(title) + '</span></div>' +
        renderFieldBody(field, answers[field.id] || '', resultMap[field.id] || null, false) + '</div>';
    }
    return '<section class="field field-group">' +
      '<div class="field-head"><span class="fnum">06</span><h3>临床应用与不良反应</h3></div>' +
      '<div class="field-pair">' + sub(clinical, '临床应用') + sub(adverse, '不良反应') + '</div>' +
      '</section>';
  }

  function renderDrugFields(card, answers, resultMap) {
    const out = [];
    let pairRendered = false;
    const min = minStars();
    const fields = Engine.getCardFields(card).filter(function (field) {
      return cardStars({ stars: field.stars }) >= min;
    });
    fields.forEach(function (field) {
      if (field.id === '06a') {
        out.push(renderPairSection(fields, answers, resultMap));
        pairRendered = true;
        return;
      }
      if (field.id === '06b' && pairRendered) return;
      out.push(renderFieldSection(field, answers, resultMap));
    });
    return out.join('');
  }

  function renderComparison(card, answers, resultMap) {
    const enriched = {};
    Engine.getCardFields(card).forEach(function (field) { enriched[field.id] = field; });
    const cols = card.columns.map(function (col) {
      return '<div class="compare-col-head">' + esc(col.label) + '</div>';
    }).join('');
    const rows = card.rows.map(function (row) {
      const cells = card.columns.map(function (col) {
        const raw = row.cells[col.id];
        const field = enriched[raw.id] || raw;
        return '<div class="compare-cell" data-label="' + esc(col.label) + '">' + renderFieldBody(field, answers[field.id] || '', resultMap[field.id] || null, true) + '</div>';
      }).join('');
      return '<div class="compare-row"><div class="compare-row-head">' + esc(row.label) + '</div>' + cells + '</div>';
    }).join('');
    return '<div class="compare-wrap"><div class="compare-table" style="--cols:' + card.columns.length + '">' +
      '<div class="compare-row compare-row-heading"><div class="compare-corner">' + esc(card.corner || '药物') + '</div>' + cols + '</div>' + rows +
      '</div></div><div class="compare-hint">表格可左右滑动查看</div>';
  }

  function renderResultBanner(result) {
    const pct = Math.round(result.score * 100);
    const misses = missCount(result);
    const isError = !!result.error;
    const scopeChanged = !!result.starFilter && result.starFilter !== state.starFilter;
    const fieldById = {};
    Engine.getCardFields(currentCard()).forEach(function (field) { fieldById[field.id] = field; });
    const trapMessages = [];
    (result.results || []).forEach(function (r) {
      if (!r.trapsHit || !r.trapsHit.length) return;
      const label = fieldById[r.fieldId] ? fieldById[r.fieldId].label : r.fieldId;
      r.trapsHit.slice(0, 2).forEach(function (t) {
        trapMessages.push(label + '：' + String(t.message).replace(/[。；;]+$/, ''));
      });
    });
    const passText = isError
      ? '触发常见错误，已自动记入错题本。'
      : (result.wrong
        ? '低于 80%，已自动记入错题本。'
        : (misses > 0 ? '已通过，但还有 ' + misses + ' 个核心要点未命中。' : '已通过。'));
    const ring = isError
      ? '<div class="score-ring is-error"><span>未过</span></div>'
      : '<div class="score-ring" style="--p:' + pct + '"><span>' + pct + '<small>%</small></span></div>';
    const sub = isError
      ? (trapMessages.length
        ? '常见错误：' + trapMessages.join('；') + '。改掉后重新提交。'
        : '本卡触发常见错误，按错题处理；请按反馈改正后重新提交。')
      : '本题必填格平均得分 ' + pct + '%；' + passText +
        (state.filter === 'wrong' && !result.wrong ? ' 已移出错题本；点“下一张”继续。' : '');
    return '<div class="result-banner ' + (result.wrong ? 'is-wrong' : 'is-pass') + (result.stale || scopeChanged ? ' is-stale' : '') + '" role="status" aria-live="polite" tabindex="-1">' +
      ring +
      '<div class="result-copy"><div class="result-title">' + esc(resultTitle(result)) + '</div>' +
      '<div class="result-sub">' + sub + '</div>' +
      '<div class="stale-note">' + (scopeChanged ? '重要度筛选已改变，点击“提交并判分”后按当前星级重新计分。' : '内容已修改，点击“提交并判分”后更新结果。') + '</div></div></div>';
  }

  function renderMnemonic(card) {
    if (!card.mnemonic) return '';
    return '<details class="mnemonic"><summary>背诵口诀 <span>（先自己回想，再展开）</span></summary>' +
      '<div class="mnemonic-text">' + esc(card.mnemonic) + '</div></details>';
  }

  function renderIntro() {
    return '<div class="intro"><b>怎么用：</b>先自己回忆并写下关键词，再点“提交并判分”。' +
      (state.mode === 'review' ? '温习模式显示可展开的口诀和打乱的候选词（含干扰项）。' : '自测模式为独立空白草稿，不显示口诀和候选词；提交后给标准答案。') +
      ' 判分只核对关键词要点，不评价作文式表达。通过线：必填格平均达到 80%，且没有触发常见错误。' +
      ' 星星是重要度：★★★必背、★★熟悉、★了解可跳过；左侧“重要度筛选”可以只看★★以上或只看★★★，被筛掉的格子不参与判分。</div>';
  }

  function renderActions(card, result) {
    const hasResult = !!result;
    return '<div class="actions">' +
      '<button type="button" class="btn primary" data-action="submit">' + (hasResult ? '重新提交并判分' : '提交并判分') + '</button>' +
      '<button type="button" class="btn secondary" data-action="next">下一张</button>' +
      '<button type="button" class="btn ghost" data-action="reset">清空本题</button>' +
      '<span class="shortcut">Ctrl + Enter 提交</span>' +
      '</div>';
  }

  function renderCard(card) {
    const result = state.results[card.id] || null;
    const answers = state.answers[card.id] || {};
    const resultMap = fieldResultMap(result);
    const body = card.type === 'comparison' ? renderComparison(card, answers, resultMap) : renderDrugFields(card, answers, resultMap);
    const stars = cardStars(card);
    return '<div class="card-head">' +
      '<div class="badge-row"><span class="badge">' + esc(card.badge) + '</span><span class="card-stars stars-' + stars + '" title="重要度：' + starName(stars) + '">' + starsText(stars) + ' <small>' + starName(stars) + '</small></span><span class="chapter">' + esc(card.chapter) + '</span></div>' +
      '<h1 tabindex="-1" id="card-title">' + esc(card.title) + '</h1>' +
      '<p class="subtitle">' + esc(card.subtitle) + '</p>' +
      '<div class="source">出处：' + esc(card.source) + '</div>' +
      '<div class="star-legend"><span>★★★ 必背</span><span>★★ 熟悉</span><span>★ 了解·可跳过</span></div>' +
      '</div>' +
      (result ? renderResultBanner(result) : '') +
      (state.mode === 'review' ? renderMnemonic(card) : '') +
      (result ? '' : renderIntro()) +
      body +
      renderActions(card, result) +
      '<div class="takeaway"><b>本卡一句话：</b>' + esc(card.explanation) + '</div>';
  }

  function autosizeTextarea(textarea) {
    if (!textarea) return;
    textarea.style.height = 'auto';
    const height = Math.min(Math.max(textarea.scrollHeight, 80), 240);
    textarea.style.height = height + 'px';
  }

  function autosizeAll() {
    document.querySelectorAll('textarea[data-field]').forEach(autosizeTextarea);
  }

  function scrollToCard(focusTitle) {
    const panel = document.querySelector('.card-panel');
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focusTitle) {
      const title = document.getElementById('card-title');
      if (title) title.focus({ preventScroll: true });
    }
  }

  function focusAfterRender(selector) {
    const el = document.querySelector(selector);
    if (el) el.focus({ preventScroll: true });
  }

  function switchModule(id) {
    const targetModule = modules.find(function (m) { return m.id === id; });
    if (!targetModule || !targetModule.ready || targetModule.id === state.moduleId) return;
    saveState();
    state.moduleId = targetModule.id;
    activeModule = targetModule;
    cards = targetModule.cards;
    state.filter = 'all';
    reconcileCurrentCard();
    saveState();
    render();
    scrollToCard(true);
  }

  function render() {
    const card = currentCard();
    const moduleLabel = '模块' + activeModule.id + ' · ' + activeModule.name;
    document.title = '药理学六格卡 · 模块' + activeModule.id;
    app.innerHTML =
      '<header class="topbar">' +
      '<div class="brand"><div class="brand-mark">药</div><div><div class="brand-title">药理学六格卡</div><div class="brand-sub" title="' + esc(moduleLabel) + '">' + esc(moduleLabel) + '</div></div></div>' +
      '<div class="stats" id="stats">' + renderStats() + '</div>' +
      '</header>' +
      '<div class="layout">' + renderSidebar() +
      '<main class="main"><div class="card-panel">' + renderCard(card) + '</div></main>' +
      '</div>';
    autosizeAll();
    updateStorageWarning();
  }

  function submitCurrent() {
    const card = currentCard();
    const answers = state.answers[card.id] || {};
    const graded = Engine.gradeCard(card, answers, { minStars: minStars() });
    state.results[card.id] = {
      score: graded.score,
      wrong: graded.wrong,
      error: !!graded.error,
      results: graded.results,
      stale: false,
      starFilter: state.starFilter,
      submittedAt: new Date().toISOString()
    };
    if (!state.answers[card.id]) state.answers[card.id] = {};
    // 错题本里改到通过时先留在当前卡展示结果；否则通过后卡片立刻移出列表，
    // 当前卡会被切走，看起来像提交失败。
    if (!(state.filter === 'wrong' && !state.results[card.id].wrong)) {
      reconcileCurrentCard();
    }
    saveState();
    render();
    const banner = document.querySelector('.result-banner');
    if (banner) {
      banner.scrollIntoView({ behavior: 'smooth', block: 'start' });
      banner.focus({ preventScroll: true });
    }
  }

  function nextCard() {
    let visible = visibleCards();
    if (!visible.length) {
      state.filter = 'all';
      visible = cards;
    }
    const idx = visible.findIndex(function (c) { return c.id === state.currentId; });
    const next = visible[(idx + 1 + visible.length) % visible.length] || cards[0];
    state.currentId = next.id;
    saveState();
    render();
    scrollToCard(true);
  }

  document.addEventListener('click', function (event) {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    if (action === 'mode') {
      state.mode = target.getAttribute('data-mode') === 'test' ? 'test' : 'review';
      reconcileCurrentCard();
      saveState();
      render();
      focusAfterRender('[data-action="mode"][data-mode="' + state.mode + '"]');
    } else if (action === 'star') {
      const rawStar = target.getAttribute('data-star');
      state.starFilter = ['all', '2', '3'].indexOf(rawStar) !== -1 ? rawStar : 'all';
      reconcileCurrentCard();
      saveState();
      render();
      focusAfterRender('[data-action="star"][data-star="' + state.starFilter + '"]');
    } else if (action === 'filter') {
      state.filter = target.getAttribute('data-filter') === 'wrong' ? 'wrong' : 'all';
      reconcileCurrentCard();
      saveState();
      render();
      focusAfterRender('[data-action="filter"][data-filter="' + state.filter + '"]');
    } else if (action === 'select-card') {
      state.currentId = target.getAttribute('data-card-id');
      saveState();
      render();
      scrollToCard(true);
    } else if (action === 'option') {
      event.preventDefault();
      const fieldId = target.getAttribute('data-field');
      const option = target.getAttribute('data-option');
      const textarea = document.querySelector('textarea[data-field="' + fieldId + '"]');
      if (!textarea) return;
      const current = textarea.value.trim();
      if (current.indexOf(option) === -1) {
        textarea.value = current ? current + '、' + option : option;
      }
      saveAnswer(fieldId, textarea.value);
      markStale();
      autosizeTextarea(textarea);
      textarea.focus();
    } else if (action === 'submit') {
      submitCurrent();
    } else if (action === 'next') {
      nextCard();
    } else if (action === 'reset') {
      const id = state.currentId;
      delete state.answers[id];
      delete state.results[id];
      reconcileCurrentCard();
      saveState();
      render();
      scrollToCard(false);
      focusAfterRender('[data-action="submit"]');
    } else if (action === 'clear-all') {
      if (!window.confirm('清空当前模块（模块' + activeModule.id + '）温习和自测的全部作答与判分记录？其他模块不受影响，此操作不可撤销。')) return;
      state.modeData = { review: emptyModeData(), test: emptyModeData() };
      state.filter = 'all';
      state.currentId = cards[0].id;
      saveState();
      render();
      scrollToCard(true);
    }
  });

  document.addEventListener('change', function (event) {
    const target = event.target;
    if (target && target.id === 'module-select') switchModule(target.value);
  });

  document.addEventListener('input', function (event) {
    const target = event.target;
    if (target && target.matches && target.matches('textarea[data-field]')) {
      saveAnswer(target.getAttribute('data-field'), target.value);
      markStale();
      autosizeTextarea(target);
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.isComposing || event.keyCode === 229) return;
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      submitCurrent();
    }
  });

  reconcileCurrentCard();
  render();
  window.addEventListener('resize', autosizeAll);
})();
