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


def relative_url(path, target):
    url = quote(Path(os.path.relpath(path, target)).as_posix(), safe="/")
    return url if url.startswith("../") else f"./{url}"


BOOK_STAGE = """import * as THREE from 'three';
import {
  createCoralStage, createTextPlate, ramp,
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


export function createStage(host, handlers = {}) {
  let selected = -1;
  let params = { ...DEFAULTS };
  const stage = createCoralStage(host, { home: [0, 0.35, 0], offset: [5.8, 6.4, 8.8] });
  const box = new THREE.BoxGeometry();
  const cyl = new THREE.CylinderGeometry(0.42, 0.42, 1, 28);
  const paperMat = stage.material('paper');
  const puckMat = stage.material('puck');
  const platform = stage.solid(stage.scene, box, paperMat);
  platform.position.set(0, -0.26, 0);
  platform.scale.set(6.9, 0.24, 2.7);

  const tiles = NODES.map((n, i) => {
    const group = new THREE.Group();
    group.position.set(n.x, 0, n.z);
    stage.scene.add(group);
    const tile = stage.solid(group, box, paperMat);
    tile.position.y = 0.06;
    tile.scale.set(1.85, 0.40, 1.85);
    const bar = stage.bar({ parent: group, geom: box, paint: paperMat, x: .10, z: -.18, width: .76, gain: 1.65 });
    tile.userData.state = bar.mesh.userData.state = i;
    const label = createTextPlate(n.label, { anisotropy: stage.renderer.capabilities.getMaxAnisotropy() });
    label.position.set(-0.42, 0.275, 0.56);
    group.add(label);
    return { group, tile, bar };
  });

  stage.pick(tiles.flatMap(t => [t.tile, t.bar.mesh]), {
    onHover: obj => handlers.onHoverState?.(obj?.userData.state ?? -1),
    onSelect: obj => handlers.onSelectState?.(obj.userData.state),
  });
  const pos = new THREE.Vector3();
  const routes = [[0, 1], [1, 2]].map(([a, b]) => {
    const p = NODES[a], q = NODES[b];
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(p.x + .10, .26, p.z - .18),
      new THREE.Vector3((p.x + q.x) / 2, 2.25, 0),
      new THREE.Vector3(q.x + .10, .26, q.z - .18),
    );
    return { curve, arc: stage.arc(curve), carrier: stage.carrier(cyl, { paint: puckMat, height: .42 }) };
  });

  const board = {
    stage,
    get cameraMoving() { return stage.cameraMoving; },
    get active() { return stage.active; },
    view: name => stage.view(name),
    setCamera: pose => stage.setCamera(pose),
    getCamera: () => stage.getCamera(),
    theme: dark => stage.theme(dark),
    draw(frame, now, changed) {
      const moved = stage.stepCamera(now);
      if (!changed && !moved) return false;
      tiles.forEach((t, i) => {
        const m = frame.mass[i], b = frame.base[i];
        t.group.position.y = i > 0 && frame.loads[i - 1] > 0 ? frame.dip : 0;
        t.bar.update(m, b, .26);
      });
      routes.forEach(({ curve, arc, carrier }, i) => {
        const top = k => 1.65 * frame.mass[k] + tiles[k].group.position.y;
        arc.update(frame.draw, frame.loads[i] ? frame.opacity : 0, top(i), top(i + 1));
        const size = Math.cbrt(frame.transit * frame.loads[i]);
        curve.getPointAt(frame.flight, pos);
        pos.y += THREE.MathUtils.lerp(top(i), top(i + 1), frame.flight) + .21 * size;
        carrier.update(pos, size, .26);
      });
      stage.render();
      const notes = [];
      if (selected >= 0) {
        const node = NODES[selected];
        notes.push({ pos: [node.x, .55 + 1.65 * frame.mass[selected], node.z],
          text: node.id + ' · 柱中份额 ' + Number(frame.mass[selected].toPrecision(15)) });
      }
      notes.push({ pos: frame.notePos, text: frame.note, alpha: frame.noteAlpha });
      stage.projectNotes(notes);
      return true;
    },
  };

  return {
    duration: DURATION, board,
    select(i) { selected = i; },
    get snapshot() { return distribution(params); },
    setParams(patch) { params = { ...params, ...patch }; },
    evaluate: (t, action, ghost) => evaluateStep(t, params, ghost),
    dispose() { stage.dispose(); },
  };
}
"""

