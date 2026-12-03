// Dimensify FilmBook — Unified Interactive Video + Synced Reading Column Shell
// Zero Three.js dependency: any 2D / 3D / WebGPU / SVG / HTML-in-Canvas stage plugs in.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function formatClock(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  return `${String(m).padStart(2, '0')}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

// Lightweight synthesized procedural micro-SFX (zero external assets, silent unless playing + enabled)
function createMicroSfx() {
  let ctx = null;
  let enabled = false;
  function ensure() {
    if (!ctx && typeof AudioContext !== 'undefined') {
      ctx = new AudioContext();
    }
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function trigger(kind) {
    if (!enabled || (typeof document !== 'undefined' && document.hidden)) return;
    const ac = ensure();
    if (!ac || ac.state !== 'running') return;
    const now = ac.currentTime;
    const gain = ac.createGain();
    gain.connect(ac.destination);
    const osc = ac.createOscillator();
    osc.connect(gain);
    if (kind === 'impact') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === 'land') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
      osc.start(now);
      osc.stop(now + 0.14);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(430, now + 0.07);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  }
  return {
    get enabled() { return enabled; },
    setEnabled(v) { enabled = Boolean(v); if (enabled) ensure(); },
    trigger,
    dispose() { ctx?.close().catch(() => {}); ctx = null; },
  };
}

// Render inline \(...\) and display \[...\] KaTeX in text nodes
async function typesetTree(element, katexMod) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    if (/\\[([]/.test(walker.currentNode.data)) nodes.push(walker.currentNode);
  }
  if (!nodes.length) return;
  const katex = katexMod ?? (await import('katex')).default;
  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    let last = 0;
    for (const m of node.data.matchAll(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g)) {
      fragment.append(node.data.slice(last, m.index));
      const displayMode = m[2] !== undefined;
      const span = document.createElement('span');
      katex.render(m[1] ?? m[2], span, {
        displayMode, throwOnError: false, output: 'htmlAndMathml',
        trust: (ctx) => ctx.command === '\\htmlClass' || ctx.command === '\\htmlData',
        strict: 'ignore',
      });
      fragment.append(span);
      last = m.index + m[0].length;
    }
    fragment.append(node.data.slice(last));
    node.replaceWith(fragment);
  }
}

