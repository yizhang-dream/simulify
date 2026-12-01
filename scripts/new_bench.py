#!/usr/bin/env python3
"""Create a CoralBook 4D interactive chapter. Serve the bench and its assets over HTTP."""
import argparse
import functools
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
from html import escape
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

from setup_vendor import REPO_ROOT

PROFILES = ("book", "lesson", "workbench")
PROFILE_ALIASES = {
    "coral-book": "book", "coral-book-4d": "book",
    "primer-lesson": "lesson", "mechanical-3d": "workbench",
    "field-math": "workbench", "sandbox-direct": "workbench",
}
PROFILE_LAYOUTS = {"book": "coral-book", "lesson": "primer-lesson", "workbench": "fullbleed-hud"}
RUNTIME_PROFILES = {"book": "coral-book-4d", "lesson": "primer-lesson", "workbench": "mechanical-3d"}
LOOKS = {"tactile": "paper-ink", "studio": "dark-studio"}
LOOK_ALIASES = {
    "paper-ink": "tactile", "monochrome-print": "tactile",
    "dark-studio": "studio", "bio-cutaway": "studio",
    "blueprint": "studio", "obsidian-gallery": "studio",
}

PRIMER_LESSON_DATA = """export const COURSE = {
  title: TITLE_JSON,
  subtitle: '观察 · 推演 · 理解',
  palette: 'forest',
  backdrop: 'iso-grid',
  lessons: [
    {
      id: 'intro',
      category: '基础',
      title: TITLE_JSON,
      progressTitle: '核心进度',
      mode: 'steps',
      icon: '◈',
      description: '从零开始的交互式分步微缩沙盘课程。',
      stages: [
        {
          id: 'setup',
          title: '建立基座',
          shortTitle: '建立基座',
          icon: '①',
          summary: '先清空干扰，只把最核心的载体摆到桌面上，看清它的基本结构。',
          steps: [
            {
              id: 'base', title: '铺设底座', icon: '▭', cue: '底座决定整个系统的承载边界。', durationMs: 2200,
              pins: [{ id: 'base', label: '核心底座', worldPos: [0, 0.36, 0], offset: [56, -48] }],
            },
            {
              id: 'core', title: '放置核心块', icon: '◆', cue: '引入第一个主角模块，观察它与底座的关系。', durationMs: 2200,
              pins: [{ id: 'core', label: '主角模块', offset: [58, -42] }],
            },
          ],
          explain: [
            '把复杂系统拆成第一步能看懂的最小载体，先立住直觉，再逐步加变量。',
            '当你拖动画布旋转视角时，可以确认每个模块在空间中的真实位置关系。',
          ],
          think: {
            question: '先想一想：为什么要先摆底座，而不是一次把所有模块全放上去？',
            answer: '如果一次暴露所有零件，大脑无法区分“谁是前提、谁是后果”。按因果顺序逐块出现，每一步的必要性才清晰。',
          },
          tips: [
            '每个阶段只解决一个认知卡点，不要一次塞入多个新概念。',
            '用右侧的“讲解”写清楚因果，用“提示”列出最容易踩的坑。',
          ],
        },
        {
          id: 'action',
          title: '引入变化',
          shortTitle: '引入变化',
          icon: '②',
          summary: '加上驱动条件后，观察状态如何在模块之间传递。',
          steps: [
            {
              id: 'signal', title: '接入输入流', icon: '→', cue: '输入到达核心模块，触发状态转换。', durationMs: 2200,
              pins: [{ id: 'signal', label: '输入信号', offset: [48, -46], tone: 'accent' }],
            },
            {
              id: 'output', title: '输出稳态结果', icon: '✓', cue: '系统完成一次完整闭环。', durationMs: 2200,
              pins: [{ id: 'signal', label: '输出结果', offset: [48, -46], tone: 'accent' }],
            },
          ],
          explain: [
            '把抽象因果映射成看得见的立体流向或几何形变，读者不需要背诵术语也能一眼看穿机制。',
          ],
          tips: [
            '同一时刻画面只保留 1 个聚焦标注气泡，避免文字遮挡主体。',
          ],
        },
      ],
    },
  ],
};
"""