SECTION_LOOP_STAGE = """import * as THREE from 'three';
import { createCoralStage, ramp } from 'KIT_PATH/coral-book-4d.js';

export const DURATION = 2;
export const DEFAULTS = { freqHz: 1.5, phaseDeg: 0 };
export const PARAM_BOUNDS = { freqHz: [0.5, 3.0], phaseDeg: [0, 180] };
const PHASES = ['波源起振', '空间传播', '相干叠加', '包络读数'];
const WAVE_SPEED_CM_S = 12.0;

export function waveDisplacementCm(xCm, u, freqHz, phaseDeg = 0, twoSources = false) {
  const lambdaCm = WAVE_SPEED_CM_S / freqHz;
  const k = (2 * Math.PI) / lambdaCm;
  const omega = 2 * Math.PI * u;
  const y1 = 0.55 * Math.sin(k * xCm - omega);
  if (!twoSources) return y1;
  const phi = (phaseDeg * Math.PI) / 180;
  const y2 = 0.55 * Math.sin(k * xCm - omega + phi);
  return 0.5 * (y1 + y2);
}

export function evaluateStep(time, params = DEFAULTS, ghost = false) {
  const freqHz = Math.max(0.5, Math.min(3.0, Number.isFinite(params.freqHz) ? params.freqHz : DEFAULTS.freqHz));
  const phaseDeg = Math.max(0, Math.min(180, Number.isFinite(params.phaseDeg) ? params.phaseDeg : DEFAULTS.phaseDeg));
  const step = Math.min(DURATION - 1, Math.max(0, Math.floor(time >= DURATION ? DURATION - 1 : time)));
  const u = time >= DURATION ? 1 : time - step;
  const phase = u < 0.22 ? 0 : u < 0.65 ? 1 : u < 0.82 ? 2 : 3;
  const lambdaCm = WAVE_SPEED_CM_S / freqHz;
  const baseLambdaCm = WAVE_SPEED_CM_S / DEFAULTS.freqHz;
  const ampRatio = step === 0 ? 1 : Math.abs(Math.cos((phaseDeg * Math.PI) / 360));
  const baseAmpRatio = step === 0 ? 1 : Math.abs(Math.cos((DEFAULTS.phaseDeg * Math.PI) / 360));
  const note = step === 0
    ? `λ = ${lambdaCm.toFixed(1)} cm · f = ${freqHz.toFixed(2)} Hz`
    : `Δφ = ${Math.round(phaseDeg)}° · 合振幅比 ${ampRatio.toFixed(2)}`;
  let equation = step === 0
    ? `λ = v/f = ${WAVE_SPEED_CM_S.toFixed(0)}/${freqHz.toFixed(2)} → ${lambdaCm.toFixed(1)} cm`
    : `A/A₀ = |cos(Δφ/2)| = ${ampRatio.toFixed(3)}`;
  if (ghost && step === 0 && Math.abs(lambdaCm - baseLambdaCm) > 0.05) {
    const diff = lambdaCm - baseLambdaCm;
    equation += ` ｜ 对照 ${baseLambdaCm.toFixed(1)} cm · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)} cm`;
  } else if (ghost && step === 1 && Math.abs(ampRatio - baseAmpRatio) > 1e-3) {
    const diff = ampRatio - baseAmpRatio;
    equation += ` ｜ 对照 ${baseAmpRatio.toFixed(3)} · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(3)}`;
  }
  return {
    step, u, phase, phaseName: PHASES[phase],
    params: { freqHz, phaseDeg },
    baseParams: { ...DEFAULTS },
    lambdaCm, ampRatio, ghostActive: Boolean(ghost),
    note, noteAlpha: 0.25 + 0.75 * ramp(u, 0.1, 0.45),
    notePos: [0, 1.55, 0],
    equation,
    readout: step === 0
      ? `波速 12.0 cm/s · 波长 ${lambdaCm.toFixed(1)} cm`
      : `相位差 ${Math.round(phaseDeg)}° · 合振幅比 ${ampRatio.toFixed(2)}`,
    summaryRows: [
      { metric: `${lambdaCm.toFixed(1)} cm`, base: `${baseLambdaCm.toFixed(1)} cm`, param: `${freqHz.toFixed(2)} Hz` },
      { metric: ampRatio.toFixed(3), base: baseAmpRatio.toFixed(3), param: `${Math.round(phaseDeg)}°` },
    ],
  };
}

export function createStage(host, handlers = {}) {
  const stage = createCoralStage(host, {
    home: [0, 0.45, 0],
    offset: [5.6, 5.2, 8.6],
    ariaLabel: '机械波与相干叠加三维实验台',
    onOrbitStart: handlers.onOrbitStart,
  });
  stage.compass({ mode: 'axes', labels: ['x', 'y', 'z'] });
  const box = new THREE.BoxGeometry();
  const basePlate = stage.solid(stage.scene, box, stage.material('paper'));
  basePlate.position.set(0, -0.25, 0);
  basePlate.scale.set(6.4, 0.24, 3.2);

  const waveSurf = stage.surface({
    nx: 48, nz: 16, xRange: [-2.8, 2.8], zRange: [-1.2, 1.2],
    parent: stage.scene, paint: stage.material({ preset: 'paper', space: 'world', contourStep: 0.2 }),
  });
  const frontRibbon = stage.ribbon({ segments: 96, parent: stage.scene, color: '#E05A47', opacity: 0.95, fillOpacity: 0.28 });
  const ghostRibbon = stage.ribbon({ segments: 96, parent: stage.scene, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.72, fillOpacity: 0.14 });

  let params = { ...DEFAULTS };
  let currentStep = 0;

  return {
    duration: DURATION,
    stepDuration: 1,
    board: {
      stage,
      get cameraMoving() { return stage.cameraMoving; },
      get active() { return stage.active; },
      view: name => stage.view(name),
      theme: dark => stage.theme(dark),
      draw(frame, now, changed) {
        const moved = stage.stepCamera(now);
        if (!changed && !moved) return false;
        currentStep = frame.step;
        const twoSources = frame.step === 1;
        waveSurf.update(x => 0.35 + waveDisplacementCm(x * 4, frame.u, frame.params.freqHz, frame.params.phaseDeg, twoSources));
        frontRibbon.update(
          s => {
            const x = -2.8 + 5.6 * s;
            return [x, 0.35 + waveDisplacementCm(x * 4, frame.u, frame.params.freqHz, frame.params.phaseDeg, twoSources), 1.26];
          },
          s => [-2.8 + 5.6 * s, 0.35, 1.26],
          0.95,
        );
        ghostRibbon.update(
          s => {
            const x = -2.8 + 5.6 * s;
            return [x, 0.35 + waveDisplacementCm(x * 4, frame.u, frame.baseParams.freqHz, frame.baseParams.phaseDeg, twoSources), 1.28];
          },
          s => [-2.8 + 5.6 * s, 0.35, 1.28],
          frame.ghostActive ? 0.72 : 0,
        );
        stage.render();
        stage.projectNotes([
          { pos: frame.notePos, text: frame.note, alpha: frame.noteAlpha },
          { pos: [-2.6, 0.75, 1.26], text: '波源入口', kind: 'pin' },
        ]);
        return true;
      },
    },
    get snapshot() { return evaluateStep(currentStep, params, false); },
    get baselineSnapshot() { return evaluateStep(currentStep, DEFAULTS, false); },
    getParams() { return { ...params }; },
    setParams(patch) { params = { ...params, ...patch }; },
    evaluate: (t, _action, ghost) => evaluateStep(t, params, ghost),
    dispose() { stage.dispose(); },
  };
}
"""

