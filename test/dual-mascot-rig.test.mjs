import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const rig = require('../dual-mascot-rig.js');

test('dual-mascot-rig aligns strictly with official Claude Clawd PX=3 TICK=100 DOZE_TICK=400 open geometry', () => {
  assert.equal(rig.PX, 3);
  assert.equal(rig.TICK, 100);
  assert.equal(rig.DOZE_TICK, 400);
  const grid = rig.resolveClawdStandGrid();
  assert.deepEqual(grid, rig.OFFICIAL_OPEN_REF);
});

test('Gemini purple cat shares official blocky grammar without outlines or highlight noise', () => {
  const allowedChars = new Set(['#', 's', 'o', '.', ' ']);
  for (const partName of ['ears', 'body', 'eyes', 'legs', 'paws', 'tail']) {
    const group = rig.CAT_PARTS[partName];
    assert.ok(group && typeof group === 'object', `Expected CAT_PARTS.${partName}`);
    for (const [poseKey, layer] of Object.entries(group)) {
      if (!layer || !Array.isArray(layer.rows)) continue;
      for (const row of layer.rows) {
        for (const ch of row) {
          assert.ok(
            allowedChars.has(ch),
            `Unexpected char '${ch}' in CAT_PARTS.${partName}.${poseKey}`
          );
        }
      }
    }
  }
  assert.strictEqual(rig.CAT_PARTS.legs, rig.CLAWD_PARTS.legs);
});

test('buildClipLayers supports full theater, eggs, poke/sulk, and punctuation reactions', () => {
  const theaterPoses = [
    'idle',
    'happy',
    'groom',
    'pet',
    'write',
    'peek',
    'flat',
    'polish',
    'eat',
    'eatFish',
    'chaseDot',
    'catStretch',
    'letter',
    'plant',
    'butterfly',
    'stretch',
    'spinHop',
    'chatGreet',
    'tilt',
    'wow',
    'sulk',
    'onFire',
    'cheerSticks',
    'rickroll',
    'siren',
  ];
  for (const kind of ['clawd', 'cat']) {
    for (const pose of theaterPoses) {
      const layers = rig.buildClipLayers(kind, pose, 6, { clipTick: 6, dir: 'right', blink: false });
      assert.ok(Array.isArray(layers) && layers.length >= 3, `Expected rich layers for ${kind}:${pose}`);
    }
  }

  const fireLayers = rig.buildClipLayers('clawd', 'onFire', 12, { clipTick: 12 });
  assert.ok(fireLayers.includes(rig.PROPS.mug), 'onFire should include coffee mug');
  assert.ok(fireLayers.some((l) => l && l.grounded === true && l.rows.length > 5), 'onFire should include back fire layer');

  const cheerLayers = rig.buildClipLayers('cat', 'cheerSticks', 5, { clipTick: 5 });
  assert.ok(
    cheerLayers.some((l) => l === rig.PROPS.stickLT || l === rig.PROPS.stickUp || l === rig.PROPS.stickRT),
    'cheerSticks should include glowing stick prop'
  );

  const sirenLayers = rig.buildClipLayers('clawd', 'siren', 1, { clipTick: 1 });
  assert.ok(sirenLayers.includes(rig.PROPS.sirenF), 'siren phase 1 should mount front red siren');

  assert.deepEqual(Object.keys(rig.MINI_SPRITES).sort(), ['cowboy', 'shades', 'wizard']);
  for (const id of ['cowboy', 'shades', 'wizard']) {
    assert.ok(rig.MINI_ANIM_FRAMES[id]?.walkB?.rows?.length >= 6, `Missing walkB for ${id}`);
    assert.ok(rig.MINI_ANIM_FRAMES[id]?.trick?.rows?.length >= 6, `Missing trick for ${id}`);
  }
});

test('ecosystem poses, orchestrator ice crystal, doze Zzz, and mouth layers follow blocky grammar', () => {
  const allowedChars = new Set(['#', 's', 'o', '.', ' ']);
  for (const group of [rig.CLAWD_PARTS.mouth, rig.CAT_PARTS.mouth]) {
    assert.ok(group && typeof group === 'object', 'Expected mouth parts');
    for (const layer of Object.values(group)) {
      for (const row of layer.rows) {
        for (const ch of row) {
          assert.ok(allowedChars.has(ch), `Unexpected mouth char '${ch}'`);
        }
      }
    }
  }
  assert.ok(rig.PROPS.iceCrystal?.rows?.length >= 5, 'Expected iceCrystal prop');
  assert.ok(rig.SYMS.dozeZ1?.rows?.length >= 3, 'Expected dozeZ1 symbol');

  for (const pose of ['yawn', 'wave', 'salute', 'worry', 'carry']) {
    for (const kind of ['clawd', 'cat']) {
      const layers = rig.buildClipLayers(kind, pose, 4, { clipTick: 4, crystal: kind === 'clawd' });
      assert.ok(Array.isArray(layers) && layers.length >= 3, `Expected layers for ${kind}:${pose}`);
    }
  }
  const idleCrystal = rig.buildClipLayers('clawd', 'idle', 2, { crystal: true });
  assert.ok(idleCrystal.includes(rig.PROPS.iceCrystal), 'Clawd idle with crystal=true should mount iceCrystal');
});

test('classifyPairEncounter and stepMiniCrabCorridor model bump and pass-by mechanics deterministically', () => {
  assert.equal(typeof rig.classifyPairEncounter, 'function');
  assert.equal(typeof rig.stepMiniCrabCorridor, 'function');

  const headOn = rig.classifyPairEncounter({
    xA: 100,
    yA: 0,
    walkingA: true,
    dirA: 1,
    xB: 130,
    yB: 0,
    walkingB: true,
    dirB: -1,
    contactDist: 42,
  });
  assert.deepEqual(headOn, { kind: 'bump', sign: 1 });

  const soloPass = rig.classifyPairEncounter({
    xA: 100,
    yA: 0,
    walkingA: true,
    dirA: 1,
    xB: 126,
    yB: 0,
    walkingB: false,
    dirB: -1,
    contactDist: 42,
  });
  assert.deepEqual(soloPass, { kind: 'passBy', mover: 'A', stationary: 'B', dir: 1 });

  const overtake = rig.classifyPairEncounter({
    xA: 110,
    yA: 0,
    walkingA: true,
    dirA: 1,
    xB: 124,
    yB: 0,
    walkingB: true,
    dirB: 1,
    contactDist: 42,
  });
  assert.deepEqual(overtake, { kind: 'passBy', mover: 'A', stationary: 'B', dir: 1 });

  assert.equal(
    rig.classifyPairEncounter({ xA: 100, yA: 0, walkingA: true, dirA: 1, xB: 200, yB: 0, walkingB: true, dirB: -1 }),
    null
  );

  const boundaryCrabs = [{ id: 'cowboy', x: 3, px: 3, dir: -1, speed: 5 }];
  rig.stepMiniCrabCorridor(boundaryCrabs, { minX: 2, maxX: 120, nowTick: 1 });
  assert.equal(boundaryCrabs[0].px, 2);
  assert.equal(boundaryCrabs[0].dir, 1);

  const pairCrabs = [
    { id: 'cowboy', px: 50, dir: 1, speed: 2, blinkAt: -99 },
    { id: 'shades', px: 70, dir: -1, speed: 2, blinkAt: -99 },
  ];
  const ev1 = rig.stepMiniCrabCorridor(pairCrabs, { minX: 2, maxX: 220, contactDist: 26, nowTick: 10 });
  assert.equal(ev1.length, 1);
  assert.equal(ev1[0].type, 'crabBump');

  pairCrabs[0].px = 50;
  pairCrabs[0].dir = 1;
  pairCrabs[0].cooldownTick = -1;
  pairCrabs[0].bumpUntilTick = -1;
  pairCrabs[1].px = 70;
  pairCrabs[1].dir = -1;
  pairCrabs[1].cooldownTick = -1;
  pairCrabs[1].bumpUntilTick = -1;
  const ev2 = rig.stepMiniCrabCorridor(pairCrabs, { minX: 2, maxX: 220, contactDist: 26, nowTick: 25 });
  assert.equal(ev2.length, 1);
  assert.equal(ev2[0].type, 'crabPass');
});

test('static frame cache & adaptive heartbeat: skips redundant clearRect + style.transform writes, widens doze timer to 400ms, and pauses 100% when document.hidden', async () => {
  let clearRectCount = 0;
  let transformAssignCount = 0;
  const docListeners = new Map();

  function makeElem(tag, docRef) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    let _transform = '';
    const style = {
      display: '',
      zIndex: '',
      get transform() {
        return _transform;
      },
      set transform(v) {
        _transform = String(v);
        transformAssignCount += 1;
      },
    };
    const el = {
      tagName: String(tag).toUpperCase(),
      ownerDocument: docRef,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style,
      children,
      get firstChild() {
        return children[0] || null;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.get(k) ?? null;
      },
      appendChild(ch) {
        children.push(ch);
        return ch;
      },
      removeChild(ch) {
        const i = children.indexOf(ch);
        if (i >= 0) children.splice(i, 1);
        return ch;
      },
      getBoundingClientRect() {
        return { left: 0, top: 0, right: 96, bottom: 84, width: 720, height: 84 };
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatch(type, evt = {}) {
        for (const fn of [...(listeners.get(type) || [])]) fn({ type, button: 0, preventDefault() {}, stopPropagation() {}, ...evt });
      },
      getContext(kind) {
        if (kind !== '2d') return null;
        return {
          imageSmoothingEnabled: false,
          fillStyle: '',
          save() {},
          restore() {},
          setTransform() {},
          clearRect() {
            clearRectCount += 1;
          },
          beginPath() {},
          rect() {},
          clip() {},
          translate() {},
          scale() {},
          rotate() {},
          fillRect() {},
          drawImage() {},
        };
      },
    };
    return el;
  }

  const mockDoc = {
    hidden: false,
    defaultView: {
      devicePixelRatio: 1,
      matchMedia: () => ({ matches: false }),
    },
    createElement(tag) {
      return makeElem(tag, mockDoc);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchDoc(type) {
      for (const fn of [...(docListeners.get(type) || [])]) fn({ type });
    },
  };

  const host = makeElem('div', mockDoc);
  const stage = rig.mountDualMascotStage(host, {
    camp: 'gemini',
    streaming: false,
    reducedMotion: false, // 挂载后前 2.4s 内无随机眨眼/微抖，直接测试活跃 100ms 心跳下的静态帧缓存命中
  });

  try {
    const snap0 = stage.getLayoutSnapshot();
    assert.equal(snap0.perf.timerIntervalMs, 100, 'Active heartbeat must run at 100ms');
    assert.equal(clearRectCount, 2, 'Initial mount draws both main mascots once (habitat prop uses pure CSS SVG DataURI, 0 Canvas)');
    assert.equal(transformAssignCount, 2, 'Initial mount writes initial style.transform once per mascot');

    // 等待 260ms（跨过 2 拍心跳）：因姿态、帧签名与坐标完全未变，必须 0 次 clearRect、0 次 style.transform 写入！
    await new Promise((r) => setTimeout(r, 260));
    const snapIdle = stage.getLayoutSnapshot();
    assert.equal(clearRectCount, 2, 'Unchanged idle frames must completely skip Canvas clearRect/redraw');
    assert.equal(transformAssignCount, 2, 'Stationary mascots must completely skip DOM style.transform writes');
    assert.ok(snapIdle.perf.canvasSkips >= 2, 'Must record skipped canvas redraws');
    assert.ok(snapIdle.perf.domTransformSkips >= 2, 'Must record skipped DOM transform writes');

    // 进入 dozing 打盹态 -> 定时器自动拉宽至 400ms！
    stage.triggerDemo('doze');
    const snapDoze = stage.getLayoutSnapshot();
    assert.equal(snapDoze.dozing, true);
    assert.equal(snapDoze.perf.timerIntervalMs, 400, 'Dozing state must widen heartbeat timer to 400ms');

    // 鼠标靠近舞台 -> 0ms 立即唤醒恢复 100ms 灵敏心跳！
    host.dispatch('pointerenter');
    const snapWoke = stage.getLayoutSnapshot();
    assert.equal(snapWoke.dozing, false);
    assert.equal(snapWoke.perf.timerIntervalMs, 100, 'Pointer approach must restore 100ms heartbeat in 0ms');

    // 再次进入打盹，验证打字同样瞬间唤醒 100ms
    stage.triggerDemo('doze');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 400);
    stage.onUserType('hello!');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'User typing must restore 100ms heartbeat in 0ms');

    // document.hidden = true -> 100% 暂停定时器（timerIntervalMs === 0）
    mockDoc.hidden = true;
    mockDoc.dispatchDoc('visibilitychange');
    const snapHidden = stage.getLayoutSnapshot();
    assert.equal(snapHidden.perf.timerPaused, true, 'document.hidden must pause heartbeat 100%');
    assert.equal(snapHidden.perf.timerIntervalMs, 0);

    const tickAtHide = snapHidden.actors[0].tick;
    await new Promise((r) => setTimeout(r, 240));
    assert.equal(stage.getLayoutSnapshot().actors[0].tick, tickAtHide, 'Zero ticks may fire while document.hidden');

    // 标签页恢复可见 -> 自动重启心跳
    mockDoc.hidden = false;
    mockDoc.dispatchDoc('visibilitychange');
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, false);
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);
  } finally {
    stage.dispose();
  }
});

function createInteractiveStageHarness(opts = {}) {
  const store = new Map(Object.entries(opts.initialStore || {}));
  const fillColors = new Map();

  function makeElem(tag, docRef) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const style = {
      display: '',
      zIndex: '',
      transform: '',
      pointerEvents: '',
      cursor: '',
      touchAction: '',
    };
    const el = {
      tagName: String(tag).toUpperCase(),
      ownerDocument: docRef,
      clientWidth: opts.width || 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style,
      children,
      get firstChild() {
        return children[0] || null;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.get(k) ?? null;
      },
      appendChild(ch) {
        children.push(ch);
        return ch;
      },
      removeChild(ch) {
        const i = children.indexOf(ch);
        if (i >= 0) children.splice(i, 1);
        return ch;
      },
      getBoundingClientRect() {
        return { left: 0, top: 0, right: 96, bottom: 84, width: opts.width || 720, height: 84 };
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatch(type, evt = {}) {
        for (const fn of [...(listeners.get(type) || [])]) {
          fn({ type, button: 0, pointerId: 1, preventDefault() {}, stopPropagation() {}, ...evt });
        }
      },
      getContext(kind) {
        if (kind !== '2d') return null;
        return {
          imageSmoothingEnabled: false,
          _fill: '',
          get fillStyle() {
            return this._fill;
          },
          set fillStyle(v) {
            this._fill = String(v);
          },
          save() {},
          restore() {},
          setTransform() {},
          clearRect() {},
          beginPath() {},
          rect() {},
          clip() {},
          translate() {},
          scale() {},
          rotate() {},
          fillRect() {
            const key = el.dataset.miniCrab || el.className || 'canvas';
            if (!fillColors.has(key)) fillColors.set(key, new Set());
            fillColors.get(key).add(this._fill);
          },
          drawImage() {},
        };
      },
    };
    return el;
  }

  const localStorage = {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(String(k), String(v));
    },
    removeItem(k) {
      store.delete(String(k));
    },
  };

  const mockDoc = {
    hidden: false,
    defaultView: {
      devicePixelRatio: 1,
      localStorage,
      matchMedia: () => ({ matches: false }),
    },
    createElement(tag) {
      return makeElem(tag, mockDoc);
    },
    addEventListener() {},
    removeEventListener() {},
  };

  const host = makeElem('div', mockDoc);
  const stage = rig.mountDualMascotStage(host, {
    camp: opts.camp || 'gemini',
    mascot: opts.mascot,
    miniPileEnabled: opts.miniPileEnabled ?? true,
    reducedMotion: opts.reducedMotion ?? false,
    quietAfterMs: opts.quietAfterMs,
  });

  const findActorEl = (id) => host.children.find((c) => c.getAttribute?.('data-mascot-id') === id);
  const findMiniEl = (id) => {
    const group = host.children.find((c) => c.className === 'ag-v2-mini-pile');
    return group?.children.find((c) => c.dataset?.miniCrab === id) || null;
  };

  return { host, stage, store, fillColors, findActorEl, findMiniEl };
}