PRIMER_MAIN = """import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { IsometricStage } from 'dimensify/stage-3d.js';
import { DioramaAnimator, mountPrimerLesson } from 'dimensify/primer-lesson.js';
import { exposeTestHooks } from 'dimensify/timeline-director.js';
import { COURSE } from './lesson-data.js';
import { solve } from './model.js';

const shell = mountPrimerLesson(document.querySelector('#app'), {
  ...COURSE,
});

const stage = await IsometricStage.create(shell.canvas, {
  theme: document.documentElement.dataset.theme || 'paper-ink',
  gridStyle: 'none',
  baseSpan: 7.5,
  target: [0.8, 0.8, 0],
  azimuth: 38 * Math.PI / 180,
  elevation: 31 * Math.PI / 180,
});
const root = new THREE.Group();
stage.scene.add(root);

const base = new THREE.Mesh(
  new RoundedBoxGeometry(3.8, 0.36, 2.8, 3, 0.04),
  new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.78, metalness: 0.04 }),
);
base.position.set(0, 0.18, 0);
base.castShadow = true;
base.receiveShadow = true;

const core = new THREE.Mesh(
  new THREE.CylinderGeometry(0.68, 0.78, 1.15, 28),
  new THREE.MeshStandardMaterial({ color: 0x2f7d6e, roughness: 0.45, metalness: 0.08 }),
);
core.position.set(0, 0.94, 0);
core.castShadow = true;

const badge = new THREE.Mesh(
  new THREE.SphereGeometry(0.28, 24, 18),
  new THREE.MeshStandardMaterial({ color: 0xe56a2c, roughness: 0.38, metalness: 0.12 }),
);
badge.position.set(1.15, 1.15, 0);
badge.castShadow = true;

root.add(base, core, badge);
stage.fitShadowFrustum(root);
for (const { steps = [] } of COURSE.lessons[0].stages) {
  for (const { pins = [] } of steps) {
    for (const pin of pins) {
      if (pin.id === 'core') pin.worldPos = () => core.position.toArray();
      if (pin.id === 'signal') pin.worldPos = () => badge.position.toArray();
    }
  }
}
shell.attachStage(stage);

const anim = new DioramaAnimator()
  .trackPresence('core', core, { lift: 0.42, duration: 0.45, initial: false })
  .trackPresence('badge', badge, { lift: 0.32, duration: 0.4, initial: false })
  .trackScalar('badgeX', -1.15, { speed: 7.5 });

function applySceneState(state, { immediate = false } = {}) {
  const { showCore, showAction, badgeX } = solve(state);
  anim.setPresent('core', showCore);
  anim.setPresent('badge', showAction);
  anim.setScalar('badgeX', badgeX);
  if (immediate) anim.snap();
  badge.position.x = anim.getScalar('badgeX');

  stage.requestRender();
}

shell.onStateChange = (state) => {
  applySceneState(state);
};
applySceneState(shell.getState(), { immediate: true });

let lastTs = performance.now();
function tick(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
  lastTs = now;
  if (!stage._manualMode && anim.step(dt)) {
    badge.position.x = anim.getScalar('badgeX');
    stage.requestRender();
  }
  shell.updatePins();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

exposeTestHooks({
  version: 3,
  profile: PROFILE,
  stage,
  lessonShell: shell,
  getActiveActorCount(t) {
    const { showCore, showAction } = solve(t === undefined ? shell.getState() : {}, t);
    return 1 + Number(showCore) + Number(showAction);
  },
  onSeek() {
    anim.snap();
    badge.position.x = anim.getScalar('badgeX');
    shell.updatePins();
  },
});
"""

PRIMER_LESSON_MD = """# {title} — 课案（Lesson Script）

> **先备课，再建模**：写这份稿子时不要提 Three.js、CSS 或皮肤。先把一节课的认知推进聊透。

## 1. 这节课要破除什么困惑？
- 读者想解释、比较还是演示什么？
- 第一次可操作的条件、基准与读数：
- 开场问题：
- 观众最容易产生的误解：

## 2. 表达载体判定
- [ ] 具象实物 / 实操步骤（1:1 建模）
- [ ] 抽象概念 / 机制（等距微缩积木沙盘隐喻：________）
- 模式：`分步教学 (steps)` / `探索识别 (explore)`

## 3. 阶段与认知台阶（单个问题可只做一个可操作场景）
### 阶段 1：
- **核心一句话**：
- **小步骤（2–4 步）**：每步画面新出现什么 + 唯一聚焦标注气泡
- **讲解（Why）**：
- **追问（先想一想）**：
- **提示（避坑）**：
"""

PRIMER_MODEL = """import { COURSE } from './lesson-data.js';

const frames = COURSE.lessons[0].stages.flatMap((stage, stageIndex) =>
  stage.steps.map((step, stepIndex) => ({ stageIndex, stepIndex, duration: step.durationMs / 1000 })),
);
export const DURATION = frames.reduce((sum, frame) => sum + frame.duration, 0);

export function solve(params, t = 0) {
  let end = 0;
  const frame = frames.find((frame) => t <= (end += frame.duration)) ?? frames.at(-1);
  const { stageIndex, stepIndex } = params.stageIndex === undefined ? frame : params;
  return {
    showCore: stageIndex > 0 || stepIndex >= 1,
    showAction: stageIndex >= 1,
    badgeX: stepIndex >= 1 ? 1.25 : -1.15,
  };
}
"""

DEFAULT_ROTOR_SPEED = 0.25