SECTION_LOOP_CONTENT = r"""import { createStage, DEFAULTS, waveDisplacementCm } from './stage.js';

export const book = {
  title: TITLE_JSON,
  breadcrumb: '单节循环模板 · 物理与机制',
  source: '波速 v = 12.0 cm/s（真实物理单位单源驱动）',
  intro: '每节聚焦单一物理机制：开启播放后在当前节内连续循环演进，通过实测单位与对照基准验证核心规律。',
  createStage,
  timeMode: 'section-loop',
  trackLabel: '本节循环',
  chartDefaultOpen: false,
  tickLabels: ['0 行波', '1 叠加', '2 终态'],
  legend: [
    { key: 'pillar', label: '三维波面' },
    { key: 'transit', label: '前缘振幅剖面' },
  ],
  presets: [
    { label: '基准频率 1.5 Hz', section: 'wave', patch: { freqHz: 1.5 }, ghost: false, active: s => Math.abs(s.params.freqHz - 1.5) < 1e-3 },
    { label: '倍频 3.0 Hz', section: 'wave', patch: { freqHz: 3.0 }, ghost: true, active: s => Math.abs(s.params.freqHz - 3.0) < 1e-3 },
    { label: '同相加强 0°', section: 'superpose', patch: { phaseDeg: 0 }, ghost: false, active: s => s.params.phaseDeg === 0 },
    { label: '反相相消 180°', section: 'superpose', patch: { phaseDeg: 180 }, ghost: true, active: s => s.params.phaseDeg === 180 },
  ],
  chart(snap, baseSnap, ghost) {
    const xs = Array.from({ length: 49 }, (_, i) => -11.2 + (22.4 * i) / 48);
    if (snap.step === 0) {
      return {
        title: '行波瞬时波形 y(x)',
        xAxis: { label: '传播距离 x (cm)', ticks: ['-11', '-5.5', '0', '5.5', '11'] },
        yAxis: { min: -0.7, max: 0.7 },
        scrub: 'none',
        series: [{
          label: '当前波形',
          values: xs.map(x => waveDisplacementCm(x, snap.u, snap.params.freqHz, 0, false)),
          baseValues: ghost && baseSnap ? xs.map(x => waveDisplacementCm(x, snap.u, baseSnap.params.freqHz, 0, false)) : null,
          color: 'var(--stripe)',
        }],
      };
    }
    const phis = Array.from({ length: 37 }, (_, i) => i * 5);
    return {
      title: '相干合振幅比 A/A₀(Δφ)',
      xAxis: { label: '相位差 Δφ（拖动调节）', ticks: ['0°', '45°', '90°', '135°', '180°'] },
      yAxis: { min: 0, max: 1.05 },
      scrub: { param: 'phaseDeg', min: 0, max: 180, step: 5 },
      markerValue: snap.params.phaseDeg,
      series: [{
        label: 'A / A₀',
        values: phis.map(deg => Math.abs(Math.cos((deg * Math.PI) / 360))),
        baseValues: ghost && baseSnap ? phis.map(() => Math.abs(Math.cos((baseSnap.params.phaseDeg * Math.PI) / 360))) : null,
        color: 'var(--stripe)',
      }],
    };
  },
  sections: [
    {
      id: 'wave', number: '1.1', title: '简谐行波与波长关系',
      figure: '沿 x 轴传播的简谐行波（面向相机前缘剖面）', guide: '拖动旋转 · 点击播放观察波面连续传播',
      time: 0.35, timeRange: [0, 0.999],
      compass: { mode: 'axes', labels: ['x', 'y', 'z'] },
      relation: { kind: 'parallel' },
      html: String.raw`<p>在波速 \(v=12.0\,\mathrm{cm/s}\) 恒定的均匀介质中，频率 \(f\) 决定空间波长 \(\lambda=v/f\)，行波方程为 \(y(x,t)=A\sin(kx-\omega t)\)。</p>
      <aside class="cb-definition"><strong>波长与频率定量关系</strong>
      \[\lambda = \frac{v}{f},\qquad k = \frac{2\pi}{\lambda}.\]
      <p>调节 <label class="cb-slider">频率 f <input data-param="freqHz" type="range" min="0.5" max="3.0" step="0.1" value="1.5"><output>1.50 Hz</output></label>，当前波长约为 <span data-live="lambda">8.0 cm</span>。</p></aside>`,
    },
    {
      id: 'superpose', number: '1.2', title: '同频相干叠加与反相相消',
      figure: '双波源等幅叠加与相位差调制', guide: '调节 Δφ 观察相长与完全相消',
      time: 1.35, timeRange: [1, 2.0],
      compass: { mode: 'axes', labels: ['x', 'y', 'z'] },
      relation: { kind: 'derives', from: '1.1', carriesOver: '保持同波速与频率', adds: '叠加相位差 Δφ 调制合振幅' },
      html: String.raw`<p>两列同频等幅行波叠加后，合振幅由相位差 \(\Delta\phi\) 唯一决定：</p>
      \[A_{\text{合}} = 2A_0\left|\cos\frac{\Delta\phi}{2}\right|.\]
      <aside class="cb-predict" data-predict="phase" data-answer="1"><strong>概念检查 · 相消条件</strong>
      <p>当两列等幅波相位差 \(\Delta\phi = 180^\circ\) 时，合振幅比 \(A/A_0\) 为多少？</p>
      <div class="cb-predict-opts"><button type="button" data-opt="0">1.000（完全加强）</button><button type="button" data-opt="1">0.000（完全相消）</button></div>
      <div class="cb-predict-feedback" hidden></div></aside>
      <p>拖动滑块 <label class="cb-slider">相位差 Δφ <input data-param="phaseDeg" type="range" min="0" max="180" step="5" value="0"><output>0°</output></label> 对比不同相位下的前缘波形。</p>
      <div class="cb-table" role="region" aria-labelledby="wave-table-caption" tabindex="0">
        <table data-table="distribution">
          <caption id="wave-table-caption">表 1.1　实验定量读数核验</caption>
          <thead><tr><th>实验节</th><th>物理量（单位）</th><th>输入参数</th><th>当前值</th><th>对照值</th></tr></thead>
          <tbody>
            <tr><th><button type="button" data-step="0">1.1 行波</button></th><td>波长 λ (cm)</td><td></td><td></td><td></td></tr>
            <tr><th><button type="button" data-step="1">1.2 叠加</button></th><td>合振幅比 A/A₀</td><td></td><td></td><td></td></tr>
          </tbody>
        </table>
      </div>`,
    },
  ],
  bind(reader, api) {
    const sliders = [...reader.querySelectorAll('[data-param]')];
    const rows = [...reader.querySelectorAll('[data-table="distribution"] tbody tr')];
    const lambdaLive = reader.querySelector('[data-live="lambda"]');
    let prev = -1;
    reader.addEventListener('input', e => {
      const k = e.target.dataset.param;
      if (!k) return;
      const v = Number(e.target.value);
      api.setParams({ [k]: v });
      api.setGhost(true);
    });
    reader.addEventListener('click', e => {
      const b = e.target.closest('button');
      const pred = e.target.closest('[data-predict]');
      if (pred && b?.dataset.opt !== undefined) {
        const ok = Number(b.dataset.opt) === Number(pred.dataset.answer);
        for (const opt of pred.querySelectorAll('[data-opt]')) opt.setAttribute('aria-pressed', String(opt === b));
        const fb = pred.querySelector('.cb-predict-feedback');
        fb.hidden = false;
        fb.className = 'cb-predict-feedback ' + (ok ? 'is-ok' : '');
        fb.innerHTML = `${ok ? '✓ 正确：' : '↺ 解析：'}Δφ = 180° 时 cos(90°) = 0，两波完全抵消。 <button type="button" class="cb-predict-verify">▶ 在右图验证</button>`;
        fb.querySelector('.cb-predict-verify').onclick = () => {
          api.setParams({ phaseDeg: 0 });
          api.setGhost(true);
          api.goToStep(1);
          setTimeout(() => api.setParams({ phaseDeg: 180 }), 250);
        };
        return;
      }
      const row = e.target.closest('[data-table="distribution"] tbody tr');
      if (row) api.goToStep(row.sectionRowIndex);
    });
    return {
      refresh(snap, meta) {
        for (const s of sliders) {
          const k = s.dataset.param;
          const v = snap.params[k];
          if (document.activeElement !== s) s.value = String(v);
          s.nextElementSibling.value = k === 'phaseDeg' ? `${Math.round(v)}°` : `${Number(v).toFixed(2)} Hz`;
        }
        if (lambdaLive) lambdaLive.textContent = `${snap.lambdaCm.toFixed(1)} cm`;
        rows.forEach((tr, i) => {
          const r = snap.summaryRows[i];
          tr.cells[2].textContent = r.param;
          tr.cells[3].textContent = r.metric;
          tr.cells[4].textContent = meta?.ghost ? r.base : '—';
        });
      },
      time(t) {
        const k = Math.min(1, Math.floor(t >= 1.999 ? 1 : t));
        if (k === prev) return;
        rows[prev]?.removeAttribute('aria-current');
        rows[k]?.setAttribute('aria-current', 'step');
        prev = k;
      },
    };
  },
};
"""