export function mountFilmBook(root, spec) {
  const paramsUrl = new URLSearchParams(window.location.search);
  const captureMode = paramsUrl.get('capture') === 'stage';
  const initialSplit = clamp(Number(paramsUrl.get('split')) || spec.defaultSplit || 43, 24, 68);

  // Build deterministic cumulative timeline from spec.beats
  let cursor = 0;
  const beats = spec.beats.map((beat, index) => {
    const start = cursor;
    const duration = Math.max(0.5, Number(beat.duration) || 6);
    cursor += duration;
    return { ...beat, index, start, end: cursor, duration };
  });
  const totalDuration = cursor;

  root.classList.add('fb');
  if (captureMode) root.dataset.capture = 'stage';
  root.style.setProperty('--pane-split', `${initialSplit}%`);

  const sectionHtml = spec.sections.map((sec) => {
    const firstBeat = beats.find((b) => b.section === sec.id);
    const playSecBtn = firstBeat
      ? `<button type="button" class="fb-play-beat" data-jump-beat="${firstBeat.id}">▶ 播放本节</button>`
      : '';
    return `<section class="fb-section" data-section="${sec.id}">
      <div class="fb-sec-head">
        <div><div class="fb-kicker">§ ${sec.number}</div><h2>${sec.title}</h2></div>
        ${playSecBtn}
      </div>
      ${sec.html}
    </section>`;
  }).join('');

  const hasCheckpoints = beats.some((b) => Boolean(b.checkpoint));
  const hasCatalog = Boolean((Array.isArray(spec.coverage) && spec.coverage.length) || (spec.glossary && Object.keys(spec.glossary).length));
  root.innerHTML = `
    <header class="fb-top">
      <b class="fb-brand"><span class="fb-cube" aria-hidden="true"></span>Dimensify <em>动态讲解</em></b>
      <span class="fb-crumb">${spec.breadcrumb ?? ''} · ${spec.title}</span>
      <div class="fb-top-tools">
        ${hasCheckpoints ? '<button type="button" class="fb-pill-btn fb-quiz-btn" aria-pressed="false" title="在关键节点暂停，先思考再看演进">思考暂停</button>' : ''}
        <button type="button" class="fb-pill-btn fb-step-btn" aria-pressed="false" title="每段播放结束后自动暂停，留出消化时间">逐段停顿</button>
        <button type="button" class="fb-pill-btn fb-toggle-col" aria-pressed="false" title="收起或展开讲义专栏">☰ 收起专栏</button>
        <button type="button" class="fb-pill-btn fb-follow-btn" aria-pressed="true" title="播放时自动跟随高亮专栏段落">跟随播放</button>
        <button type="button" class="fb-pill-btn fb-aspect-btn" aria-pressed="false" title="在自适应铺满与 16:9 画幅间切换">16:9 画框</button>
        ${hasCatalog ? '<button type="button" class="fb-pill-btn fb-cov-btn" aria-expanded="false">考点目录</button>' : ''}
        <button type="button" class="fb-theme-btn" aria-label="切换深浅色主题" aria-pressed="false">◐</button>
      </div>
    </header>
    <div class="fb-layout">
      <article class="fb-column" tabindex="0" aria-label="章节精读专栏">
        <div class="fb-pages">
          <header class="fb-cover">
            <div class="fb-kicker">${spec.breadcrumb ?? ''}</div>
            <h1></h1>
            <p>${spec.intro ?? ''}</p>
            <small>${spec.source ?? ''}</small>
          </header>
          ${sectionHtml}
        </div>
      </article>
      <div class="fb-splitter" role="separator" tabindex="0" aria-orientation="vertical"
        aria-label="左右拖拽调节专栏与视频比例，双击复位" aria-valuemin="22" aria-valuemax="70" aria-valuenow="${initialSplit}"></div>
      <section class="fb-stage-pane" aria-label="交互活视频舞台">
        <div class="fb-viewport-shell">
          <div class="fb-viewport">
            <div class="fb-stage-hud">
              <div class="fb-beat-pill">
                <span class="fb-beat-num">01/${String(beats.length).padStart(2, '0')}</span>
                <span class="fb-beat-title"></span>
                <span class="fb-beat-phase"></span>
              </div>
              <div class="fb-stage-actions">
                <button type="button" class="fb-override-pill" hidden>✦ 手动操作中 · ↺ 回到讲解</button>
                <div class="fb-cameras" aria-label="视角预设"></div>
              </div>
            </div>
            <div class="fb-checkpoint" hidden></div>
            <div class="fb-overlay">
              <div class="fb-formula-card" hidden><div class="fb-formula-tex"></div><div class="fb-formula-live" hidden></div></div>
              <div class="fb-caption" hidden></div>
            </div>
          </div>
        </div>
        <div class="fb-transport">
          <div class="fb-scrubber-wrap" role="slider" tabindex="0" aria-label="全章影片时间轴"
            aria-valuemin="0" aria-valuemax="${totalDuration}" aria-valuenow="0">
            <div class="fb-hover-tip"></div>
            <div class="fb-chapters-track">
              ${beats.map((b) => `<div class="fb-chapter-seg" style="flex:${b.duration}" data-seg="${b.index}"><div class="fb-chapter-fill"></div></div>`).join('')}
            </div>
            <div class="fb-playhead"></div>
          </div>
          <div class="fb-chapter-labels">
            ${beats.map((b) => `<button type="button" class="fb-chapter-btn" style="flex:${b.duration}" data-jump-beat="${b.id}" title="${b.title}">${String(b.index + 1).padStart(2, '0')} ${b.shortTitle ?? b.title}</button>`).join('')}
          </div>
          <div class="fb-controls">
            <button type="button" class="fb-play" aria-pressed="false">▶ 播放</button>
            <button type="button" class="fb-prev" aria-label="上一幕" title="上一幕">⏮</button>
            <button type="button" class="fb-next" aria-label="下一幕" title="下一幕">⏭</button>
            <select class="fb-chapter-select" aria-label="切换分幕">
              ${beats.map((b) => `<option value="${b.id}">${String(b.index + 1).padStart(2, '0')} ${b.shortTitle ?? b.title}</option>`).join('')}
            </select>
            <select class="fb-speed" aria-label="播放速度">
              <option value="0.5">0.5×</option>
              <option value="1" selected>1×</option>
              <option value="1.5">1.5×</option>
              <option value="2">2×</option>
            </select>
            <button type="button" class="fb-sfx" aria-pressed="false" title="开启轻触感物理音效">🔇 静音</button>
            <output class="fb-timecode">00:00.0 / ${formatClock(totalDuration)}</output>
            <div class="fb-readout">
              <span class="fb-ghost-badge" hidden><i class="fb-ghost-dot"></i>显示对照参考</span>
              <output class="fb-metrics"></output>
            </div>
          </div>
        </div>
      </section>
    </div>
    <div class="fb-cov-drawer" hidden></div>
    <div class="fb-popover" role="tooltip" hidden></div>
  `;

  const $ = (sel) => root.querySelector(sel);
  const $$ = (sel) => [...root.querySelectorAll(sel)];
  $('.fb-cover h1').textContent = spec.title;

  const column = $('.fb-column');
  const splitter = $('.fb-splitter');
  const viewport = $('.fb-viewport');
  const beatNumEl = $('.fb-beat-num');
  const beatTitleEl = $('.fb-beat-title');
  const beatPhaseEl = $('.fb-beat-phase');
  const overridePill = $('.fb-override-pill');
  const camerasWrap = $('.fb-cameras');
  const formulaCard = $('.fb-formula-card');
  const formulaTexEl = $('.fb-formula-tex');
  const formulaLiveEl = $('.fb-formula-live');
  const checkpointEl = $('.fb-checkpoint');
  const quizBtn = $('.fb-quiz-btn');
  const stepBtn = $('.fb-step-btn');
  const covBtn = $('.fb-cov-btn');
  const covDrawer = $('.fb-cov-drawer');
  const popoverEl = $('.fb-popover');
  const captionEl = $('.fb-caption');
  const scrubber = $('.fb-scrubber-wrap');
  const hoverTip = $('.fb-hover-tip');
  const playhead = $('.fb-playhead');
  const segEls = $$('.fb-chapter-seg');
  const segFills = segEls.map((el) => el.querySelector('.fb-chapter-fill'));
  const chapterBtns = $$('.fb-chapter-btn');
  const playBtn = $('.fb-play');
  const chapterSelect = $('.fb-chapter-select');
  const speedSel = $('.fb-speed');
  const sfxBtn = $('.fb-sfx');
  const timecodeEl = $('.fb-timecode');
  const ghostBadge = $('.fb-ghost-badge');
  const metricsEl = $('.fb-metrics');
  const toggleColBtn = $('.fb-toggle-col');
  const followBtn = $('.fb-follow-btn');
  const aspectBtn = $('.fb-aspect-btn');
  const themeBtn = $('.fb-theme-btn');

  // State: single source of truth T + thin overrides layer
  let time = 0;
  let playing = false;
  let speed = 1;
  let followColumn = true;
  let collapsed = false;
  let splitPct = initialSplit;
  let activeBeatIndex = -1;
  let hoveredState = -1;
  let selectedState = -1;
  let quizMode = false;
  const answeredCheckpoints = new Set();
  let lastFrame = null;
  let lastSnapshot = null;
  let lastEffectiveSelection = -1;
  let disposed = false;
  let rafId = 0;
  let lastRafNow = performance.now();
  let lastSfxStamp = '';

  // Manual takeover overrides (cleared cleanly on "回到影片")
  let overrides = {
    active: false,
    camera: false,
    params: null,
    ghost: null,
    action: null, // { from, action, u, playing, duration }
  };

  const sfx = createMicroSfx();
  const controller = new AbortController();
  const { signal } = controller;
  const on = (el, ev, fn, opts) => el.addEventListener(ev, fn, { signal, ...opts });

  // Theme management following modern-web-guidance dark-mode-toggle
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const mqlDark = window.matchMedia?.('(prefers-color-scheme: dark)');
  let explicitTheme = paramsUrl.get('theme') || (() => {
    try { return localStorage.getItem('dimensify-color-scheme'); } catch { return null; }
  })();
  let isDark = false;

  function resolveDark() {
    if (explicitTheme === 'dark') return true;
    if (explicitTheme === 'light') return false;
    return Boolean(mqlDark?.matches);
  }

  function applyTheme(nextExplicit = explicitTheme, persist = false) {
    explicitTheme = nextExplicit === 'dark' || nextExplicit === 'light' ? nextExplicit : null;
    isDark = resolveDark();
    if (metaScheme) metaScheme.content = explicitTheme ?? 'light dark';
    if (explicitTheme) root.dataset.theme = explicitTheme;
    else delete root.dataset.theme;
    themeBtn.setAttribute('aria-pressed', String(isDark));
    themeBtn.title = isDark ? '当前深色 · 点击切换浅色' : '当前浅色 · 点击切换深色';
    if (persist) {
      try {
        if (explicitTheme) localStorage.setItem('dimensify-color-scheme', explicitTheme);
        else localStorage.removeItem('dimensify-color-scheme');
      } catch { /* ignore storage errors */ }
    }
    stage.setTheme?.(isDark);
    renderAt(time, { fromUser: false });
  }

  // Mount pluggable stage (Three.js Coral, WebGPU, 2D Canvas, etc.)
  const stage = spec.createStage(viewport, {
    onHoverState(index) {
      hoveredState = index;
      binding?.state?.(hoveredState >= 0 ? hoveredState : selectedState);
      renderAt(time, { fromUser: false, skipScroll: true });
    },
    onSelectState(index) {
      selectedState = selectedState === index ? -1 : index;
      binding?.state?.(hoveredState >= 0 ? hoveredState : selectedState);
      renderAt(time, { fromUser: false, skipScroll: true });
    },
    onOrbitStart() {
      enterOverride({ camera: true }, false);
      syncCameraButtons('');
      schedule();
    },
  });

  // Camera preset buttons (if stage supports preset views)
  const camPresets = spec.cameraPresets ?? ['等轴', '正视', '俯视', '复位'];
  const camButtons = new Map();
  function syncCameraButtons(name) {
    for (const [k, b] of camButtons) {
      b.setAttribute('aria-pressed', String(k === name));
    }
  }
  if (stage.view) {
    for (const name of camPresets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.setAttribute('aria-pressed', 'false');
      camButtons.set(name, b);
      on(b, 'click', () => {
        if (name === '复位') {
          overrides.camera = false;
          syncOverrideUI();
          syncCameraButtons('');
          renderAt(time, { fromUser: false, skipScroll: true });
          schedule();
        } else {
          enterOverride({ camera: true }, false);
          syncCameraButtons(name);
          stage.view(name);
          schedule();
        }
      });
      camerasWrap.append(b);
    }
  } else {
    camerasWrap.hidden = true;
  }

  // Pre-rendered KaTeX cache for stage formulas (zero DOM thrash during scrubbing)
  let katexLib = null;
  const formulaCache = new Map();
  let lastFormulaKey = '';

  function renderFormulaOverlay(tex, liveText) {
    if (!tex && !liveText) {
      if (lastFormulaKey !== '') {
        formulaCard.hidden = true;
        lastFormulaKey = '';
      }
      return;
    }
    formulaCard.hidden = false;
    if (tex !== lastFormulaKey) {
      lastFormulaKey = tex;
      if (!tex) {
        formulaTexEl.textContent = '';
      } else if (formulaCache.has(tex)) {
        formulaTexEl.innerHTML = formulaCache.get(tex);
      } else if (katexLib) {
        const html = katexLib.renderToString(tex, {
          displayMode: false, throwOnError: false, output: 'htmlAndMathml',
          trust: (ctx) => ctx.command === '\\htmlClass' || ctx.command === '\\htmlData',
          strict: 'ignore',
        });
        formulaCache.set(tex, html);
        formulaTexEl.innerHTML = html;
      } else {
        formulaTexEl.textContent = tex;
      }
    }
    if (liveText) {
      formulaLiveEl.hidden = false;
      formulaLiveEl.textContent = liveText;
    } else {
      formulaLiveEl.hidden = true;
    }
  }

  function findBeatAt(t) {
    const clamped = clamp(t, 0, totalDuration);
    for (let i = 0; i < beats.length; i++) {
      const b = beats[i];
      if (clamped < b.end || i === beats.length - 1) {
        const localP = clamp((clamped - b.start) / b.duration, 0, 1);
        return { beat: b, localP, clamped };
      }
    }
    return { beat: beats[0], localP: 0, clamped: 0 };
  }

  function syncOverrideUI() {
    overrides.active = Boolean(
      overrides.camera || overrides.params || overrides.ghost !== null || overrides.action
    );
    overridePill.hidden = !overrides.active;
  }

  function enterOverride(patch, pausePlayback = true) {
    if (patch.camera !== undefined) overrides.camera = patch.camera;
    if (patch.params) overrides.params = { ...(overrides.params ?? {}), ...patch.params };
    if (patch.ghost !== undefined) overrides.ghost = patch.ghost;
    if (patch.action !== undefined) overrides.action = patch.action;
    if (pausePlayback && playing) setPlaying(false);
    syncOverrideUI();
  }

  function clearOverrides(resume = false) {
    overrides = { active: false, camera: false, params: null, ghost: null, action: null };
    syncOverrideUI();
    syncCameraButtons('');
    renderAt(time, { fromUser: false, skipScroll: true });
    if (resume) setPlaying(true);
  }

  function setPlaying(next) {
    const val = Boolean(next);
    if (val && time >= totalDuration - 0.01) time = 0;
    if (val && overrides.active) {
      // Resuming the film smoothly hands control back to the director track
      overrides = { active: false, camera: false, params: null, ghost: null, action: null };
      syncOverrideUI();
      syncCameraButtons('');
    }
    playing = val;
    lastRafNow = performance.now();
    playBtn.textContent = playing ? 'Ⅱ 暂停' : '▶ 播放';
    playBtn.setAttribute('aria-pressed', String(playing));
    if (playing) schedule();
  }

  function syncColumnBeat(beat, skipScroll) {
    if (activeBeatIndex === beat.index) return;
    activeBeatIndex = beat.index;
    const blocks = $$('.fb-beat-block');
    let targetEl = null;
    for (const el of blocks) {
      const match = el.dataset.beat === beat.id;
      el.classList.toggle('is-active', match);
      if (match) targetEl = el;
    }
    if (!targetEl) {
      targetEl = column.querySelector(`section[data-section="${beat.section}"]`);
    }
    for (let i = 0; i < segEls.length; i++) {
      const current = i === beat.index;
      segEls[i].classList.toggle('is-current', current);
      chapterBtns[i].classList.toggle('is-current', current);
      if (current) chapterBtns[i].setAttribute('aria-current', 'step');
      else chapterBtns[i].removeAttribute('aria-current');
    }
    if (chapterSelect && chapterSelect.value !== beat.id) chapterSelect.value = beat.id;
    if (followColumn && !skipScroll && !captureMode && targetEl && !collapsed) {
      const colRect = column.getBoundingClientRect();
      const elRect = targetEl.getBoundingClientRect();
      const outOfView = elRect.top < colRect.top + 16 || elRect.bottom > colRect.bottom - 24;
      if (outOfView) {
        const nextTop = column.scrollTop + (elRect.top - colRect.top) - 36;
        const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        column.scrollTo({ top: Math.max(0, nextTop), behavior: playing && !reduced ? 'smooth' : 'auto' });
      }
    }
  }

  function updateTimelineUI(t, beat) {
    const ratio = totalDuration > 0 ? clamp(t / totalDuration, 0, 1) : 0;
    playhead.style.left = `${ratio * 100}%`;
    scrubber.setAttribute('aria-valuenow', t.toFixed(2));
    scrubber.setAttribute('aria-valuetext', `${formatClock(t)} · ${beat.title}`);
    timecodeEl.textContent = `${formatClock(t)} / ${formatClock(totalDuration)}`;
    for (let i = 0; i < beats.length; i++) {
      const b = beats[i];
      const fill = t <= b.start ? 0 : t >= b.end ? 1 : (t - b.start) / b.duration;
      segFills[i].style.width = `${fill * 100}%`;
    }
  }

  function renderAt(t, { fromUser = false, skipScroll = false } = {}) {
    const { beat, localP, clamped } = findBeatAt(t);
    time = clamped;
    const directed = beat.direct(localP, { beat, time: clamped, totalDuration });

    const effectiveParams = overrides.params
      ? { ...(directed.params ?? {}), ...overrides.params }
      : (directed.params ?? {});
    const effectiveGhost = overrides.ghost !== null ? overrides.ghost : Boolean(directed.ghost);
    const effectiveAction = overrides.action
      ? { from: overrides.action.from, action: overrides.action.action, u: overrides.action.u }
      : (directed.action ?? null);
    const directedSelection = Number.isInteger(directed.selected) ? directed.selected : -1;
    const activeSelection = hoveredState >= 0 ? hoveredState : (selectedState >= 0 ? selectedState : directedSelection);
    if (activeSelection !== lastEffectiveSelection) {
      lastEffectiveSelection = activeSelection;
      binding?.state?.(activeSelection);
      for (const el of root.querySelectorAll('[data-sym-state]')) {
        el.classList.toggle('is-linked', Number(el.dataset.symState) === activeSelection);
      }
    }
    const effectiveCamera = overrides.camera ? null : (directed.camera ?? null);

    const frame = stage.renderFrame({
      time: directed.modelTime ?? 0,
      params: effectiveParams,
      action: effectiveAction,
      ghost: effectiveGhost,
      selected: activeSelection,
      camera: effectiveCamera,
      beat,
      localP,
      now: performance.now(),
    });
    lastFrame = frame;
    lastSnapshot = stage.snapshot ?? null;

    // HUD & overlay
    beatNumEl.textContent = `${String(beat.index + 1).padStart(2, '0')}/${String(beats.length).padStart(2, '0')}`;
    beatTitleEl.textContent = beat.title;
    beatPhaseEl.textContent = frame?.phaseName ?? directed.phaseLabel ?? '';
    ghostBadge.hidden = !effectiveGhost;

    const readoutText = spec.readout
      ? spec.readout(frame, effectiveParams)
      : (Number.isFinite(frame?.deckMass) && Number.isFinite(frame?.airborne)
          ? `柱中 ${frame.deckMass.toFixed(2)} ＋ 转移中 ${frame.airborne.toFixed(2)}`
          : '');
    metricsEl.textContent = readoutText;

    const overlay = overrides.active && overrides.action
      ? { formula: null, caption: frame?.note ? `手动演练：${frame.note}` : '手动操作模式 · 自由试错或点击右上角回到讲解' }
      : (directed.overlay ?? {});
    renderFormulaOverlay(overlay.formula ?? '', overlay.live ?? frame?.equation ?? '');
    for (const el of formulaTexEl.querySelectorAll('[data-sym-state]')) {
      el.classList.toggle('is-linked', Number(el.dataset.symState) === activeSelection);
    }
    if (playing && quizMode && !captureMode && beat.checkpoint && !answeredCheckpoints.has(beat.id) && localP >= (beat.checkpoint.at ?? 0.2)) {
      setPlaying(false);
      checkpointEl.hidden = false;
      const cp = beat.checkpoint;
      checkpointEl.innerHTML = `<strong>思考题</strong><p>${cp.prompt}</p><div class="fb-cp-opts">${cp.options.map((opt, idx) => `<button type="button" data-cp-opt="${idx}">${opt}</button>`).join('')}</div><div class="fb-cp-fb" hidden></div>`;
      checkpointEl.onclick = (ev) => {
        const b = ev.target.closest('[data-cp-opt]');
        if (b) {
          answeredCheckpoints.add(beat.id);
          const idx = Number(b.dataset.cpOpt);
          const ok = idx === cp.answer;
          for (const btn of checkpointEl.querySelectorAll('[data-cp-opt]')) {
            btn.setAttribute('aria-pressed', String(btn === b));
          }
          const fb = checkpointEl.querySelector('.fb-cp-fb');
          fb.hidden = false;
          fb.className = 'fb-cp-fb ' + (ok ? 'is-ok' : 'is-hint');
          fb.innerHTML = `${ok ? '✓ 预判准确：' : '↺ 对照直觉：'}${cp.explain} <button type="button" class="fb-cp-go">继续演示 ▶</button>`;
          return;
        }
        if (ev.target.closest('.fb-cp-go')) {
          checkpointEl.hidden = true;
          setPlaying(true);
        }
      };
    } else if (checkpointEl && !checkpointEl.hidden && answeredCheckpoints.has(beat.id) && playing) {
      checkpointEl.hidden = true;
    }
    if (overlay.caption) {
      captionEl.hidden = false;
      captionEl.textContent = overlay.caption;
    } else {
      captionEl.hidden = true;
    }
    const algoPhase = frame?.phase ?? -1;
    for (const el of column.querySelectorAll('[data-algo-phase]')) {
      el.classList.toggle('is-active', Number(el.dataset.algoPhase) === algoPhase);
    }

    // Procedural SFX edge triggers (only while playing forward, never during capture)
    if (playing && !captureMode && !fromUser && frame) {
      const cueKey = `${beat.index}:${frame.step ?? 0}:${frame.phase ?? 0}:${effectiveAction ? 'a' : 't'}`;
      if (cueKey !== lastSfxStamp) {
        lastSfxStamp = cueKey;
        if (frame.phase === 1 && frame.routes?.some((r) => r.kind === 'wall' || r.kind === 'boundary')) {
          sfx.trigger('impact');
        } else if (frame.phase === 2) {
          sfx.trigger('land');
        } else if (frame.phase === 0) {
          sfx.trigger('whoosh');
        }
      }
    }

    updateTimelineUI(clamped, beat);
    syncColumnBeat(beat, skipScroll);
    binding?.sync?.({
      time: clamped,
      beat,
      localP,
      params: effectiveParams,
      ghost: effectiveGhost,
      frame,
      snapshot: lastSnapshot,
      modelTime: directed.modelTime ?? 0,
      overrides: overrides.active,
    });
    return frame;
  }

  // ── Resizable Splitter (mouse + touch + keyboard + double-click reset) ──
  function setSplit(pct) {
    splitPct = clamp(pct, 22, 70);
    if (collapsed && splitPct >= 22) setCollapsed(false);
    root.style.setProperty('--pane-split', `${splitPct.toFixed(2)}%`);
    splitter.setAttribute('aria-valuenow', String(Math.round(splitPct)));
    stage.stepIdle?.(performance.now());
    schedule();
  }

  function setCollapsed(val) {
    collapsed = Boolean(val);
    root.dataset.collapsed = String(collapsed);
    toggleColBtn.setAttribute('aria-pressed', String(collapsed));
    toggleColBtn.textContent = collapsed ? '☰ 展开专栏' : '☰ 收起专栏';
    stage.stepIdle?.(performance.now());
    schedule();
  }

  let dragActive = false;
  on(splitter, 'pointerdown', (e) => {
    if (e.button !== 0) return;
    dragActive = true;
    root.classList.add('fb-dragging');
    splitter.setPointerCapture(e.pointerId);
  });
  on(splitter, 'pointermove', (e) => {
    if (!dragActive) return;
    const rect = root.getBoundingClientRect();
    const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
    if (rawPct < 14) {
      setCollapsed(true);
    } else {
      setSplit(rawPct);
    }
  });
  function stopDrag(e) {
    if (!dragActive) return;
    dragActive = false;
    root.classList.remove('fb-dragging');
    if (splitter.hasPointerCapture(e.pointerId)) splitter.releasePointerCapture(e.pointerId);
  }
  on(splitter, 'pointerup', stopDrag);
  on(splitter, 'pointercancel', stopDrag);
  on(splitter, 'dblclick', () => { setCollapsed(false); setSplit(initialSplit); });
  on(splitter, 'keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); setSplit(splitPct - 3); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setSplit(splitPct + 3); }
    else if (e.key === 'Home') { e.preventDefault(); setSplit(initialSplit); }
  });

  // ── Timeline Scrubber (drag + hover preview) ──────────────────────────
  function timeFromPointer(clientX) {
    const rect = scrubber.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    return ratio * totalDuration;
  }

  let scrubbing = false;
  on(scrubber, 'pointerdown', (e) => {
    if (e.button !== 0) return;
    scrubbing = true;
    scrubber.classList.add('is-scrubbing');
    scrubber.setPointerCapture(e.pointerId);
    setPlaying(false);
    clearOverrides(false);
    renderAt(timeFromPointer(e.clientX), { fromUser: true });
  });
  on(scrubber, 'pointermove', (e) => {
    const tHover = timeFromPointer(e.clientX);
    const { beat } = findBeatAt(tHover);
    const rect = scrubber.getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 48, rect.width - 48);
    hoverTip.style.left = `${x}px`;
    hoverTip.textContent = `${formatClock(tHover)} · ${beat.title}`;
    hoverTip.classList.add('visible');
    if (scrubbing) renderAt(tHover, { fromUser: true });
  });
  function stopScrub(e) {
    if (!scrubbing) return;
    scrubbing = false;
    scrubber.classList.remove('is-scrubbing');
    if (e.pointerType === 'touch') hoverTip.classList.remove('visible');
    if (scrubber.hasPointerCapture(e.pointerId)) scrubber.releasePointerCapture(e.pointerId);
  }
  on(scrubber, 'pointerup', stopScrub);
  on(scrubber, 'pointercancel', stopScrub);
  on(scrubber, 'pointerleave', () => { if (!scrubbing) hoverTip.classList.remove('visible'); });
  on(scrubber, 'keydown', (e) => {
    const step = e.shiftKey ? 0.25 : 1;
    let next = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = time - step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = time + step;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = totalDuration;
    else if (e.key === 'PageUp') next = beats[Math.max(0, activeBeatIndex - 1)]?.start ?? 0;
    else if (e.key === 'PageDown') next = beats[Math.min(beats.length - 1, activeBeatIndex + 1)]?.start ?? totalDuration;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    setPlaying(false);
    clearOverrides(false);
    renderAt(next, { fromUser: true });
  });

  // ── Buttons & Keyboard ────────────────────────────────────────────────
  on(playBtn, 'click', () => setPlaying(!playing));
  on($('.fb-prev'), 'click', () => {
    const cur = beats[activeBeatIndex];
    const idx = cur && time - cur.start > 1.5 ? activeBeatIndex : Math.max(0, activeBeatIndex - 1);
    clearOverrides(false);
    renderAt(beats[idx].start, { fromUser: true });
  });
  on($('.fb-next'), 'click', () => {
    const idx = Math.min(beats.length - 1, activeBeatIndex + 1);
    clearOverrides(false);
    renderAt(beats[idx].start, { fromUser: true });
  });
  on(speedSel, 'change', (e) => { speed = Number(e.target.value) || 1; });
  if (chapterSelect) {
    on(chapterSelect, 'change', () => {
      const beat = beats.find((b) => b.id === chapterSelect.value);
      if (!beat) return;
      clearOverrides(false);
      renderAt(beat.start + 0.001, { fromUser: true });
    });
  }
  on(window, 'beforeprint', () => {
    const dataUrl = viewport.querySelector('canvas')?.toDataURL('image/png');
    if (!dataUrl) return;
    let img = viewport.querySelector('.fb-print-snapshot');
    if (!img) {
      img = document.createElement('img');
      img.className = 'fb-print-snapshot';
      img.alt = '三维演示快照';
      viewport.prepend(img);
    }
    img.src = dataUrl;
  });
  on(window, 'afterprint', () => { viewport.querySelector('.fb-print-snapshot')?.remove(); });
  on(sfxBtn, 'click', () => {
    sfx.setEnabled(!sfx.enabled);
    sfxBtn.setAttribute('aria-pressed', String(sfx.enabled));
    sfxBtn.textContent = sfx.enabled ? '🔊 音效' : '🔇 静音';
  });
  on(overridePill, 'click', () => clearOverrides(false));
  on(toggleColBtn, 'click', () => setCollapsed(!collapsed));
  let stepPause = false;
  if (stepBtn) {
    on(stepBtn, 'click', () => {
      stepPause = !stepPause;
      stepBtn.setAttribute('aria-pressed', String(stepPause));
    });
  }
  if (covBtn && covDrawer) {
    const renderCovDrawer = () => {
      const covItems = spec.coverage ?? [];
      const glossItems = Object.entries(spec.glossary ?? {});
      covDrawer.innerHTML = `<div class="fb-cov-head"><strong>考点与术语目录</strong>
        <button type="button" class="fb-cov-close" aria-label="关闭目录">✕</button></div>
        <div class="fb-cov-body">
          ${covItems.map(it => `<button type="button" class="fb-cov-item" data-cov-sec="${it.section}"><em>${it.kind}</em><span>${it.label}</span></button>`).join('')}
          ${glossItems.map(([, entry]) => `<button type="button" class="fb-cov-gloss" data-cov-sec="${entry.section ?? ''}"><strong>${entry.title}</strong><span>${entry.body}</span></button>`).join('')}
        </div>`;
      covDrawer.querySelector('.fb-cov-close').onclick = () => { covDrawer.hidden = true; covBtn.setAttribute('aria-expanded', 'false'); };
      for (const btn of covDrawer.querySelectorAll('[data-cov-sec]')) {
        btn.onclick = () => {
          const b = beats.find(x => x.section === btn.dataset.covSec);
          if (b) { clearOverrides(false); renderAt(b.start + 0.001, { fromUser: true }); }
          covDrawer.hidden = true;
          covBtn.setAttribute('aria-expanded', 'false');
        };
      }
    };
    on(covBtn, 'click', (e) => {
      e.stopPropagation();
      const willOpen = covDrawer.hidden;
      covDrawer.hidden = !willOpen;
      covBtn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) renderCovDrawer();
    });
    on(document, 'click', (e) => {
      if (!covDrawer.hidden && !e.target.closest('.fb-cov-drawer, .fb-cov-btn')) {
        covDrawer.hidden = true;
        covBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }
  if (quizBtn) {
    on(quizBtn, 'click', () => {
      quizMode = !quizMode;
      quizBtn.setAttribute('aria-pressed', String(quizMode));
      if (!quizMode && checkpointEl) checkpointEl.hidden = true;
    });
  }
  function hidePopover() {
    if (popoverEl) popoverEl.hidden = true;
  }
  function showPopover(trigger) {
    const key = trigger?.dataset.term;
    const entry = key && spec.glossary?.[key];
    if (!entry || !popoverEl) return;
    popoverEl.innerHTML = `<strong>${entry.title}</strong><p>${entry.body}</p>` +
      (entry.section ? `<button type="button" class="fb-pop-jump">定位到 §${entry.sectionNumber ?? entry.section} ↗</button>` : '');
    const jumpBtn = popoverEl.querySelector('.fb-pop-jump');
    if (jumpBtn) {
      jumpBtn.onclick = () => {
        const targetSec = column.querySelector(`section[data-section="${entry.section}"]`);
        if (targetSec) {
          const relTop = targetSec.getBoundingClientRect().top - column.getBoundingClientRect().top;
          column.scrollTo({ top: column.scrollTop + relTop - 16, behavior: 'auto' });
        }
        hidePopover();
      };
    }
    popoverEl.hidden = false;
    const r = trigger.getBoundingClientRect();
    const pr = popoverEl.getBoundingClientRect();
    const left = clamp(r.left, 10, Math.max(10, window.innerWidth - pr.width - 10));
    const top = r.bottom + 8 + pr.height <= window.innerHeight - 10
      ? r.bottom + 8
      : Math.max(10, r.top - pr.height - 8);
    popoverEl.style.left = `${left}px`;
    popoverEl.style.top = `${top}px`;
  }
  on(column, 'pointerover', (e) => {
    const sym = e.target.closest('[data-sym-state]');
    if (sym && !sym.contains(e.relatedTarget) && e.pointerType === 'mouse') {
      hoveredState = Number(sym.dataset.symState);
      renderAt(time, { fromUser: false, skipScroll: true });
    }
  });
  on(column, 'pointerout', (e) => {
    const sym = e.target.closest('[data-sym-state]');
    if (sym && !sym.contains(e.relatedTarget) && e.pointerType === 'mouse') {
      if (hoveredState === Number(sym.dataset.symState)) {
        hoveredState = -1;
        renderAt(time, { fromUser: false, skipScroll: true });
      }
    }
  });
  on(column, 'click', (e) => {
    const term = e.target.closest('[data-term]');
    if (term) {
      e.stopPropagation();
      if (!popoverEl.hidden && popoverEl.dataset.for === term.dataset.term) hidePopover();
      else { popoverEl.dataset.for = term.dataset.term; showPopover(term); }
      return;
    }
    const symState = e.target.closest('[data-sym-state]');
    if (symState) {
      const idx = Number(symState.dataset.symState);
      api.selectState(selectedState === idx ? -1 : idx);
      return;
    }
    const symCell = e.target.closest('[data-sym-cell]');
    if (symCell) {
      const [i, j] = symCell.dataset.symCell.split(/[-,]/).map(Number);
      api.demoAction(i + 1, j + 1);
      return;
    }
    const symParam = e.target.closest('[data-sym-param]');
    if (symParam) {
      const ctrl = column.querySelector(`[data-param="${symParam.dataset.symParam}"]`);
      if (ctrl) {
        ctrl.scrollIntoView({ block: 'center', behavior: 'auto' });
        ctrl.focus({ preventScroll: true });
      }
    }
  });
  on(document, 'click', (e) => {
    if (popoverEl && !popoverEl.hidden && !e.target.closest('.fb-popover,[data-term]')) hidePopover();
  });
  on(window, 'keydown', (e) => {
    if (e.key === 'Escape' && popoverEl && !popoverEl.hidden) hidePopover();
  });
  on(followBtn, 'click', () => {
    followColumn = !followColumn;
    followBtn.setAttribute('aria-pressed', String(followColumn));
  });
  on(aspectBtn, 'click', () => {
    const is169 = viewport.dataset.aspect === '16:9';
    if (is169) delete viewport.dataset.aspect;
    else viewport.dataset.aspect = '16:9';
    aspectBtn.setAttribute('aria-pressed', String(!is169));
    schedule();
  });
  on(document, 'visibilitychange', () => { if (!document.hidden) lastRafNow = performance.now(); });
  on(themeBtn, 'click', () => {
    const target = isDark ? 'light' : 'dark';
    const sysDark = Boolean(mqlDark?.matches);
    const sysTheme = sysDark ? 'dark' : 'light';
    applyTheme(target === sysTheme ? null : target, true);
  });
  if (mqlDark) {
    on(mqlDark, 'change', () => { if (!explicitTheme) applyTheme(null, false); });
  }

  on(root, 'click', (e) => {
    const jump = e.target.closest('[data-jump-beat]');
    if (!jump) return;
    const beat = beats.find((b) => b.id === jump.dataset.jumpBeat);
    if (!beat) return;
    clearOverrides(false);
    renderAt(beat.start + 0.001, { fromUser: true, skipScroll: jump.closest('.fb-column') !== null });
    setPlaying(true);
  });

  on(window, 'keydown', (e) => {
    if (e.target.closest('input,button,select,textarea,[contenteditable=true]')) return;
    if (e.code === 'Space' && !e.repeat) { e.preventDefault(); setPlaying(!playing); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); setPlaying(false); renderAt(time + 1, { fromUser: true }); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); setPlaying(false); renderAt(time - 1, { fromUser: true }); }
    else if (e.key === '[') { e.preventDefault(); const i = Math.max(0, activeBeatIndex - 1); clearOverrides(false); renderAt(beats[i].start, { fromUser: true }); }
    else if (e.key === ']') { e.preventDefault(); const i = Math.min(beats.length - 1, activeBeatIndex + 1); clearOverrides(false); renderAt(beats[i].start, { fromUser: true }); }
    else if (e.key === 'Escape' && overrides.active) { e.preventDefault(); clearOverrides(false); }
  });

  // ── Public API (for Column Bindings + External Renderers like Onetake) ─
  const api = {
    get time() { return time; },
    get duration() { return totalDuration; },
    get playing() { return playing; },
    get beats() { return beats; },
    get snapshot() { return lastSnapshot; },
    get frame() { return lastFrame; },
    get split() { return splitPct; },
    seek(t) {
      setPlaying(false);
      overrides = { active: false, camera: false, params: null, ghost: null, action: null };
      syncOverrideUI();
      syncCameraButtons('');
      return renderAt(t, { fromUser: false, skipScroll: captureMode });
    },
    play() { setPlaying(true); },
    pause() { setPlaying(false); },
    jumpToBeat(id, autoPlay = true) {
      const beat = beats.find((b) => b.id === id);
      if (!beat) return;
      clearOverrides(false);
      renderAt(beat.start + 0.001, { fromUser: true });
      if (autoPlay) setPlaying(true);
    },
    setSplit,
    setCollapsed,
    setTheme(mode) { applyTheme(mode === true ? 'dark' : mode === false ? 'light' : mode, false); },
    selectState(index) {
      selectedState = index;
      binding?.state?.(index);
      renderAt(time, { fromUser: false, skipScroll: true });
    },
    overrideParams(patch) {
      enterOverride({ params: patch, action: null }, true);
      renderAt(time, { fromUser: true, skipScroll: true });
    },
    overrideGhost(val) {
      enterOverride({ ghost: Boolean(val) }, true);
      renderAt(time, { fromUser: true, skipScroll: true });
    },
    demoAction(from1, action1) {
      if (stage.allows && !stage.allows(from1 - 1, action1 - 1, overrides.params)) return;
      enterOverride({
        action: { from: from1 - 1, action: action1 - 1, u: 0, playing: true, duration: 1.8 },
      }, true);
      renderAt(time, { fromUser: true, skipScroll: true });
      schedule();
    },
    clearOverrides,
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      rafId = 0;
      unsubWake?.();
      controller.abort();
      sfx.dispose();
      stage.dispose?.();
      if (typeof window !== 'undefined') {
        if (window.__filmBook === api) delete window.__filmBook;
        if (window.__dimensifyTest?.api === api) {
          delete window.__dimensifyTest;
          delete window.__dimensify;
          delete window.__seek;
          delete window.__duration;
          delete window.__readyPromise;
          window.__ready = false;
        }
      }
      root.replaceChildren();
      root.classList.remove('fb', 'fb-dragging');
      delete root.dataset.theme;
      delete root.dataset.collapsed;
      delete root.dataset.capture;
      root.style.removeProperty('--pane-split');
    },
  };

  const binding = spec.bind?.(column, api);
  const unsubWake = stage.onNeedFrame?.(schedule);

  function schedule() {
    if (disposed || rafId) return;
    lastRafNow = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  // Main animation loop (only runs while playing, manual action animating, or stage camera active)
  function tick(now) {
    if (disposed) return;
    rafId = 0;
    const dt = Math.min(0.1, Math.max(0, (now - lastRafNow) / 1000));
    lastRafNow = now;
    let idleDrew = false;
    if (playing) {
      const nextT = time + dt * speed;
      const curBeat = beats[activeBeatIndex];
      if (stepPause && curBeat && time < curBeat.end - 1e-4 && nextT >= curBeat.end - 1e-4) {
        renderAt(curBeat.end - 1e-4, { fromUser: false });
        setPlaying(false);
      } else if (nextT >= totalDuration) {
        renderAt(totalDuration, { fromUser: false });
        setPlaying(false);
      } else {
        renderAt(nextT, { fromUser: false });
      }
    } else if (overrides.action?.playing) {
      overrides.action.u = Math.min(1, overrides.action.u + dt * speed / overrides.action.duration);
      if (overrides.action.u >= 1) overrides.action.playing = false;
      renderAt(time, { fromUser: false, skipScroll: true });
    } else {
      idleDrew = Boolean(stage.stepIdle?.(now));
    }
    if (playing || overrides.action?.playing || idleDrew || stage.active) {
      schedule();
    }
  }

  // Hydrate KaTeX (column prose + stage formulas) and signal window.__ready
  const readyPromise = (async () => {
    try {
      const mod = await import('katex');
      katexLib = mod.default;
      lastFormulaKey = '';
      await typesetTree(column, katexLib);
      if (!disposed) {
        let dialog = null;
        const updateScroll = (el) => {
          const maxScroll = el.scrollWidth - el.clientWidth;
          el.classList.toggle('has-overflow-left', el.scrollLeft > 2);
          el.classList.toggle('has-overflow-right', maxScroll - el.scrollLeft > 2);
          if (el._fbBar) el._fbBar.hidden = maxScroll <= 2;
        };
        const ro = new ResizeObserver((entries) => { for (const en of entries) updateScroll(en.target); });
        signal.addEventListener('abort', () => { ro.disconnect(); dialog?.remove(); }, { once: true });
        for (const el of column.querySelectorAll('.cb-table, .katex-display')) {
          if (el.classList.contains('cb-table')) {
            const bar = document.createElement('div');
            bar.className = 'cb-table-bar';
            bar.hidden = true;
            bar.innerHTML = '<span class="cb-scroll-hint">← 左右滑动查看全部列 →</span><button type="button" class="cb-table-expand">展开全表 ⤢</button>';
            el._fbBar = bar;
            el.after(bar);
            bar.querySelector('.cb-table-expand').addEventListener('click', () => {
              if (!dialog) {
                dialog = document.createElement('dialog');
                dialog.className = 'cb-table-dialog';
                dialog.addEventListener('click', (ev) => { if (ev.target === dialog) dialog.close(); }, { signal });
                root.append(dialog);
              }
              const clone = el.querySelector('table')?.cloneNode(true);
              dialog.replaceChildren();
              const head = document.createElement('div');
              head.className = 'cb-table-dialog-head';
              const closeBtn = document.createElement('button');
              closeBtn.type = 'button';
              closeBtn.textContent = '关闭 ✕';
              closeBtn.onclick = () => dialog.close();
              head.append(closeBtn);
              dialog.append(head);
              if (clone) dialog.append(clone);
              dialog.showModal();
            }, { signal });
          }
          el.addEventListener('scroll', () => updateScroll(el), { passive: true, signal });
          ro.observe(el);
          updateScroll(el);
        }
      }
      if (document.fonts?.ready) await document.fonts.ready;
    } catch (err) {
      console.warn('KaTeX typeset warning:', err);
    }
    applyTheme(explicitTheme, false);
    const startT = Number(paramsUrl.get('t'));
    renderAt(Number.isFinite(startT) ? startT : 0, { fromUser: false, skipScroll: captureMode });
    if (paramsUrl.has('play') && !captureMode) setPlaying(true);
    if (typeof window !== 'undefined' && !disposed) {
      window.__ready = true;
      if (window.__dimensifyTest?.api === api) window.__dimensifyTest.ready = true;
    }
    return true;
  })();

  if (typeof window !== 'undefined') {
    window.__duration = totalDuration;
    window.__seek = (t) => api.seek(t);
    window.__ready = false;
    window.__readyPromise = readyPromise;
    window.__filmBook = api;
    window.__dimensifyTest = window.__dimensify = {
      profile: 'film-book',
      ready: false,
      api,
      seek: (t) => api.seek(t),
      getState: () => ({
        time,
        duration: totalDuration,
        playing,
        dark: isDark,
        collapsed,
        split: splitPct,
        beatIndex: activeBeatIndex,
        beatId: beats[activeBeatIndex]?.id ?? null,
        selected: lastEffectiveSelection,
        overrides: overrides.active,
        cameraMoving: Boolean(stage.cameraMoving),
        captureMode,
      }),
      setTheme: (v) => api.setTheme(v),
      view: (v) => stage.view?.(v),
    };
  }

  schedule();
  return api;
}