MODEL = """import { createSimModel } from 'dimensify/model-core.js';

export const DURATION = 4;
const DEFAULT_SPEED = DEFAULT_ROTOR_SPEED;

export function createModel(clock) {
  return createSimModel({
    clock,
    params: { speed: DEFAULT_SPEED },
    solve: ({ speed }, t) => ({ angle: 2 * Math.PI * speed * t, markerVisible: t >= 1 }),
    falsifyCases: [{
      name: 'A stopped rotor keeps its initial orientation',
      run(evaluate) {
        const baseMetric = evaluate(1).angle;
        const baselineStopped = baseMetric === 0;
        const mutantMetric = evaluate(1, { speed: baselineStopped ? DEFAULT_SPEED : 0 }).angle;
        const stopped = baselineStopped ? baseMetric : mutantMetric;
        const moving = baselineStopped ? mutantMetric : baseMetric;
        return { passed: stopped === 0 && moving > 0, baseMetric, mutantMetric };
      },
    }],
  });
}
"""

MAIN = """import * as THREE from 'three';
import { IsometricStage } from 'dimensify/stage-3d.js';
import { SpacetimeClock } from 'dimensify/spacetime.js';
import { exposeTestHooks, mountTimelineBar } from 'dimensify/timeline-director.js';
import { createModel, DURATION } from './model.js';

const clock = new SpacetimeClock({ duration: DURATION });
const model = createModel(clock);

async function mountRotor(canvas, color) {
  const stage = await IsometricStage.create(canvas, {
    theme: document.documentElement.dataset.theme,
    baseSpan: 6,
    target: [0, 1, 0],
  });
  const rotor = new THREE.Group();
  rotor.position.y = 1.2;
  const hub = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.23, 24, 72),
    new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.18 }),
  );
  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xd89742 }),
  );
  marker.position.y = 1;
  rotor.add(hub, marker);
  stage.scene.add(rotor);
  return {
    stage,
    update(snapshot) {
      rotor.rotation.z = snapshot.angle;
      marker.visible = snapshot.markerVisible;
      stage.requestRender();
    },
  };
}

const live = await mountRotor(document.querySelector('#stage-canvas'), 0x278884);
const referenceCanvas = document.querySelector('#reference-canvas');
const reference = referenceCanvas && await mountRotor(referenceCanvas, 0x627caa);
if (reference) live.stage.syncCameraWith(reference.stage);
const speedInput = document.querySelector('#speed');
const speedReadout = document.querySelector('#speed-value');
const angleReadout = document.querySelector('#angle');
speedInput.addEventListener('input', () => model.setParams({ speed: speedInput.valueAsNumber }));
document.querySelector('#reset-speed').addEventListener('click', () => model.resetParams());
model.subscribe((snapshot, params, t) => {
  live.update(snapshot);
  reference?.update(model.evaluate(t, { speed: params.speed / 2 }));
  if (speedInput.valueAsNumber !== params.speed) speedInput.valueAsNumber = params.speed;
  const speedLabel = params.speed.toFixed(2) + ' rev/s';
  if (speedReadout.value !== speedLabel) speedReadout.value = speedLabel;
  angleReadout.value = snapshot.angle.toFixed(2) + ' rad';
});

mountTimelineBar(document.querySelector('#transport'), clock, { lang: 'en', showStages: false });
exposeTestHooks({
  profile: PROFILE,
  clock,
  stage: live.stage,
  model,
  getActiveActorCount: (t = clock.t) => 1 + Number(model.evaluate(t).markerVisible),
});
"""

STYLES = """h1 {
  margin: 0;
  font: 600 clamp(1.2rem, 3vw, 2rem) var(--font-serif);
}

.bench-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
  max-width: 100%;
  padding: 0.35rem 0.6rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--card);
}

.bench-controls input {
  width: 7rem;
  min-height: 2rem;
}

.bench-controls button {
  min-height: 2rem;
}

.bench-controls output {
  font-variant-numeric: tabular-nums;
}

.bench-transport {
  grid-area: transport;
  z-index: 2;
  padding: 0.75rem;
}

[data-layout="fullbleed-hud"] .bench-transport {
  position: absolute;
  inset: auto 1rem 0.5rem;
}

@media (max-width: 900px) {
  [data-layout="fullbleed-hud"] .bench-transport {
    position: static;
  }
  .bench-transport, .timeline-dock {
    order: 4;
    min-width: 0;
  }
  .timeline-dock {
    flex-wrap: wrap;
  }
}
"""


def relative_url(path, target):
    url = quote(Path(os.path.relpath(path, target)).as_posix(), safe="/")
    return url if url.startswith("../") else f"./{url}"