test('resolveGroundSeparation enforces >= 6px rigid-body clear gap across all 5 pets without overlap', () => {
  const crowded = [
    { id: 'cat', cx: 300, halfW: 22 },
    { id: 'clawd', cx: 300, halfW: 22 },
    { id: 'cowboy', cx: 300, halfW: 13 },
    { id: 'shades', cx: 301, halfW: 13 },
    { id: 'wizard', cx: 299, halfW: 13 },
  ];
  rig.resolveGroundSeparation(crowded, 14, 706, 6);
  const sorted = [...crowded].sort((a, b) => a.cx - b.cx);
  for (let i = 0; i < sorted.length; i++) {
    assert.ok(sorted[i].cx - sorted[i].halfW >= 13.99, 'Must stay inside left stage bound');
    assert.ok(sorted[i].cx + sorted[i].halfW <= 706.01, 'Must stay inside right stage bound');
    if (i < sorted.length - 1) {
      const gap = sorted[i + 1].cx - sorted[i].cx - (sorted[i].halfW + sorted[i + 1].halfW);
      assert.ok(gap >= 5.95, `Expected >= 6px clear gap between ${sorted[i].id} and ${sorted[i + 1].id}, got ${gap}`);
    }
  }

  // 验证真实 5 宠舞台拖拽同位松手后自动刚体推挤防重叠
  const { stage, findActorEl } = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: true });
  try {
    const snap0 = stage.getLayoutSnapshot();
    const clawdCx = snap0.actors.find((a) => a.id === 'clawd').worldCx;
    const catCx = snap0.actors.find((a) => a.id === 'cat').worldCx;
    const catEl = findActorEl('cat');
    // 将 cat 直接拖到与 clawd 完全重合的地面位置松手
    catEl.dispatch('pointerdown', { clientX: catCx, clientY: 80 });
    catEl.dispatch('pointermove', { clientX: clawdCx, clientY: 80 });
    catEl.dispatch('pointerup', { clientX: clawdCx, clientY: 80 });

    const snap1 = stage.getLayoutSnapshot();
    const grounded = [
      ...snap1.actors.map((a) => ({ id: a.id, cx: a.worldCx, hw: 22 })),
      ...snap1.minis.map((m) => ({ id: m.id, cx: m.worldCx, hw: 13 })),
    ].sort((a, b) => a.cx - b.cx);
    for (let i = 0; i < grounded.length - 1; i++) {
      const clearGap = grounded[i + 1].cx - grounded[i].cx - (grounded[i].hw + grounded[i + 1].hw);
      assert.ok(clearGap >= 5.5, `Grounded pets ${grounded[i].id} & ${grounded[i + 1].id} must not overlap (gap=${clearGap})`);
    }
  } finally {
    stage.dispose();
  }
});

test('obstacle encounters support parabolic leapfrog (~26px peak), autoPerch hitchhike, and greetTurn reversal', async () => {
  assert.equal(rig.chooseObstacleAction({ canLeap: true, canPerch: true, roll: 0.2 }), 'leapfrog');
  assert.equal(rig.chooseObstacleAction({ canLeap: true, canPerch: true, roll: 0.55 }), 'autoPerch');
  assert.equal(rig.chooseObstacleAction({ canLeap: true, canPerch: true, roll: 0.9 }), 'greetTurn');
  assert.equal(rig.chooseObstacleAction({ canLeap: false, canPerch: false, roll: 0.1 }), 'greetTurn');

  const { stage } = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  try {
    // (a) 抛物线撑跳越过（leapfrog）：跃起峰值约 ~26px，落地到伙伴另一侧
    stage.triggerDemo('leapfrog');
    let minArcY = 0;
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 95));
      const cat = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat');
      if (cat.y < minArcY) minArcY = cat.y;
    }
    assert.ok(minArcY <= -20 && minArcY >= -30, `Leapfrog parabolic arc peak should be ~26px, observed ${-minArcY}px`);
    const afterLeap = stage.getLayoutSnapshot();
    const catAfter = afterLeap.actors.find((a) => a.id === 'cat');
    const clawdAfter = afterLeap.actors.find((a) => a.id === 'clawd');
    assert.ok(catAfter.worldCx > clawdAfter.worldCx + 44, 'Cat must land cleanly on the far side of Clawd after leapfrog');

    // (b) 顺势跳上头顶搭便车（autoPerch）：底座散步驮着上层同步位移
    stage.triggerDemo('autoPerch');
    await new Promise((r) => setTimeout(r, 680));
    const perched = stage.getLayoutSnapshot();
    const catP = perched.actors.find((a) => a.id === 'cat');
    const clawdP = perched.actors.find((a) => a.id === 'clawd');
    assert.equal(catP.stackedOn, 'clawd', 'AutoPerch must land cat onto Clawd head');
    const startBaseCx = clawdP.worldCx;
    await new Promise((r) => setTimeout(r, 320));
    const movedSnap = stage.getLayoutSnapshot();
    const catMoved = movedSnap.actors.find((a) => a.id === 'cat');
    const clawdMoved = movedSnap.actors.find((a) => a.id === 'clawd');
    assert.notEqual(clawdMoved.worldCx, startBaseCx, 'Walking base must carry the stack forward');
    assert.equal(catMoved.worldCx, clawdMoved.worldCx, 'Perched rider must move in lockstep with walking base');

    // (c) 驻足礼貌互动后转身（greetTurn）
    stage.triggerDemo('unstack');
    const act = stage.triggerObstacle('cowboy', 'clawd', 'greetTurn');
    assert.equal(act, 'greetTurn');
    assert.equal(stage.getLayoutSnapshot().lastInteraction.type, 'greetTurn');
  } finally {
    stage.dispose();
  }
});

test('multi-tier totem stack (up to 5 tiers), pointer drag stacking, pull-out gravity settle, and vigorous side-hop dismount', async () => {
  const { stage, findMiniEl } = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  try {
    // 1. 构建 4 层混搭图腾塔：clawd -> cowboy -> cat -> shades，再用鼠标指针拖拽 wizard 叠上第 5 层！
    assert.equal(stage.stackOnto('cowboy', 'clawd'), true);
    assert.equal(stage.stackOnto('cat', 'cowboy'), true);
    assert.equal(stage.stackOnto('shades', 'cat'), true);

    const snap4 = stage.getLayoutSnapshot();
    const shadesSnap = snap4.minis.find((m) => m.id === 'shades');
    const wizSnap0 = snap4.minis.find((m) => m.id === 'wizard');
    const wizEl = findMiniEl('wizard');

    // 模拟真实鼠标拖拽第 5 只迷你蟹 wizard 到塔顶 shades 头顶（perchY = shades.y - 16）悬停稳放松手
    const targetDropY = shadesSnap.y - 16;
    wizEl.dispatch('pointerdown', { clientX: wizSnap0.worldCx, clientY: 100 });
    wizEl.dispatch('pointermove', { clientX: shadesSnap.worldCx, clientY: 100 + targetDropY });
    await new Promise((r) => setTimeout(r, 45));
    wizEl.dispatch('pointerup', { clientX: shadesSnap.worldCx, clientY: 100 + targetDropY });

    const snap5 = stage.getLayoutSnapshot();
    assert.deepEqual(snap5.towers, [['clawd', 'cowboy', 'cat', 'shades', 'wizard']], '5-pet mode must support full 5-tier mixed totem stack');

    // 2. 抽走中间层 'cowboy'：上方 ['cat', 'shades', 'wizard'] 受重力顺滑下落补位，扣合在 'clawd' 头顶重组为 4 层塔！
    stage.pullFromStack('cowboy', 'settle');
    await new Promise((r) => setTimeout(r, 340));
    const snapSettledMid = stage.getLayoutSnapshot();
    assert.deepEqual(
      snapSettledMid.towers,
      [['clawd', 'cat', 'shades', 'wizard']],
      'Upper sub-tower must smoothly gravity-settle onto lower holder after middle pet is pulled out'
    );

    // 3. 抽走最底层底座 'clawd'：上方子塔 ['cat', 'shades', 'wizard'] 顺滑落回地面 y=0！
    stage.pullFromStack('clawd', 'settle');
    await new Promise((r) => setTimeout(r, 360));
    const snapSettledBottom = stage.getLayoutSnapshot();
    assert.deepEqual(
      snapSettledBottom.towers,
      [['cat', 'shades', 'wizard']],
      'Upper sub-tower must remain intact and settle smoothly onto ground when base is pulled out'
    );
    const catBase = snapSettledBottom.actors.find((a) => a.id === 'cat');
    assert.equal(catBase.y, 0, 'New root cat must settle cleanly on ground y=0');

    // 4. 剧烈动作（如 onFire）触发上方骑乘者轻巧侧跳落地解绑
    stage.triggerDemo('fire');
    await new Promise((r) => setTimeout(r, 450));
    const snapAfterFire = stage.getLayoutSnapshot();
    assert.deepEqual(snapAfterFire.towers, [], 'Vigorous action on base must dismount riders safely to ground');
  } finally {
    stage.dispose();
  }
});

test('three-stage chromaResonance state machine, diagonal spectrum flow, crystal ear glints, persistence, and 4-tap toggle', () => {
  // 验证对角线色相梯度与暗部体块阴影插值
  const cA = rig.evalChromaColorAt(2, 2, 0.1, false);
  const cB = rig.evalChromaColorAt(9, 6, 0.1, false);
  const cShadow = rig.evalChromaColorAt(2, 2, 0.1, true);
  assert.match(cA, /^#[0-9a-f]{6}$/);
  assert.notEqual(cA, cB, 'Chroma coat must vary diagonally across (gx + gy)');
  assert.notEqual(cA, cShadow, 'Shadow pixels must use darkened matching hue for blocky volume');

  const h1 = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  try {
    // 搭起 3 层塔（clawd -> cowboy -> cat），但在前置编码门禁达成前连点 4 次绝不误触发
    h1.stage.stackOnto('cowboy', 'clawd');
    h1.stage.stackOnto('cat', 'cowboy');
    for (let i = 0; i < 4; i++) h1.stage.poke('cat');
    assert.equal(h1.stage.getLayoutSnapshot().chromaResonance.active, false, 'Must not awaken before both session gates');

    // 达成 Gate 1（算力调谐）+ Gate 2（编码锻造）
    h1.stage.notify('model-shift');
    h1.stage.notify('code-copied');
    const gated = h1.stage.getLayoutSnapshot().chromaResonance;
    assert.equal(gated.tuned, true);
    assert.equal(gated.forged, true);
    assert.equal(gated.active, false);

    // Gate 3：在 >=3 层叠塔态 1.8s 内连点小紫猫 4 次 -> 迸发 12 粒棱镜像素星屑并觉醒！
    for (let i = 0; i < 4; i++) h1.stage.poke('cat');
    const awakened = h1.stage.getLayoutSnapshot();
    assert.equal(awakened.chromaResonance.active, true, '4 taps in 3-tier tower after gates must awaken chromaResonance');
    assert.ok(awakened.chromaResonance.sparkCount >= 12, 'Awakening must burst >= 12 four-color prismatic sparks');
    assert.equal(h1.store.get('__op_chroma_v1'), '1', 'Must persist unlocked state to __op_chroma_v1');

    const catCanvasColors = h1.fillColors.get('ag-v2-mascot-canvas') || new Set();
    assert.ok(
      [...catCanvasColors].some((c) => c.toUpperCase() === '#FFFFFF'),
      'Chroma cat must paint pure #FFFFFF crystal ear glints'
    );

    // 验证跨会话重挂载自动恢复炫彩形态，且叠塔连点 4 次可自由切回原色紫猫
    const h2 = createInteractiveStageHarness({
      miniPileEnabled: false,
      reducedMotion: false,
      initialStore: { __op_chroma_v1: '1' },
    });
    try {
      assert.equal(h2.stage.getLayoutSnapshot().chromaResonance.active, true, 'Saved __op_chroma_v1=1 must restore on mount');
      // 双宠模式下叠成 2 层塔，连点 4 次切回原色紫猫
      h2.stage.stackOnto('cat', 'clawd');
      for (let i = 0; i < 4; i++) h2.stage.poke('cat');
      assert.equal(h2.stage.getLayoutSnapshot().chromaResonance.active, false, '4 taps in tower must toggle off back to classic purple coat');
      assert.equal(h2.store.has('__op_chroma_v1'), false, 'Toggling off must clear __op_chroma_v1');
    } finally {
      h2.stage.dispose();
    }
  } finally {
    h1.stage.dispose();
  }
});

test('high-rate pointer dragging of mini-crabs and main actors disables CSS transition lag and writes subpixel GPU transforms directly', () => {
  const { host, stage, findMiniEl, findActorEl } = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  try {
    let rectReadsDuringMove = 0;
    const origRect = host.getBoundingClientRect;
    host.getBoundingClientRect = () => {
      rectReadsDuringMove += 1;
      return origRect();
    };

    const miniEl = findMiniEl('cowboy');
    const snap0 = stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    miniEl.dispatch('pointerdown', { clientX: snap0.worldCx, clientY: 100 });
    rectReadsDuringMove = 0;

    // 模拟 1000Hz 电竞鼠标连续亚像素微移
    miniEl.dispatch('pointermove', { clientX: snap0.worldCx + 8.37, clientY: 91.64 });
    miniEl.dispatch('pointermove', { clientX: snap0.worldCx + 14.73, clientY: 84.28 });
    assert.equal(rectReadsDuringMove, 0, 'pointermove must perform 0 synchronous getBoundingClientRect reflows');
    assert.equal(miniEl.getAttribute('data-direct'), '1', 'Dragging mini-crab must lock data-direct="1" to bypass 180ms steps(2,end) CSS transition');
    assert.equal(miniEl.style.transition, 'none', 'Inline transition must be none during drag');
    assert.match(miniEl.style.transform, /\d+\.\d+px/, 'Subpixel coordinates must stream directly without coarse integer rounding lag');

    miniEl.dispatch('pointerup', { clientX: snap0.worldCx + 14.73, clientY: 84.28 });

    // Mascot elements must never expose hover title tooltips
    const clawdEl = findActorEl('clawd');
    const catEl = findActorEl('cat');
    assert.equal(clawdEl.getAttribute('title'), null, 'Clawd must never show hover title tooltip');
    assert.equal(catEl.getAttribute('title'), null, 'Cat must never show hover title tooltip');
    assert.equal(miniEl.getAttribute('title'), null, 'Mini crabs must never show hover title tooltip');

    // 主宠同步验证零重排与直通锁
    const catCx0 = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').worldCx;
    catEl.dispatch('pointerdown', { clientX: catCx0, clientY: 100 });
    rectReadsDuringMove = 0;
    catEl.dispatch('pointermove', { clientX: catCx0 - 12.42, clientY: 88.15 });
    assert.equal(rectReadsDuringMove, 0, 'Actor pointermove must also perform 0 getBoundingClientRect reflows');
    assert.equal(catEl.getAttribute('data-direct'), '1');
    assert.equal(catEl.style.transition, 'none');
    catEl.dispatch('pointerup', { clientX: catCx0 - 12.42, clientY: 88.15 });
  } finally {
    stage.dispose();
  }
});

test('reducedMotion pauses idle heartbeat to 0fps (timerIntervalMs=0) and revives 100ms heartbeat on setState unfreeze', () => {
  const h = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  try {
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 100);
    assert.equal(h.stage.getLayoutSnapshot().perf.timerPaused, false);

    // 切换全局禁动效 reducedMotion: true（非流式忙碌态）-> 立即停表至 0fps
    h.stage.setState({ reducedMotion: true });
    const pausedSnap = h.stage.getLayoutSnapshot();
    assert.equal(pausedSnap.reducedMotion, true);
    assert.equal(pausedSnap.perf.timerIntervalMs, 0, 'Idle reducedMotion must stop 100ms heartbeat to 0fps');
    assert.equal(pausedSnap.perf.timerPaused, true);

    // 在 reducedMotion (motionLevel='off') 下即使进入流式忙碌态，仍保持 0fps 停摆并同步一次单帧姿态
    h.stage.setState({ streaming: true });
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    assert.equal(h.stage.getLayoutSnapshot().perf.timerPaused, true);
    h.stage.setState({ streaming: false });
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);

    // 从 reducedMotion: true 解冻切回 false -> 立即复活 100ms 心跳，绝不僵死！
    h.stage.setState({ reducedMotion: false });
    const revivedSnap = h.stage.getLayoutSnapshot();
    assert.equal(revivedSnap.reducedMotion, false);
    assert.equal(revivedSnap.perf.timerIntervalMs, 100, 'Unfreezing reducedMotion must revive 100ms heartbeat immediately');
    assert.equal(revivedSnap.perf.timerPaused, false);
  } finally {
    h.stage.dispose();
  }
});