BOOK_CONTENT = r"""import { createStage } from './stage.js';

export const book = {
  title: TITLE_JSON,
  breadcrumb: '第 1 章 · 交互精读',
  source: '初始条件　A = 1，B = 0，C = 0',
  intro: '一份质量从 A 出发，每一步都有一部分向右转移。两步后，为什么中间节点 B 可能比终点 C 积累得更多？',
  createStage,
  initialPhaseLabel: '00 初始状态',
  ghostLabel: '显示对照',
  ghostLegend: '对照参考',
  legend: [
    { key: 'pillar', label: '节点状态' },
    { key: 'transit', label: '转移中' },
  ],
  tickLabels: ['t=0', 't=1', 't=2'],
  sections: [
    {
      id: 'setup', number: '1.1', title: '结构与变量定义', figure: '三节点传递结构',
      guide: '拖动旋转 · 滚轮缩放', time: 0,
      relation: { kind: 'parallel' },
      html: String.raw`<p>用向量 \(d_k=(d_k(A), d_k(B), d_k(C))\) 表示第 \(k\) 拍三个节点承载的份额。A 和 B 每步把现有份额的比例 r 传给右邻，其余留在原地。C 收下所有到达的份额。</p>
      <p class="cb-chips"><button class="cb-chip" data-state="0">A</button><button class="cb-chip" data-state="1">B</button><button class="cb-chip" data-state="2">C</button></p>
      <aside class="cb-definition"><strong>定义 1.1　单步转移比例</strong>
      \[d_{k+1}(B)=r\,d_k(A)+(1-r)\,d_k(B),\qquad r\in[0.1,1].\]
      <p>拖动行内滑块 <label class="cb-slider">传递率 r <input data-param="rate" type="range" min="0.1" max="1" step="0.05" value="0.7"><output>0.70</output></label> 并开启右侧「显示对照」，即可在同一时刻对照 \(r=0.70\) 时的分布变化。</p></aside>`,
    },
    {
      id: 'flow', number: '1.2', title: '时间过程与数值核验', figure: '单步转移过程（画弧→跃迁→回弹→起柱）',
      guide: '点击表中任意时刻播放演化过程', time: 1.45,
      relation: { kind: 'derives', from: '1.1', carriesOver: '保留三节点结构', adds: '展开两步转移与数值核验' },
      html: String.raw`<p>两步后，恰好移动一次有两种次序：先走后留，或先留后走。因此 \(d_2(B)=2r(1-r)\)，而两次都移动才会到达 C，故 \(d_2(C)=r^2\)。当 \(r=2/3\) 时两者相等。拖回飞行中段，柱中与转移中的份额之和始终为 1。</p>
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
    const chips = [...reader.querySelectorAll('[data-state]')];
    let pinned = -1;
    for (const chip of chips) chip.onclick = () => {
      const idx = Number(chip.dataset.state);
      pinned = pinned === idx ? -1 : idx;
      api.select(pinned);
    };
    let prev = -1;
    return {
      state(index) {
        chips.forEach((chip, i) => chip.setAttribute('aria-pressed', i === index));
      },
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


def book_content(title, katex, time_mode="cumulative"):
    content = SECTION_LOOP_CONTENT if time_mode == "section-loop" else BOOK_CONTENT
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
  <title>{title_html} · Dimensify</title>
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


def make_filmbook_html(title, kit, vendor, *, katex=True):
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
  <title>{title_html} · Dimensify FilmBook</title>
  <link rel="icon" href="data:,">{katex_link}
  <link rel="stylesheet" href="{kit}/film-book.css">
  <script type="importmap">{imports}</script>
</head>
<body>
  <main id="app"></main>
  <script type="module">
    import {{ mountFilmBook }} from '{kit}/film-book.js';
    import {{ filmBook }} from './book.js';
    window.filmBook = mountFilmBook(document.querySelector('#app'), filmBook);
  </script>
</body>
</html>
"""