def make_html(title, layout, skin, kit, vendor, *, katex):
    title = escape(title)
    katex_link = f'\n  <link rel="stylesheet" href="{kit}/katex/katex.min.css">' if katex else ""
    imports = json.dumps({"imports": {
        "dimensify/": f"{kit}/",
        "three": f"{vendor}/three/three.webgpu.js",
        "three/webgpu": f"{vendor}/three/three.webgpu.js",
        "three/tsl": f"{vendor}/three/three.tsl.js",
        "three/addons/": f"{vendor}/three/addons/",
    }}, indent=2).replace("<", "\\u003c")
    if layout == "primer-lesson":
        return f"""<!doctype html>
<html lang="zh-Hans" data-theme="{skin}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%231e3123'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-size='16' font-family='Georgia,serif' fill='%23f6efe2'%3EP%3C/text%3E%3C/svg%3E">
  <title>{title}</title>
  <link rel="stylesheet" href="{kit}/primer-tokens.css">
  <link rel="stylesheet" href="{kit}/theme-studio.css">
  <link rel="stylesheet" href="{kit}/primer-lesson.css">{katex_link}
  <link rel="stylesheet" href="styles.css">
  <script type="importmap">{imports}</script>
  <script type="module" src="main.js"></script>
</head>
<body>
  <div id="app" data-layout="primer-lesson"></div>
</body>
</html>
"""
    controls = f"""<div class="bench-controls">
        <label for="speed">Speed</label>
        <input id="speed" type="range" min="0" max="0.5" step="0.05" value="{DEFAULT_ROTOR_SPEED}">
        <output id="speed-value" for="speed">{DEFAULT_ROTOR_SPEED:.2f} rev/s</output>
        <button id="reset-speed" type="button">Reset speed</button>
        <span>Angle <output id="angle" for="speed" aria-live="off">0.00 rad</output></span>
      </div>"""
    canvas = '<canvas id="stage-canvas" class="stage-canvas" aria-label="Rotating ring"></canvas>'
    if layout == "ab-compare":
        stage = f"""<div class="ab-stage-grid">
      <div class="ab-pane">{canvas}<span class="ab-pane-badge">Baseline</span></div>
      <div class="ab-pane"><canvas id="reference-canvas" class="stage-canvas" aria-label="Half-speed ring"></canvas>
        <span class="ab-pane-badge">Half speed</span></div>
    </div>"""
    else:
        stage = f'<div class="stage-pane">{canvas}</div>'
        if layout == "split-bench":
            stage += f'\n    <aside class="split-aside">{controls}</aside>'
            controls = ""
    heading_class = "hud-top-left" if layout == "fullbleed-hud" else "top-ribbon"
    return f"""<!doctype html>
<html lang="en" data-theme="{skin}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%231e3123'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-size='16' font-family='Georgia,serif' fill='%23f6efe2'%3EP%3C/text%3E%3C/svg%3E">
  <title>{title}</title>
  <link rel="stylesheet" href="{kit}/primer-tokens.css">
  <link rel="stylesheet" href="{kit}/theme-studio.css">{katex_link}
  <link rel="stylesheet" href="styles.css">
  <script type="importmap">{imports}</script>
  <script type="module" src="main.js"></script>
</head>
<body>
  <main class="artboard-shell" data-layout="{layout}">
    <header class="{heading_class}">
      <h1>{title}</h1>
      {controls}
    </header>
    {stage}
    <div id="transport" class="bench-transport"></div>
  </main>
</body>
</html>
"""