test('OP-1 & OP-3 regressions: streamDone error worry pose, window blur drag release, dynamic DPR resize & clean DOM dispose', () => {
  const winListeners = new Map();
  const mockWin = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatch(type) {
      for (const fn of [...(winListeners.get(type) || [])]) fn({ type });
    },
  };
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const children = [];
    return {
      tagName: tag.toUpperCase(),
      ownerDocument: null,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 720, bottom: 84, width: 720, height: 84 }),
      addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(f); },
      removeEventListener(t, f) { listeners.get(t)?.delete(f); },
      dispatch(t, ev = {}) { for (const fn of [...(listeners.get(t) || [])]) fn({ type: t, button: 0, preventDefault() {}, stopPropagation() {}, ...ev }); },
      getContext: (k) => k === '2d' ? { save() {}, restore() {}, setTransform() {}, clearRect() {}, beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, drawImage() {} } : null,
    };
  };
  const doc = {
    hidden: false,
    defaultView: mockWin,
    createElement(tag) {
      const n = makeNode(tag);
      n.ownerDocument = doc;
      return n;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { miniPileEnabled: true, reducedMotion: true });

  // 1. Error termination sets 'worry' + 'sweat' instead of celebrating
  stage.notify('streamDone', { error: true });
  const errSnap = stage.getLayoutSnapshot();
  assert.ok(errSnap.actors.every((a) => a.pose === 'worry' && a.sym === 'sweat'));

  // 2. Dynamic multi-monitor DPR change resizes actor & mini-crab canvases on next render
  const catActorEl = hostEl.children.find((n) => n.getAttribute('data-mascot-id') === 'cat');
  assert.equal(catActorEl.children[0].width, 96);
  mockWin.devicePixelRatio = 2;
  stage.notify('activity');
  stage.setState({ camp: 'claude' });
  assert.equal(catActorEl.children[0].width, 192, 'Actor canvas must rescale to 2x DPR when moved across displays');

  // 3. Window blur during active drag releases dragging state and settles back to ground
  catActorEl.dispatch('pointerdown', { clientX: 600, clientY: 80 });
  catActorEl.dispatch('pointermove', { clientX: 120, clientY: 40 });
  assert.equal(catActorEl.getAttribute('data-dragging'), '1');
  mockWin.dispatch('blur');
  assert.equal(catActorEl.getAttribute('data-dragging'), null, 'Window blur must release mid-air drag lock');
  assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0);

  // 4. dispose() removes all mounted DOM subtrees from hostEl (includes .ag-v2-habitat-prop)
  assert.equal(hostEl.children.length, 5);
  stage.dispose();
  assert.equal(hostEl.children.length, 0, 'dispose() must detach all stage children from hostEl');
});

test('Issue #2/#4/#5 regressions: RLE fillRect batching pixel-equivalence, tier-3 write animation, Cat sleep 100% static cache hit, and win-blur 0fps pause/wake', async () => {
  // 1) RLE batching significantly cuts fillRect & fillStyle calls while producing 100% identical per-pixel output
  const makeRaster = (w, h) => {
    const grid = Array.from({ length: h }, () => Array(w).fill(''));
    let fillRectCalls = 0;
    let fillStyleWrites = 0;
    let curFill = '';
    const ctx = {
      get fillStyle() { return curFill; },
      set fillStyle(v) { curFill = String(v); fillStyleWrites += 1; },
      fillRect(x, y, rw, rh) {
        fillRectCalls += 1;
        for (let py = y; py < y + rh; py++) {
          if (py < 0 || py >= h) continue;
          for (let px = x; px < x + rw; px++) {
            if (px >= 0 && px < w) grid[py][px] = curFill;
          }
        }
      },
    };
    return { grid, ctx, stats: () => ({ fillRectCalls, fillStyleWrites }) };
  };

  const drawNaive = (ctx, oxGrid, oyGrid, pxSize, palette, layers, colorResolver = null) => {
    for (const part of layers) {
      if (!part || !part.rows || !part.rows.length) continue;
      for (let ry = 0; ry < part.rows.length; ry++) {
        const row = part.rows[ry];
        for (let rx = 0; rx < row.length; rx++) {
          const ch = row[rx];
          if (ch === '.' || ch === ' ') continue;
          const gx = part.ox + rx;
          const gy = part.oy + ry;
          const color = colorResolver ? colorResolver(ch, gx, gy, palette) : palette[ch];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect((oxGrid + gx) * pxSize, (oyGrid + gy) * pxSize, pxSize, pxSize);
        }
      }
    }
  };

  let totalNaiveRects = 0;
  let totalRleRects = 0;
  let totalNaiveFills = 0;
  let totalRleFills = 0;
  for (const kind of ['clawd', 'cat']) {
    for (const pose of ['idle', 'write', 'sleep', 'walk', 'onFire', 'cheerSticks']) {
      const layers = rig.buildClipLayers(kind, pose, 3, { clipTick: 3 });
      const resolver =
        kind === 'cat' && pose === 'idle'
          ? (ch, gx, gy, pal) =>
              ch === '#'
                ? rig.evalChromaColorAt(gx, gy, 0.25, false)
                : ch === 's'
                  ? rig.evalChromaColorAt(gx, gy, 0.25, true)
                  : pal[ch]
          : null;
      const rNaive = makeRaster(96, 84);
      const rRle = makeRaster(96, 84);
      drawNaive(rNaive.ctx, 8, 17, 3, rig.PALETTES[kind], layers, resolver);
      rig.drawLayerSet(rRle.ctx, 8, 17, 3, rig.PALETTES[kind], layers, resolver);
      assert.deepEqual(rRle.grid, rNaive.grid, `RLE pixel grid must match cell-by-cell draw 100% for ${kind}:${pose}`);
      if (!resolver) {
        totalNaiveRects += rNaive.stats().fillRectCalls;
        totalRleRects += rRle.stats().fillRectCalls;
        totalNaiveFills += rNaive.stats().fillStyleWrites;
        totalRleFills += rRle.stats().fillStyleWrites;
      }
    }
  }
  for (const id of ['cowboy', 'shades', 'wizard']) {
    const layers = [rig.MINI_SPRITES[id]];
    const rNaive = makeRaster(40, 32);
    const rRle = makeRaster(40, 32);
    drawNaive(rNaive.ctx, 2, 5, 2, rig.PALETTES[id], layers);
    rig.drawLayerSet(rRle.ctx, 2, 5, 2, rig.PALETTES[id], layers);
    assert.deepEqual(rRle.grid, rNaive.grid, `RLE mini-crab pixel grid must match 100% for ${id}`);
    totalNaiveRects += rNaive.stats().fillRectCalls;
    totalRleRects += rRle.stats().fillRectCalls;
  }
  assert.ok(totalRleRects < totalNaiveRects * 0.35, `Expected >65% fillRect reduction (${totalRleRects} vs ${totalNaiveRects})`);
  assert.ok(totalRleFills < totalNaiveFills * 0.15, `Expected >85% fillStyle reduction (${totalRleFills} vs ${totalNaiveFills})`);

  // 2) Cat 'sleep' pose keeps static tail across all ticks so static frame cache hits 100%
  const sleepRef = rig.buildClipLayers('cat', 'sleep', 0);
  for (let t = 1; t <= 16; t++) {
    assert.deepEqual(
      rig.buildClipLayers('cat', 'sleep', t),
      sleepRef,
      `Cat sleep layers must not flip tail at tick=${t}`
    );
  }

  // 3) Live stage: Cached 2D context, write pose streamTier===3 frame alternation, Cat sleep 0 redraws, and win-blur 0fps pause/wake
  let getCtxCalls = 0;
  let catClears = 0;
  const winListeners = new Map();
  let moCb = null;
  let moDisconnected = false;
  const htmlAttrs = new Map();
  const mockHtml = {
    getAttribute: (k) => (htmlAttrs.has(k) ? htmlAttrs.get(k) : null),
    setAttribute(k, v) { htmlAttrs.set(k, String(v)); if (moCb) moCb([{ attributeName: k }]); },
    removeAttribute(k) { htmlAttrs.delete(k); if (moCb) moCb([{ attributeName: k }]); },
  };
  const mockWin = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    MutationObserver: class {
      constructor(cb) { moCb = cb; }
      observe() {}
      disconnect() { moDisconnected = true; }
    },
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, new Set());
      winListeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatch(t) { for (const fn of [...(winListeners.get(t) || [])]) fn({ type: t }); },
  };
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      ownerDocument: null,
      parentNode: null,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { c.parentNode = el; children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 720, bottom: 84, width: 720, height: 84 }),
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      getContext(kind) {
        if (kind !== '2d') return null;
        getCtxCalls += 1;
        return {
          imageSmoothingEnabled: false,
          fillStyle: '',
          save() {}, restore() {}, setTransform() {},
          clearRect() {
            if (el.parentNode?.getAttribute?.('data-mascot-id') === 'cat') catClears += 1;
          },
          beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, drawImage() {},
        };
      },
    };
    return el;
  };
  const mockDoc = {
    hidden: false,
    documentElement: mockHtml,
    defaultView: mockWin,
    createElement(t) { const n = makeEl(t); n.ownerDocument = mockDoc; return n; },
    addEventListener() {},
    removeEventListener() {},
  };
  const host = mockDoc.createElement('div');
  const stage = rig.mountDualMascotStage(host, {
    camp: 'gemini',
    streaming: true,
    streamTier: 3,
    miniPileEnabled: true,
    reducedMotion: false,
  });

  try {
    const initialCtxCalls = getCtxCalls;
    assert.equal(initialCtxCalls, 5, 'Should acquire 2D context exactly once for 2 main actors + 3 mini crabs (0 habitat canvas)');

    // Verify streamTier === 3 write pose alternates frames across ticks instead of freezing on even localTick
    const seenWriteFrames = new Set([
      stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').renderCache.frameIdx,
    ]);
    await new Promise((r) => setTimeout(r, 240));
    seenWriteFrames.add(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').renderCache.frameIdx);
    await new Promise((r) => setTimeout(r, 110));
    seenWriteFrames.add(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').renderCache.frameIdx);
    assert.ok(seenWriteFrames.size >= 2, 'write pose at streamTier===3 must alternate frames smoothly instead of freezing');
    assert.equal(getCtxCalls, initialCtxCalls, 'Cached _ctx must avoid redundant canvas.getContext("2d") calls across ticks');

    // Enter doze sleep (stop streaming) -> Cat sleep pose hits static frame cache 100% across consecutive doze ticks
    stage.setState({ streaming: false });
    stage.triggerDemo('doze');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 400);
    const catClearsAtSleepStart = catClears;
    const skipsAtSleepStart = stage.getLayoutSnapshot().perf.canvasSkips;
    await new Promise((r) => setTimeout(r, 860)); // ~2 doze ticks within same Zzz phase
    assert.equal(catClears, catClearsAtSleepStart, 'Cat sleep must hit static frame cache with 0 Canvas clearRect redraws');
    assert.ok(stage.getLayoutSnapshot().perf.canvasSkips >= skipsAtSleepStart + 2, 'Cat & Clawd sleep must increment canvasSkips');

    // macOS data-ag-cs-win-blur="1" -> pauses heartbeat to 0fps even from doze state, and removal restores 100ms TICK!
    mockHtml.setAttribute('data-ag-cs-win-blur', '1');
    const blurSnap = stage.getLayoutSnapshot();
    assert.equal(blurSnap.perf.timerIntervalMs, 0, 'data-ag-cs-win-blur="1" must stop mascot timer to 0fps');
    assert.equal(blurSnap.perf.timerPaused, true);
    const tickAtBlur = blurSnap.actors[0].tick;
    await new Promise((r) => setTimeout(r, 230));
    assert.equal(stage.getLayoutSnapshot().actors[0].tick, tickAtBlur, 'Zero ticks may fire while data-ag-cs-win-blur="1"');

    mockHtml.removeAttribute('data-ag-cs-win-blur');
    const wokeSnap = stage.getLayoutSnapshot();
    assert.equal(wokeSnap.perf.timerIntervalMs, 100, 'Removing data-ag-cs-win-blur must immediately restore 100ms TICK');
    assert.equal(wokeSnap.perf.timerPaused, false);

    // Direct window.blur / window.focus events also pause to 0fps and wake back to 100ms TICK
    mockWin.dispatch('blur');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, true);
    mockWin.dispatch('focus');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, false);
  } finally {
    stage.dispose();
  }
  assert.equal(moDisconnected, true, 'dispose() must disconnect win-blur MutationObserver');
  assert.equal(winListeners.get('blur')?.size || 0, 0, 'dispose() must unbind window blur listeners');
  assert.equal(winListeners.get('focus')?.size || 0, 0, 'dispose() must unbind window focus listeners');
});

test('WO-MAIN-001A pixel audit: all grounded poses have maxY=9 with zero row gaps, missing sprites filled, dead frames removed, peek/letter unoccluded', () => {
  assert.equal(rig.CLAWD_PARTS.clawL.low, undefined, 'Dead frame clawL.low must be removed');
  assert.equal(rig.CLAWD_PARTS.clawR.reach2, undefined, 'Dead frame clawR.reach2 must be removed');
  for (const k of ['laser0', 'laser1', 'laser2']) {
    assert.ok(rig.PROPS[k]?.rows?.length >= 2 && rig.PROPS[k].grounded === true, `Expected grounded PROPS.${k}`);
  }
  for (const k of ['fireSpark0', 'fireSpark1', 'fireSpark2']) {
    assert.ok(rig.SYMS[k]?.rows?.length >= 3, `Expected SYMS.${k}`);
  }
  assert.equal(rig.CLAWD_PARTS.clawL.peekGrip.ox, 1);
  assert.equal(rig.CLAWD_PARTS.clawR.peekGrip.ox, 13);
  assert.equal(rig.CAT_PARTS.paws.peekGrip.ox, 1);
  assert.ok(rig.PROPS.letter.ox >= 14, 'PROPS.letter must not occlude face/eyes');

  // Cowboy trick aligned to same ground baseline maxY=5 as cowboy/shades/wizard
  for (const id of ['cowboy', 'shades', 'wizard']) {
    const base = rig.MINI_SPRITES[id];
    const trick = rig.MINI_ANIM_FRAMES[id].trick;
    assert.equal(base.oy + base.rows.length - 1, 5, `${id} base must align maxY=5`);
    assert.equal(trick.oy + trick.rows.length - 1, 5, `${id} trick must align maxY=5`);
  }

  const propSet = new Set([...Object.values(rig.PROPS), ...Object.values(rig.SYMS)]);
  const groundedPoses = [
    'idle', 'squash', 'sleep', 'walk', 'write', 'pet', 'happy', 'jiggle', 'angry', 'tilt', 'wow', 'sulk',
    'polish', 'eat', 'eatFish', 'letter', 'plant', 'butterfly', 'stretch', 'spinHop', 'onFire',
    'cheerSticks', 'rickroll', 'siren', 'chatGreet', 'lookNod', 'readAlong', 'balance', 'yawn',
    'wave', 'gaze', 'worry', 'salute', 'carry', 'yawnStretch',
  ];
  for (const kind of ['clawd', 'cat']) {
    const poses = kind === 'cat' ? [...groundedPoses, 'loaf', 'groom', 'chaseDot', 'catStretch'] : groundedPoses;
    for (const pose of poses) {
      for (const tick of [0, 1, 2, 3, 5, 7, 10, 15, 22, 26, 32]) {
        const layers = rig.buildClipLayers(kind, pose, tick, { clipTick: tick, dir: 'right' });
        const ys = new Set();
        let minY = 99;
        let maxY = -99;
        for (const l of layers) {
          if (!l || l.grounded || propSet.has(l)) continue;
          for (let ry = 0; ry < l.rows.length; ry++) {
            if (/[^. ]/.test(l.rows[ry])) {
              const y = l.oy + ry;
              ys.add(y);
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        assert.equal(maxY, 9, `${kind}:${pose}@${tick} must touch ground y=9, got ${maxY}`);
        for (let y = minY; y <= maxY; y++) {
          assert.ok(ys.has(y), `${kind}:${pose}@${tick} has horizontal row gap at y=${y}`);
        }
      }
    }
  }
});

test('WO-MAIN-001A state-machine reset, poke-2 cancel, host-sleep/blur/chat 0fps halt, and workbench demo/inspect APIs', () => {
  const rootAttrs = new Map();
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const ctx = {
      setTransform() {}, clearRect() {}, save() {}, restore() {}, translate() {},
      scale() {}, rotate() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {}, drawImage() {},
    };
    return {
      tagName: String(tag).toUpperCase(),
      clientWidth: 720, width: 96, height: 84, className: '', dataset: {},
      style: { display: '', zIndex: '', transform: '', transition: '', cursor: '' },
      children,
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) { children.push(ch); ch.parentNode = this; return ch; },
      removeChild(ch) { const i = children.indexOf(ch); if (i >= 0) children.splice(i, 1); },
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      getContext() { return ctx; },
      getBoundingClientRect() { return { left: 0, right: 96, top: 0, bottom: 84, width: 96, height: 84 }; },
    };
  };
  const doc = {
    hidden: false,
    documentElement: {
      setAttribute(k, v) { rootAttrs.set(k, String(v)); },
      getAttribute(k) { return rootAttrs.get(k) ?? null; },
      hasAttribute(k) { return rootAttrs.has(k); },
      removeAttribute(k) { rootAttrs.delete(k); },
    },
    defaultView: { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {} },
    createElement(tag) { const n = makeEl(tag); n.ownerDocument = doc; return n; },
    addEventListener() {},
    removeEventListener() {},
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { miniPileEnabled: true, reducedMotion: false });

  try {
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);

    // 1. host-sleep pauses heartbeat to 0fps immediately
    stage.notify('host-sleep', { sleep: true });
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, true);
    stage.notify('host-sleep', { sleep: false });
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);

    // 2. data-ag-cs-win-blur attribute forces 0fps on sync
    doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
    stage.notify('activity');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    doc.documentElement.removeAttribute('data-ag-cs-win-blur');
    stage.notify('activity');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);

    // 3. data-ag-prism-mode="chat" forces 0fps on sync
    doc.documentElement.setAttribute('data-ag-prism-mode', 'chat');
    stage.notify('activity');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    doc.documentElement.removeAttribute('data-ag-prism-mode');
    stage.notify('activity');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);

    // 4. Cross-interrupt cleanup & poke-2 jiggle cancels pending bounce
    stage.poke('cat');
    stage.poke('cat');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pose, 'jiggle');
    stage.poke('cat');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').rot, -9);
    stage.triggerDemo('unstack');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').rot, 0);

    // 5. All workbench demo branches + inspectPose / stepTick / listPoses
    for (const cmd of ['campSwitch', 'streamDone', 'crabRide', 'bump', 'passBy', 'theater']) {
      assert.doesNotThrow(() => stage.triggerDemo(cmd), `triggerDemo(${cmd}) must not throw`);
    }
    assert.ok(stage.listPoses().includes('chaseDot') && stage.listPoses().includes('yawnStretch'));
    const st = stage.inspectPose({ pose: 'sulk', tick: 5, mirror: true, sqW: 1, sqH: -1, ruler: true });
    assert.equal(st.pose, 'sulk');
    assert.equal(stage.stepTick(1), 6);
    stage.inspectPose({ active: false });
  } finally {
    stage.dispose();
  }
});

