/* PixelForge 特效工厂 —— 主控制器
 * 预览循环：普通预览对齐导出的 60 FPS 整数帧，攻击测试按连续时间叠加。
 * 打开即播：boot 完成后立即播放“魔法爆炸”完整四阶段效果。
 */
(function () {
  'use strict';
  const PF = globalThis.PF;
  const $ = id => document.getElementById(id);
  const PARSER = globalThis.PF_PARSER, STAGE = globalThis.PF_STAGE;
  const PROJECT = globalThis.PF_PROJECT;
  const I18N = globalThis.PF_I18N;
  const T = k => I18N.t(k);
  const fmt = (...a) => I18N.fmt.apply(I18N, a);

  /* ---------- 应用状态 ---------- */
  const S = {
    config: { template: 'magic_explosion', params: {}, seed: 42, loop: false, budget: 1000, canvasSize: 256 },
    eff: null,
    isCombo: false,
    playing: true,
    t: 0,
    speed: 1,
    locks: {},
    undo: [],
    favs: [],
    cat: 'all',
    stageOn: false,
    stageMode: 'single',
    stageT: -1,          // -1 = 未触发
    stageSfxMask: 0,     // 当前攻击测试已触发音效的击打位掩码
    backdrop: 'dark',    // dark | checker | light | grid
    sfxOn: false,        // 复古合成音效（默认静音）
    reduceFlash: false,
    shake: true,
    hudOn: false,
    // 测量
    fps: 0, msSim: 0, msDraw: 0, frames: 0, fpsT: 0,
    job: null,           // 导出任务 {id, worker|null, cancelFlag}
  };
  try { S.favs = JSON.parse(localStorage.getItem('pf.favs') || '[]'); } catch (e) { S.favs = []; }
  if (!Array.isArray(S.favs)) S.favs = [];
  S.favs = S.favs.filter(f => f && typeof f.label === 'string' && f.config && typeof f.config === 'object');
  let previewDirty = true;
  const eco = $('tgl-eco');
  try { eco.checked = localStorage.getItem('pf.eco') === '1'; } catch (e) { /* 仅本次生效 */ }
  let previewFPS = eco.checked ? 30 : PF.FPS;
  let exampleIdx = 0;
  let variantCompareItems = null;

  const R = new PF.CpuRaster(256);
  const previewFrames = new PF.PreviewFrames((navigator.deviceMemory <= 4 ? 8 : 36) * 1024 * 1024);
  const offCanvas = document.createElement('canvas');
  const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });
  const disp = $('preview');
  const dctx = disp.getContext('2d', { willReadFrequently: true });
  let compositeImage = offCtx.createImageData(R.size, R.size);
  const shakeOffset = [0, 0];
  const renderOptions = {};

  /* ---------- 4 模式预览背景缓存 ---------- */
  let checkerPattern = null;
  let gridPattern = null;
  function getBackdropPattern(kind) {
    if (kind === 'checker') {
      if (!checkerPattern) {
        const c = document.createElement('canvas');
        c.width = c.height = 24;
        const g = c.getContext('2d');
        g.fillStyle = '#6c727e';
        g.fillRect(0, 0, 24, 24);
        g.fillStyle = '#8d94a2';
        g.fillRect(0, 0, 12, 12);
        g.fillRect(12, 12, 12, 12);
        checkerPattern = dctx.createPattern(c, 'repeat');
      }
      return checkerPattern;
    }
    if (kind === 'grid') {
      if (!gridPattern) {
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const g = c.getContext('2d');
        g.fillStyle = '#1b221e';
        g.fillRect(0, 0, 32, 32);
        g.fillStyle = '#202924';
        g.fillRect(0, 0, 16, 16);
        g.fillRect(16, 16, 16, 16);
        g.strokeStyle = '#2e3b33';
        g.lineWidth = 1;
        g.strokeRect(0.5, 0.5, 31, 31);
        g.fillStyle = '#3d4f43';
        g.fillRect(0, 0, 2, 2);
        gridPattern = dctx.createPattern(c, 'repeat');
      }
      return gridPattern;
    }
    return null;
  }
  function drawBackdrop(ctx, w, h) {
    if (S.backdrop === 'checker') {
      ctx.fillStyle = getBackdropPattern('checker') || '#787e8a';
      ctx.fillRect(0, 0, w, h);
    } else if (S.backdrop === 'light') {
      ctx.fillStyle = '#e6eaf0';
      ctx.fillRect(0, 0, w, h);
    } else if (S.backdrop === 'grid') {
      ctx.fillStyle = getBackdropPattern('grid') || '#1b221e';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.strokeStyle = 'rgba(223,180,123,0.16)';
      ctx.lineWidth = 1;
      const cx = (w * 0.5) | 0;
      const cy = (h * 0.5) | 0;
      ctx.beginPath();
      ctx.moveTo(cx + 0.5, 0); ctx.lineTo(cx + 0.5, h);
      ctx.moveTo(0, cy + 0.5); ctx.lineTo(w, cy + 0.5);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = '#0a0c10';
      ctx.fillRect(0, 0, w, h);
    }
  }

  /* ---------- 纯 Web Audio 复古程序化音效（零外部音频，默认静音） ---------- */
  let audioCtx = null;
  let noiseBuf = null;
  let lastSfxMs = 0;
  function ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    if (!noiseBuf) {
      const len = audioCtx.sampleRate;
      noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return audioCtx;
  }
  function currentSfxCategory() {
    if (S.isCombo && S.config.items && S.config.items.length) {
      const first = PF.TEMPLATES[S.config.items[0].config.template];
      return first ? first.category : 'explosion';
    }
    const def = PF.TEMPLATES[S.config.template];
    return def ? def.category : 'explosion';
  }
  function playSfx(category) {
    if (!S.sfxOn) return;
    const nowMs = performance.now();
    if (nowMs - lastSfxMs < 110) return;
    lastSfxMs = nowMs;
    try {
      const ctx = ensureAudio();
      if (!ctx) return;
      const cat = category || currentSfxCategory();
      const t = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.2, t);
      master.connect(ctx.destination);

      const addNoise = (dur, filterType, fStart, fEnd, vol) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = filterType;
        flt.frequency.setValueAtTime(fStart, t);
        if (fEnd && fEnd !== fStart) flt.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(flt); flt.connect(g); g.connect(master);
        src.start(t); src.stop(t + dur + 0.02);
      };
      const addTone = (type, fStart, fEnd, dur, vol, delay) => {
        const st = t + (delay || 0);
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(fStart, st);
        if (fEnd && fEnd !== fStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), st + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(vol, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + dur);
        osc.connect(g); g.connect(master);
        osc.start(st); osc.stop(st + dur + 0.02);
      };

      if (cat === 'explosion') {
        addTone('triangle', 135, 30, 0.36, 0.9);
        addNoise(0.44, 'lowpass', 1500, 160, 0.8);
      } else if (cat === 'fire') {
        addNoise(0.36, 'bandpass', 420, 1150, 0.65);
        addTone('triangle', 105, 52, 0.28, 0.45);
      } else if (cat === 'lightning') {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        const steps = [1380, 560, 1180, 320, 740, 190];
        steps.forEach((f, i) => osc.frequency.setValueAtTime(f, t + i * 0.032));
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.42, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(g); g.connect(master);
        osc.start(t); osc.stop(t + 0.26);
        addNoise(0.22, 'highpass', 2200, 900, 0.55);
      } else if (cat === 'magic') {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          addTone('triangle', f, f * 1.015, 0.22, 0.35, i * 0.045);
        });
      } else if (cat === 'smoke') {
        addNoise(0.36, 'lowpass', 620, 160, 0.45);
      } else if (cat === 'water') {
        addTone('sine', 280, 860, 0.16, 0.55);
        addNoise(0.22, 'bandpass', 1900, 900, 0.45);
      } else if (cat === 'hit') {
        addTone('sawtooth', 580, 82, 0.12, 0.65);
        addNoise(0.11, 'bandpass', 1800, 420, 0.65);
      } else {
        addTone('square', 784, 784, 0.09, 0.28, 0);
        addTone('triangle', 1175, 1175, 0.16, 0.42, 0.065);
      }
    } catch (e) { /* 浏览器禁止或无 AudioContext 时静默忽略 */ }
  }
  function updateSfxButton() {
    const btn = $('btn-sfx');
    if (!btn) return;
    btn.textContent = S.sfxOn ? T('sfx.on') : T('sfx.off');
    btn.classList.toggle('on', S.sfxOn);
    btn.setAttribute('aria-pressed', String(S.sfxOn));
  }

  function toast(msg, err) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.toggle('err', !!err);
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  /* ---------- 效果构建 ---------- */
  function buildEffect(effect = null, frame = 0) {
    try {
      S.eff = effect || (S.config.items ? PF.makeCombo(S.config) : PF.makeEffect(S.config));
      S.isCombo = S.eff.kind === 'combo';
    } catch (e) {
      toast(T('toast.buildFail') + e.message, true);
      return false;
    }
    R.resize(S.eff.canvasSize);
    syncConfigControls();
    if (offCanvas.width !== R.size || offCanvas.height !== R.size) offCanvas.width = offCanvas.height = R.size;
    S.t = frame / PF.FPS;
    S.stageT = -1;
    S.stageSfxMask = 0;
    fitDisplay();
    renderNow();   // 立即出画面（后台节流下 rAF 可能延迟）
    return true;
  }

  function syncConfigControls() {
    $('seed').value = S.eff.seed === undefined ? (S.config.seed || 1) : S.eff.seed;
    $('loop-tgl').checked = !!S.config.loop;
    $('canvas-size').value = S.eff.canvasSize;
    $('budget').value = S.eff.budget || S.config.budget || 1000;
  }

  function currentDuration() { return S.eff ? S.eff.durationSec : 2; }
  function frameCount() { return S.eff ? S.eff.frameCount() : 132; }
  function currentFrame() { return Math.min(frameCount() - 1, Math.round(S.t * PF.FPS)); }

  /* ---------- 显示尺寸自适应 ---------- */
  function fitDisplay() {
    const wrap = $('preview-wrap');
    const pad = 24;
    const w = wrap.clientWidth - pad, h = wrap.clientHeight - pad;
    const size = Math.max(1, Math.min(w, h, 720));
    const q = Math.max(1, Math.floor(size / S.eff.canvasSize));
    const pixels = q * S.eff.canvasSize;
    if (disp.width !== pixels || disp.height !== pixels) disp.width = disp.height = pixels;
    disp.style.width = disp.style.height = Math.min(size, disp.width) + 'px';
    dctx.imageSmoothingEnabled = false;
  }
  const resizePreview = () => { if (S.eff) { fitDisplay(); previewDirty = true; } };
  window.addEventListener('resize', resizePreview);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resizePreview).observe($('preview-wrap'));

  /* ---------- 模板网格 ---------- */
  const thumbCache = {};
  function makeThumb(id) {
    if (thumbCache[id]) return thumbCache[id];
    const c = document.createElement('canvas');
    c.width = c.height = 72;
    const ctx = c.getContext('2d');
    const r2 = new PF.CpuRaster(72);
    try {
      const eff = PF.makeEffect({ template: id, seed: 7, canvasSize: 72 });
      eff.renderFrame(Math.min(eff.frameCount() - 1, Math.round(eff.thumbTime() * 60)), r2);
      const out = r2.composite(null, true);
      const img = new ImageData(new Uint8ClampedArray(out), 72, 72);
      ctx.putImageData(img, 0, 0);
    } catch (e) { /* 缩略图失败不阻断 */ }
    thumbCache[id] = c.toDataURL();
    return thumbCache[id];
  }
  function buildGrid() {
    const grid = $('grid');
    grid.innerHTML = '';
    let n = 0;
    for (const id of Object.keys(PF.TEMPLATES)) {
      const def = PF.TEMPLATES[id];
      if (S.cat !== 'all' && def.category !== S.cat) continue;
      n++;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell' + (S.config.template === id && !S.isCombo ? ' on' : '');
      cell.setAttribute('aria-pressed', String(S.config.template === id && !S.isCombo));
      cell.innerHTML = '<img loading="lazy" alt="" width="72" height="72" src="' + makeThumb(id) + '"><div class="nm">' + esc(I18N.tplName(def)) + (def.loop ? ' ⟳' : '') + '</div>';
      cell.title = I18N.tplDesc(def) || I18N.tplName(def);
      cell.onclick = () => {
        pushUndo();
        hideVariantCompare();
        S.config = { template: id, params: {}, seed: PF.rng.randomSeed(), loop: def.loop, budget: +$('budget').value || 1000, canvasSize: +$('canvas-size').value };
        S.locks = {};
        if (buildEffect()) { buildParams(); buildGrid(); updateNameplate(); playSfx(); }
      };
      grid.appendChild(cell);
    }
    $('tpl-count').textContent = '(' + Object.keys(PF.TEMPLATES).length + ')';
  }
  function buildCats() {
    const cats = $('cats');
    cats.innerHTML = '';
    const mk = (id, name) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'cat' + (S.cat === id ? ' on' : '');
      el.setAttribute('aria-pressed', String(S.cat === id));
      el.textContent = name;
      el.onclick = () => { S.cat = id; buildCats(); buildGrid(); };
      cats.appendChild(el);
    };
    mk('all', T('cat.all'));
    for (const c of PF.CATEGORIES) mk(c.id, I18N.catName(c));
  }
  function updateNameplate() {
    if (S.isCombo) { $('np-name').textContent = T('combo.effect'); $('np-desc').textContent = fmt('combo.layers', S.eff.subs.length); return; }
    const def = PF.TEMPLATES[S.config.template];
    $('np-name').textContent = I18N.tplName(def) + (def.loop ? ' ⟳' : '');
    $('np-desc').textContent = I18N.tplDesc(def);
  }

  /* ---------- 参数面板 ---------- */
  function rampSwatch(rampName) {
    const ramp = PF.palette.resolveRamp(rampName);
    let css = 'linear-gradient(90deg';
    for (let i = 0; i <= 4; i++) css += ',' + PF.intToCss(ramp.sample(i / 4));
    return css + ')';
  }
  function buildParams() {
    if (S.isCombo) { $('params').innerHTML = '<div class="dim small">' + esc(T('params.comboHint')) + '</div>'; return; }
    const def = PF.TEMPLATES[S.config.template];
    const box = $('params');
    box.innerHTML = '';
    for (const s of def.params) {
      const row = document.createElement('div');
      row.className = 'p-row';
      const cur = S.config.params[s.key] !== undefined ? S.config.params[s.key] : s.default;
      const lock = document.createElement('button');
      lock.type = 'button';
      lock.className = 'lock' + (S.locks[s.key] ? ' on' : '');
      lock.innerHTML = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="9" width="12" height="8" rx="2"/><path d="' + (S.locks[s.key] ? 'M6 9V6a4 4 0 0 1 8 0v3' : 'M6 9V6a4 4 0 0 1 7-2.6') + '"/></svg>';
      lock.title = T('param.lockTip');
      lock.setAttribute('aria-label', T('param.lockTip') + ': ' + I18N.paramLabel(s.label));
      lock.setAttribute('aria-pressed', String(!!S.locks[s.key]));
      lock.onclick = () => { S.locks[s.key] = !S.locks[s.key]; buildParams(); };
      const name = document.createElement('span');
      name.className = 'p-name';
      name.textContent = I18N.paramLabel(s.label);
      name.title = I18N.paramLabel(s.label);
      if (s.type === 'range' || s.type === 'angle') {
        const isAngle = s.type === 'angle';
        const min = isAngle ? 0 : s.min, max = isAngle ? 359 : s.max;
        const sl = document.createElement('input');
        sl.type = 'range'; sl.min = min; sl.max = max; sl.step = isAngle ? 1 : (s.step || 0.01); sl.value = cur;
        sl.setAttribute('aria-label', I18N.paramLabel(s.label));
        const val = document.createElement('span');
        val.className = 'p-val';
        val.textContent = isAngle ? (cur + '°') : (+cur).toFixed(2);
        sl.oninput = () => {
          const v = +sl.value;
          S.config.params[s.key] = v;
          val.textContent = isAngle ? (v + '°') : v.toFixed(2);
          applyParamLive();
        };
        row.append(lock, name, sl, val);
      } else if (s.type === 'ramp') {
        const sw = document.createElement('div');
        sw.className = 'ramp-swatches';
        const opts = s.options || Object.keys(PF.palette.R);
        for (const o of opts) {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'swatch' + (o === cur ? ' on' : '');
          el.style.background = rampSwatch(o);
          el.title = o;
          el.setAttribute('aria-label', I18N.paramLabel(s.label) + ': ' + o);
          el.setAttribute('aria-pressed', String(o === cur));
          el.onclick = () => { pushUndo(); S.config.params[s.key] = o; applyParamLive(); buildParams(); };
          sw.appendChild(el);
        }
        /* 自定义 Hex 拾色器：直连 PF.palette.resolveRamp(hex) 一键染色 */
        const isHex = typeof cur === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(cur);
        const expandHex = h => h.length === 4 ? ('#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]) : h;
        const initHex = isHex ? expandHex(cur) : PF.intToHex(PF.palette.resolveRamp(cur).sample(0.55));
        const customWrap = document.createElement('label');
        customWrap.className = 'swatch custom-color' + (isHex ? ' on' : '');
        customWrap.style.background = isHex ? rampSwatch(initHex) : 'conic-gradient(#ff4d4d,#ffc83e,#4ade80,#38bdf8,#a855f7,#ff4d4d)';
        customWrap.title = T('param.customColorTip') + (isHex ? ' (' + initHex + ')' : '');
        const customIcon = document.createElement('span');
        customIcon.setAttribute('aria-hidden', 'true');
        customIcon.textContent = isHex ? '●' : '+';
        const picker = document.createElement('input');
        picker.type = 'color';
        picker.value = initHex;
        picker.setAttribute('aria-label', T('param.customColorTip'));
        let customUndoPushed = false;
        picker.oninput = () => {
          if (!customUndoPushed) { pushUndo(); customUndoPushed = true; }
          const hex = picker.value;
          S.config.params[s.key] = hex;
          customWrap.style.background = rampSwatch(hex);
          customWrap.title = T('param.customColorTip') + ' (' + hex + ')';
          customIcon.textContent = '●';
          sw.querySelectorAll('.swatch').forEach(b => {
            const active = b === customWrap;
            b.classList.toggle('on', active);
            if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(active));
          });
          applyParamLive();
        };
        picker.onchange = () => { customUndoPushed = false; };
        customWrap.append(customIcon, picker);
        sw.appendChild(customWrap);
        row.append(lock, name, sw);
      } else if (s.type === 'bool') {
        const cb = document.createElement('input');
        cb.type = 'checkbox'; cb.checked = !!cur;
        cb.setAttribute('aria-label', I18N.paramLabel(s.label));
        cb.onchange = () => { S.config.params[s.key] = cb.checked; applyParamLive(); };
        row.append(lock, name, cb);
      }
      box.appendChild(row);
    }
  }
  /* 参数热更新：同模板直接重建（纯函数构建，代价 ~1ms） */
  function applyParamLive() {
    if (S.isCombo) return;
    const eff = PF.makeEffect(S.config);
    S.eff = eff;
    S.t = Math.min(S.t, Math.max(0, eff.durationSec - PF.DT));
    previewDirty = true;
    if (eff.canvasSize !== R.size) { R.resize(eff.canvasSize); offCanvas.width = offCanvas.height = eff.canvasSize; fitDisplay(); }
  }

  /* ---------- 时间轴 ---------- */
  // 省电预览会跳过部分绘制。操作以屏幕所示帧为准，不能读取已提前推进的时钟。
  function displayedFrame() {
    return Math.min(frameCount() - 1, +$('scrub').value);
  }
  function setScrub() {
    const n = frameCount();
    const sc = $('scrub');
    if (+sc.max !== n - 1) sc.max = n - 1;
    const f = currentFrame();
    if (+sc.value !== f) sc.value = f;
    const label = f + ' / ' + n;
    if ($('frame-label').textContent !== label) $('frame-label').textContent = label;
  }
  $('btn-play').onclick = () => {
    S.playing = !S.playing;
    if (!S.playing) S.t = displayedFrame() / PF.FPS;
    $('btn-play').textContent = S.playing ? '⏸' : '▶';
  };
  function seekFrame(frame) {
    S.playing = false;
    S.stageT = -1;
    S.stageSfxMask = 0;
    $('btn-play').textContent = '▶';
    S.t = frame / PF.FPS;
    renderNow();
  }
  function stepFrame(d) {
    const n = frameCount();
    seekFrame((displayedFrame() + n + d) % n);
  }
  function restartPreview(withSfx) {
    S.t = 0;
    S.stageT = -1;
    S.stageSfxMask = 0;
    S.playing = true;
    $('btn-play').textContent = '⏸';
    renderNow();
    if (withSfx) playSfx();
  }
  function triggerAttackTest() {
    S.stageOn = true;
    $('tgl-stage').checked = true;
    S.stageT = 0;
    S.stageSfxMask = 0;
    S.t = 0;
    renderNow();
  }
  $('btn-prev').onclick = () => stepFrame(-1);
  $('btn-next').onclick = () => stepFrame(1);
  $('btn-restart').onclick = () => restartPreview(true);
  $('btn-poster').onclick = () => {
    if (S.eff) seekFrame(Math.min(frameCount() - 1, Math.round(S.eff.thumbTime() * PF.FPS)));
  };
  $('speed').onchange = e => { S.speed = +e.target.value; };
  $('scrub').oninput = e => seekFrame(+e.target.value);
  /* 点击预览画布：立即施放 / 重播（测试场模式下触发攻击测试） */
  disp.onclick = () => {
    if (S.stageOn) triggerAttackTest();
    else restartPreview(true);
  };

  /* ---------- 预览栏与顶栏开关 ---------- */
  $('bg-switch').onclick = e => {
    const btn = e.target.closest('.bg-btn');
    if (!btn) return;
    const mode = btn.dataset.bg;
    if (!mode || S.backdrop === mode) return;
    S.backdrop = mode;
    $('bg-switch').querySelectorAll('.bg-btn').forEach(b => {
      const on = b.dataset.bg === mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    previewDirty = true;
    renderNow();
  };
  $('btn-sfx').onclick = () => {
    S.sfxOn = !S.sfxOn;
    updateSfxButton();
    if (S.sfxOn) playSfx();
  };
  $('tgl-shake').onchange = e => { S.shake = e.target.checked; previewDirty = true; };
  $('tgl-flash').onchange = e => { S.reduceFlash = e.target.checked; previewDirty = true; };
  eco.onchange = () => {
    previewFPS = eco.checked ? 30 : PF.FPS;
    try { localStorage.setItem('pf.eco', eco.checked ? '1' : '0'); } catch (e) { /* 仅本次生效 */ }
    previewDirty = true;
  };
  $('tgl-stage').onchange = e => { S.stageOn = e.target.checked; if (S.stageOn) { S.stageT = -1; S.stageSfxMask = 0; } previewDirty = true; };
  $('stage-mode').onchange = e => { S.stageMode = e.target.value; S.stageT = -1; S.stageSfxMask = 0; previewDirty = true; };
  $('btn-stage-play').onclick = () => triggerAttackTest();
  $('btn-hud').onclick = () => { S.hudOn = !S.hudOn; $('hud').classList.toggle('hidden', !S.hudOn); previewDirty = true; };

  /* ---------- 文字配方 ---------- */
  /* 匹配项含义本地化：parser 输出结构化 {k, v}，由 UI 决定文案 */
  function chipMeaning(m) {
    if (typeof m.meaning === 'string') return m.meaning;   // 兼容旧结构
    const v = m.meaning.v;
    switch (m.meaning.k) {
      case 'tpl': return T('chip.tpl') + (PF.TEMPLATES[v] ? I18N.tplName(PF.TEMPLATES[v]) : v);
      case 'color': return T('chip.color') + v;
      case 'mod': return T('chip.mod') + v;
      case 'dur': return fmt('chip.dur', v);
      case 'rel': return T('chip.rel') + v;
      default: return String(v);
    }
  }
  $('btn-parse').onclick = () => {
    const text = $('recipe-input').value;
    const r = PARSER.parse(text);
    const box = $('parse-result');
    box.innerHTML = '';
    const chips = document.createElement('div');
    chips.className = 'parse-chips';
    const sep = T('list.separator');
    if (!r.ok) {
      chips.innerHTML = '<span class="chip warn">' + esc(T('parse.noTemplate')) + '</span>';
      box.appendChild(chips);
      box.innerHTML += '<div class="parse-unknown">' + esc(fmt('parse.cannot', r.unknown.join(sep) || text)) +
        '<br>' + esc(T('parse.tryWords')) + '</div>';
      return;
    }
    chips.innerHTML = '<span class="chip tpl">' + esc(I18N.tplName(PF.TEMPLATES[r.template])) + '</span>' +
      r.matched.map(m => '<span class="chip">' + esc(m.token) + '→' + esc(chipMeaning(m)) + '</span>').join('');
    box.appendChild(chips);
    if (r.unknown.length) {
      const u = document.createElement('div');
      u.className = 'parse-unknown';
      u.textContent = fmt('parse.ignored', r.unknown.join(sep));
      box.appendChild(u);
    } else {
      const ok = document.createElement('div');
      ok.className = 'parse-ok';
      ok.textContent = T('parse.allGood');
      box.appendChild(ok);
    }
    pushUndo();
    const def = PF.TEMPLATES[r.template];
    S.config = {
      template: r.template,
      params: r.params,
      seed: PF.rng.randomSeed(),
      loop: r.loop !== undefined ? r.loop : def.loop,
      budget: +$('budget').value || 1000,
      canvasSize: +$('canvas-size').value,
    };
    S.locks = {};
    hideVariantCompare();
    $('loop-tgl').checked = S.config.loop;
    if (buildEffect()) { buildParams(); buildGrid(); updateNameplate(); playSfx(); }
  };
  $('btn-examples').onclick = () => {
    const ex = I18N.examples();
    if (!ex.length) return;
    $('recipe-input').value = ex[exampleIdx % ex.length];
    exampleIdx = (exampleIdx + 1) % ex.length;
    $('btn-parse').click();
  };
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  /* ---------- 种子/循环/画布/预算 ---------- */
  $('seed').onchange = e => { pushUndo(); S.config.seed = +e.target.value | 0; if (buildEffect()) { updateNameplate(); playSfx(); } };
  $('btn-dice').onclick = () => { pushUndo(); S.config.seed = PF.rng.randomSeed(); $('seed').value = S.config.seed; if (buildEffect()) { updateNameplate(); playSfx(); } };
  $('loop-tgl').onchange = e => {
    pushUndo();
    S.config.loop = e.target.checked;
    if (!S.isCombo) S.config.template && (S.config.params.durationSec = S.config.params.durationSec);
    if (buildEffect()) updateNameplate();
  };
  $('canvas-size').onchange = e => { pushUndo(); S.config.canvasSize = +e.target.value; if (buildEffect()) { buildParams(); updateNameplate(); } };
  $('budget').onchange = e => { pushUndo(); S.config.budget = +e.target.value | 0; if (buildEffect()) updateNameplate(); };

  /* ---------- 变体 / 4-Up 对比 / 撤销 / 收藏 ---------- */
  function renderConfigThumb(cfg) {
    const c = document.createElement('canvas');
    c.width = c.height = 72;
    const ctx = c.getContext('2d');
    const r2 = new PF.CpuRaster(72);
    try {
      const copy = Object.assign({}, cfg, { canvasSize: 72 });
      const eff = PF.makeEffect(copy);
      eff.renderFrame(Math.min(eff.frameCount() - 1, Math.round(eff.thumbTime() * 60)), r2);
      const out = r2.composite(null, true);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(out), 72, 72), 0, 0);
    } catch (e) { /* 缩略图失败不阻断 */ }
    return c.toDataURL();
  }
  function hideVariantCompare() {
    variantCompareItems = null;
    const box = $('variant-compare');
    if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
  }
  function renderVariantCompare(keepItems) {
    if (S.isCombo) { toast(T('toast.comboNoVariant'), true); hideVariantCompare(); return; }
    const box = $('variant-compare');
    const style = $('variant-style').value;
    if (!keepItems || !variantCompareItems) {
      variantCompareItems = [];
      for (let i = 0; i < 4; i++) {
        const cfg = PF.variant.mutateStyled(S.config, S.locks, style);
        variantCompareItems.push({ cfg, thumb: renderConfigThumb(cfg) });
      }
    }
    box.classList.remove('hidden');
    box.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'vc-head';
    head.innerHTML = '<span class="dim small">' + esc(T('param.variantCompareTitle')) + '</span><div class="vc-actions">' +
      '<button type="button" class="mini vc-reroll" title="' + esc(T('param.variantRefreshTip')) + '">↻</button>' +
      '<button type="button" class="mini vc-close" title="' + esc(T('param.variantCloseTip')) + '">✕</button></div>';
    head.querySelector('.vc-reroll').onclick = () => renderVariantCompare(false);
    head.querySelector('.vc-close').onclick = () => hideVariantCompare();
    box.appendChild(head);
    const grid = document.createElement('div');
    grid.className = 'vc-grid';
    variantCompareItems.forEach((item, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'vc-card' + (S.config.seed === item.cfg.seed && S.config.template === item.cfg.template ? ' on' : '');
      const colorTag = item.cfg.params && item.cfg.params.color ? String(item.cfg.params.color) : ('#' + (idx + 1));
      card.innerHTML = '<img alt="" width="72" height="72" src="' + item.thumb + '"><span class="vc-meta">' + esc(colorTag) + '</span>';
      card.title = '#' + (idx + 1) + ' · seed ' + item.cfg.seed;
      card.onclick = () => {
        pushUndo();
        S.config = JSON.parse(JSON.stringify(item.cfg));
        S.config.canvasSize = +$('canvas-size').value;
        S.config.budget = +$('budget').value || 1000;
        if (buildEffect()) {
          buildParams();
          updateNameplate();
          playSfx();
          grid.querySelectorAll('.vc-card').forEach((el, j) => el.classList.toggle('on', j === idx));
        }
      };
      grid.appendChild(card);
    });
    box.appendChild(grid);
  }
  $('btn-variant').onclick = () => {
    if (S.isCombo) { toast(T('toast.comboNoVariant'), true); return; }
    pushUndo();
    const style = $('variant-style').value;
    S.config = PF.variant.mutateStyled(S.config, S.locks, style);
    $('seed').value = S.config.seed;
    $('loop-tgl').checked = !!S.config.loop;
    if (buildEffect()) { buildParams(); updateNameplate(); playSfx(); }
  };
  $('btn-variant-grid').onclick = () => renderVariantCompare(false);
  function pushUndo() {
    S.undo.push(JSON.stringify(S.config));
    if (S.undo.length > 60) S.undo.shift();
  }
  $('btn-undo').onclick = () => {
    const j = S.undo.pop();
    if (!j) { toast(T('toast.nothingToUndo')); return; }
    const prevTpl = S.config.template;
    S.config = JSON.parse(j);
    if (S.config.items || S.config.template !== prevTpl) hideVariantCompare();
    $('seed').value = S.config.seed || 1;
    $('loop-tgl').checked = !!S.config.loop;
    if (buildEffect()) { buildParams(); buildGrid(); updateNameplate(); }
  };
  $('btn-fav').onclick = () => {
    const name = S.isCombo ? fmt('fav.comboPrefix', S.config.items.length) : I18N.tplName(PF.TEMPLATES[S.config.template]);
    const label = prompt(T('fav.promptName'), name + ' #' + (S.favs.length + 1));
    if (label === null) return;
    S.favs.push({ label: label || name, config: JSON.parse(JSON.stringify(S.config)) });
    saveFavs(); renderFavs();
    toast(T('toast.faved'));
  };
  function saveFavs() { try { localStorage.setItem('pf.favs', JSON.stringify(S.favs)); } catch (e) { } }
  function renderFavs() {
    const box = $('favs');
    box.innerHTML = S.favs.length ? '' : '<div class="dim small">' + esc(T('favs.hint')) + '</div>';
    S.favs.forEach((f, i) => {
      const el = document.createElement('div');
      el.className = 'fav-item';
      el.innerHTML = '<button class="fav-load">' + esc(f.label) + '</button><button class="del" aria-label="' + esc(T('fav.delTip') + ': ' + f.label) + '" title="' + esc(T('fav.delTip')) + '">✕</button>';
      el.onclick = ev => {
        if (ev.target.classList.contains('del')) { S.favs.splice(i, 1); saveFavs(); renderFavs(); return; }
        pushUndo();
        hideVariantCompare();
        S.config = JSON.parse(JSON.stringify(f.config));
        if (S.config.items) syncComboSlotsFromConfig(S.config);
        if (buildEffect()) { buildParams(); buildGrid(); buildComboUI(); updateNameplate(); playSfx(); }
      };
      box.appendChild(el);
    });
  }

  /* ---------- 组合器 ---------- */
  const COMBO_PRESETS = [
    {
      id: 'boss_ultimate',
      layers: [
        { tpl: 'teleport_warp', start: 0, dur: 1.1, x: 0, y: 0, scale: 1.15 },
        { tpl: 'lightning_strike', start: 0.45, dur: 1.3, x: 0, y: -0.05, scale: 1.05 },
        { tpl: 'magic_explosion', start: 0.65, dur: 2.0, x: 0, y: 0, scale: 1.15 },
        { tpl: 'crit_hit', start: 0.7, dur: 1.0, x: 0, y: 0, scale: 1.1 },
      ],
    },
    {
      id: 'flame_slash',
      layers: [
        { tpl: 'dash_trail', start: 0, dur: 0.75, x: -0.12, y: 0.05, scale: 1.0 },
        { tpl: 'slash_arc', start: 0.15, dur: 0.9, x: 0, y: 0, scale: 1.1 },
        { tpl: 'fire_burst', start: 0.35, dur: 1.5, x: 0.1, y: -0.05, scale: 0.95 },
        { tpl: 'fire_whirl', start: 0.65, dur: 1.6, x: 0.12, y: 0.1, scale: 0.85 },
      ],
    },
    {
      id: 'holy_awakening',
      layers: [
        { tpl: 'heal_glow', start: 0, dur: 2.0, x: 0, y: 0.05, scale: 1.0 },
        { tpl: 'holy_smite', start: 0.35, dur: 1.9, x: 0, y: 0, scale: 1.0 },
        { tpl: 'levelup_pillar', start: 0.55, dur: 1.8, x: 0, y: 0, scale: 1.05 },
        { tpl: 'pickup_sparkle', start: 1.1, dur: 0.9, x: 0, y: -0.15, scale: 1.1 },
      ],
    },
    {
      id: 'storm_strike',
      layers: [
        { tpl: 'frost_nova', start: 0, dur: 1.2, x: 0, y: 0.05, scale: 1.0 },
        { tpl: 'chain_lightning', start: 0.25, dur: 1.5, x: 0, y: -0.05, scale: 1.0 },
        { tpl: 'ice_shatter', start: 0.55, dur: 1.4, x: 0.05, y: 0, scale: 1.05 },
        { tpl: 'hit_impact', start: 0.55, dur: 0.7, x: 0.05, y: 0, scale: 1.0 },
      ],
    },
  ];
  const comboState = { items: [null, null, null, null] };
  function syncComboSlotsFromConfig(cfg) {
    const ids = Object.keys(PF.TEMPLATES);
    for (let i = 0; i < 4; i++) {
      const layer = cfg && cfg.items && cfg.items[i];
      if (layer && layer.config && PF.TEMPLATES[layer.config.template]) {
        comboState.items[i] = {
          tpl: layer.config.template,
          start: Number.isFinite(layer.start) ? layer.start : 0,
          dur: Number.isFinite(layer.dur) ? layer.dur : PF.TEMPLATES[layer.config.template].duration,
          x: Array.isArray(layer.off) && Number.isFinite(layer.off[0]) ? layer.off[0] : 0,
          y: Array.isArray(layer.off) && Number.isFinite(layer.off[1]) ? layer.off[1] : 0,
          scale: Number.isFinite(layer.scale) ? layer.scale : 1,
          on: true,
        };
      } else {
        comboState.items[i] = { tpl: ids[0], start: 0, dur: 2, x: 0, y: 0, scale: 1, on: false };
      }
    }
  }
  function buildComboPresets() {
    const box = $('combo-presets');
    if (!box) return;
    box.innerHTML = '<div class="lbl">' + esc(T('combo.presets')) + '</div>';
    const grid = document.createElement('div');
    grid.className = 'combo-preset-grid';
    for (const p of COMBO_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'combo-preset';
      const label = T('combo.preset.' + p.id);
      btn.textContent = label;
      btn.title = p.layers.map(l => I18N.tplName(PF.TEMPLATES[l.tpl])).join(' + ');
      btn.onclick = () => {
        const ids = Object.keys(PF.TEMPLATES);
        const items = [];
        for (let i = 0; i < 4; i++) {
          const l = p.layers[i];
          if (l && PF.TEMPLATES[l.tpl]) {
            comboState.items[i] = { tpl: l.tpl, start: l.start, dur: l.dur, x: l.x, y: l.y, scale: l.scale, on: true };
            items.push({
              config: { template: l.tpl, params: {}, seed: PF.rng.randomSeed(), loop: PF.TEMPLATES[l.tpl].loop },
              start: l.start, dur: l.dur, off: [l.x, l.y], scale: l.scale,
            });
          } else {
            comboState.items[i] = { tpl: ids[0], start: 0, dur: 2, x: 0, y: 0, scale: 1, on: false };
          }
        }
        buildComboUI();
        pushUndo();
        hideVariantCompare();
        S.config = { items, budget: +$('budget').value || 1000, canvasSize: +$('canvas-size').value };
        if (buildEffect()) {
          buildParams(); buildGrid(); updateNameplate(); playSfx();
          toast(fmt('toast.presetApplied', label));
        }
      };
      grid.appendChild(btn);
    }
    box.appendChild(grid);
  }
  function buildComboUI() {
    buildComboPresets();
    const box = $('combo-slots');
    box.innerHTML = '';
    const ids = Object.keys(PF.TEMPLATES);
    for (let i = 0; i < 4; i++) {
      const it = comboState.items[i] || (comboState.items[i] = { tpl: ids[0], start: 0, dur: 2, x: 0, y: 0, scale: 1, on: false });
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML =
        '<div class="row"><label class="tgl"><input type="checkbox" class="c-on" ' + (it.on ? 'checked' : '') + '> ' + esc(fmt('combo.layer', i + 1)) + '</label>' +
        '<select class="c-tpl">' + ids.map(id => '<option value="' + id + '"' + (id === it.tpl ? ' selected' : '') + '>' + esc(I18N.tplName(PF.TEMPLATES[id])) + '</option>').join('') + '</select></div>' +
        '<div class="row"><span class="lbl">' + esc(T('combo.start')) + '</span><input type="number" class="c-start" step="0.1" value="' + it.start + '">' +
        '<span class="lbl">' + esc(T('combo.dur')) + '</span><input type="number" class="c-dur" step="0.1" value="' + it.dur + '"></div>' +
        '<div class="row"><span class="lbl">' + esc(T('combo.offset')) + '</span><input type="number" class="c-x" step="0.05" value="' + it.x + '">' +
        '<input type="number" class="c-y" step="0.05" value="' + it.y + '">' +
        '<span class="lbl">' + esc(T('combo.scale')) + '</span><input type="number" class="c-scale" step="0.1" value="' + it.scale + '"></div>';
      slot.querySelector('.c-on').onchange = e => { it.on = e.target.checked; };
      slot.querySelector('.c-tpl').onchange = e => { it.tpl = e.target.value; };
      slot.querySelector('.c-start').onchange = e => { it.start = +e.target.value; };
      slot.querySelector('.c-dur').onchange = e => { it.dur = +e.target.value; };
      slot.querySelector('.c-x').onchange = e => { it.x = +e.target.value; };
      slot.querySelector('.c-y').onchange = e => { it.y = +e.target.value; };
      slot.querySelector('.c-scale').onchange = e => { it.scale = +e.target.value; };
      box.appendChild(slot);
    }
  }
  $('btn-combo-apply').onclick = () => {
    const items = [];
    for (const it of comboState.items) {
      if (!it.on) continue;
      const def = PF.TEMPLATES[it.tpl];
      items.push({
        config: { template: it.tpl, params: {}, seed: PF.rng.randomSeed(), loop: def.loop },
        start: it.start, dur: it.dur || def.duration, off: [it.x, it.y], scale: it.scale,
      });
    }
    if (!items.length) { toast(T('toast.needLayer'), true); return; }
    pushUndo();
    hideVariantCompare();
    S.config = { items, budget: +$('budget').value || 1000, canvasSize: +$('canvas-size').value };
    if (buildEffect()) { buildParams(); buildGrid(); updateNameplate(); playSfx(); toast(fmt('toast.comboApplied', items.length)); }
  };
  $('btn-combo-clear').onclick = () => {
    pushUndo();
    hideVariantCompare();
    const ids = Object.keys(PF.TEMPLATES);
    S.config = { template: ids[0], params: {}, seed: 1, loop: PF.TEMPLATES[ids[0]].loop, budget: +$('budget').value || 1000, canvasSize: +$('canvas-size').value };
    buildEffect(); buildParams(); buildGrid(); updateNameplate();
  };

  /* ---------- 本地项目存档 ---------- */
  $('btn-project-save').onclick = () => {
    if (!S.eff) return;
    const config = { ...S.config, canvasSize: S.eff.canvasSize,
      budget: PF.clamp(S.config.budget || PF.DEFAULT_BUDGET, 64, 4000) };
    const preview = {
      frame: displayedFrame(),
      playing: S.playing, speed: S.speed, stageOn: S.stageOn, stageMode: S.stageMode,
      shake: S.shake, reduceFlash: S.reduceFlash, hud: S.hudOn,
    };
    const editor = {
      note: $('recipe-input').value, category: S.cat, locks: S.locks,
      slots: comboState.items, variant: $('variant-style').value,
    };
    try {
      localStorage.setItem(PROJECT.key, PROJECT.encode({ config, preview, editor }));
      toast(T('project.saved'));
    } catch {
      toast(T('project.saveFailed'), true);
    }
  };

  $('btn-project-restore').onclick = () => {
    try {
      const text = localStorage.getItem(PROJECT.key);
      if (text === null) { toast(T('project.empty')); return; }
      const { config, effect, preview, editor } = PROJECT.decode(text);
      pushUndo();
      hideVariantCompare();
      Object.assign(S, {
        config, cat: editor.category, locks: editor.locks,
        playing: preview.playing, speed: preview.speed, stageOn: preview.stageOn,
        stageMode: preview.stageMode, shake: preview.shake,
        reduceFlash: preview.reduceFlash, hudOn: preview.hud,
      });
      comboState.items = editor.slots;
      $('recipe-input').value = editor.note;
      $('parse-result').replaceChildren();
      $('variant-style').value = editor.variant;
      $('speed').value = preview.speed;
      $('btn-play').textContent = S.playing ? '⏸' : '▶';
      $('tgl-stage').checked = S.stageOn;
      $('stage-mode').value = S.stageMode;
      $('tgl-shake').checked = S.shake;
      $('tgl-flash').checked = S.reduceFlash;
      $('hud').classList.toggle('hidden', !S.hudOn);
      buildEffect(effect, preview.frame);
      buildCats(); buildGrid(); buildParams(); buildComboUI(); updateNameplate();
      toast(T('project.restored'));
    } catch {
      toast(T('project.restoreFailed'), true);
    }
  };

  /* ---------- 预览渲染（可脱离 rAF 单独调用） ---------- */
  function renderNow() {
    if (!S.eff) return;
    previewDirty = false;
    const t0 = performance.now();
    if (compositeImage.width !== R.size) compositeImage = offCtx.createImageData(R.size, R.size);
    if (S.stageOn) R.clear();
    let shakeTime = S.t;
    const progress = $('stage-progress');
    const attackActive = S.stageOn && S.stageT >= 0;
    progress.hidden = !attackActive;
    if (attackActive) {
      const starts = STAGE.attackStarts(S.stageMode);
      const index = STAGE.attackIndex(S.stageMode, S.stageT);
      STAGE.draw(R, S.stageT - starts[index], renderOptions);
      shakeTime = -1;
      for (let i = 0; i < starts.length; i++) {
        const effectTime = S.stageT - starts[i] - STAGE.WINDUP;
        if (effectTime >= 0 && !(S.stageSfxMask & (1 << i))) {
          S.stageSfxMask |= (1 << i);
          playSfx();
        }
        if (effectTime < 0 || effectTime >= currentDuration()) continue;
        S.eff.renderLocal(effectTime, R, renderOptions);
        shakeTime = effectTime;
      }
      const status = fmt('top.strikeProgress', index + 1, starts.length);
      if (progress.textContent !== status) progress.textContent = status;
      progress.dataset.strike = index + 1;
    } else if (S.stageOn) {
      STAGE.draw(R, -1, renderOptions);
      S.eff.renderLocal(S.t, R, renderOptions);
    } else {
      const frame = currentFrame();
      shakeTime = frame * PF.DT;
      previewFrames.render(S.eff, frame, R, compositeImage.data, S.reduceFlash);
    }
    if (S.stageOn) R.composite(compositeImage.data, S.reduceFlash);
    const t1 = performance.now();
    offCtx.putImageData(compositeImage, 0, 0);
    /* 震屏 */
    S.eff.shakeOffset(shakeTime, shakeOffset);
    const q = disp.width / R.size;
    drawBackdrop(dctx, disp.width, disp.height);
    dctx.save();
    if (S.shake && (shakeOffset[0] || shakeOffset[1])) {
      dctx.translate(shakeOffset[0] * q, shakeOffset[1] * q);
    }
    dctx.drawImage(offCanvas, 0, 0, disp.width, disp.height);
    dctx.restore();
    const t3 = performance.now();
    S.msSim = S.msSim * 0.9 + (t1 - t0) * 0.1;
    S.msDraw = S.msDraw * 0.9 + (t3 - t1) * 0.1;
    if (S.hudOn) {
      $('hud').textContent =
        fmt('hud.target', S.fps, previewFPS) + '\n' +
        fmt('hud.sim', S.msSim.toFixed(2), S.msDraw.toFixed(2)) + '\n' +
        fmt('hud.budget', (S.eff.maxActive || 0), (S.config.budget || 1000)) + '\n' +
        fmt('hud.canvas', R.size, currentFrame());
    }
    setScrub();
  }

  /* ---------- 预览主循环 ---------- */
  let lastTs = 0, nextDraw = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    if (document.hidden) return;
    /* FPS 统计 */
    S.fpsT += dt;
    if (S.fpsT >= 0.5) { S.fps = Math.round(S.frames / S.fpsT); S.frames = 0; S.fpsT = 0; }

    if (S.playing) {
      S.t += dt * S.speed;
      const D = currentDuration();
      if (S.t >= D) {
        S.t %= D;      // 预览始终循环（含一次性效果），便于调参
        if (!S.stageOn) playSfx();
      }
    }
    const advancingStage = S.stageOn && S.stageT >= 0;
    if (advancingStage) {
      S.stageT += dt * S.speed;
      const starts = STAGE.attackStarts(S.stageMode);
      const end = starts[starts.length - 1] + STAGE.WINDUP + Math.max(STAGE.RECOVER + 0.6, currentDuration());
      if (S.stageT > end) { S.stageT = -1; S.stageSfxMask = 0; }
    }
    // 时间轴始终按实际时间推进。只限制绘制频率，拖动、步进、参数更新立即响应。
    if (previewDirty || (advancingStage && S.stageT < 0) || ((S.playing || advancingStage) && ts + 0.5 >= nextDraw)) {
      const interval = 1000 / previewFPS;
      if (previewDirty || ts - nextDraw >= interval) nextDraw = ts;
      nextDraw += interval;
      S.frames++;
      renderNow();
    }
  }

  /* ---------- 导出 ---------- */
  function ensureWorker() {
    // file:// and standalone builds cannot load this relative worker reliably.
    // Use the existing CPU chunked exporter rather than fail asynchronously.
    if (globalThis.PF_STANDALONE || location.protocol === 'file:') return null;
    try {
      const w = new Worker('src/export.worker.js');
      return w;
    } catch (e) { return null; }
  }
  function setProgress(cur, total, label) {
    $('export-progress').classList.remove('hidden');
    $('export-bar').style.width = (total ? (cur / total * 100) : 0) + '%';
    /* job.js 的阶段名是语言无关代码（frame/sequence/apng/sheet/batch/recipe），此处本地化 */
    const stageKey = 'stage.' + label;
    const stageText = label && T(stageKey) !== stageKey ? T(stageKey) : (label || '');
    $('export-label').textContent = stageText + ' ' + cur + '/' + total;
  }
  function hideProgress() { $('export-progress').classList.add('hidden'); }
  $('export-cancel').onclick = () => {
    if (!S.job) return;
    S.job.cancelled = true;
    if (S.job.worker) S.job.worker.postMessage({ id: S.job.id, type: 'cancel' });
  };
  function finishExport(res, fallbackName) {
    const box = $('export-links');
    box.querySelectorAll('a').forEach(a => URL.revokeObjectURL(a.href));
    box.innerHTML = '';
    if (!res || res.cancelled) { toast(T('toast.exportCancelled')); hideProgress(); S.job = null; return; }
    for (const e of res.entries) {
      const blob = new Blob([e.data], { type: e.name.endsWith('.zip') ? 'application/zip' : e.name.endsWith('.json') ? 'application/json' : 'image/png' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = e.name; a.textContent = '⬇ ' + e.name + ' (' + (e.data.length / 1024).toFixed(0) + ' KB)';
      box.appendChild(a);
      /* 自动触发一次下载 */
      const auto = document.createElement('a');
      auto.href = url; auto.download = e.name;
      document.body.appendChild(auto); auto.click(); auto.remove();
    }
    toast(T('toast.exportDone'));
    hideProgress(); S.job = null;
  }
  /* 通用任务启动：优先 Worker，file:// 回退主线程；resolve 导出结果（null=失败） */
  function launchJob(job) {
    if (S.job) { toast(T('toast.exportBusy'), true); return Promise.resolve(null); }
    const id = 1;
    const worker = ensureWorker();
    return new Promise(resolve => {
      if (worker) {
        S.job = { id, worker, cancelled: false };
        worker.onmessage = ev => {
          const m = ev.data;
          if (m.id !== id) return;
          if (m.type === 'progress') setProgress(m.cur, m.total, m.stage);
          else if (m.type === 'done') { worker.terminate(); resolve(m.result); }
          else if (m.type === 'error') { worker.terminate(); toast(T('toast.exportFail') + m.message, true); hideProgress(); S.job = null; resolve(null); }
        };
        worker.onerror = e => { toast(T('toast.workerError') + e.message, true); worker.terminate(); hideProgress(); S.job = null; resolve(null); };
        worker.postMessage({ id, type: 'run', job });
      } else {
        /* file:// 回退：主线程分片导出（仍是逐帧编码+释放） */
        S.job = { id, worker: null, cancelled: false };
        PF.job.runJob(job, {
          onProgress: (c, t, s) => setProgress(c, t, s),
          shouldCancel: () => S.job && S.job.cancelled,
        }).then(resolve)
          .catch(e => { toast(T('toast.exportFail') + e.message, true); hideProgress(); S.job = null; resolve(null); });
      }
    });
  }
  function runExport(kind, extra) {
    const cfg = JSON.parse(JSON.stringify(S.config));
    cfg.canvasSize = +$('canvas-size').value;
    const job = { kind, config: cfg, name: S.isCombo ? 'combo' : S.config.template, };
    Object.assign(job, extra || {});
    launchJob(job).then(res => { if (res) finishExport(res); });
  }
  /* 批量导出：当前分类（或全部）所有模板各取最佳时刻 PNG + 配方，打包一个 ZIP */
  $('exp-batch').onclick = () => {
    const cat = S.cat;
    const items = [];
    for (const id of Object.keys(PF.TEMPLATES)) {
      const def = PF.TEMPLATES[id];
      if (cat !== 'all' && def.category !== cat) continue;
      items.push({ name: id, config: { template: id, seed: 7, loop: def.loop } });
    }
    if (!items.length) { toast(T('toast.emptyCategory'), true); return; }
    launchJob({
      kind: 'batch', items, canvasSize: +$('canvas-size').value,
      name: 'batch_' + (cat === 'all' ? 'all' : cat),
    }).then(res => { if (res) finishExport(res); });
  };
  $('exp-frame').onclick = () => runExport('frame', { timeSec: displayedFrame() / PF.FPS });
  $('exp-seq').onclick = () => runExport('sequence', {});
  $('exp-apng').onclick = () => runExport('apng', {});
  $('exp-sheet').onclick = () => runExport('sheet', { maxPage: +$('sheet-maxpage').value, padding: +$('sheet-pad').value });
  $('exp-recipe').onclick = () => runExport('recipe', { note: $('recipe-input').value.slice(0, 120) });

  /* ---------- 分享链接 (#r=<base64url>) 与配方 JSON 导入 ---------- */
  function toBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromBase64Url(b64) {
    let s = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => true, () => copyFallback(text));
    }
    return Promise.resolve(copyFallback(text));
  }
  function copyFallback(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  }
  function applyRecipeJSON(json, toastKey, recordUndo) {
    const parsed = PF.recipeFromJSON(json);
    if (!parsed.ok) throw new Error(parsed.errors.join('; '));
    const cfg = parsed.config;
    const eff = cfg.items ? PF.makeCombo(cfg) : PF.makeEffect(cfg);
    if (recordUndo) pushUndo();
    S.config = cfg;
    S.locks = {};
    hideVariantCompare();
    if (cfg.items) syncComboSlotsFromConfig(cfg);
    if (typeof json.note === 'string' && json.note) $('recipe-input').value = json.note;
    buildEffect(eff, 0);
    buildParams();
    buildGrid();
    buildComboUI();
    updateNameplate();
    if (toastKey) toast(T(toastKey));
    return true;
  }
  function loadSharedHash(onBoot) {
    const hash = location.hash || '';
    const m = hash.match(/^#r=([A-Za-z0-9\-_]+)$/);
    if (!m) return false;
    try {
      const text = fromBase64Url(m[1]);
      if (text.length > 200000) throw new Error('Too large');
      const json = JSON.parse(text);
      return applyRecipeJSON(json, 'toast.shareLoadOk', !onBoot);
    } catch (e) {
      toast(T('toast.shareLoadFail'), true);
      return false;
    }
  }
  $('exp-share').onclick = () => {
    const cfg = JSON.parse(JSON.stringify(S.config));
    cfg.canvasSize = S.eff ? S.eff.canvasSize : +$('canvas-size').value;
    const recipe = PF.recipeToJSON(cfg, $('recipe-input').value.slice(0, 120));
    const encoded = toBase64Url(JSON.stringify(recipe));
    const hash = '#r=' + encoded;
    try { history.replaceState(null, '', hash); } catch (e) { /* 忽略 file:// 限制 */ }
    const url = location.href.split('#')[0] + hash;
    copyText(url).then(ok => toast(T(ok ? 'toast.shareCopied' : 'toast.shareHashOnly')));
  };
  $('imp-recipe').onclick = () => $('imp-recipe-file').click();
  $('imp-recipe-file').onchange = e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2000000) { toast(T('toast.importFail') + 'File too large', true); return; }
    const read = file.text ? file.text() : new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(new Error('Read error'));
      fr.readAsText(file);
    });
    read.then(text => {
      const json = JSON.parse(text);
      applyRecipeJSON(json, 'toast.importOk', true);
      playSfx();
    }).catch(err => {
      toast(T('toast.importFail') + (err && err.message ? err.message : err), true);
    });
  };
  window.addEventListener('hashchange', () => { loadSharedHash(false); });

  /* ---------- 键盘 ---------- */
  window.addEventListener('keydown', e => {
    const isTextField = e.target.closest('input[type="text"], input[type="number"], textarea') || e.target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyZ') {
      if (isTextField) return;
      e.preventDefault();
      $('btn-undo').click();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest('input, textarea, select, button, summary') || e.target.isContentEditable) return;
    if (e.code === 'Space') { e.preventDefault(); $('btn-play').click(); }
    else if (e.code === 'ArrowLeft') $('btn-prev').click();
    else if (e.code === 'ArrowRight') $('btn-next').click();
    else if (e.code === 'KeyV') $('btn-variant').click();
    else if (e.code === 'KeyR') $('btn-restart').click();
    else if (e.code === 'KeyP') $('btn-poster').click();
    else if (e.code === 'KeyD') $('btn-dice').click();
    else if (e.code === 'KeyT') $('btn-stage-play').click();
  });

  /* ---------- 语言切换 ---------- */
  $('btn-lang').onclick = () => I18N.toggle();
  document.addEventListener('click', e => {
    if (!$('preview-options').contains(e.target)) $('preview-options').open = false;
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('preview-options').open) {
      $('preview-options').open = false;
      $('preview-options').querySelector('summary').focus();
    }
  });
  I18N.onChange(() => {
    /* 静态文案由 I18N.apply 刷新；动态区域按当前语言重建 */
    buildCats();
    buildGrid();
    buildParams();
    buildComboUI();
    renderFavs();
    updateNameplate();
    updateSfxButton();
    if (variantCompareItems) renderVariantCompare(true);
  });

  /* ---------- 启动：打开即播（若 URL 含 #r= 分享配方则优先加载） ---------- */
  I18N.apply();
  updateSfxButton();
  buildCats();
  buildGrid();
  buildParams();
  buildComboUI();
  renderFavs();
  updateNameplate();
  $('seed').value = S.config.seed;
  $('loop-tgl').checked = S.config.loop;
  if (loadSharedHash(true)) {
    S.t = 0; S.playing = true;
  } else if (buildEffect()) {
    /* 打开即播：直接进入完整爆炸 */
    S.t = 0; S.playing = true;
  }
  requestAnimationFrame(ts => { lastTs = ts; requestAnimationFrame(loop); });
})();