BOOK_STAGE = """import * as THREE from 'three';
import {
  CORAL_PALETTE, createCoralStage, createTextPlate, ramp,
} from 'KIT_PATH/coral-book-4d.js';

const NODES = [
  { id: 'A', x: -2.2, z: 0, label: 'A' },
  { id: 'B', x: 0.0, z: 0, label: 'B' },
  { id: 'C', x: 2.2, z: 0, label: 'C' },
];
export const DURATION = 2;
export const DEFAULTS = { rate: 0.7 };
export const PARAM_BOUNDS = { rate: [0.1, 1] };
const PHASES = ['展开弧线', '实体跃迁', '落点反馈', '柱体生长'];

function distribution(params) {
  const r = Math.max(0.1, Math.min(1, params.rate));
  const d0 = [1, 0, 0];
  const d1 = [1 - r, r, 0];
  const d2 = [(1 - r) * (1 - r), r * (1 - r) + (1 - r) * r, r * r];
  return { rate: r, dists: [d0, d1, d2] };
}

const baseline = distribution(DEFAULTS);

export function evaluateStep(time, params = DEFAULTS, ghost = false) {
  const snap = distribution(params);
  const step = Math.min(DURATION - 1, Math.floor(time));
  const u = time - step;
  const drain = ramp(u, 0.20, 0.65);
  const deposit = ramp(u, 0.68, 0.98);
  const flight = ramp(u, 0.22, 0.65);
  const airborne = drain - deposit;
  const spring = Math.max(0, Math.min(1, (u - 0.65) / 0.17));
  const start = snap.dists[step];
  const end = snap.dists[step + 1];
  const bStart = baseline.dists[step];
  const loads = start.slice(0, 2).map(v => v * snap.rate);
  function onDeck(values, rate) {
    return values.map((v, i) => v - (i < 2 ? v * rate * drain : 0)
      + (i > 0 ? values[i - 1] * rate * deposit : 0));
  }
  const mass = onDeck(start, snap.rate);
  const base = ghost ? onDeck(bStart, baseline.rate) : [0, 0, 0];
  const phase = u < 0.22 ? 0 : u < 0.65 ? 1 : u < 0.82 ? 2 : 3;
  return {
    step, u, phase, phaseName: PHASES[phase],
    mass, base, loads, flight, airborne: airborne * (loads[0] + loads[1]), transit: airborne,
    draw: ramp(u, 0, 0.22), opacity: 1 - ramp(u, 0.80, 1),
    dip: -0.05 * Math.sin(2 * Math.PI * spring) * (1 - spring) ** 2 * 2,
    notePos: [NODES[step + 1].x, 0.85 + 1.65 * end[step + 1], NODES[step + 1].z],
    note: `${NODES[step + 1].id} = ${end[step + 1].toFixed(2)}`,
    noteAlpha: ramp(u, 0.72, 0.82),
    deckMass: mass.reduce((a, b) => a + b, 0),
  };
}


export function createStage(host) {
  let params = { ...DEFAULTS };
  const stage = createCoralStage(host, { home: [0, 0.35, 0], offset: [5.8, 6.4, 8.8] });
  const box = new THREE.BoxGeometry();
  const cyl = new THREE.CylinderGeometry(0.42, 0.42, 1, 28);
  const paperMat = stage.material({ cap: CORAL_PALETTE.paper, side: CORAL_PALETTE.paper, hatch: CORAL_PALETTE.coral });
  const puckMat = stage.material({ cap: CORAL_PALETTE.puckCap, side: CORAL_PALETTE.paper, hatch: CORAL_PALETTE.coral });
  const platform = stage.solid(stage.scene, box, paperMat);
  platform.position.set(0, -0.26, 0);
  platform.scale.set(6.9, 0.24, 2.7);

  const tiles = NODES.map(n => {
    const group = new THREE.Group();
    group.position.set(n.x, 0, n.z);
    stage.scene.add(group);
    const tile = stage.solid(group, box, paperMat);
    tile.position.y = 0.06;
    tile.scale.set(1.85, 0.40, 1.85);
    const pillar = stage.solid(group, box, paperMat);
    const ghost = stage.solid(group, box, stage.ghostFill, stage.ghostEdge);
    const label = createTextPlate(n.label, { anisotropy: stage.renderer.capabilities.getMaxAnisotropy() });
    label.position.set(-0.42, 0.275, 0.56);
    group.add(label);
    return { group, tile, pillar, ghost };
  });

  const segments = 64;
  const routes = [[0, 1], [1, 2]].map(([a, b]) => {
    const p = NODES[a], q = NODES[b];
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(p.x, 0.42, p.z),
      new THREE.Vector3((p.x + q.x) / 2, 2.25, 0),
      new THREE.Vector3(q.x, 0.42, q.z),
    );
    const tubeMat = new THREE.MeshBasicMaterial({ color: CORAL_PALETTE.coral, transparent: true });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, 0.035, 8, false), tubeMat);
    const puck = stage.solid(stage.scene, cyl, puckMat);
    const shadow = stage.dropShadow(stage.scene);
    stage.scene.add(tube);
    return { from: a, to: b, curve, tube, puck, shadow };
  });

  const board = {
    get cameraMoving() { return stage.cameraMoving; },
    view: name => stage.view(name),
    theme: dark => stage.theme(dark),
    draw(frame, now, changed) {
      const moved = stage.stepCamera(now);
      if (!changed && !moved) return;
      tiles.forEach((t, i) => {
        const m = frame.mass[i], b = frame.base[i];
        t.group.position.y = i > 0 && frame.loads[i - 1] > 0 ? frame.dip : 0;
        t.pillar.visible = m > 0.002;
        t.pillar.scale.set(0.76, Math.max(0.001, 1.65 * m), 0.76);
        t.pillar.position.set(0.10, 0.26 + t.pillar.scale.y / 2, -0.18);
        t.ghost.visible = b > 0.002;
        t.ghost.scale.set(0.94, Math.max(0.001, 1.65 * b), 0.94);
        t.ghost.position.set(0.16, 0.26 + t.ghost.scale.y / 2, -0.26);
      });
      routes.forEach((r, idx) => {
        const active = frame.loads[idx] > 0;
        const rings = active ? Math.floor(segments * frame.draw) : 0;
        r.tube.geometry.setDrawRange(0, rings * 8 * 6);
        r.tube.material.opacity = active ? frame.opacity : 0;
        r.tube.visible = rings > 0 && frame.opacity > 0.001;
        const size = active ? Math.cbrt(frame.transit * frame.loads[idx]) : 0;
        r.puck.visible = r.shadow.visible = size > 0.02;
        if (r.puck.visible) {
          r.curve.getPoint(frame.flight, r.puck.position);
          r.puck.scale.set(0.66 * size, 0.42 * size, 0.66 * size);
          const height = Math.max(0, r.puck.position.y - 0.26);
          r.shadow.position.set(r.puck.position.x, 0.275, r.puck.position.z);
          r.shadow.scale.setScalar((1.15 - 0.30 * height) * size);
          r.shadow.material.opacity = Math.max(0.18, 0.85 - 0.32 * height);
        }
      });
      stage.render();
      stage.projectNote(frame.notePos, frame.note, frame.noteAlpha);
    },
  };

  return {
    duration: DURATION, board,
    get snapshot() { return distribution(params); },
    setParams(patch) { params = { ...params, ...patch }; },
    evaluate: (t, action, ghost) => evaluateStep(t, params, ghost),
    dispose() { stage.dispose(); },
  };
}
"""