test('WO-MAIN-001B: 9 Slash theaters, 4 contextual links, habitat 3-mode 0fps prop, feed donut/coffee sulk-reset, and all new poses maxY=9', () => {
  // 1. All 13 new poses grounded at maxY=9 with zero row gaps
  const propSet = new Set([...Object.values(rig.PROPS), ...Object.values(rig.SYMS)]);
  const newPoses = [
    'slashPlan', 'slashGoal', 'slashBoost', 'slashTeam', 'slashBrowser', 'slashCompact',
    'slashSchedule', 'slashGrill', 'slashLearnBook', 'slashLearnBulb',
    'nightSip', 'feedDonut', 'feedCoffee',
  ];
  for (const kind of ['clawd', 'cat']) {
    for (const pose of newPoses) {
      for (const tick of [0, 1, 5, 10, 16, 20]) {
        const layers = rig.buildClipLayers(kind, pose, tick, { clipTick: tick, dir: 'right' });
        const ys = new Set();
        let minY = 99, maxY = -99;
        for (const l of layers) {
          if (!l || l.grounded || propSet.has(l)) continue;
          for (let ry = 0; ry < l.rows.length; ry++) {
            if (/[^. ]/.test(l.rows[ry])) {
              const y = l.oy + ry;
              ys.add(y);
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        assert.equal(maxY, 9, `New pose ${kind}:${pose}@${tick} must touch y=9, got ${maxY}`);
        for (let y = minY; y <= maxY; y++) assert.ok(ys.has(y), `New pose ${kind}:${pose}@${tick} gap at y=${y}`);
      }
    }
  }

  // 2. Interactive test: all 9 slash cmds, feed donut/coffee clearing sulk, habitat 3 states, contextual notifications
  let habDraws = 0;
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    let isHab = false;
    const ctx = {
      setTransform() {}, clearRect() { if (isHab) habDraws += 1; }, save() {}, restore() {},
      translate() {}, scale() {}, rotate() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {}, drawImage() {},
    };
    const node = {
      tagName: String(tag).toUpperCase(),
      clientWidth: 720, width: 96, height: 84, dataset: {},
      style: { display: '', zIndex: '', transform: '', transition: '', cursor: '' },
      children,
      set className(v) { this._cls = v; isHab = v === 'ag-v2-habitat-prop'; },
      get className() { return this._cls || ''; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) { children.push(ch); ch.parentNode = this; return ch; },
      removeChild(ch) { const i = children.indexOf(ch); if (i >= 0) children.splice(i, 1); },
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      dispatch(t, ev = {}) {
        const e = { button: 0, altKey: false, preventDefault() {}, stopPropagation() {}, ...ev };
        for (const fn of listeners.get(t) || []) fn(e);
      },
      getContext() { return ctx; },
      getBoundingClientRect() { return { left: 0, right: 96, top: 0, bottom: 84, width: 96, height: 84 }; },
    };
    return node;
  };
  const doc = {
    hidden: false,
    documentElement: { getAttribute: () => null, hasAttribute: () => false },
    defaultView: { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {} },
    createElement(tag) { const n = makeEl(tag); n.ownerDocument = doc; return n; },
    addEventListener() {},
    removeEventListener() {},
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { miniPileEnabled: true, reducedMotion: true });

  try {
    const habEl = hostEl.children.find((n) => n.className === 'ag-v2-habitat-prop');
    assert.ok(habEl, 'Expected .ag-v2-habitat-prop mounted in stage');
    assert.notEqual(habEl.tagName, 'CANVAS', 'Habitat prop must use pure CSS SVG DataURI div (0 Canvas)');
    assert.equal(habDraws, 0, 'Habitat prop must perform 0 Canvas2D draws');
    assert.ok(String(habEl.style.backgroundImage || '').includes('data:image/svg+xml'), 'Habitat prop must render SVG DataURI backgroundImage');

    // Test all 9 slash commands + /swarm alias
    for (const cmd of ['plan', 'goal', 'boost', 'teamwork', 'swarm', 'browser', 'compact', 'schedule', 'grill-me', 'learn']) {
      stage.notify('slash-cmd', { cmd });
      const snap = stage.getLayoutSnapshot();
      assert.ok(snap.lastInteraction.type.startsWith('slash:'), `Expected slash interaction for /${cmd}`);
    }
    // /schedule activates 30-min hourglass watch mode on habitat prop
    assert.equal(stage.getLayoutSnapshot().habitat.mode, 'hourglass');
    assert.equal(stage.getLayoutSnapshot().habitat.scheduleActive, true);
    assert.equal(stage.setHabitatPreview('lamp'), 'lamp');
    assert.equal(stage.setHabitatPreview('cactus'), 'cactus');
    assert.equal(stage.setHabitatPreview('auto'), 'hourglass');

    // Contextual notifications: effort-tier, vial-high, aura-complete
    stage.notify('effort-tier', { tier: 'high' });
    assert.equal(stage.getLayoutSnapshot().lastInteraction.type, 'effort-tier:high');
    stage.notify('vial-high', { fraction: 0.82 });
    assert.equal(stage.getLayoutSnapshot().lastInteraction.type, 'vial-high');
    stage.notify('aura-complete', { durationMs: 20000 });
    assert.equal(stage.getLayoutSnapshot().lastInteraction.type, 'aura-complete');

    // Feed donut (contextmenu) & coffee (Alt+pointerdown) immediately clear pokeCount & sulk
    const catEl = hostEl.children.find((n) => n.getAttribute('data-mascot-id') === 'cat');
    for (let i = 0; i < 5; i++) stage.poke('cat');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pose, 'sulk');
    catEl.dispatch('contextmenu', { button: 2 });
    const afterDonut = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat');
    assert.equal(afterDonut.pose, 'feedDonut');
    assert.equal(afterDonut.pokeCount, 0);

    stage.poke('cat');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount, 1);
    catEl.dispatch('pointerdown', { button: 0, altKey: true });
    const afterCoffee = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat');
    assert.equal(afterCoffee.pose, 'feedCoffee');
    assert.equal(afterCoffee.pokeCount, 0);
  } finally {
    stage.dispose();
  }
});

function createRigMockDom(clientWidth = 760) {
  const htmlAttrs = new Map();
  const moInstances = [];
  const docListeners = new Map();
  const metrics = { fillRectCalls: 0, rafCalls: 0, cancelRafCalls: 0, activeRafIds: new Set(), nextRafId: 1 };
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const ctx = {
      setTransform() {}, clearRect() {}, save() {}, restore() {},
      translate() {}, scale() {}, rotate() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {},
      moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, ellipse() {},
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
      fillRect() { metrics.fillRectCalls += 1; },
    };
    const node = {
      tagName: String(tag).toUpperCase(),
      id: '',
      clientWidth,
      width: 96,
      height: 84,
      dataset: {},
      className: '',
      textContent: '',
      disabled: false,
      style: { display: '', zIndex: '', transform: '', transition: '', cursor: '', opacity: '' },
      children,
      parentNode: null,
      get parentElement() { return this.parentNode; },
      get isConnected() {
        let cur = this;
        while (cur) {
          if (cur === body || cur === head || cur === documentElement) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) {
        if (ch.parentNode && ch.parentNode !== this) ch.parentNode.removeChild?.(ch);
        children.push(ch);
        ch.parentNode = this;
        return ch;
      },
      insertBefore(ch, ref) {
        if (ch.parentNode && ch.parentNode !== this) ch.parentNode.removeChild?.(ch);
        const idx = children.indexOf(ref);
        if (idx >= 0) children.splice(idx, 0, ch);
        else children.push(ch);
        ch.parentNode = this;
        return ch;
      },
      removeChild(ch) {
        const i = children.indexOf(ch);
        if (i >= 0) {
          children.splice(i, 1);
          ch.parentNode = null;
          for (const mo of [...moInstances]) {
            if (mo.active && mo.opts?.childList) {
              let cur = this;
              while (cur) {
                if (cur === mo.target) {
                  mo.cb([{ type: 'childList', target: this, removedNodes: [ch] }]);
                  break;
                }
                if (!mo.opts?.subtree) break;
                cur = cur.parentNode;
              }
            }
          }
        }
      },
      remove() { this.parentNode?.removeChild?.(this); },
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      dispatchEvent(ev) {
        const set = listeners.get(ev.type);
        if (set) for (const fn of [...set]) fn(ev);
      },
      click() { this.dispatchEvent({ type: 'click', stopPropagation() {}, preventDefault() {} }); },
      getContext() { return ctx; },
      getBoundingClientRect() { return { left: 0, right: 96, top: 0, bottom: 84, width: 96, height: 84 }; },
      matchesSingle(sel) {
        const s = sel.trim();
        if (!s) return false;
        if (s.startsWith('#')) return this.id === s.slice(1);
        const m = /^(?:([a-z0-9_-]+))?(?:\.([a-z0-9_-]+))?(?:\[([^\]=]+)(?:="([^"]*)")?\])?$/i.exec(s);
        if (!m) return false;
        if (m[1] && this.tagName !== m[1].toUpperCase()) return false;
        if (m[2] && !String(this.className || '').split(/\s+/).includes(m[2])) return false;
        if (m[3]) {
          if (!this.hasAttribute(m[3])) return false;
          if (m[4] !== undefined && this.getAttribute(m[3]) !== m[4]) return false;
        }
        return true;
      },
      querySelectorAll(sel) {
        const out = [];
        const groups = sel.split(',').map((g) => g.trim().split(/\s+/).filter(Boolean));
        const matchParts = (el, parts) => {
          if (!parts.length || !el.matchesSingle(parts[parts.length - 1])) return false;
          if (parts.length === 1) return true;
          let idx = parts.length - 2;
          let p = el.parentNode;
          while (p && idx >= 0) {
            if (p.matchesSingle?.(parts[idx])) idx -= 1;
            p = p.parentNode;
          }
          return idx < 0;
        };
        const walk = (cur) => {
          for (const ch of cur.children || []) {
            if (groups.some((parts) => matchParts(ch, parts))) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (cur.matchesSingle?.(sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); },
      },
    };
    return node;
  };
  class MockMutationObserver {
    constructor(cb) { this.cb = cb; this.active = false; this.target = null; this.opts = null; moInstances.push(this); }
    observe(target, opts = {}) { this.active = true; this.target = target; this.opts = opts; }
    disconnect() { this.active = false; }
  }
  const documentElement = {
    setAttribute(k, v) {
      htmlAttrs.set(k, String(v));
      for (const mo of [...moInstances]) if (mo.active && (!mo.target || mo.target === documentElement)) mo.cb([{ attributeName: k }]);
    },
    getAttribute(k) { return htmlAttrs.has(k) ? htmlAttrs.get(k) : null; },
    hasAttribute(k) { return htmlAttrs.has(k); },
    removeAttribute(k) {
      htmlAttrs.delete(k);
      for (const mo of [...moInstances]) if (mo.active && (!mo.target || mo.target === documentElement)) mo.cb([{ attributeName: k }]);
    },
    classList: { contains: () => false },
  };
  const head = makeEl('head');
  const body = makeEl('body');
  const doc = {
    hidden: false,
    documentElement,
    head,
    body,
    defaultView: {
      devicePixelRatio: 1,
      MutationObserver: MockMutationObserver,
      addEventListener() {},
      removeEventListener() {},
      requestAnimationFrame: () => {
        metrics.rafCalls += 1;
        const id = metrics.nextRafId++;
        metrics.activeRafIds.add(id);
        return id;
      },
      cancelAnimationFrame: (id) => {
        metrics.cancelRafCalls += 1;
        metrics.activeRafIds.delete(id);
      },
    },
    createElement(tag) { const n = makeEl(tag); n.ownerDocument = doc; return n; },
    addEventListener(t, fn) { if (!docListeners.has(t)) docListeners.set(t, new Set()); docListeners.get(t).add(fn); },
    removeEventListener(t, fn) { docListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) {
      const set = docListeners.get(ev.type);
      if (set) for (const fn of [...set]) fn(ev);
    },
    getElementById(id) {
      const find = (cur) => {
        for (const ch of cur.children || []) {
          if (ch.id === id) return ch;
          const hit = find(ch);
          if (hit) return hit;
        }
        return null;
      };
      return find(head) || find(body);
    },
    querySelectorAll(sel) { return body.querySelectorAll(sel); },
    querySelector(sel) { return body.querySelector(sel); },
  };
  return { doc, html: documentElement, moInstances, metrics, docListeners };
}

test('PR #45 Quad mascot mode: GPT White Dragon & DeepSeek Whale sprites, 4-camp handoff, 7-tier stacking, hot quad toggle, and resolveMascotCamp', () => {
  assert.equal(rig.CLAWD_PARTS.clawL.low, undefined, 'CLAWD_PARTS.clawL.low invariant must remain undefined');
  assert.ok(rig.DRAGON_PARTS?.body?.stand, 'DRAGON_PARTS should be exported with body.stand');
  assert.ok(rig.WHALE_PARTS?.body?.stand, 'WHALE_PARTS should be exported with body.stand');
  assert.ok(rig.PALETTES.dragon && rig.PALETTES.whale, 'PALETTES must include dragon and whale');

  // 1. Every pose across all 4 species resolves valid palette keys and grounded maxY <= 9
  const checkPoses = ['idle', 'walk', 'happy', 'sleep', 'loaf', 'squash', 'flat', 'peek', 'angry', 'dragonFlame', 'whaleSpout', 'slashBoost'];
  for (const kind of ['clawd', 'cat', 'dragon', 'whale']) {
    const pal = rig.PALETTES[kind];
    for (const pose of checkPoses) {
      for (let t = 0; t < 4; t++) {
        const layers = rig.buildClipLayers(kind, pose, t, { clipTick: t, noShadow: pose === 'peek' });
        assert.ok(layers.length > 0, `${kind}:${pose}@${t} must emit layers`);
        let maxY = -99;
        for (const l of layers) {
          for (let r = 0; r < (l.rows || []).length; r++) {
            const row = l.rows[r];
            for (let i = 0; i < row.length; i++) {
              const ch = row[i];
              if (ch === '.' || ch === ' ') continue;
              assert.ok(pal[ch], `Missing palette key '${ch}' for ${kind}:${pose}@${t}`);
              if (!l.grounded && l.oy + r > maxY) maxY = l.oy + r;
            }
          }
        }
        if (pose !== 'peek' && pose !== 'walk') {
          assert.ok(maxY <= 9, `${kind}:${pose}@${t} exceeded ground baseline maxY=${maxY}`);
        }
      }
    }
  }

  // 2. Quad mount, 4-camp leadership, 7-tier stacking, and lossless hot toggle quad <-> dual
  const { doc } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { quadEnabled: true, miniPileEnabled: true, camp: 'gpt', reducedMotion: true });
  try {
    let snap = stage.getLayoutSnapshot();
    assert.equal(snap.quadEnabled, true);
    assert.equal(snap.mascot, 'quad-minis');
    assert.equal(snap.camp, 'gpt');
    assert.deepEqual(snap.actors.map((a) => a.id), ['cat', 'clawd', 'dragon', 'whale']);
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 4);

    // Camp switch to deepseek moves whale into leader slot
    stage.setState({ camp: 'deepseek' });
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.camp, 'deepseek');

    // 7-tier totem stacking across 4 mains + 3 mini crabs
    assert.equal(stage.stackOnto('cat', 'clawd'), true);
    assert.equal(stage.stackOnto('dragon', 'cat'), true);
    assert.equal(stage.stackOnto('whale', 'dragon'), true);
    assert.equal(stage.stackOnto('cowboy', 'whale'), true);
    assert.equal(stage.stackOnto('shades', 'cowboy'), true);
    assert.equal(stage.stackOnto('wizard', 'shades'), true);
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.towers[0].length, 7, 'Quad + minis must support up to 7-tier totem tower');

    // Hot toggle quadEnabled -> false cleanly unmounts dragon & whale DOM
    stage.setState({ quadEnabled: false, camp: 'claude' });
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.quadEnabled, false);
    assert.equal(snap.mascot, 'minis');
    assert.deepEqual(snap.actors.map((a) => a.id), ['cat', 'clawd']);
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 2);

    // Hot toggle back to true remounts dragon & whale cleanly
    stage.setState({ quadEnabled: true });
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 4);
  } finally {
    stage.dispose();
  }
  assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 0);

});