FILMBOOK_STAGE = BOOK_STAGE.replace(
    "export function createStage(host, handlers = {}) {",
    "export function createCoralThreeStage(host, handlers = {}) {",
) + """
export function createFilmStage(host, handlers = {}) {
  const inner = createCoralThreeStage(host, handlers);
  let lastFrame = null;
  let lastKey = '';
  function keyOf(params) {
    return Number(params.rate ?? DEFAULTS.rate).toFixed(4);
  }
  return {
    get snapshot() { return inner.snapshot; },
    get cameraMoving() { return inner.board.cameraMoving; },
    get active() { return inner.board.active; },
    onNeedFrame(fn) { return inner.board.stage.onNeedFrame(fn); },
    renderFrame({ time = 0, params = {}, ghost = false, selected = -1, camera = null, now = performance.now() }) {
      const k = keyOf(params);
      if (k !== lastKey) {
        inner.setParams({ rate: Number(params.rate ?? DEFAULTS.rate) });
        lastKey = k;
      }
      inner.select(selected);
      const frame = inner.evaluate(time, null, ghost);
      lastFrame = frame;
      if (camera) inner.board.setCamera(camera);
      inner.board.draw(frame, now, true);
      return frame;
    },
    stepIdle(now) { return Boolean(lastFrame && inner.board.draw(lastFrame, now, false)); },
    view(name) { inner.board.view(name); },
    setTheme(dark) { inner.board.theme(dark); },
    dispose() { inner.dispose(); },
  };
}
"""