BOOK_CONTENT = r"""import { createStage } from './stage.js';

export const book = {
  title: TITLE_JSON,
  breadcrumb: '第 1 章 · 立体精读',
  source: '初始条件　A = 1，B = 0，C = 0',
  intro: '一份质量从 A 出发，每一步都有一部分向右转移。两步后，为什么中间节点 B 可能比终点 C 积累得更多？',
  createStage,
  legend: [
    { key: 'pillar', label: '节点状态' },
    { key: 'transit', label: '在途传递' },
  ],
  tickLabels: ['t=0', 't=1', 't=2'],
  sections: [
    {
      id: 'setup', number: '1.1', title: '结构与变量定义', figure: '三节点传递结构',
      guide: '拖动旋转 · 滚轮缩放', time: 0,
      html: String.raw`<p>用向量 \(d_k=(d_k(A), d_k(B), d_k(C))\) 表示第 \(k\) 拍三个节点承载的份额。A 和 B 每步把现有份额的比例 r 传给右邻，其余留在原地。C 收下所有到达的份额。</p>
      <aside class="cb-definition"><strong>定义 1.1　单步转移比例</strong>
      \[d_{k+1}(B)=r\,d_k(A)+(1-r)\,d_k(B),\qquad r\in[0.1,1].\]
      <p>拖动行内滑块 <label class="cb-slider">传递率 r <input data-param="rate" type="range" min="0.1" max="1" step="0.05" value="0.7"><output>0.70</output></label> 并开启右侧 4D 鬼影对比，即可在同一时刻观察与基线 \(r=0.70\) 的分叉。</p></aside>`,
    },
    {
      id: 'flow', number: '1.2', title: '四拍时间过程与数值核验', figure: '四拍因果展开（画弧→跃迁→回弹→起柱）',
      guide: '点击表中任意时刻播放四拍过程', time: 1.45,
      html: String.raw`<p>两步后，恰好移动一次有两种次序：先走后留，或先留后走。因此 \(d_2(B)=2r(1-r)\)，而两次都移动才会到达 C，故 \(d_2(C)=r^2\)。当 \(r=2/3\) 时两者相等。拖回飞行中段，柱中与在途的份额之和始终为 1。</p>
      <div class="cb-table" role="region" aria-labelledby="distribution-caption" tabindex="0"><table data-table="distribution"><caption id="distribution-caption">表 1.1　各步分布</caption>
      <thead><tr><th>步数</th><th>A</th><th>B</th><th>C</th></tr></thead>
      <tbody>
        <tr><th><button data-step="0">k = 0</button></th><td></td><td></td><td></td></tr>
        <tr><th><button data-step="1">k = 1</button></th><td></td><td></td><td></td></tr>
        <tr><th><button data-step="2">k = 2</button></th><td></td><td></td><td></td></tr>
      </tbody></table></div>`,
    },
  ],
  bind(reader, api) {
    const rows = [...reader.querySelectorAll('[data-table="distribution"] tbody tr')];
    const slider = reader.querySelector('[data-param="rate"]');
    reader.addEventListener('input', e => {
      if (e.target === slider) {
        api.setParams({ rate: Number(slider.value) });
        api.setGhost(true);
      }
    });
    reader.addEventListener('click', e => {
      const row = e.target.closest('[data-table="distribution"] tbody tr');
      if (row) api.goToStep(row.sectionRowIndex);
    });
    let prev = -1;
    return {
      refresh(snap) {
        slider.value = snap.rate;
        slider.nextElementSibling.value = snap.rate.toFixed(2);
        rows.forEach((tr, k) => snap.dists[k].forEach((v, j) => {
          tr.cells[j + 1].textContent = v.toFixed(2);
          tr.cells[j + 1].classList.toggle('nonzero', v > 0);
        }));
      },
      time(t) {
        const k = Math.min(rows.length - 1, Math.floor(t));
        if (k === prev) return;
        rows[prev]?.removeAttribute('aria-current');
        rows[k]?.setAttribute('aria-current', 'step');
        prev = k;
      },
    };
  },
};
"""