test('Custom mascot roster DSL: single-toggle 0/1 clamp, canonical folding, 3-way validation parity, 4-actor hot swap & VRAM cleanup, 520px layout, camp fallback & pure-minis r:+m', () => {
  const cdp = require('../cdp.js');

  assert.equal(rig.MASCOT_MAX_PER_SPECIES, 1, 'MASCOT_MAX_PER_SPECIES must be strictly 1');
  assert.equal(rig.MASCOT_MAX_TOTAL, 4, 'MASCOT_MAX_TOTAL must be strictly 4');

  // 1. Canonical folding, legacy multi-count 0/1 clamping & bidirectional consistency across rig, settings-panel, and cdp
  const foldCases = [
    ['off', 'off'],
    ['crab', 'crab'],
    ['dual', 'crab'],
    ['minis', 'minis'],
    ['quad', 'quad'],
    ['quad-minis', 'quad-minis'],
    ['r:c0', 'off'],
    ['r:c0,k0,d0,w0', 'off'],
    ['r:c1,k1', 'crab'],
    ['r:k1,c1', 'crab'],
    ['r:c1,k1+m', 'minis'],
    ['r:w1,d1,k1,c1', 'quad'],
    ['r:w1,d1,k1,c1+m', 'quad-minis'],
    ['r:w1,d1', 'r:d1,w1'],
    ['r:c2,k1', 'crab'],
    ['r:c2,k1+m', 'minis'],
    ['r:d2,w3', 'r:d1,w1'],
    ['r:+m', 'r:+m'],
    ['r:c4,k2', 'crab'],
    ['r:c4,k2+m', 'minis'],
    ['r:c2,k2,d1,w1+m', 'quad-minis'],
  ];
  for (const [input, expected] of foldCases) {
    assert.equal(rig.isValidMascotValue(input), true, `rig must accept ${input}`);
    assert.equal(rig.normalizeMascotValue(input), expected, `rig fold mismatch for ${input}`);
    assert.equal(cdp.validateConfigEntry('mascot', input), true, `cdp must accept ${input}`);
    assert.equal(cdp.reconcileConfigAliases({ mascot: input }).mascot, expected, `cdp reconcile fold mismatch for ${input}`);
  }

  // Invalid DSL inputs strictly rejected by all 3 validators
  const invalidCases = ['r:', 'r:x1', 'r:c5', 'r:c4,k3', 'r:c2,k2,d2,w1', 'r:c1,c2', 'r:c-1', 'r:c1+x', 'r:c1+m+m', 'invalid', ''];
  for (const bad of invalidCases) {
    assert.equal(rig.isValidMascotValue(bad), false, `rig must reject ${bad}`);
    assert.equal(cdp.validateConfigEntry('mascot', bad), false, `cdp must reject ${bad}`);
  }

  // 2. Legacy multi-count input clamps cleanly to 4 unique main actors + 7-tier totem stack inside 520px
  const { doc } = createRigMockDom(520);
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { mascot: 'r:c2,k2,d1,w1+m', camp: 'claude', streaming: true, reducedMotion: true });
  try {
    let snap = stage.getLayoutSnapshot();
    assert.equal(snap.mascot, 'quad-minis');
    assert.deepEqual(snap.actors.map((a) => a.id), ['cat', 'clawd', 'dragon', 'whale']);

    // All 4 actors fit cleanly inside 520px stage without overflow or overlap
    const xs = snap.actors.map((a) => a.x).sort((a, b) => a - b);
    assert.ok(xs[0] >= 8, `Leftmost actor overflowed: x=${xs[0]}`);
    assert.ok(xs[xs.length - 1] <= 432, `Rightmost actor overflowed 520px stage: x=${xs[xs.length - 1]}`);
    for (let i = 1; i < xs.length; i++) {
      assert.ok(xs[i] - xs[i - 1] >= 34, `Actors overlapped at 520px: gap=${xs[i] - xs[i - 1]}`);
    }

    // Camp teamwork: Claude crab writes while others loaf/sleep
    const byId = Object.fromEntries(snap.actors.map((a) => [a.id, a]));
    assert.equal(byId.clawd.pose, 'write');
    assert.equal(byId.cat.pose, 'loaf');
    assert.equal(byId.dragon.pose, 'sleep');
    assert.equal(byId.whale.pose, 'loaf');

    // Dynamic 7-tier totem stack (4 unique mains + 3 mini crabs)
    const chain = ['cat', 'clawd', 'dragon', 'whale', 'cowboy', 'shades', 'wizard'];
    for (let i = 1; i < chain.length; i++) {
      assert.equal(stage.stackOnto(chain[i], chain[i - 1]), true, `stackOnto(${chain[i]}, ${chain[i - 1]}) should succeed`);
    }
    assert.equal(stage.getLayoutSnapshot().towers[0].length, 7, '4 mains + 3 minis must support 7-tier totem tower');

    // 3. Hot swap down to dragon+whale only: removed DOM nodes & canvases reclaimed to 0x0
    const removedEls = hostEl.children.filter((n) => ['cat', 'clawd'].includes(n.getAttribute?.('data-mascot-id')));
    assert.equal(removedEls.length, 2);
    const removedCanvases = removedEls.map((el) => el.children[0]);

    stage.setState({ mascot: 'r:d1,w1', camp: 'gemini', streaming: true });
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.mascot, 'r:d1,w1');
    assert.deepEqual(snap.actors.map((a) => a.id), ['dragon', 'whale']);
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 2);
    for (const cv of removedCanvases) {
      assert.equal(cv.width, 0, 'Removed actor canvas width must be reclaimed to 0');
      assert.equal(cv.height, 0, 'Removed actor canvas height must be reclaimed to 0');
      assert.equal(cv._ctx, null, 'Removed actor canvas _ctx must be cleared');
    }

    // Absent-camp fallback: camp='gemini' with only dragon+whale triggers handoff onto dragon ('happy'),
    // and direct streaming mount with absent camp cleanly assigns 'write' to activeMainActors()[0] (dragon)
    const dOnly = Object.fromEntries(snap.actors.map((a) => [a.id, a]));
    assert.equal(dOnly.dragon.pose, 'happy', 'Camp handoff with absent camp must target fallback leader dragon');
    const hostFallback = doc.createElement('div');
    const stageFallback = rig.mountDualMascotStage(hostFallback, { mascot: 'r:d1,w1', camp: 'gemini', streaming: true, reducedMotion: true });
    try {
      const fbById = Object.fromEntries(stageFallback.getLayoutSnapshot().actors.map((a) => [a.id, a]));
      assert.equal(fbById.dragon.pose, 'write', 'Absent camp during streaming must gracefully fall back to activeMainActors()[0]');
      assert.equal(fbById.whale.pose, 'loaf');
    } finally {
      stageFallback.dispose();
    }

    // 4. Pure mini-crabs mode r:+m (0 main actors): zero errors across all interactions & notifications
    stage.setState({ mascot: 'r:+m', camp: 'claude', streaming: false });
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.mascot, 'r:+m');
    assert.equal(snap.actors.length, 0);
    assert.equal(snap.miniPileEnabled, true);
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 0);

    assert.doesNotThrow(() => {
      stage.notify('send');
      stage.notify('vial-high');
      stage.notify('aura-complete');
      stage.notify('code-copied');
      stage.notify('files-changed');
      stage.notify('model-shift');
      stage.notify('effort-tier', { tier: 'high' });
      stage.notify('slash-cmd', { cmd: 'plan' });
      stage.notify('slash-cmd', { cmd: 'teamwork' });
      stage.notify('streamDone', { error: false });
      stage.notify('streamDone', { error: true });
      stage.onUserType('hello?');
      stage.onUserType('world!');
      stage.onUserType('typing');
      stage.triggerDemo('bump');
      stage.triggerDemo('stack');
      stage.triggerDemo('unstack');
      stage.triggerDemo('toss');
      stage.triggerDemo('poke');
      stage.triggerDemo('campSwitch');
      stage.triggerDemo('theater');
      stage.poke('cat');
      stage.feed('cat', 'donut');
    }, 'Pure mini-crabs mode r:+m must execute all actions with zero errors');

    // Mini crabs can still stack up to 3 tiers in r:+m mode
    assert.equal(stage.stackOnto('shades', 'cowboy'), true);
    assert.equal(stage.stackOnto('wizard', 'shades'), true);
    assert.equal(stage.getLayoutSnapshot().towers[0].length, 3);
  } finally {
    stage.dispose();
  }
});

test('Periodic picker PP_OPEN keeps 100ms breathing in balanced/quality and enforces 0fps sleep in performance/eco or win-blur', () => {
  const { doc, html } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, { mascot: 'quad-minis', camp: 'gpt', reducedMotion: false });
  try {
    assert.equal(stage.getLayoutSnapshot().actors.length, 4);
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'Active quad-minis roster must tick at 100ms');

    // Open periodic picker in balanced/quality -> stays alive at 100ms (cute peek breathing/blinking preserved)
    html.setAttribute('data-ag-cs-perf-mode', 'balanced');
    html.setAttribute('data-ag-pp-open', '1');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'Balanced mode + PP_OPEN=1 must keep mascot breathing alive');

    // Switch to performance / eco mode while PP_OPEN=1 -> immediate 0fps heartbeat pause
    html.setAttribute('data-ag-cs-perf-mode', 'performance');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0, 'Performance mode + PP_OPEN=1 must pause roster heartbeat to 0fps');
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, true);

    html.setAttribute('data-ag-cs-perf-mode', 'eco');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0, 'Eco mode + PP_OPEN=1 must pause roster heartbeat to 0fps');

    // Close periodic picker -> cleanly wakes back to 100ms
    html.removeAttribute('data-ag-pp-open');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'Removing PP_OPEN must wake roster back to 100ms');
    html.removeAttribute('data-ag-cs-perf-mode');
  } finally {
    stage.dispose();
  }
});

test('Issue #109 (PR #111): whale and cat keep eyes closed (loafShut) without 400ms blinking during loaf and sleep', () => {
  // 1) Pure layer check across ticks 0..15 for whale & cat in both loaf and sleep
  const whaleLoafRef = rig.buildClipLayers('whale', 'loaf', 0);
  const whaleSleepRef = rig.buildClipLayers('whale', 'sleep', 0);
  const catSleepRef = rig.buildClipLayers('cat', 'sleep', 0);

  for (let t = 0; t < 16; t++) {
    for (const pose of ['loaf', 'sleep']) {
      const wLayers = rig.buildClipLayers('whale', pose, t);
      assert.ok(wLayers.includes(rig.WHALE_PARTS.eyes.loafShut), `whale:${pose}@${t} must keep loafShut eyes`);
      assert.equal(wLayers.includes(rig.WHALE_PARTS.eyes.loafHalf), false, `whale:${pose}@${t} must not blink to loafHalf`);

      const wBlinkLayers = rig.buildClipLayers('whale', pose, t, { blink: true, blinkStage: 'closed', eyeScan: 1 });
      assert.ok(wBlinkLayers.includes(rig.WHALE_PARTS.eyes.loafShut), `whale:${pose}@${t} must ignore blink overrides`);

      const cLayers = rig.buildClipLayers('cat', pose, t);
      assert.ok(cLayers.includes(rig.CAT_PARTS.eyes.loafShut), `cat:${pose}@${t} must keep loafShut eyes`);
      assert.equal(cLayers.includes(rig.CAT_PARTS.eyes.loafHalf), false, `cat:${pose}@${t} must not blink to loafHalf`);

      const cBlinkLayers = rig.buildClipLayers('cat', pose, t, { blink: true, blinkStage: 'half', eyeScan: -1 });
      assert.ok(cBlinkLayers.includes(rig.CAT_PARTS.eyes.loafShut), `cat:${pose}@${t} must ignore blink overrides`);
    }

    // Whale loaf/sleep and cat sleep remain 100% static across ticks; cat loaf preserves slow 4-tick tail swish
    assert.deepEqual(rig.buildClipLayers('whale', 'loaf', t), whaleLoafRef, `whale:loaf@${t} layers must stay static`);
    assert.deepEqual(rig.buildClipLayers('whale', 'sleep', t), whaleSleepRef, `whale:sleep@${t} layers must stay static`);
    assert.deepEqual(rig.buildClipLayers('cat', 'sleep', t), catSleepRef, `cat:sleep@${t} layers must stay static`);

    const catLoafLayers = rig.buildClipLayers('cat', 'loaf', t);
    const expectedCatTail = Math.floor(t / 4) % 2 ? rig.CAT_PARTS.tail.loaf : rig.CAT_PARTS.tail.curl;
    assert.ok(catLoafLayers.includes(expectedCatTail), `cat:loaf@${t} must preserve gentle tail cadence`);
  }

  // Non-regression: clawd/dragon sleep keep shut eyes; loafHalf sprite remains intact for peek/catStretch
  assert.ok(rig.buildClipLayers('clawd', 'sleep', 3).includes(rig.CLAWD_PARTS.eyes.shut));
  assert.ok(rig.buildClipLayers('dragon', 'sleep', 3).includes(rig.DRAGON_PARTS.eyes.shut));
  assert.ok(rig.buildClipLayers('whale', 'peek', 3).includes(rig.WHALE_PARTS.eyes.loafHalf));
  assert.ok(rig.buildClipLayers('cat', 'catStretch', 18, { clipTick: 18 }).includes(rig.CAT_PARTS.eyes.loafHalf));

  // 2) Live stage check: non-working whale & cat loaf during streaming without tick-3 eye-blink redraw churn
  const { doc } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, {
    mascot: 'quad-minis',
    camp: 'claude',
    streaming: true,
    reducedMotion: true,
  });
  try {
    const getFrames = () => {
      const byId = Object.fromEntries(stage.getLayoutSnapshot().actors.map((a) => [a.id, a]));
      return {
        whalePose: byId.whale.pose,
        catPose: byId.cat.pose,
        whaleFrame: byId.whale.renderCache.frameIdx,
        catFrame: byId.cat.renderCache.frameIdx,
      };
    };
    const f0 = getFrames();
    assert.equal(f0.whalePose, 'loaf');
    assert.equal(f0.catPose, 'loaf');
    assert.notEqual(f0.whaleFrame, null, 'whale frame cache must be populated when host is connected');
    assert.notEqual(f0.catFrame, null, 'cat frame cache must be populated when host is connected');

    // Ticks 1..3 stay within z1 window (tickIdx % 8 < 4) — no phase4===3 eye flip on either whale or cat
    for (let step = 1; step <= 3; step++) {
      stage.stepTick(1);
      const ft = getFrames();
      assert.equal(ft.whaleFrame, f0.whaleFrame, `whale loaf frame must stay steady across z1 window at tick=${step}`);
      assert.equal(ft.catFrame, f0.catFrame, `cat loaf frame must stay steady across z1 window at tick=${step}`);
    }

    // Tick 4 transitions z1 -> z2 (and cat tail curl -> loaf), then stays steady across ticks 5..7
    stage.stepTick(1);
    const f4 = getFrames();
    assert.notEqual(f4.whaleFrame, f0.whaleFrame, 'whale loaf frame should update cleanly on z1 -> z2 transition');
    assert.notEqual(f4.catFrame, f0.catFrame, 'cat loaf frame should update cleanly on z1 -> z2 transition');
    for (let step = 5; step <= 7; step++) {
      stage.stepTick(1);
      const ft = getFrames();
      assert.equal(ft.whaleFrame, f4.whaleFrame, `whale loaf frame must stay steady across z2 window at tick=${step}`);
      assert.equal(ft.catFrame, f4.catFrame, `cat loaf frame must stay steady across z2 window at tick=${step}`);
    }
  } finally {
    stage.dispose();
  }
});

