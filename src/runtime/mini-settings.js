// Prism Pet & Motion — Top-Right Titlebar Mini Settings Icon & Popover (0 deps, 0 innerHTML, 0 idle rAF)
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') {
    root.__agPrismMiniSettings = api;
    try {
      if (root.window && root.window !== root) root.window.__agPrismMiniSettings = api;
    } catch {}
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const NO_TR_ATTRS = Object.freeze({
    translate: 'no',
    'data-no-translate': 'true',
    'data-agy-no-translate': 'true',
    'data-ag-localization-skip': 'true',
    'data-antigravity-zh-skip': '1',
    'data-ag-no-i18n': '1',
    'data-ag-owned': '1',
  });

  const TITLEBAR_ANCHOR_SELS = [
    '[data-testid="titlebar-more-actions"]',
    '[data-testid="toggle-overview-panel"]',
    '[data-testid="toggle-aux-sidebar"]',
  ];

  const PET_SLOTS = Object.freeze([
    { key: 'c', zh: '螃蟹', en: 'Crab', hex: '#d97757' },
    { key: 'k', zh: '紫猫', en: 'Cat', hex: '#947fd6' },
    { key: 'd', zh: '白龙', en: 'Dragon', hex: '#d7dfef' },
    { key: 'w', zh: '蓝鲸', en: 'Whale', hex: '#4e6fff' },
    { key: 'm', zh: '迷你蟹', en: 'Minis', hex: '#fb923c' },
  ]);

  const MASCOT_PRESETS = Object.freeze([
    { id: 'crab', zh: '双宠', en: 'Duo' },
    { id: 'minis', zh: '双宠+迷你', en: 'Duo+Mini' },
    { id: 'quad', zh: '四宠', en: 'Quad' },
    { id: 'quad-minis', zh: '全家福', en: 'All' },
    { id: 'off', zh: '关闭', en: 'Off' },
  ]);

  const PRESET_MAP = Object.freeze({
    off: { c: 0, k: 0, d: 0, w: 0, minis: false },
    crab: { c: 1, k: 1, d: 0, w: 0, minis: false },
    dual: { c: 1, k: 1, d: 0, w: 0, minis: false },
    minis: { c: 1, k: 1, d: 0, w: 0, minis: true },
    quad: { c: 1, k: 1, d: 1, w: 1, minis: false },
    'quad-minis': { c: 1, k: 1, d: 1, w: 1, minis: true },
  });

  const STRINGS = Object.freeze({
    zh: {
      title: '桌宠与动效',
      triggerTip: '桌宠与动效设置 (Option+Shift+M)',
      secMascot: '像素桌宠',
      codexLabel: '羁绊与 18 项互动图鉴',
      codexOff: '开启桌宠后可查看图鉴',
      secMotion: '对话动效与光效',
      motionLevel: '动效档位',
      mUltra: '极速', mStd: '标准', mSubtle: '轻柔', mOff: '关闭',
      aura: '底部光晕',
      darkAura: '暗色极光',
      dSubtle: '柔和', dBal: '平衡', dVivid: '鲜明',
      auraStyle: '极光风格',
      accentTone: '光效色系',
      aFollow: '跟随', aCobalt: '钴蓝', aIris: '鸢尾', aAmber: '琥珀', aMono: '单色',
      homeRipple: '主页点击水波纹',
      homeGlow: '主页背景微光',
      convRipple: '对话水波纹',
      rOff: '关', rSubtle: '轻', rMed: '中', rFull: '强',
      secTools: '交互增强',
      effortSlider: '思考强度滑条',
      effortMemory: '跨模型档位记忆',
      contextMenu: '对话右键 /btw 菜单',
      secPerf: '性能与语言',
      perfMode: '性能档位',
      pBal: '平衡', pPerf: '省电', pQual: '画质',
      ignoreRm: '忽略系统减弱动态',
      lang: '语言',
      lAuto: '自动', lZh: '中文', lEn: 'EN',
      footHint: '快捷键 Option+Shift+M',
    },
    en: {
      title: 'Pet & Motion',
      triggerTip: 'Pet & Motion Settings (Option+Shift+M)',
      secMascot: 'Pixel Mascots',
      codexLabel: 'Bond & 18-Item Codex',
      codexOff: 'Enable mascots to view codex',
      secMotion: 'Conversation Motion & Aura',
      motionLevel: 'Motion Tier',
      mUltra: 'Ultra', mStd: 'Std', mSubtle: 'Subtle', mOff: 'Off',
      aura: 'Bottom Aura',
      darkAura: 'Dark Aura',
      dSubtle: 'Subtle', dBal: 'Balanced', dVivid: 'Vivid',
      auraStyle: 'Aura Style',
      accentTone: 'Glow Accent',
      aFollow: 'Auto', aCobalt: 'Cobalt', aIris: 'Iris', aAmber: 'Amber', aMono: 'Mono',
      homeRipple: 'Home Click Ripple',
      homeGlow: 'Home Ambient Glow',
      convRipple: 'Chat Ripple',
      rOff: 'Off', rSubtle: 'Subtle', rMed: 'Med', rFull: 'Full',
      secTools: 'Interaction Tools',
      effortSlider: 'Reasoning Effort Slider',
      effortMemory: 'Effort Level Memory',
      contextMenu: 'Chat /btw Right-Click Menu',
      secPerf: 'Performance & Language',
      perfMode: 'Perf Mode',
      pBal: 'Balanced', pPerf: 'Eco', pQual: 'Quality',
      ignoreRm: 'Ignore Reduced Motion',
      lang: 'Language',
      lAuto: 'Auto', lZh: 'ZH', lEn: 'EN',
      footHint: 'Shortcut Option+Shift+M',
    },
  });

  const safe = (fn) => { try { return fn(); } catch {} };
  const isFn = (v) => typeof v === 'function';

  function parseRoster(raw) {
    const k = raw === false ? 'off' : raw === 'dual' ? 'crab' : (typeof raw === 'string' && raw ? raw : 'crab');
    if (PRESET_MAP[k]) return { ...PRESET_MAP[k] };
    const m = /^r:(?:([ckdw][0-4](?:,[ckdw][0-4])*)?(\+m)?)$/.exec(k);
    if (!m) return { c: 1, k: 1, d: 0, w: 0, minis: false };
    const out = { c: 0, k: 0, d: 0, w: 0, minis: Boolean(m[2]) };
    if (m[1]) {
      for (const tok of m[1].split(',')) {
        if ('ckdw'.includes(tok[0]) && Number(tok.slice(1)) > 0) out[tok[0]] = 1;
      }
    }
    return out;
  }

  function encodeRoster(st = {}) {
    const c = st.c > 0 ? 1 : 0;
    const k = st.k > 0 ? 1 : 0;
    const d = st.d > 0 ? 1 : 0;
    const w = st.w > 0 ? 1 : 0;
    const m = Boolean(st.minis);
    if (!c && !k && !d && !w && !m) return 'off';
    if (c && k && !d && !w) return m ? 'minis' : 'crab';
    if (c && k && d && w) return m ? 'quad-minis' : 'quad';
    const parts = [['c1', c], ['k1', k], ['d1', d], ['w1', w]].filter((p) => p[1]).map((p) => p[0]);
    return 'r:' + parts.join(',') + (m ? '+m' : '');
  }

  function applyNoTr(el) {
    if (el && isFn(el.setAttribute)) {
      for (const [k, v] of Object.entries(NO_TR_ATTRS)) el.setAttribute(k, v);
    }
    return el;
  }

  function readBondSummary(win) {
    const bm = G.__agPrismMascotBond || win?.__agPrismMascotBond || null;
    let snap = null;
    if (isFn(bm?.readSnapshot)) safe(() => { snap = bm.readSnapshot(win); });
    if (!snap) {
      safe(() => {
        const raw = win?.localStorage?.getItem?.('ag-prism:mascot-bond-v1');
        if (typeof raw === 'string' && raw) snap = JSON.parse(raw);
      });
    }
    const total = Array.isArray(bm?.CODEX_CATALOG) && bm.CODEX_CATALOG.length ? bm.CODEX_CATALOG.length : 18;
    const thresholds = [0, 30, 90, 200, 360];
    let maxLv = 1;
    for (const sp of ['clawd', 'cat', 'dragon', 'whale']) {
      const xp = Number(snap?.pets?.[sp]?.xp || 0);
      let lv = 1;
      for (let i = 1; i < thresholds.length; i++) if (xp >= thresholds[i]) lv = i + 1;
      if (lv > maxLv) maxLv = lv;
    }
    let done = 0;
    const cdx = snap?.codex && typeof snap.codex === 'object' ? snap.codex : null;
    if (cdx) {
      for (const rec of Object.values(cdx)) {
        if (rec && typeof rec === 'object' && ((Array.isArray(rec.p) && rec.p.length > 0) || Number(rec.n) > 0)) done += 1;
      }
    }
    return { lv: maxLv, done, total };
  }

  function createMiniSettingsController({
    doc: docOpt,
    win: winOpt,
    getConfig,
    getLang,
    isDark: isDarkOpt,
    onPreview,
    onPatch,
    version = '1.0.0',
  } = {}) {
    const doc = docOpt || (typeof document !== 'undefined' ? document : null);
    const win = winOpt || doc?.defaultView || (typeof window !== 'undefined' ? window : G);
    let destroyed = false;
    let open = false;
    let slotEl = null;
    let btnEl = null;
    let popEl = null;
    let codexBadgeEl = null;
    let listenersBound = false;
    let lastRenderSig = '';
    let draggingRange = false;

    const mk = (tag, cls, txt) => {
      const el = doc.createElement(tag);
      if (cls) el.className = cls;
      if (txt != null) el.textContent = String(txt);
      return el;
    };

    const mkIconSvg = () => {
      const svg = doc.createElementNS ? doc.createElementNS(NS, 'svg') : doc.createElement('svg');
      svg.setAttribute('viewBox', '0 0 20 20');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('aria-hidden', 'true');
      const addPath = (d, attrs = {}) => {
        const p = doc.createElementNS ? doc.createElementNS(NS, 'path') : doc.createElement('path');
        p.setAttribute('d', d);
        for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
        svg.appendChild(p);
      };
      // Minimal pixel-spark + paw emblem
      addPath('M10 2.2L11.6 7.4L16.8 9L11.6 10.6L10 15.8L8.4 10.6L3.2 9L8.4 7.4Z', {
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linejoin': 'round',
      });
      addPath('M15.4 14.2L16.2 16.2L18.2 17L16.2 17.8L15.4 19.8L14.6 17.8L12.6 17L14.6 16.2Z', {
        fill: 'currentColor',
        opacity: '0.85',
      });
      return svg;
    };

    const isZh = () => {
      const l = String((isFn(getLang) ? getLang() : getConfig?.()?.language) || '').toLowerCase();
      if (l.startsWith('zh')) return true;
      if (l.startsWith('en')) return false;
      const navLang = String(win?.navigator?.language || doc?.documentElement?.lang || '').toLowerCase();
      return navLang.startsWith('zh');
    };
    const isDark = () => {
      if (isFn(isDarkOpt)) return Boolean(safe(() => isDarkOpt()));
      const attr = doc?.documentElement?.getAttribute?.('data-ag-cs-theme');
      if (attr === 'light') return false;
      if (attr === 'dark') return true;
      return !doc?.body?.classList?.contains?.('theme-light');
    };
    const T = () => (isZh() ? STRINGS.zh : STRINGS.en);
    const readCfg = () => (isFn(getConfig) ? getConfig() || {} : {});

    const patch = (obj, { preview = false } = {}) => {
      if (destroyed || !obj || typeof obj !== 'object') return;
      if (preview && isFn(onPreview)) {
        safe(() => onPreview(obj));
        return;
      }
      safe(() => onPatch?.(obj));
      if (open && !draggingRange) renderPopover(false);
    };

    const findTitlebarAnchor = () => {
      if (!doc || !isFn(doc.querySelector)) return null;
      for (const sel of TITLEBAR_ANCHOR_SELS) {
        const el = doc.querySelector(sel);
        if (el && el.parentElement && el.isConnected !== false) return el;
      }
      return null;
    };

    const ensureTrigger = () => {
      if (destroyed || !doc || !doc.body) return null;
      if (!slotEl) {
        slotEl = applyNoTr(mk('div', 'ag-pm-trigger-slot ag-pm-root'));
        slotEl.setAttribute('data-testid', 'ag-pm-settings-slot');
        btnEl = applyNoTr(mk('button', 'ag-pm-trigger'));
        btnEl.type = 'button';
        btnEl.setAttribute('data-testid', 'ag-pm-settings-trigger');
        btnEl.setAttribute('aria-haspopup', 'dialog');
        btnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
        btnEl.title = T().triggerTip;
        btnEl.setAttribute('aria-label', T().triggerTip);
        btnEl.appendChild(mkIconSvg());
        btnEl.addEventListener('click', (e) => {
          e?.stopPropagation?.();
          toggle();
        });
        slotEl.appendChild(btnEl);
      } else if (btnEl) {
        btnEl.title = T().triggerTip;
        btnEl.setAttribute('aria-label', T().triggerTip);
        btnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
      }

      const anchor = findTitlebarAnchor();
      if (anchor && anchor.parentElement) {
        const parent = anchor.parentElement;
        // Mount immediately before Powertools' titlebar-quick root or the native anchor so we sit neatly side-by-side
        const ptQuick = parent.querySelector?.('[data-agy-powertools-root="titlebar-quick"]') || null;
        const refNode = ptQuick && ptQuick.parentElement === parent ? ptQuick : anchor;
        slotEl.removeAttribute('data-pm-floating');
        if (slotEl.parentElement !== parent || slotEl.nextSibling !== refNode) {
          parent.insertBefore(slotEl, refNode);
        }
      } else {
        slotEl.setAttribute('data-pm-floating', '1');
        if (slotEl.parentElement !== doc.body) doc.body.appendChild(slotEl);
      }
      return slotEl;
    };

    const close = () => {
      open = false;
      draggingRange = false;
      lastRenderSig = '';
      if (btnEl) btnEl.setAttribute('aria-expanded', 'false');
      if (popEl) {
        safe(() => popEl.remove());
        popEl = null;
        codexBadgeEl = null;
      }
    };

    const mkSegRow = (label, options, curVal, onPick) => {
      const row = mk('div', 'ag-pm-row');
      row.appendChild(mk('span', 'ag-pm-lbl', label));
      const grp = mk('div', 'ag-pm-segs');
      for (const [val, text] of options) {
        const b = mk('button', 'ag-pm-chip', text);
        b.type = 'button';
        b.setAttribute('data-active', String(curVal) === String(val) ? '1' : '0');
        b.setAttribute('aria-pressed', String(curVal) === String(val) ? 'true' : 'false');
        b.addEventListener('click', (e) => {
          e?.stopPropagation?.();
          onPick(val);
        });
        grp.appendChild(b);
      }
      row.appendChild(grp);
      return row;
    };

    const mkSwitchRow = (label, checked, onToggle) => {
      const row = mk('div', 'ag-pm-row');
      row.appendChild(mk('span', 'ag-pm-lbl', label));
      const sw = mk('button', 'ag-pm-switch');
      sw.type = 'button';
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-checked', checked ? 'true' : 'false');
      sw.addEventListener('click', (e) => {
        e?.stopPropagation?.();
        onToggle(!checked);
      });
      row.appendChild(sw);
      return row;
    };

    const mkRangeRow = (label, minVal, maxVal, curVal, unit, onInputVal, onCommitVal) => {
      const row = mk('div', 'ag-pm-row');
      row.appendChild(mk('span', 'ag-pm-lbl', label));
      const wrap = mk('div', 'ag-pm-range-wrap');
      const numVal = Math.max(minVal, Math.min(maxVal, Math.round(Number(curVal) || 0)));
      const inp = mk('input', 'ag-pm-range');
      inp.type = 'range';
      inp.min = String(minVal);
      inp.max = String(maxVal);
      inp.step = '1';
      inp.value = String(numVal);
      inp.setAttribute('aria-label', label);
      inp.setAttribute('data-testid', 'ag-pm-ambient-slider');
      const valEl = mk('span', 'ag-pm-range-val', `${numVal}${unit}`);
      const endDrag = () => { draggingRange = false; };
      inp.addEventListener('pointerdown', (e) => { e?.stopPropagation?.(); draggingRange = true; });
      inp.addEventListener('pointerup', endDrag);
      inp.addEventListener('pointercancel', endDrag);
      inp.addEventListener('blur', endDrag);
      inp.addEventListener('input', (e) => {
        e?.stopPropagation?.();
        const v = Math.max(minVal, Math.min(maxVal, Math.round(Number(inp.value) || 0)));
        valEl.textContent = `${v}${unit}`;
        onInputVal(String(v));
      });
      inp.addEventListener('change', (e) => {
        e?.stopPropagation?.();
        draggingRange = false;
        const v = Math.max(minVal, Math.min(maxVal, Math.round(Number(inp.value) || 0)));
        valEl.textContent = `${v}${unit}`;
        onCommitVal(String(v));
      });
      wrap.appendChild(inp);
      wrap.appendChild(valEl);
      row.appendChild(wrap);
      return row;
    };

    const positionPopover = () => {
      if (!popEl || !btnEl || !isFn(btnEl.getBoundingClientRect)) return;
      const r = btnEl.getBoundingClientRect();
      if (r && r.bottom > 0) {
        popEl.style.top = Math.round(r.bottom + 6) + 'px';
        const vw = win?.innerWidth || doc.documentElement?.clientWidth || 1280;
        const rightGap = Math.max(10, Math.round(vw - r.right));
        popEl.style.right = rightGap + 'px';
      }
    };

    const computeRenderSig = (cfg, zh, dark, bond) => [
      zh ? 'zh' : 'en',
      dark ? 'dark' : 'light',
      cfg.mascot === false ? 'off' : String(cfg.mascot || 'crab'),
      cfg.motionLevel || 'ultra',
      String(cfg.ambientIntensity ?? '100'),
      cfg.darkAura || 'subtle',
      cfg.darkAuraStyle || 'prism',
      cfg.accentTone || 'follow',
      cfg.homeRipple !== false ? '1' : '0',
      cfg.homeGlow !== false ? '1' : '0',
      cfg.convRipple || 'off',
      cfg.effortSliderModule !== 'off' && cfg.effortSliderModule !== false ? '1' : '0',
      cfg.effortMemory !== 'off' && cfg.effortMemory !== false ? '1' : '0',
      cfg.contextMenu !== false ? '1' : '0',
      cfg.performanceMode || 'balanced',
      cfg.ignoreReducedMotion ? '1' : '0',
      cfg.language || 'auto',
      `${bond.lv}:${bond.done}:${bond.total}`,
      version,
    ].join('|');

    const renderPopover = (force = false) => {
      if (destroyed || !doc || !doc.body || !open) return;
      if (draggingRange && popEl && popEl.isConnected !== false && !force) return;
      const cfg = readCfg();
      const s = T();
      const zh = isZh();
      const dark = isDark();
      const bond = readBondSummary(win);
      const sig = computeRenderSig(cfg, zh, dark, bond);

      if (popEl && popEl.isConnected !== false && !force && sig === lastRenderSig) {
        positionPopover();
        return;
      }

      const prevScrollTop = popEl ? Number(popEl.scrollTop) || 0 : 0;
      if (!popEl || popEl.isConnected === false) {
        popEl = applyNoTr(mk('div', 'ag-pm-pop ag-pm-root'));
        popEl.setAttribute('role', 'dialog');
        popEl.setAttribute('aria-label', s.title);
        popEl.setAttribute('data-testid', 'ag-pm-settings-popover');
        doc.body.appendChild(popEl);
      } else {
        while (popEl.firstChild) popEl.removeChild(popEl.firstChild);
      }
      lastRenderSig = sig;

      // Position below trigger button if anchored in titlebar
      positionPopover();

      // Header
      const head = mk('div', 'ag-pm-head');
      head.appendChild(mk('span', 'ag-pm-title', s.title));
      const clsBtn = mk('button', 'ag-pm-close', '×');
      clsBtn.type = 'button';
      clsBtn.setAttribute('aria-label', 'Close');
      clsBtn.addEventListener('click', (e) => { e?.stopPropagation?.(); close(); });
      head.appendChild(clsBtn);
      popEl.appendChild(head);

      // Section 1: Mascots + Bond Codex
      const secM = mk('div', 'ag-pm-sec');
      secM.appendChild(mk('div', 'ag-pm-sec-hdr', s.secMascot));
      const curMascot = cfg.mascot === false ? 'off' : String(cfg.mascot || 'crab');
      const presetRow = mk('div', 'ag-pm-pets');
      for (const p of MASCOT_PRESETS) {
        const b = mk('button', 'ag-pm-chip', zh ? p.zh : p.en);
        b.type = 'button';
        const act = curMascot === p.id;
        b.setAttribute('data-active', act ? '1' : '0');
        b.setAttribute('data-pm-mascot', p.id);
        b.addEventListener('click', (e) => { e?.stopPropagation?.(); patch({ mascot: p.id }); });
        presetRow.appendChild(b);
      }
      secM.appendChild(presetRow);

      const roster = parseRoster(curMascot);
      const speciesRow = mk('div', 'ag-pm-pets');
      for (const sp of PET_SLOTS) {
        const on = sp.key === 'm' ? roster.minis : roster[sp.key] > 0;
        const b = mk('button', 'ag-pm-chip');
        b.type = 'button';
        b.setAttribute('data-active', on ? '1' : '0');
        b.setAttribute('data-pm-slot', sp.key);
        const dot = mk('span', 'ag-pm-dot');
        dot.style.background = sp.hex;
        b.appendChild(dot);
        b.appendChild(doc.createTextNode(zh ? sp.zh : sp.en));
        b.addEventListener('click', (e) => {
          e?.stopPropagation?.();
          const next = parseRoster(readCfg().mascot);
          if (sp.key === 'm') next.minis = !next.minis;
          else next[sp.key] = next[sp.key] > 0 ? 0 : 1;
          patch({ mascot: encodeRoster(next) });
        });
        speciesRow.appendChild(b);
      }
      secM.appendChild(speciesRow);

      const codexBtn = mk('button', 'ag-pm-codex-btn');
      codexBtn.type = 'button';
      codexBtn.setAttribute('data-testid', 'ag-pm-open-codex');
      codexBtn.appendChild(mk('span', '', s.codexLabel));
      codexBadgeEl = mk('span', 'ag-pm-badge', curMascot === 'off' ? s.codexOff : `Lv.${bond.lv} · ${bond.done}/${bond.total}`);
      codexBtn.appendChild(codexBadgeEl);
      codexBtn.addEventListener('click', (e) => {
        e?.stopPropagation?.();
        const ui = G.__agPrismMascotCodexUi || win?.__agPrismMascotCodexUi;
        if (isFn(ui?.openCodex)) {
          close();
          safe(() => ui.openCodex({ doc, win, getLang: () => (isZh() ? 'zh-CN' : 'en') }));
        }
      });
      secM.appendChild(codexBtn);
      popEl.appendChild(secM);

      // Section 2: Conversation Motion, Aura & Ripples
      const secA = mk('div', 'ag-pm-sec');
      secA.appendChild(mk('div', 'ag-pm-sec-hdr', s.secMotion));
      secA.appendChild(mkSegRow(s.motionLevel, [
        ['ultra', s.mUltra], ['standard', s.mStd], ['subtle', s.mSubtle], ['off', s.mOff],
      ], cfg.motionLevel || 'ultra', (v) => patch({ motionLevel: v })));
      secA.appendChild(mkRangeRow(
        s.aura,
        0,
        100,
        cfg.ambientIntensity ?? '100',
        '%',
        (v) => patch({ ambientIntensity: v }, { preview: true }),
        (v) => patch({ ambientIntensity: v })
      ));
      if (dark) {
        secA.appendChild(mkSegRow(s.darkAura, [
          ['subtle', s.dSubtle], ['balanced', s.dBal], ['vivid', s.dVivid],
        ], cfg.darkAura || 'subtle', (v) => patch({ darkAura: v })));
        if ((cfg.accentTone || 'follow') === 'follow') {
          secA.appendChild(mkSegRow(s.auraStyle, [
            ['prism', 'Prism'], ['neon', 'Neon'],
          ], cfg.darkAuraStyle || 'prism', (v) => patch({ darkAuraStyle: v })));
        }
      }
      secA.appendChild(mkSegRow(s.accentTone, [
        ['follow', s.aFollow], ['cobalt', s.aCobalt], ['iris', s.aIris], ['amber', s.aAmber], ['mono', s.aMono],
      ], cfg.accentTone || 'follow', (v) => patch({ accentTone: v })));
      secA.appendChild(mkSwitchRow(s.homeRipple, cfg.homeRipple !== false, (v) => patch({ homeRipple: v })));
      secA.appendChild(mkSwitchRow(s.homeGlow, cfg.homeGlow !== false, (v) => patch({ homeGlow: v })));
      secA.appendChild(mkSegRow(s.convRipple, [
        ['off', s.rOff], ['subtle', s.rSubtle], ['medium', s.rMed], ['full', s.rFull],
      ], cfg.convRipple || 'off', (v) => patch({ convRipple: v })));
      popEl.appendChild(secA);

      // Section 3: Effort Slider & Context Menu
      const secT = mk('div', 'ag-pm-sec');
      secT.appendChild(mk('div', 'ag-pm-sec-hdr', s.secTools));
      const sliderOn = cfg.effortSliderModule !== 'off' && cfg.effortSliderModule !== false;
      secT.appendChild(mkSwitchRow(s.effortSlider, sliderOn, (v) => patch({ effortSliderModule: v ? 'auto' : 'off' })));
      const memOn = cfg.effortMemory !== 'off' && cfg.effortMemory !== false;
      secT.appendChild(mkSwitchRow(s.effortMemory, memOn, (v) => patch({ effortMemory: v ? 'on' : 'off' })));
      secT.appendChild(mkSwitchRow(s.contextMenu, cfg.contextMenu !== false, (v) => patch({ contextMenu: v })));
      popEl.appendChild(secT);

      // Section 4: Performance & Language
      const secP = mk('div', 'ag-pm-sec');
      secP.appendChild(mk('div', 'ag-pm-sec-hdr', s.secPerf));
      secP.appendChild(mkSegRow(s.perfMode, [
        ['balanced', s.pBal], ['performance', s.pPerf], ['quality', s.pQual],
      ], cfg.performanceMode || 'balanced', (v) => patch({ performanceMode: v })));
      secP.appendChild(mkSwitchRow(s.ignoreRm, Boolean(cfg.ignoreReducedMotion), (v) => patch({ ignoreReducedMotion: v })));
      secP.appendChild(mkSegRow(s.lang, [
        ['auto', s.lAuto], ['zh-CN', s.lZh], ['en', s.lEn],
      ], cfg.language || 'auto', (v) => patch({ language: v })));
      popEl.appendChild(secP);

      const foot = mk('div', 'ag-pm-foot');
      foot.appendChild(mk('span', '', s.footHint));
      foot.appendChild(mk('span', '', `v${version}`));
      popEl.appendChild(foot);
      if (prevScrollTop > 0) popEl.scrollTop = prevScrollTop;
    };

    const toggle = (force) => {
      if (destroyed) return;
      const next = typeof force === 'boolean' ? force : !open;
      if (next === open) return;
      open = next;
      if (btnEl) btnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) renderPopover(true);
      else close();
    };

    const onDocPointerDown = (e) => {
      if (!open || destroyed) return;
      const t = e?.target;
      if (t && (popEl?.contains?.(t) || slotEl?.contains?.(t))) return;
      close();
    };

    const onKeyDown = (e) => {
      if (destroyed || !e) return;
      if (open && e.key === 'Escape') {
        e.preventDefault?.();
        close();
        return;
      }
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && String(e.code || e.key || '').toLowerCase().replace(/^key/, '') === 'm') {
        e.preventDefault?.();
        toggle();
      }
    };

    const onBondUpdated = () => {
      if (!open || !codexBadgeEl || destroyed) return;
      const cfg = readCfg();
      if (cfg.mascot === 'off' || cfg.mascot === false) return;
      const bond = readBondSummary(win);
      codexBadgeEl.textContent = `Lv.${bond.lv} · ${bond.done}/${bond.total}`;
    };

    const bindListeners = (on) => {
      if (listenersBound === on) return;
      listenersBound = on;
      const op = on ? 'addEventListener' : 'removeEventListener';
      safe(() => doc?.[op]?.('pointerdown', onDocPointerDown, true));
      safe(() => win?.[op]?.('keydown', onKeyDown, true));
      safe(() => win?.[op]?.('ag-prism:mascot-bond-updated', onBondUpdated));
    };

    const sync = () => {
      if (destroyed) return;
      ensureTrigger();
      bindListeners(true);
      if (open) renderPopover(false);
    };

    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      close();
      bindListeners(false);
      safe(() => slotEl?.remove?.());
      slotEl = null;
      btnEl = null;
    };

    return {
      sync,
      open: () => toggle(true),
      close,
      toggle,
      isOpen: () => open,
      destroy,
      parseRoster,
      encodeRoster,
    };
  }

  return { createMiniSettingsController, parseRoster, encodeRoster };
});