def book_content(title, katex):
    content = BOOK_CONTENT
    if not katex:
        # Keep the same derivation legible in an explicitly font-light export.
        expressions = {
            r"\(d_k=(d_k(A), d_k(B), d_k(C))\)": "dₖ = (dₖ(A), dₖ(B), dₖ(C))",
            r"\(k\)": "k",
            r"\[d_{k+1}(B)=r\,d_k(A)+(1-r)\,d_k(B),\qquad r\in[0.1,1].\]":
                "<p>dₖ₊₁(B) = r dₖ(A) + (1 − r) dₖ(B)，r ∈ [0.1, 1]。</p>",
            r"\(r=0.70\)": "r = 0.70",
            r"\(d_2(B)=2r(1-r)\)": "d₂(B) = 2r(1 − r)",
            r"\(d_2(C)=r^2\)": "d₂(C) = r²",
            r"\(r=2/3\)": "r = 2/3",
        }
        for expression, plain in expressions.items():
            content = content.replace(expression, plain)
    return content.replace("TITLE_JSON", json.dumps(title, ensure_ascii=False))


def make_book_html(title, kit, vendor, *, katex=True):
    title_html = escape(title)
    imports_map = {"three": f"{vendor}/three/three.module.js"}
    katex_link = ""
    if katex:
        imports_map["katex"] = f"{kit}/katex/katex.mjs"
        katex_link = f'\n  <link rel="stylesheet" href="{kit}/katex/katex.min.css">'
    imports = json.dumps({"imports": imports_map}, indent=2)
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>{title_html} · Dimensify 立体精读</title>
  <link rel="icon" href="data:,">{katex_link}
  <link rel="stylesheet" href="{kit}/coral-book-4d.css">
  <script type="importmap">{imports}</script>
</head>
<body>
  <main id="book"{'' if katex else ' data-math="plain"'}></main>
  <script type="module">
    import {{ mountCoralBook }} from '{kit}/coral-book-4d.js';
    import {{ book }} from './book.js';
    window.coralBook = mountCoralBook(document.querySelector('#book'), book);
  </script>