test('peek 探头姿态深度（PEEK_Y=7）与输入框顶边裁切保护（不露腿穿帮、保留 z-index 8 与 pointer-events none）', () => {
  const { doc } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, {
    mascot: 'quad-minis',
    camp: 'claude',
    reducedMotion: true,
  });
  try {
    stage.setState({ yieldMode: 'peek' });
    const actors = hostEl.querySelectorAll('.ag-v2-mascot-actor');
    assert.ok(actors.length >= 2, 'dual-minis 应渲染双主宠');
    for (const a of actors) {
      assert.equal(a.style.zIndex, '8', 'peek 态主宠应保持 z-index 8');
      assert.equal(a.style.pointerEvents, 'none', 'peek 态主宠应保持 pointer-events none');
      assert.match(a.style.transform || '', /translate3d\([^,]+,\s*7px,\s*0\)/, 'peek 态主宠应下沉 7px 仅露半张脸与前爪');
    }
    const minis = hostEl.querySelectorAll('.ag-v2-mini-crab-canvas');
    assert.ok(minis.length > 0, '应渲染迷你螃蟹');
    for (const mc of minis) {
      assert.equal(mc.style.zIndex, '8');
      assert.equal(mc.style.pointerEvents, 'none');
      assert.match(mc.style.transform || '', /translate3d\([^,]+,\s*2px,\s*0\)/, '迷你螃蟹应保持 +2px 轻量下沉');
    }
  } finally {
    stage.dispose();
  }

  const css = require('node:fs').readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const peekLine = css.split('\n').find((l) => l.startsWith('.ag-cs-crab[data-ag-mascot-peek="1"],')) || '';
  assert.ok(peekLine.includes('z-index:8 !important;'), 'peek 规则必须保留 z-index:8 !important');
  assert.ok(peekLine.includes('pointer-events:none !important;'), 'peek 规则必须保留 pointer-events:none !important');
  assert.ok(peekLine.includes('clip-path:inset(-48px -24px 8px -24px)!important;'), 'peek 规则必须通过底部 clip-path 裁切防止压过输入框顶边穿帮');
});

test('高频 setRimLight 鼠标横扫经像素/强度/方向量化防抖抑制重绘风暴，且静止态心跳跳过冗余重绘', () => {
  const { doc } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, {
    mascot: 'dual',
    camp: 'gemini',
    reducedMotion: false,
  });
  try {
    const snap0 = stage.getLayoutSnapshot();
    const draws0 = snap0.perf.canvasDraws;
    const catX = snap0.actors.find((a) => a.id === 'cat').x;

    // 1) 在感知区外（距离两只主宠均 > 240px）连续高频扫过 30 次：应触发 0 次 canvasDraws
    const farX = Math.max(0, catX - 420);
    for (let i = 0; i < 30; i++) {
      stage.setRimLight({ active: true, localX: farX + (i % 6) * 3, strength: 0.7, toneKey: 'default', dark: true });
    }
    const drawsAfterFar = stage.getLayoutSnapshot().perf.canvasDraws;
    assert.equal(drawsAfterFar, draws0, 'Out-of-range (>240px) rim-light sweeps must cause 0 canvasDraws');

    // 2) 贴近双主宠上方连续 60 次细粒度横扫（每步 4px）：经量化桶防抖后总重绘次数远低于 60（无 1,561 fillRect 风暴）
    const startX = Math.max(20, catX - 160);
    for (let i = 0; i < 60; i++) {
      stage.setRimLight({ active: true, localX: startX + i * 4, strength: 0.6 + (i % 5) * 0.02, toneKey: 'default', dark: true });
    }
    const drawsAfterSweep = stage.getLayoutSnapshot().perf.canvasDraws;
    const deltaSweep = drawsAfterSweep - drawsAfterFar;
    assert.ok(deltaSweep >= 1, 'In-range rim-light sweep must still update mascot edge light');
    assert.ok(deltaSweep <= 22, `Quantized rim-light sweep across 60 moves must stay tightly bounded (<=22 draws), got ${deltaSweep}`);

    // 3) 同一量化桶内微小抖动（+/- 2px, +/- 0.01 强度）触发严格 0 次重绘
    for (let i = 0; i < 25; i++) {
      stage.setRimLight({ active: true, localX: startX + 236 + (i % 3), strength: 0.62 + (i % 2) * 0.01, toneKey: 'default', dark: true });
    }
    assert.equal(stage.getLayoutSnapshot().perf.canvasDraws, drawsAfterSweep, 'Sub-quantum jitter within same rim bucket must cause 0 redraws');

    // 4) 静止休眠态且关闭 rim-light 时，连续推进心跳应命中静态帧缓存（Zzz 窗口外 0 额外绘制，至多 1 次 Zzz 换相）
    stage.setRimLight({ active: false, localX: -9999, strength: 0, toneKey: 'default', dark: true });
    stage.triggerDemo('doze');
    const drawsBeforeDoze = stage.getLayoutSnapshot().perf.canvasDraws;
    const skipsBefore = stage.getLayoutSnapshot().perf.canvasSkips;
    stage.stepTick(1);
    stage.stepTick(1);
    stage.stepTick(1);
    const snapAfterDoze = stage.getLayoutSnapshot();
    assert.ok(snapAfterDoze.perf.canvasDraws - drawsBeforeDoze <= 2, `Stationary doze 3 ticks must cause at most 1 Zzz phase swap (<=2 draws), got ${snapAfterDoze.perf.canvasDraws - drawsBeforeDoze}`);
    assert.ok(snapAfterDoze.perf.canvasSkips >= skipsBefore + 4, 'Stationary doze ticks must hit static frame cache');
  } finally {
    stage.dispose();
  }
});

test('Issue #162: flush mini-crab stacking on large mascots, symmetric stage bounds, and grumpy wake-up on sleeping mascot click', async () => {
  // 1) Mini-crab stacking height aligns flush to host head (11px mini baseline + step === 27px clawd/cat/dragon, 24px whale)
  const hStack = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  hStack.stage.setState({ mascot: 'quad-minis', camp: 'claude' });
  try {
    assert.equal(hStack.stage.stackOnto('cowboy', 'clawd'), true);
    assert.equal(hStack.stage.stackOnto('shades', 'whale'), true);
    const snap = hStack.stage.getLayoutSnapshot();
    const cowboy = snap.minis.find((m) => m.id === 'cowboy');
    const shades = snap.minis.find((m) => m.id === 'shades');
    assert.equal(cowboy.y, -16, 'Mini-crab on Clawd must sit flush at y=-16 (11+16=27px squashed head)');
    assert.equal(shades.y, -13, 'Mini-crab on Whale must sit flush at y=-13 (11+13=24px squashed head)');

    // Second mini-crab stacked on top of cowboy still steps by -16
    assert.equal(hStack.stage.stackOnto('wizard', 'cowboy'), true);
    const wizard = hStack.stage.getLayoutSnapshot().minis.find((m) => m.id === 'wizard');
    assert.equal(wizard.y, -32, 'Mini-crab stacked on mini-crab must step by -16 (-16-16=-32)');

    // Drag-drop mini-crab directly onto Whale head at y=-13 snaps cleanly
    hStack.stage.pullFromStack('shades', 'settle');
    const shadesFree = hStack.stage.getLayoutSnapshot().minis.find((m) => m.id === 'shades');
    const whaleSnap = hStack.stage.getLayoutSnapshot().actors.find((a) => a.id === 'whale');
    const shadesEl = hStack.findMiniEl('shades');
    shadesEl.dispatch('pointerdown', { clientX: shadesFree.worldCx, clientY: 100 });
    shadesEl.dispatch('pointermove', { clientX: whaleSnap.worldCx, clientY: 100 - 13 });
    await new Promise((r) => setTimeout(r, 40));
    shadesEl.dispatch('pointerup', { clientX: whaleSnap.worldCx, clientY: 100 - 13 });
    const afterDrop = hStack.stage.getLayoutSnapshot();
    assert.equal(afterDrop.minis.find((m) => m.id === 'shades').stackedOn, 'whale');
    assert.equal(afterDrop.minis.find((m) => m.id === 'shades').y, -13);
  } finally {
    hStack.stage.dispose();
  }

  // 2) Unified left & right boundaries between mini-crabs and main actors (including popoverRightWidth reserve)
  const hBounds = createInteractiveStageHarness({ mascot: 'dual-minis', camp: 'gemini', reducedMotion: false });
  try {
    const clawdEl = hBounds.findActorEl('clawd');
    const miniEl = hBounds.findMiniEl('cowboy');
    const snap0 = hBounds.stage.getLayoutSnapshot();
    const clawd0 = snap0.actors.find((a) => a.id === 'clawd');
    const mini0 = snap0.minis.find((m) => m.id === 'cowboy');

    clawdEl.dispatch('pointerdown', { clientX: clawd0.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: clawd0.worldCx - 900, clientY: 100 });
    const clawdLeft = hBounds.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdLeft.worldCx - 22, 14, 'Main actor left outer bound must align to stageBoundsX().minX=14');
    clawdEl.dispatch('pointerup', { clientX: clawd0.worldCx - 900, clientY: 100 });

    miniEl.dispatch('pointerdown', { clientX: mini0.worldCx, clientY: 100 });
    miniEl.dispatch('pointermove', { clientX: mini0.worldCx - 900, clientY: 100 });
    const miniLeft = hBounds.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    assert.equal(miniLeft.worldCx - 13, 14, 'Mini-crab left outer bound must align to stageBoundsX().minX=14');
    miniEl.dispatch('pointerup', { clientX: mini0.worldCx - 900, clientY: 100 });

    hBounds.stage.setState({ popoverRightWidth: 140 });
    const snapBeforeRight = hBounds.stage.getLayoutSnapshot();
    const cBR = snapBeforeRight.actors.find((a) => a.id === 'clawd');
    clawdEl.dispatch('pointerdown', { clientX: cBR.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: cBR.worldCx + 900, clientY: 100 });
    const clawdRight = hBounds.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdRight.worldCx + 22, 550, 'Main actor right outer bound must align to stageBoundsX().maxX=550');
    clawdEl.dispatch('pointerup', { clientX: cBR.worldCx + 900, clientY: 100 });

    const mBR = hBounds.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    miniEl.dispatch('pointerdown', { clientX: mBR.worldCx, clientY: 100 });
    miniEl.dispatch('pointermove', { clientX: mBR.worldCx + 900, clientY: 100 });
    const miniRight = hBounds.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    assert.equal(miniRight.worldCx + 13, 550, 'Mini-crab right outer bound must align to stageBoundsX().maxX=550');
    miniEl.dispatch('pointerup', { clientX: mBR.worldCx + 900, clientY: 100 });
  } finally {
    hBounds.stage.dispose();
  }

  // 3) Clicking a sleeping mascot wakes it up with grumpy reaction ("起床气") and keeps it awake instead of falling right back asleep
  const hSleep = createInteractiveStageHarness({ miniPileEnabled: false, reducedMotion: false });
  hSleep.stage.setState({ streaming: true });
  try {
    assert.equal(hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd').pose, 'sleep');
    const clawdEl = hSleep.findActorEl('clawd');
    const clawd0 = hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    clawdEl.dispatch('pointerdown', { clientX: clawd0.worldCx, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: clawd0.worldCx, clientY: 100 });

    const snapWaking = hSleep.stage.getLayoutSnapshot();
    const clawdWaking = snapWaking.actors.find((a) => a.id === 'clawd');
    assert.equal(clawdWaking.pose, 'sulk', 'Clicking a sleeping mascot must trigger grumpy wake-up pose');
    assert.equal(clawdWaking.sym, 'vein', 'Grumpy wake-up must display vein symbol');
    assert.equal(snapWaking.lastInteraction.type, 'sleepWakeGrumpy');

    await new Promise((r) => setTimeout(r, 1250));
    const clawdAwake = hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdAwake.pose, 'idle', 'Woken mascot must stay awake instead of immediately returning to sleep');

    clawdEl.dispatch('pointerdown', { clientX: clawdAwake.worldCx, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: clawdAwake.worldCx, clientY: 100 });
    const clawdPoke1 = hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdPoke1.pokeCount, 1, 'Follow-up click while awake must advance normal pokeCount');
    assert.equal(clawdPoke1.sym, 'spark', 'Follow-up click while awake must emit poke-1 spark symbol');

    // Also verify dozing sleep click wakes with grumpy reaction and clears dozing
    hSleep.stage.setState({ streaming: false });
    hSleep.stage.triggerDemo('doze');
    assert.equal(hSleep.stage.getLayoutSnapshot().dozing, true);
    const clawdDoze = hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    clawdEl.dispatch('pointerdown', { clientX: clawdDoze.worldCx, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: clawdDoze.worldCx, clientY: 100 });
    const snapDozeWake = hSleep.stage.getLayoutSnapshot();
    assert.equal(snapDozeWake.dozing, false, 'Clicking a dozing mascot must clear dozing state');
    assert.equal(snapDozeWake.actors.find((a) => a.id === 'clawd').pose, 'sulk');
    assert.equal(snapDozeWake.actors.find((a) => a.id === 'clawd').sym, 'vein');
    assert.equal(snapDozeWake.lastInteraction.type, 'sleepWakeGrumpy');
  } finally {
    hSleep.stage.dispose();
  }
});

test('PR #152: continuous write animation on user typing extends smoothly across camps without breaking rAF zero-redraw cache', async () => {
  // 1) Gemini camp (working actor = cat): Clawd plays & extends write animation on typing while non-clawd worker nods
  const h = createInteractiveStageHarness({ mascot: 'dual', camp: 'gemini', miniPileEnabled: false, reducedMotion: false });
  try {
    h.stage.onUserType('hello');
    h.stage.stepTick(1);
    const snap1 = h.stage.getLayoutSnapshot();
    const clawd1 = snap1.actors.find((a) => a.id === 'clawd');
    assert.equal(clawd1.pose, 'write', 'Clawd must enter write pose on typing even under gemini camp');
    assert.equal(clawd1.sym, 'note', 'Clawd typing write clip must display note symbol');

    // Extend continuously before 1200ms expires: after 800ms type again, at ~1450ms total Clawd must still be writing
    await new Promise((r) => setTimeout(r, 750));
    const drawsBeforeExtend = h.stage.getLayoutSnapshot().perf.canvasDraws;
    h.stage.onUserType(' world');
    assert.equal(
      h.stage.getLayoutSnapshot().perf.canvasDraws,
      drawsBeforeExtend,
      'Extending active write clip on typing must not force synchronous canvas redraw'
    );
    await new Promise((r) => setTimeout(r, 650));
    const clawdExtended = h.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdExtended.pose, 'write', 'Continuous typing must extend write clip past initial 1200ms window');
    assert.equal(clawdExtended.sym, 'note', 'Continuous typing must also extend note symbol cleanly');

    // Stop typing > 1250ms: Clawd returns to idle cleanly
    await new Promise((r) => setTimeout(r, 1300));
    const clawdDone = h.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdDone.pose, 'idle', 'Clawd must return to idle after typing stops');

    // Stacked Clawd does not trigger write on typing
    assert.equal(h.stage.stackOnto('clawd', 'cat'), true);
    h.stage.onUserType('stacked');
    h.stage.stepTick(1);
    assert.notEqual(h.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd').pose, 'write');
  } finally {
    h.stage.dispose();
  }

  // 2) Punctuation ? / ! cancels pending type-write and triggers tilt / wow immediately
  const hPunct = createInteractiveStageHarness({ miniPileEnabled: false, reducedMotion: false });
  try {
    hPunct.stage.onUserType('abc');
    hPunct.stage.onUserType('abc?');
    hPunct.stage.stepTick(1);
    const snapQ = hPunct.stage.getLayoutSnapshot();
    const catQ = snapQ.actors.find((a) => a.id === 'cat');
    const clawdQ = snapQ.actors.find((a) => a.id === 'clawd');
    assert.equal(catQ.pose, 'tilt', 'Question mark must trigger tilt on working actor');
    assert.equal(catQ.sym, 'q');
    assert.notEqual(clawdQ.pose, 'write', 'Question mark must cancel pending write on Clawd');
  } finally {
    hPunct.stage.dispose();
  }
});