FILMBOOK_CONTENT = r"""import { ramp } from 'KIT_PATH/coral-book-4d.js';
import { createFilmStage } from './stage.js';

const mix = (a, b, t) => a + (b - a) * t;
const HOME_CAM = { target: [0, 0.35, 0], phi: 0.996, theta: 0.583, zoom: 1.0 };

function beatBlock(id, tag, body) {
  return `<div class="fb-beat-block" data-beat="${id}">
    <div class="fb-beat-bar"><span class="fb-beat-tag">${tag}</span>
    <button type="button" class="fb-play-beat" data-jump-beat="${id}">▶ 播放本段</button></div>${body}</div>`;
}

export const filmBook = {
  title: TITLE_JSON,
  breadcrumb: '第 1 章 · 动态讲解',
  source: '初始条件　A = 1，B = 0，C = 0',
  intro: '一份质量从 A 出发，每一步都有一部分向右转移。按下播放，观察质量如何依次流过 B 与 C。',
  createStage: createFilmStage,
  beats: [
    {
      id: 'setup', section: 'setup', shortTitle: '初始结构', title: '三节点与初始质量', duration: 5,
      direct(p) {
        const orbit = ramp(p, 0, 1);
        return {
          modelTime: 0,
          params: { rate: 0.7 },
          selected: p > 0.1 ? 0 : -1,
          camera: { ...HOME_CAM, theta: mix(0.32, HOME_CAM.theta, orbit), zoom: mix(0.95, 1.04, orbit) },
          overlay: {
            formula: String.raw`d_0 = (1, 0, 0),\quad r = 0.70`,
            caption: '全部初始份额集中于节点 A；每步把比例 r 向右传给相邻节点',
          },
        };
      },
    },
    {
      id: 'rate-sweep', section: 'setup', shortTitle: '参数对比', title: '调节传递率 r 与默认对照', duration: 6,
      direct(p) {
        const r = Number(mix(0.7, 0.35, ramp(p, 0.15, 0.75)).toFixed(2));
        return {
          modelTime: mix(0, 1, ramp(p, 0.05, 0.85)),
          params: { rate: r },
          ghost: true,
          camera: { ...HOME_CAM, phi: mix(HOME_CAM.phi, 0.84, ramp(p, 0, 0.5)), zoom: 1.06 },
          overlay: {
            formula: String.raw`d_{k+1}(B)=r\,d_k(A)+(1-r)\,d_k(B),\quad r=${r.toFixed(2)}`,
            caption: '开启对照参考，可在同一时刻对照 r = 0.70 与当前参数的分布差异',
          },
        };
      },
    },
    {
      id: 'two-step', section: 'flow', shortTitle: '两步展开', title: '两步转移与过程核验', duration: 7,
      direct(p) {
        const t = mix(0, 2, ramp(p, 0.05, 0.95));
        return {
          modelTime: t,
          params: { rate: 0.7 },
          ghost: false,
          camera: { ...HOME_CAM, phi: mix(0.84, HOME_CAM.phi, ramp(p, 0, 0.3)), theta: mix(HOME_CAM.theta, 0.45, ramp(p, 0, 1)) },
          overlay: {
            formula: String.raw`d_2(B)=2r(1-r),\quad d_2(C)=r^2`,
            caption: '先展开弧线、再跃迁飞行、落地回弹后增长柱体——总份额始终守恒为 1',
          },
        };
      },
    },
  ],
  sections: [
    {
      id: 'setup', number: '1.1', title: '结构与变量定义',
      html: [
        beatBlock('setup', '幕 01 · 00:00–00:05', String.raw`<p>用向量 \(d_k=(d_k(A), d_k(B), d_k(C))\) 表示第 \(k\) 拍三个节点承载的份额。</p>
        <p class="cb-chips"><button type="button" class="cb-chip" data-state="0">A</button><button type="button" class="cb-chip" data-state="1">B</button><button type="button" class="cb-chip" data-state="2">C</button></p>`),
        beatBlock('rate-sweep', '幕 02 · 00:05–00:11', String.raw`<aside class="cb-definition"><strong>定义 1.1　单步转移比例</strong>
        \[d_{k+1}(B)=r\,d_k(A)+(1-r)\,d_k(B),\qquad r\in[0.1,1].\]
        <p>拖动滑块 <label class="cb-slider">传递率 r <input data-param="rate" type="range" min="0.1" max="1" step="0.05" value="0.7"><output>0.70</output></label> 可手动接管舞台对比基线。</p></aside>`),
      ].join(''),
    },
    {
      id: 'flow', number: '1.2', title: '时间过程与数值核验',
      html: beatBlock('two-step', '幕 03 · 00:11–00:18', String.raw`<p>当 \(r=2/3\) 时，\(d_2(B)=2r(1-r)\) 与 \(d_2(C)=r^2\) 相等。</p>
      <div class="cb-table" role="region" aria-labelledby="distribution-caption" tabindex="0"><table data-table="distribution"><caption id="distribution-caption">表 1.1　各步分布</caption>
      <thead><tr><th>步数</th><th>A</th><th>B</th><th>C</th></tr></thead>
      <tbody><tr><th>k = 0</th><td></td><td></td><td></td></tr><tr><th>k = 1</th><td></td><td></td><td></td></tr><tr><th>k = 2</th><td></td><td></td><td></td></tr></tbody></table></div>`),
    },
  ],
  bind(column, api) {
    const rows = [...column.querySelectorAll('[data-table="distribution"] tbody tr')];
    const slider = column.querySelector('[data-param="rate"]');
    const chips = [...column.querySelectorAll('[data-state]')];
    let pinned = -1, prev = -1, lastSnap = null;
    column.addEventListener('input', e => {
      if (e.target === slider) {
        const val = Number(slider.value);
        slider.nextElementSibling.value = val.toFixed(2);
        api.overrideParams({ rate: val });
        api.overrideGhost(true);
      }
    });
    column.addEventListener('click', e => {
      const chip = e.target.closest('[data-state]');
      if (chip) {
        const idx = Number(chip.dataset.state);
        pinned = pinned === idx ? -1 : idx;
        api.selectState(pinned);
        return;
      }
      const row = e.target.closest('[data-table="distribution"] tbody tr');
      if (row) {
        const beat = api.beats.find(b => b.id === 'two-step');
        if (beat) api.seek(beat.start + (row.sectionRowIndex / 2) * beat.duration * 0.9 + 0.05);
      }
    });
    return {
      state(index) { chips.forEach((c, i) => c.setAttribute('aria-pressed', String(i === index))); },
      sync({ snapshot, modelTime }) {
        if (snapshot && snapshot !== lastSnap) {
          lastSnap = snapshot;
          if (document.activeElement !== slider) slider.value = String(snapshot.rate);
          slider.nextElementSibling.value = snapshot.rate.toFixed(2);
          rows.forEach((tr, k) => snapshot.dists[k].forEach((v, j) => {
            tr.cells[j + 1].textContent = v.toFixed(2);
            tr.cells[j + 1].classList.toggle('nonzero', v > 0);
          }));
        }
        const k = Math.min(rows.length - 1, Math.floor(modelTime));
        if (k !== prev) {
          rows[prev]?.removeAttribute('aria-current');
          rows[k]?.setAttribute('aria-current', 'step');
          prev = k;
        }
      },
    };
  },
};
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target_dir", type=Path)
    parser.add_argument("--title", default="三节点之间的概率流")
    parser.add_argument("--mode", choices=("coral", "filmbook"), default="coral", help="Runtime shell to scaffold (default: coral)")
    parser.add_argument("--time-mode", choices=("cumulative", "section-loop"), default="cumulative", help="CoralBook time model (default: cumulative)")
    vendor_group = parser.add_mutually_exclusive_group()
    vendor_group.add_argument("--with-vendor", action="store_true", help="Copy the offline kit, fonts and Three.js runtime")
    vendor_group.add_argument("--vendor-base", help="Three.js vendor URL relative to the bench (defaults to the repository's shared vendor)")
    parser.add_argument("--no-katex", action="store_true", help="Use plain-text equations and omit offline KaTeX assets")
    parser.add_argument("--serve", action="store_true", help="Start a local HTTP preview server after scaffolding")
    parser.add_argument("--port", type=int, default=8092, help="Port for --serve (default: 8092)")
    args = parser.parse_args()
    target = args.target_dir.resolve()
    repo_root = REPO_ROOT.resolve()
    if not args.with_vendor and not target.is_relative_to(repo_root):
        parser.error("Targets outside the repository require --with-vendor to include the local Kit")
    try:
        kit = "./kit" if args.with_vendor else relative_url(repo_root / "kit", target)
        vendor = "./vendor" if args.with_vendor else (
            args.vendor_base or relative_url(repo_root / "kit" / "vendor", target)
        )
    except ValueError as exc:
        parser.error(f"Cannot make relative asset URLs ({exc}). Use --with-vendor.")
    vendor_url = urlsplit(vendor)
    if args.serve and args.vendor_base and not (vendor_url.scheme or vendor_url.netloc):
        vendor_path = unquote(vendor_url.path)
        local_vendor = ((repo_root / vendor_path.lstrip("/")) if vendor_path.startswith("/")
                        else (target / vendor_path)).resolve()
        if not local_vendor.is_relative_to(repo_root) or not (local_vendor / "three/three.module.js").is_file():
            parser.error("--serve requires --vendor-base to resolve to Three.js inside the repository or to an absolute URL")
    if not (vendor_url.scheme or vendor.startswith(("./", "../", "/"))):
        vendor = f"./{vendor}"
    vendor = vendor.rstrip("/")
    if args.mode == "filmbook":
        files = {
            "index.html": make_filmbook_html(args.title, kit, vendor, katex=not args.no_katex),
            "book.js": FILMBOOK_CONTENT.replace("TITLE_JSON", json.dumps(args.title, ensure_ascii=False)).replace("KIT_PATH", kit),
            "stage.js": FILMBOOK_STAGE.replace("KIT_PATH", kit),
        }
    else:
        stage_src = SECTION_LOOP_STAGE if args.time_mode == "section-loop" else BOOK_STAGE
        files = {
            "index.html": make_book_html(args.title, kit, vendor, katex=not args.no_katex),
            "book.js": book_content(args.title, not args.no_katex, time_mode=args.time_mode),
            "stage.js": stage_src.replace("KIT_PATH", kit),
        }
    reserved = list(files)
    if args.with_vendor:
        reserved.extend(["kit", "vendor"])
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
                if args.no_katex:
                    setup_cmd.append("--no-katex")
                subprocess.run(setup_cmd, check=True)
                kit_files = ("coral-book-4d.js", "coral-book-4d.css", "index.d.ts")
                if args.mode == "filmbook":
                    kit_files = (*kit_files, "film-book.js", "film-book.css")
                for name in kit_files:
                    shutil.copy2(repo_root / "kit" / name, staged / "kit" / name)
                (staged / "kit/vendor").mkdir()
                shutil.copy2(repo_root / "kit/vendor/OrbitControls.js", staged / "kit/vendor")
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