</body>
</html>
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target_dir", type=Path)
    parser.add_argument("--title", default="三节点之间的概率流")
    parser.add_argument("--profile", default="book",
                        help=argparse.SUPPRESS)
    parser.add_argument("--layout", choices=("auto", "coral-book", "primer-lesson", "fullbleed-hud", "split-bench", "ab-compare"),
                        default="auto", help=argparse.SUPPRESS)
    appearance = parser.add_mutually_exclusive_group()
    appearance.add_argument("--look", help=argparse.SUPPRESS)
    appearance.add_argument("--skin", help=argparse.SUPPRESS)
    vendor_group = parser.add_mutually_exclusive_group()
    vendor_group.add_argument("--with-vendor", action="store_true", help="Copy the offline kit, fonts and Three.js runtime")
    vendor_group.add_argument("--vendor-base", help="Three.js vendor URL relative to the bench (defaults to the repository's shared vendor)")
    parser.add_argument("--no-katex", action="store_true", help="Use plain-text equations and omit offline KaTeX assets")
    parser.add_argument("--serve", action="store_true", help="Start a local HTTP preview server after scaffolding")
    parser.add_argument("--port", type=int, default=8092, help="Port for --serve (default: 8092)")
    parser.add_argument("--legacy", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not args.legacy and (args.profile != "book" or args.look is not None or args.skin is not None
                            or args.layout not in {"auto", "coral-book"}):
        parser.error("The current style is locked to CoralBook 4D (Coral-Hatched Architectural Print).")
    profile = PROFILE_ALIASES.get(args.profile, args.profile)
    if profile not in PROFILES:
        parser.error("--profile must be book, lesson, or workbench")
    layout = PROFILE_LAYOUTS[profile] if args.layout == "auto" else args.layout
    requested_look = args.look or args.skin or "tactile"
    look = LOOK_ALIASES.get(requested_look, requested_look)
    if look not in LOOKS:
        parser.error("--look must be tactile or studio")
    skin = LOOKS[look]
    runtime_profile = args.profile if args.profile in PROFILE_ALIASES else RUNTIME_PROFILES[profile]
    target = args.target_dir.resolve()
    repo_root = REPO_ROOT.resolve()
    if not args.with_vendor and not target.is_relative_to(repo_root):
        parser.error("Targets outside the repository require --with-vendor to include the local Kit")
    try:
        kit = "./kit" if args.with_vendor else relative_url(repo_root / "kit", target)
        vendor = "./vendor" if args.with_vendor else (
            args.vendor_base or relative_url(repo_root / "examples" / "shared" / "vendor", target)
        )
    except ValueError as exc:
        parser.error(f"Cannot make relative asset URLs ({exc}). Use --with-vendor.")
    vendor_url = urlsplit(vendor)
    if args.serve and args.vendor_base and not (vendor_url.scheme or vendor_url.netloc):
        vendor_path = unquote(vendor_url.path)
        local_vendor = ((repo_root / vendor_path.lstrip("/")) if vendor_path.startswith("/")
                        else (target / vendor_path)).resolve()
        if not local_vendor.is_relative_to(repo_root) or not (local_vendor / "three/three.webgpu.js").is_file():
            parser.error("--serve requires --vendor-base to resolve to Three.js inside the repository or to an absolute URL")
    if not (vendor_url.scheme or vendor.startswith(("./", "../", "/"))):
        vendor = f"./{vendor}"
    vendor = vendor.rstrip("/")
    if layout == "coral-book":
        files = {
            "index.html": make_book_html(args.title, kit, vendor, katex=not args.no_katex),
            "book.js": book_content(args.title, not args.no_katex),
            "stage.js": BOOK_STAGE.replace("KIT_PATH", kit),
        }
    elif layout == "primer-lesson":
        files = {
            "index.html": make_html(args.title, layout, skin, kit, vendor, katex=not args.no_katex),
            "main.js": PRIMER_MAIN.replace("PROFILE", json.dumps(runtime_profile)),
            "model.js": PRIMER_MODEL,
            "lesson-data.js": PRIMER_LESSON_DATA.replace("TITLE_JSON", json.dumps(args.title, ensure_ascii=False)),
            "lesson.md": PRIMER_LESSON_MD.format(title=args.title),
            "styles.css": "/* Lesson-specific overrides on top of kit/primer-lesson.css */\n",
        }
    else:
        files = {
            "index.html": make_html(args.title, layout, skin, kit, vendor, katex=not args.no_katex),
            "main.js": MAIN.replace("PROFILE", json.dumps(runtime_profile)),
            "model.js": MODEL.replace("DEFAULT_ROTOR_SPEED", str(DEFAULT_ROTOR_SPEED)),
            "styles.css": STYLES,
        }
    reserved = list(files)
    if args.with_vendor:
        reserved.extend(["kit", "vendor"])
        if layout != "coral-book":
            reserved.append("primitives")
    for name in reserved:
        if (target / name).exists() or (target / name).is_symlink():
            parser.error(f"Refusing to overwrite {target / name}")
    created_dirs = []
    published = []
    try:
        missing = []
        for directory in (target, *target.parents):
            if directory.exists():
                break
            missing.append(directory)
        for directory in reversed(missing):
            directory.mkdir()
            created_dirs.append(directory)
        with tempfile.TemporaryDirectory(prefix=".dimensify-", dir=target) as staging:
            staged = Path(staging)
            if args.with_vendor:
                setup_cmd = [sys.executable, "-B", str(repo_root / "scripts/setup_vendor.py"), staging]
                if layout != "coral-book":
                    setup_cmd.append("--no-legacy")
                if args.no_katex:
                    setup_cmd.append("--no-katex")
                subprocess.run(setup_cmd, check=True)
                for source in (repo_root / "kit").iterdir():
                    if layout == "coral-book" and source.name not in {"coral-book-4d.js", "coral-book-4d.css"}:
                        continue
                    if source.suffix in {".js", ".css", ".ts"}:
                        shutil.copy2(source, staged / "kit" / source.name)
                kit_vendor = repo_root / "kit" / "vendor"
                if layout == "coral-book" and kit_vendor.is_dir():
                    shutil.copytree(kit_vendor, staged / "kit" / "vendor", dirs_exist_ok=True)
                if layout != "coral-book":
                    (staged / "primitives").mkdir()
                    for source in (repo_root / "primitives").glob("*.js"):
                        shutil.copy2(source, staged / "primitives" / source.name)
            for name, content in files.items():
                (staged / name).write_text(content, encoding="utf-8", newline="\n")
            for name in (*[name for name in reserved if name != "index.html"], "index.html"):
                destination = target / name
                if destination.exists() or destination.is_symlink():
                    raise FileExistsError(f"Refusing to overwrite {destination}")
                (staged / name).rename(destination)
                published.append(destination)
    except BaseException as exc:
        for entry in reversed(published):
            if entry.is_dir():
                shutil.rmtree(entry)
            else:
                entry.unlink()
        for directory in reversed(created_dirs):
            if not any(directory.iterdir()):
                directory.rmdir()
        if isinstance(exc, (OSError, subprocess.CalledProcessError)):
            parser.error(f"Could not scaffold {target}: {exc}")
        raise
    print(f"Created {target / 'index.html'}")
    if args.serve:
        serve_root = target
        url_path = ""
        if not args.with_vendor:
            rel = target.relative_to(repo_root).as_posix()
            serve_root = repo_root
            url_path = "" if rel == "." else f"{quote(rel, safe='/')}/"
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(serve_root))
        server = http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler)
        port = server.server_address[1]
        print(f"Serving {serve_root} at http://127.0.0.1:{port}/{url_path} (Ctrl+C to stop)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.server_close()


if __name__ == "__main__":
    main()