test('Issue #175: leftReserveWidth / rightReserveWidth keep main mascots, patrol, drag, and mini crabs inside unobstructed runway', () => {
  const { doc } = createRigMockDom(680);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, {
    mascot: 'quad-minis',
    camp: 'claude',
    reducedMotion: false,
    leftReserveWidth: 320,
  });
  try {
    const snap0 = stage.getLayoutSnapshot();
    assert.equal(snap0.leftReserveWidth, 320);
    assert.equal(snap0.rightReserveWidth, 0);
    for (const a of snap0.actors) {
      assert.ok(a.worldCx - 22 >= 320, `actor ${a.id} visual left (${a.worldCx - 22}) must stay clear of leftReserveWidth=320`);
    }
    for (const mc of snap0.minis) {
      assert.ok(mc.worldCx - 13 >= 320, `mini ${mc.id} visual left (${mc.worldCx - 13}) must spawn clear of leftReserveWidth=320`);
    }

    // Patrol ticks must turn around at leftReserveWidth instead of walking into the reserved toolbar zone
    stage.triggerDemo('walk');
    for (let i = 0; i < 60; i++) stage.stepTick(1);
    const snapWalk = stage.getLayoutSnapshot();
    for (const a of snapWalk.actors) {
      assert.ok(a.worldCx - 22 >= 320, `patrolling actor ${a.id} visual left (${a.worldCx - 22}) must stay >= 320`);
    }
    for (const mc of snapWalk.minis) {
      assert.ok(mc.worldCx - 13 >= 320, `patrolling mini ${mc.id} visual left (${mc.worldCx - 13}) must stay >= 320`);
    }

    // Expanding leftReserveWidth dynamically pushes actors & minis right out of newly occupied zone
    stage.setState({ leftReserveWidth: 420 });
    const snapExpanded = stage.getLayoutSnapshot();
    assert.equal(snapExpanded.leftReserveWidth, 420);
    for (const a of snapExpanded.actors) {
      assert.ok(a.worldCx - 22 >= 420, `actor ${a.id} visual left (${a.worldCx - 22}) must shift clear of leftReserveWidth=420`);
    }
    for (const mc of snapExpanded.minis) {
      assert.ok(mc.worldCx - 13 >= 420, `mini ${mc.id} visual left (${mc.worldCx - 13}) must shift clear of leftReserveWidth=420`);
    }

    // Dual-sided reserve constrains all actors & minis into the middle open runway [200, 680 - 180]
    stage.setState({ leftReserveWidth: 200, rightReserveWidth: 180 });
    const snapMid = stage.getLayoutSnapshot();
    assert.equal(snapMid.leftReserveWidth, 200);
    assert.equal(snapMid.rightReserveWidth, 180);
    for (const a of snapMid.actors) {
      assert.ok(a.worldCx - 22 >= 200 && a.worldCx + 22 <= 500, `actor ${a.id} [${a.worldCx - 22}, ${a.worldCx + 22}] must stay inside [200, 500]`);
    }
    for (const mc of snapMid.minis) {
      assert.ok(mc.worldCx - 13 >= 200 && mc.worldCx + 13 <= 500, `mini ${mc.id} [${mc.worldCx - 13}, ${mc.worldCx + 13}] must stay inside [200, 500]`);
    }

    // Malformed / negative values normalize safely to 0 without NaN corruption
    stage.setState({ leftReserveWidth: Number.NaN, rightReserveWidth: -40 });
    const snapCleared = stage.getLayoutSnapshot();
    assert.equal(snapCleared.leftReserveWidth, 0);
    assert.equal(snapCleared.rightReserveWidth, 0);
  } finally {
    stage.dispose();
  }

  // Interactive drag clamping respects leftReserveWidth and rightReserveWidth for both main actors and mini crabs
  const hDrag = createInteractiveStageHarness({ mascot: 'dual-minis', camp: 'claude', reducedMotion: false });
  try {
    hDrag.stage.setState({ leftReserveWidth: 320, rightReserveWidth: 0 });
    const c0 = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    const clawdEl = hDrag.findActorEl('clawd');
    clawdEl.dispatch('pointerdown', { clientX: c0.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: c0.worldCx - 900, clientY: 100 });
    const cLeft = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(cLeft.worldCx - 22, 320, 'Dragging main actor left must clamp visual left to leftReserveWidth=320');
    clawdEl.dispatch('pointerup', { clientX: c0.worldCx - 900, clientY: 100 });

    const m0 = hDrag.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    const miniEl = hDrag.findMiniEl('cowboy');
    miniEl.dispatch('pointerdown', { clientX: m0.worldCx, clientY: 100 });
    miniEl.dispatch('pointermove', { clientX: m0.worldCx - 900, clientY: 100 });
    const mLeft = hDrag.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    assert.equal(mLeft.worldCx - 13, 320, 'Dragging mini crab left must clamp visual left to leftReserveWidth=320');
    miniEl.dispatch('pointerup', { clientX: m0.worldCx - 900, clientY: 100 });

    hDrag.stage.setState({ leftReserveWidth: 0, rightReserveWidth: 300 });
    const c1 = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    clawdEl.dispatch('pointerdown', { clientX: c1.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: c1.worldCx + 900, clientY: 100 });
    const cRight = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(cRight.worldCx + 22, 420, 'Dragging main actor right must clamp visual right to w-rightReserveWidth=420');
    clawdEl.dispatch('pointerup', { clientX: c1.worldCx + 900, clientY: 100 });

    const m1 = hDrag.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    miniEl.dispatch('pointerdown', { clientX: m1.worldCx, clientY: 100 });
    miniEl.dispatch('pointermove', { clientX: m1.worldCx + 900, clientY: 100 });
    const mRight = hDrag.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    assert.equal(mRight.worldCx + 13, 420, 'Dragging mini crab right must clamp visual right to w-rightReserveWidth=420');
    miniEl.dispatch('pointerup', { clientX: m1.worldCx + 900, clientY: 100 });
  } finally {
    hDrag.stage.dispose();
  }
});

test('MRI Top 5: focused quiet-idle prunes redundant skeletal/lighting evals (evalSkips), halts timer after quiet sleep, and wakes in 0ms on pointer/type/stream/grumpy-click', async () => {
  const h = createInteractiveStageHarness({
    mascot: 'crab',
    camp: 'gemini',
    miniPileEnabled: false,
    reducedMotion: false,
    quietAfterMs: 420,
  });
  try {
    // 1) Active idle static ticks skip redundant skeletal + lighting evaluation before buildClipLayers / evalActorHabLight
    const s0 = h.stage.getLayoutSnapshot();
    assert.equal(s0.perf.timerIntervalMs, 100);
    const draws0 = s0.perf.canvasDraws;
    const evalSkips0 = s0.perf.evalSkips;
    h.stage.stepTick(1);
    h.stage.stepTick(1);
    const s1 = h.stage.getLayoutSnapshot();
    assert.ok(s1.perf.evalSkips > evalSkips0, `Unchanged idle ticks must prune skeletal/lighting evals (evalSkips ${evalSkips0} -> ${s1.perf.evalSkips})`);
    assert.equal(s1.perf.canvasDraws, draws0, 'Static idle ticks must cause 0 redundant canvasDraws');

    // 2) Entering doze keeps 400ms Zzz animation initially, then halts timer to 0Hz after quietAfterMs while preserving visible canvas (no VRAM wipe)
    h.stage.triggerDemo('doze');
    assert.equal(h.stage.getLayoutSnapshot().dozing, true);
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 400, 'Fresh doze keeps 400ms Zzz cadence');
    assert.equal(h.stage.getLayoutSnapshot().perf.quietPaused, false);

    // Wait past quietAfterMs (420ms) + 1 doze heartbeat (400ms) -> timer halts to 0Hz
    const deadline = Date.now() + 1800;
    while (Date.now() < deadline && h.stage.getLayoutSnapshot().perf.timerIntervalMs !== 0) {
      await new Promise((r) => setTimeout(r, 40));
    }
    const sQuiet = h.stage.getLayoutSnapshot();
    assert.equal(sQuiet.dozing, true, 'Quiet sleep preserves dozing state');
    assert.equal(sQuiet.perf.quietPaused, true, 'Quiet sleep sets quietPaused=true');
    assert.equal(sQuiet.perf.timerIntervalMs, 0, 'Quiet sleep must halt interval timer to 0Hz');
    assert.equal(sQuiet.perf.timerPaused, true);
    assert.equal(sQuiet.perf.vramReclaimed, false, 'Focused quiet sleep must keep visible sleeping canvas intact (no VRAM wipe)');
    const tickAtQuiet = sQuiet.actors[0].tick;
    await new Promise((r) => setTimeout(r, 240));
    assert.equal(h.stage.getLayoutSnapshot().actors[0].tick, tickAtQuiet, 'Zero ticks may fire during focused quiet sleep');

    // 3) Event wake-up #1: pointerenter wakes in 0ms
    h.host.dispatch('pointerenter');
    const sPointerWake = h.stage.getLayoutSnapshot();
    assert.equal(sPointerWake.dozing, false);
    assert.equal(sPointerWake.perf.quietPaused, false);
    assert.equal(sPointerWake.perf.timerIntervalMs, 100, 'pointerenter must wake from quiet sleep to 100ms in 0ms');

    // 4) Event wake-up #2: AI streaming setState({ streaming: true }) wakes from quiet sleep in 0ms
    h.stage.triggerDemo('doze');
    const d2 = Date.now() + 1800;
    while (Date.now() < d2 && h.stage.getLayoutSnapshot().perf.timerIntervalMs !== 0) {
      await new Promise((r) => setTimeout(r, 40));
    }
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    h.stage.setState({ streaming: true });
    const sStreamWake = h.stage.getLayoutSnapshot();
    assert.equal(sStreamWake.dozing, false, 'AI streaming must exit dozing immediately');
    assert.equal(sStreamWake.perf.timerIntervalMs, 100, 'AI streaming must restore 100ms heartbeat in 0ms');
    assert.equal(sStreamWake.actors.find((a) => a.id === 'cat').pose, 'write');
    h.stage.setState({ streaming: false });

    // 5) Event wake-up #3: user typing wakes from quiet sleep in 0ms
    h.stage.triggerDemo('doze');
    const d3 = Date.now() + 1800;
    while (Date.now() < d3 && h.stage.getLayoutSnapshot().perf.timerIntervalMs !== 0) {
      await new Promise((r) => setTimeout(r, 40));
    }
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    h.stage.onUserType('hello');
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'onUserType must restore 100ms heartbeat in 0ms');

    // 6) Event wake-up #4: clicking a quiet-sleeping mascot still preserves #162/#163 grumpy wake-up ("起床气")
    h.stage.triggerDemo('doze');
    const d4 = Date.now() + 1800;
    while (Date.now() < d4 && h.stage.getLayoutSnapshot().perf.timerIntervalMs !== 0) {
      await new Promise((r) => setTimeout(r, 40));
    }
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    const clawdQuiet = h.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    const clawdEl = h.findActorEl('clawd');
    clawdEl.dispatch('pointerdown', { clientX: clawdQuiet.worldCx, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: clawdQuiet.worldCx, clientY: 100 });
    const sGrumpy = h.stage.getLayoutSnapshot();
    assert.equal(sGrumpy.dozing, false);
    assert.equal(sGrumpy.perf.timerIntervalMs, 100, 'Grumpy wake-up click must restore 100ms heartbeat in 0ms');
    assert.equal(sGrumpy.actors.find((a) => a.id === 'clawd').pose, 'sulk', 'Quiet-sleeping mascot click must still trigger sulk pose');
    assert.equal(sGrumpy.actors.find((a) => a.id === 'clawd').sym, 'vein', 'Quiet-sleeping mascot click must still show vein symbol');
    assert.equal(sGrumpy.lastInteraction.type, 'sleepWakeGrumpy');
  } finally {
    h.stage.dispose();
  }
});

function createBoundaryDragHarness(opts = {}) {
  const winEntries = [];
  const docListeners = new Map();
  const rootAttrs = new Map();
  const isCapture = (opt) => (typeof opt === 'boolean' ? opt : Boolean(opt && opt.capture));
  const mockWin = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    addEventListener(type, fn, opt) {
      const cap = isCapture(opt);
      if (!winEntries.some((x) => x.type === type && x.fn === fn && x.cap === cap)) {
        winEntries.push({ type, fn, cap });
      }
    },
    removeEventListener(type, fn, opt) {
      const cap = isCapture(opt);
      const idx = winEntries.findIndex((x) => x.type === type && x.fn === fn && x.cap === cap);
      if (idx >= 0) winEntries.splice(idx, 1);
    },
    countListeners(type, cap = true) {
      return winEntries.filter((x) => x.type === type && x.cap === cap).length;
    },
    dispatch(type, evt = {}) {
      const payload = { type, preventDefault() {}, stopPropagation() {}, ...evt };
      for (const entry of [...winEntries]) {
        if (entry.type === type) entry.fn(payload);
      }
      return payload;
    },
  };
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const children = [];
    const captures = { set: [], release: [], syncLostOnRelease: false };
    const node = {
      tagName: tag.toUpperCase(),
      ownerDocument: null,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      _captures: captures,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 720, bottom: 84, width: 720, height: 84 }),
      setPointerCapture(id) { captures.set.push(id); },
      releasePointerCapture(id) {
        captures.release.push(id);
        if (captures.syncLostOnRelease) node.dispatch('lostpointercapture', { pointerId: id });
      },
      addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(f); },
      removeEventListener(t, f) { listeners.get(t)?.delete(f); },
      dispatch(t, ev = {}) {
        const payload = { type: t, button: 0, preventDefault() {}, stopPropagation() {}, ...ev };
        for (const fn of [...(listeners.get(t) || [])]) fn(payload);
        return payload;
      },
      getContext: (k) => k === '2d' ? { save() {}, restore() {}, setTransform() {}, clearRect() {}, beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, drawImage() {} } : null,
    };
    return node;
  };
  const doc = {
    hidden: false,
    defaultView: mockWin,
    documentElement: {
      setAttribute(k, v) { rootAttrs.set(k, String(v)); },
      getAttribute(k) { return rootAttrs.get(k) ?? null; },
      removeAttribute(k) { rootAttrs.delete(k); },
    },
    createElement(tag) {
      const n = makeNode(tag);
      n.ownerDocument = doc;
      return n;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchDoc(type) {
      for (const fn of [...(docListeners.get(type) || [])]) fn({ type });
    },
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, {
    camp: 'gemini',
    miniPileEnabled: true,
    reducedMotion: opts.reducedMotion ?? true,
  });
  const findActorEl = (id) => hostEl.children.find((n) => n.getAttribute('data-mascot-id') === id);
  const findMiniEl = (id) => {
    const group = hostEl.children.find((n) => n.className === 'ag-v2-mini-pile');
    return group?.children.find((n) => n.dataset?.miniCrab === id) || null;
  };
  return { doc, mockWin, rootAttrs, hostEl, stage, findActorEl, findMiniEl };
}

test('PR #250: lostpointercapture, window pointerup, visibilitychange(hidden), and peek end drag with 0 window listener leaks and ground settle', () => {
  const { doc, mockWin, rootAttrs, stage, findActorEl, findMiniEl } = createBoundaryDragHarness({ reducedMotion: true });
  try {
    const baseMove = mockWin.countListeners('pointermove', true);
    const baseUp = mockWin.countListeners('pointerup', true);
    const baseCancel = mockWin.countListeners('pointercancel', true);
    assert.equal(baseMove, 0, 'Idle stage must hold 0 capture-phase window pointermove listeners');

    const assertNoWinLeak = (ctx) => {
      assert.equal(mockWin.countListeners('pointermove', true), baseMove, `${ctx}: pointermove capture listener leaked`);
      assert.equal(mockWin.countListeners('pointerup', true), baseUp, `${ctx}: pointerup capture listener leaked`);
      assert.equal(mockWin.countListeners('pointercancel', true), baseCancel, `${ctx}: pointercancel capture listener leaked`);
    };

    const catEl = findActorEl('cat');
    const clawdEl = findActorEl('clawd');
    const miniEl = findMiniEl('cowboy');

    // 1) lostpointercapture during active drag resets dragging, clears root attr, unbinds window listeners, and drops pet to ground
    catEl.dispatch('pointerdown', { pointerId: 11, buttons: 1, clientX: 500, clientY: 90 });
    assert.equal(mockWin.countListeners('pointermove', true), baseMove + 1, 'Active drag must attach window capture pointermove');
    assert.equal(mockWin.countListeners('pointerup', true), baseUp + 1, 'Active drag must attach window capture pointerup');
    assert.equal(mockWin.countListeners('pointercancel', true), baseCancel + 1, 'Active drag must attach window capture pointercancel');

    catEl.dispatch('pointermove', { pointerId: 11, buttons: 1, clientX: 450, clientY: 30 });
    assert.equal(catEl.getAttribute('data-dragging'), '1');
    assert.equal(rootAttrs.get('data-ag-cs-mascot-drag'), '1');
    assert.ok(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').y < 0);

    catEl.dispatch('lostpointercapture', { pointerId: 11 });
    assert.equal(catEl.getAttribute('data-dragging'), null, 'lostpointercapture must clear data-dragging');
    assert.equal(rootAttrs.get('data-ag-cs-mascot-drag') ?? null, null, 'lostpointercapture must clear root drag attr');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0, 'lostpointercapture must settle mascot back to ground');
    assertNoWinLeak('after lostpointercapture');

    // 2) Cross-boundary release via window capture pointerup settles pet and unbinds window listeners
    catEl.dispatch('pointerdown', { pointerId: 12, buttons: 1, clientX: 460, clientY: 90 });
    mockWin.dispatch('pointermove', { pointerId: 12, buttons: 1, clientX: 390, clientY: 20 });
    assert.equal(catEl.getAttribute('data-dragging'), '1');
    mockWin.dispatch('pointerup', { pointerId: 12, buttons: 0, clientX: 390, clientY: 20 });
    assert.equal(catEl.getAttribute('data-dragging'), null, 'window pointerup must end active drag');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0, 'window pointerup must settle mascot to ground');
    assert.ok(catEl._captures.release.includes(12), 'pointerup must release pointer capture for active pointerId');
    assertNoWinLeak('after window pointerup');

    // 3) Synchronous lostpointercapture emitted inside releasePointerCapture must not interfere with pointerup poke/drag flow
    catEl._captures.syncLostOnRelease = true;
    const pokeBefore = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount;
    catEl.dispatch('pointerdown', { pointerId: 13, buttons: 1, clientX: 400, clientY: 90 });
    catEl.dispatch('pointerup', { pointerId: 13, buttons: 0, clientX: 400, clientY: 90 });
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount, pokeBefore + 1, 'Sync lostpointercapture inside releasePointerCapture must not break click poke');
    catEl.dispatch('pointerdown', { pointerId: 14, buttons: 1, clientX: 400, clientY: 90 });
    catEl.dispatch('pointermove', { pointerId: 14, buttons: 1, clientX: 360, clientY: 40 });
    catEl.dispatch('pointerup', { pointerId: 14, buttons: 0, clientX: 360, clientY: 40 });
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount, pokeBefore + 1, 'Sync lostpointercapture inside releasePointerCapture must not fall through to poke after drag');
    assertNoWinLeak('after sync lostpointercapture re-entrancy');
    catEl._captures.syncLostOnRelease = false;

    // 4) visibilitychange(hidden) & peek mode both route through releaseAllDrags()
    clawdEl.dispatch('pointerdown', { pointerId: 15, buttons: 1, clientX: 520, clientY: 90 });
    clawdEl.dispatch('pointermove', { pointerId: 15, buttons: 1, clientX: 480, clientY: 35 });
    assert.equal(clawdEl.getAttribute('data-dragging'), '1');
    doc.hidden = true;
    doc.dispatchDoc('visibilitychange');
    assert.equal(clawdEl.getAttribute('data-dragging'), null, 'visibilitychange(hidden) must release active drag');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd').footY, 0);
    assertNoWinLeak('after visibilitychange(hidden)');
    doc.hidden = false;
    doc.dispatchDoc('visibilitychange');

    clawdEl.dispatch('pointerdown', { pointerId: 16, buttons: 1, clientX: 520, clientY: 90 });
    clawdEl.dispatch('pointermove', { pointerId: 16, buttons: 1, clientX: 470, clientY: 30 });
    assert.equal(clawdEl.getAttribute('data-dragging'), '1');
    stage.setState({ yieldMode: 'peek' });
    assert.equal(clawdEl.getAttribute('data-dragging'), null, 'peek mode must release active drag');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd').footY, 0);
    assertNoWinLeak('after peek release');
    stage.setState({ yieldMode: 'none' });

    // 5) Mini-crab drag lostpointercapture also unbinds window listeners and settles to ground
    miniEl.dispatch('pointerdown', { pointerId: 17, buttons: 1, clientX: 200, clientY: 90 });
    miniEl.dispatch('pointermove', { pointerId: 17, buttons: 1, clientX: 240, clientY: 45 });
    assert.equal(miniEl.getAttribute('data-dragging'), '1');
    miniEl.dispatch('lostpointercapture', { pointerId: 17 });
    assert.equal(miniEl.getAttribute('data-dragging'), null, 'Mini-crab lostpointercapture must clear data-dragging');
    assert.equal(stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy').y, 0);
    assertNoWinLeak('after mini lostpointercapture');
  } finally {
    stage.dispose();
  }
});

test('PR #250: pointermove with buttons=0 terminates orphan drag while synthetic events without pointerId/buttons stay functional', () => {
  const { mockWin, rootAttrs, stage, findActorEl } = createBoundaryDragHarness({ reducedMotion: true });
  try {
    const baseMove = mockWin.countListeners('pointermove', true);
    const baseUp = mockWin.countListeners('pointerup', true);
    const baseCancel = mockWin.countListeners('pointercancel', true);
    const catEl = findActorEl('cat');

    // 1) Active drag ignores mismatched pointerId and terminates cleanly on pointermove with buttons=0
    catEl.dispatch('pointerdown', { pointerId: 21, buttons: 1, clientX: 500, clientY: 90 });
    catEl.dispatch('pointermove', { pointerId: 21, buttons: 1, clientX: 430, clientY: 30 });
    assert.equal(catEl.getAttribute('data-dragging'), '1');

    // Mismatched pointerId with buttons=0 must be ignored
    mockWin.dispatch('pointermove', { pointerId: 99, buttons: 0, clientX: 420, clientY: 30 });
    assert.equal(catEl.getAttribute('data-dragging'), '1', 'Mismatched pointerId must not terminate active drag');

    // Matching pointerId with buttons=0 signals mouse button was already released outside window -> end orphan drag
    mockWin.dispatch('pointermove', { pointerId: 21, buttons: 0, clientX: 425, clientY: 30 });
    assert.equal(catEl.getAttribute('data-dragging'), null, 'pointermove with buttons=0 must terminate orphan drag');
    assert.equal(rootAttrs.get('data-ag-cs-mascot-drag') ?? null, null);
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0, 'Orphan drag termination must return mascot to ground');
    assert.equal(mockWin.countListeners('pointermove', true), baseMove);
    assert.equal(mockWin.countListeners('pointerup', true), baseUp);
    assert.equal(mockWin.countListeners('pointercancel', true), baseCancel);

    // 2) Synthetic events without pointerId (undefined) and without buttons (undefined) must not break click or drag
    const setCapBefore = catEl._captures.set.length;
    const pokeBefore = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount;
    catEl.dispatch('pointerdown', { clientX: 450, clientY: 90 });
    assert.equal(catEl._captures.set.length, setCapBefore, 'Synthetic pointerdown without pointerId should not call setPointerCapture(null)');
    catEl.dispatch('pointerup', { clientX: 450, clientY: 90 });
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount, pokeBefore + 1, 'Synthetic click without pointerId/buttons must still trigger poke');
    assert.equal(mockWin.countListeners('pointermove', true), baseMove);

    catEl.dispatch('pointerdown', { clientX: 450, clientY: 90 });
    const sharedMoveEvt = mockWin.dispatch('pointermove', { clientX: 390, clientY: 35 });
    // Dispatching the exact same event instance to element bubble listener is deduplicated via lastEv
    catEl.dispatch('pointermove', sharedMoveEvt);
    assert.equal(catEl.getAttribute('data-dragging'), '1', 'Synthetic pointermove without buttons must keep drag active');
    assert.ok(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').y < 0);
    catEl.dispatch('pointerup', { clientX: 390, clientY: 35 });
    assert.equal(catEl.getAttribute('data-dragging'), null);
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0);
    assert.equal(mockWin.countListeners('pointermove', true), baseMove);
    assert.equal(mockWin.countListeners('pointerup', true), baseUp);
    assert.equal(mockWin.countListeners('pointercancel', true), baseCancel);
  } finally {
    stage.dispose();
  }
});

test('PR #204: lazy mascot-bond binding, interaction event hooks, state/flush API, and dispose cleanup', async () => {
  // 0) Browser VM mode (no CommonJS require): degrades safely to null before __agPrismMascotBond loads, then binds lazily once loaded
  const rigPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dual-mascot-rig.js');
  const vmDoc = createRigMockDom(760);
  const vmSandbox = {
    window: vmDoc.doc.defaultView,
    document: vmDoc.doc,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Math,
    Number,
    Date,
    Object,
    Array,
    Set,
    Map,
    String,
    Boolean,
  };
  vmSandbox.globalThis = vmSandbox;
  vm.runInNewContext(fs.readFileSync(rigPath, 'utf8'), vmSandbox);
  const vmHost = vmDoc.doc.createElement('div');
  vmDoc.doc.body.appendChild(vmHost);
  const vmStage = vmSandbox.__agDualMascotRig.mountDualMascotStage(vmHost, { mascot: 'crab', reducedMotion: true });
  try {
    assert.equal(vmStage.getBondState(), null);
    assert.equal(vmStage.flushBond(), false);
    vmStage.poke('cat');
    let lateMounts = 0;
    vmSandbox.window.__agPrismMascotBond = {
      mountRigBond() {
        lateMounts += 1;
        return { rb() {}, ri() {}, state: () => ({ late: true }), flush: () => true, dispose() {} };
      },
    };
    assert.deepEqual(vmStage.getBondState(), { late: true });
    assert.equal(lateMounts, 1);
  } finally {
    vmStage.dispose();
  }

  // 1) Node / full-hook verification with explicit mockWin.__agPrismMascotBond
  const { mockWin, stage, findActorEl, findMiniEl } = createBoundaryDragHarness({ reducedMotion: false });
  const prevGlobalBond = globalThis.__agPrismMascotBond;
  delete globalThis.__agPrismMascotBond;
  try {
    const rbCalls = [];
    const riCalls = [];
    let mountCount = 0;
    let disposeCount = 0;
    let flushCount = 0;
    let capturedCtx = null;

    mockWin.__agPrismMascotBond = {
      mountRigBond(winArg, ctx) {
        mountCount += 1;
        capturedCtx = { winArg, ctx };
        return {
          rb(key, arg, now) { rbCalls.push({ key, arg, now }); },
          ri(type, pair, now) { riCalls.push({ type, pair, now }); },
          state() { return { mounted: true, rbCount: rbCalls.length, riCount: riCalls.length }; },
          flush() { flushCount += 1; return true; },
          dispose() { disposeCount += 1; },
        };
      },
    };

    // Exercise core interaction hooks + recordInteraction passthrough
    stage.poke('cat');
    assert.equal(mountCount, 1, 'Bond bridge must lazily mount exactly once when __agPrismMascotBond arrives');
    assert.equal(capturedCtx.winArg, mockWin);
    assert.equal(typeof capturedCtx.ctx.nowFn, 'function');
    assert.equal(typeof capturedCtx.ctx.mains, 'function');
    assert.equal(typeof capturedCtx.ctx.workers, 'function');
    assert.equal(typeof capturedCtx.ctx.tower, 'function');
    assert.equal(typeof capturedCtx.ctx.ent, 'function');
    assert.equal(typeof capturedCtx.ctx.isMini, 'function');
    assert.ok(rbCalls.some((c) => c.key === 'poke' && c.arg === 'cat'));

    stage.stackOnto('cat', 'clawd');
    assert.ok(rbCalls.some((c) => c.key === 'tower_stack' && c.arg === 't:clawd'));

    // Mini-crab click -> mini_crabs hook
    const miniEl = findMiniEl('cowboy');
    miniEl.dispatch('pointerdown', { pointerId: 31, buttons: 1, clientX: 60, clientY: 80 });
    miniEl.dispatch('pointerup', { pointerId: 31, buttons: 0, clientX: 60, clientY: 80 });
    assert.ok(rbCalls.some((c) => c.key === 'mini_crabs'));

    // Long-press pet (>360ms) -> pet hook
    const catEl = findActorEl('cat');
    catEl.dispatch('pointerdown', { pointerId: 32, buttons: 1, clientX: 480, clientY: 80 });
    await new Promise((r) => setTimeout(r, 410));
    catEl.dispatch('pointerup', { pointerId: 32, buttons: 0, clientX: 480, clientY: 80 });
    assert.ok(rbCalls.some((c) => c.key === 'pet' && c.arg === 'cat'));

    // NOTIFY hooks & onUserType punctuation
    stage.notify('model-shift');
    stage.notify('code-copied');
    stage.notify('files-changed');
    stage.notify('complete');
    stage.notify('orchestrator', { on: true });
    stage.notify('streamDone', { error: false });
    stage.notify('ripple', { x: 240 });
    stage.notify('send');
    stage.onUserType('hello!');
    stage.feed('cat', 'donut');

    const keys = new Set(rbCalls.map((c) => c.key));
    for (const expected of ['poke', 'pet', 'tower_stack', 'mini_crabs', 'camp_handoff', 'code_copied', 'files_changed', 'task_complete', 'ripple_gaze', 'send_salute', 'typing_punct']) {
      assert.ok(keys.has(expected), `Expected bond hook '${expected}' to be invoked`);
    }
    assert.ok(riCalls.some((c) => c.type === 'feedDonut' && c.pair === 'cat'), 'recordInteraction must forward to bnd.ri');

    assert.equal(stage.getBondState()?.mounted, true);
    assert.equal(stage.flushBond(), true);
    assert.equal(flushCount, 1);
    assert.equal(mountCount, 1, 'Subsequent calls must reuse cached bond instance');

    // 3) dispose() cleans up bond and prevents re-mounting afterwards
    stage.dispose();
    assert.equal(disposeCount, 1);
    assert.equal(stage.getBondState(), null);
    assert.equal(stage.flushBond(), false);
    assert.equal(mountCount, 1);
  } finally {
    stage.dispose();
    if (prevGlobalBond === undefined) delete globalThis.__agPrismMascotBond;
    else globalThis.__agPrismMascotBond = prevGlobalBond;
  }
});

test('Issue #132 regression: single-pet (r:c1) hover under subtle/performance/dozing keeps actor.x and translate3d unchanged without left jump', () => {
  const { doc, html } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);

  // Switch from full motion to subtle + performance mode while only single pet (r:c1) is active
  html.setAttribute('data-ag-cs-motion', 'standard');
  const stage = rig.mountDualMascotStage(hostEl, { mascot: 'r:c1', camp: 'claude', reducedMotion: false });
  try {
    html.setAttribute('data-ag-cs-motion', 'subtle');
    html.setAttribute('data-ag-cs-perf-mode', 'performance');

    const snap0 = stage.getLayoutSnapshot();
    assert.equal(snap0.actors.length, 1);
    const clawd0 = snap0.actors[0];
    assert.equal(clawd0.id, 'clawd');
    assert.ok(clawd0.x > 500, `Single pet resting x should remain on the right side (got ${clawd0.x})`);

    const actorEl = hostEl.querySelector('.ag-v2-mascot-actor');
    assert.ok(actorEl, 'Single pet actor element must exist');
    assert.equal(actorEl.getAttribute('data-no-press-spring'), '1', 'Actor must keep data-no-press-spring="1" exemption for subtle CSS');
    assert.equal(actorEl.getAttribute('role'), 'button');
    const initialTransform = actorEl.style.transform;
    assert.equal(initialTransform, `translate3d(${Math.round(clawd0.x)}px, 0px, 0)`);

    // Hover across stage and actor (pointerenter + pointermove without pointerdown)
    for (let i = 0; i < 4; i++) {
      hostEl.dispatchEvent({ type: 'pointerenter', clientX: clawd0.x + 48, clientY: 40 });
      hostEl.dispatchEvent({ type: 'pointermove', clientX: clawd0.x + 48 - i * 4, clientY: 40 });
      actorEl.dispatchEvent({ type: 'pointerenter', clientX: clawd0.x + 48, clientY: 40 });
      actorEl.dispatchEvent({ type: 'pointermove', clientX: clawd0.x + 48 - i * 4, clientY: 40 });
    }
    const snapAfterHover = stage.getLayoutSnapshot();
    assert.equal(snapAfterHover.actors[0].x, clawd0.x, 'Hovering single pet in subtle mode must never shift actor.x');
    assert.equal(actorEl.style.transform, initialTransform, 'Hovering single pet in subtle mode must preserve translate3d transform');

    // Also verify hover-wake from dozing state keeps actor.x and translate3d X pinned in place
    stage.triggerDemo('doze');
    assert.equal(stage.getLayoutSnapshot().dozing, true);
    hostEl.dispatchEvent({ type: 'pointerenter', clientX: clawd0.x + 48, clientY: 40 });
    hostEl.dispatchEvent({ type: 'pointermove', clientX: clawd0.x + 48, clientY: 40 });
    const snapAfterWake = stage.getLayoutSnapshot();
    assert.equal(snapAfterWake.dozing, false, 'Hovering should wake dozing single pet');
    assert.equal(snapAfterWake.actors[0].x, clawd0.x, 'Waking single pet on hover must keep actor.x unchanged');
    assert.equal(actorEl.style.transform, initialTransform, 'Waking single pet on hover must keep translate3d unchanged');
  } finally {
    stage.dispose();
  }
});
