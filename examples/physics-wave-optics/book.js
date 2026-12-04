import { createStage } from './stage.js';
import {
  arThicknessNm, DEFAULTS, doubleSlitIntensity, doubleSlitSummary,
  LAMBDA_DIFF_UM, malusThreePolarizers, newtonDarkRingRadiusMm,
  singleSlitIntensity, sinc,
} from './model.js';
import { COVERAGE, GLOSSARY, SECTIONS_HTML } from './content.js';

export const book = {
  title: '波动光学：从薄膜干涉到三维偏振',
  breadcrumb: '西湖大学 · 大学物理 A（下）· Lecture 24',
  source: 'General Physics II · Chapter 35 · Interference, Diffraction, and Polarization',
  intro: '为什么单缝衍射在远屏形成明暗包络，双缝会让特定干涉级次“神秘消失”，而插入第三片 45° 偏振片又能让正交消光的光重新透射？拖动 3D 剖切面与偏振片转角，在真实三维空间中逐拍拆解波动光学。',
  createStage,
  timeMode: 'section-loop',
  trackLabel: '本节相位',
  initialPhaseLabel: '00 初始状态',
  ghostLabel: '显示对照',
  ghostLegend: '对照参考',
  sectionForTime: t => Math.min(3, Math.floor(t >= 3.999 ? 3 : t)),
  tickLabels: ['0 薄膜', '1 单缝', '2 双缝', '3 偏振', '4 终态'],
  glossary: GLOSSARY,
  coverage: COVERAGE,
  presets: [
    { label: '默认牛顿环', section: 'film', patch: { filmLambdaNm: 550, lensR: 2.0 }, ghost: false, time: 0.45, active: s => Math.abs(s.params.filmLambdaNm - 550) < 1e-3 && Math.abs(s.params.lensR - 2.0) < 1e-3 },
    { label: '蓝光 λ=450 nm', section: 'film', patch: { filmLambdaNm: 450 }, ghost: true, time: 0.45, active: s => Math.abs(s.params.filmLambdaNm - 450) < 1e-3 },
    { label: '大曲率 R=3.5 m', section: 'film', patch: { lensR: 3.5 }, ghost: true, time: 0.45, active: s => Math.abs(s.params.lensR - 3.5) < 1e-3 },

    { label: '默认单缝 a=1.40 μm', section: 'single', patch: { slitWidthUm: 1.40, probeSin: 0.25 }, ghost: false, time: 1.55, active: s => Math.abs(s.params.slitWidthUm - 1.40) < 1e-3 && Math.abs(s.params.probeSin - 0.25) < 1e-2 },
    { label: '缝宽减半 a=0.70 μm', section: 'single', patch: { slitWidthUm: 0.70 }, ghost: true, time: 1.55, active: s => Math.abs(s.params.slitWidthUm - 0.70) < 1e-3 },
    { label: '一级暗纹闭合 β=π', section: 'single', patch: { slitWidthUm: 1.40, probeSin: +(LAMBDA_DIFF_UM / 1.40).toFixed(4) }, ghost: false, time: 1.55, active: s => Math.abs(s.params.slitWidthUm - 1.40) < 1e-3 && Math.abs(s.params.probeSin - LAMBDA_DIFF_UM / 1.40) < 1e-2 },

    { label: '默认双缝 d/a=6', section: 'double', patch: { slitWidthUm: 1.40, slitRatio: 6.0 }, ghost: false, time: 2.55, active: s => Math.abs(s.params.slitWidthUm - 1.40) < 1e-3 && Math.abs(s.params.slitRatio - 6.0) < 1e-3 },
    { label: '作业 Q3 (d/a=4)', section: 'double', patch: { slitWidthUm: 0.70, slitRatio: 4.0 }, ghost: true, time: 2.55, active: s => Math.abs(s.params.slitWidthUm - 0.70) < 1e-3 && Math.abs(s.params.slitRatio - 4.0) < 1e-3 },
    { label: '密排双缝 d/a=3', section: 'double', patch: { slitWidthUm: 0.70, slitRatio: 3.0 }, ghost: true, time: 2.55, active: s => Math.abs(s.params.slitWidthUm - 0.70) < 1e-3 && Math.abs(s.params.slitRatio - 3.0) < 1e-3 },

    { label: '45° 最大复明', section: 'polar', patch: { midAngle: 45 }, ghost: false, time: 3.45, active: s => Math.round(s.params.midAngle) === 45 },
    { label: '正交消光 φ=0°', section: 'polar', patch: { midAngle: 0 }, ghost: true, time: 3.45, active: s => Math.round(s.params.midAngle) === 0 },
    { label: '30° 偏转', section: 'polar', patch: { midAngle: 30 }, ghost: true, time: 3.45, active: s => Math.round(s.params.midAngle) === 30 },
  ],
  activeConditions(s) {
    const p = s.params;
    const out = [];
    if (Math.abs(p.filmLambdaNm - DEFAULTS.filmLambdaNm) > 1) {
      out.push({ section: 'film', label: `λ=${Math.round(p.filmLambdaNm)} nm`, reset: { filmLambdaNm: DEFAULTS.filmLambdaNm } });
    }
    if (Math.abs(p.lensR - DEFAULTS.lensR) > 0.05) {
      out.push({ section: 'film', label: `R=${p.lensR.toFixed(1)} m`, reset: { lensR: DEFAULTS.lensR } });
    }
    if (Math.abs(p.slitWidthUm - DEFAULTS.slitWidthUm) > 1e-3) {
      out.push({ sections: ['single', 'double'], label: `a=${p.slitWidthUm.toFixed(2)} μm`, reset: { slitWidthUm: DEFAULTS.slitWidthUm } });
    }
    if (Math.abs(p.slitRatio - DEFAULTS.slitRatio) > 0.05) {
      out.push({ section: 'double', label: `d/a=${p.slitRatio.toFixed(1)}`, reset: { slitRatio: DEFAULTS.slitRatio } });
    }
    if (Math.abs(p.midAngle - DEFAULTS.midAngle) > 0.5) {
      out.push({ section: 'polar', label: `φ=${Math.round(p.midAngle)}°`, reset: { midAngle: DEFAULTS.midAngle } });
    }
    return out;
  },
  chart(snap, baseSnap, ghost) {
    if (snap.step === 0) {
      const lamVals = Array.from({ length: 25 }, (_, i) => 400 + (300 * i) / 24);
      return {
        title: '牛顿环第一暗环半径 r₁(λ)',
        xAxis: { label: '入射波长 λ (nm，拖动调节)', ticks: ['400', '500', '600', '700'] },
        yAxis: { min: 0.6, max: 1.8 },
        scrub: { param: 'filmLambdaNm', min: 400, max: 700, step: 5 },
        markerValue: snap.params.filmLambdaNm,
        series: [{
          label: 'r₁ (mm)',
          values: lamVals.map(lam => newtonDarkRingRadiusMm(1, snap.params.lensR, lam)),
          baseValues: ghost && baseSnap ? lamVals.map(lam => newtonDarkRingRadiusMm(1, baseSnap.params.lensR, lam)) : null,
          color: 'var(--stripe)',
        }],
      };
    }
    if (snap.step === 1) {
      const sines = Array.from({ length: 65 }, (_, i) => -0.95 + (1.90 * i) / 64);
      return {
        title: '单缝远屏相对光强 I(sinθ)',
        xAxis: { label: '衍射角正弦 sinθ（拖动探测相量螺旋）', ticks: ['-0.95', '-0.48', '0', '0.48', '0.95'] },
        yAxis: { min: 0, max: 1 },
        scrub: { param: 'probeSin', min: -0.95, max: 0.95, step: 0.01 },
        markerValue: snap.params.probeSin,
        series: [{
          label: '单缝光强',
          values: sines.map(s => singleSlitIntensity(s, snap.params.slitWidthUm, LAMBDA_DIFF_UM)),
          baseValues: ghost && baseSnap ? sines.map(s => singleSlitIntensity(s, baseSnap.params.slitWidthUm, LAMBDA_DIFF_UM)) : null,
          color: 'var(--stripe)',
        }],
      };
    }
    if (snap.step === 2) {
      const sines = Array.from({ length: 81 }, (_, i) => -1.0 + (2.0 * i) / 80);
      return {
        title: '双缝远屏相对光强 I(sinθ)',
        xAxis: { label: '衍射角正弦 sinθ', ticks: ['-1.0', '-0.5', '0', '0.5', '1.0'] },
        yAxis: { min: 0, max: 1 },
        scrub: 'none',
        series: [
          {
            label: '双缝光强',
            values: sines.map(s => doubleSlitIntensity(s, snap.params.slitWidthUm, snap.params.slitRatio, LAMBDA_DIFF_UM)),
            baseValues: ghost && baseSnap ? sines.map(s => doubleSlitIntensity(s, baseSnap.params.slitWidthUm, baseSnap.params.slitRatio, LAMBDA_DIFF_UM)) : null,
            color: 'var(--stripe)',
          },
          {
            label: '单缝包络',
            values: sines.map(s => singleSlitIntensity(s, snap.params.slitWidthUm, LAMBDA_DIFF_UM)),
            color: 'var(--ink)',
          },
        ],
      };
    }
    const angles = Array.from({ length: 37 }, (_, i) => i * 2.5);
    return {
      title: '三片偏振片透射率 I₃/I₀(φ)',
      xAxis: { label: '中间偏振片转角 φ（拖动调节）', ticks: ['0°', '30°', '45°', '60°', '90°'] },
      yAxis: { min: 0, max: 0.14 },
      scrub: { param: 'midAngle', min: 0, max: 90, step: 1 },
      markerValue: snap.params.midAngle,
      series: [{
        label: 'I₃ / I₀',
        values: angles.map(deg => malusThreePolarizers(deg).afterP3),
        baseValues: ghost && baseSnap ? angles.map(() => malusThreePolarizers(baseSnap.params.midAngle).afterP3) : null,
        color: 'var(--stripe)',
      }],
    };
  },
  sections: [
    {
      id: 'film',
      number: '24.1',
      title: '薄膜干涉、等厚/等倾条纹与牛顿环剖切',
      figure: '平凸透镜空气劈三维剖切与上下表面反射光路',
      guide: '拖动旋转并切至正视，观察封闭透镜底面与平板间的抛物面空气隙',
      time: 0.45,
      timeRange: [0, 0.999],
      phaseLabel: '等厚干涉光路',
      compass: { mode: 'axes', labels: ['r', 'e', 'z'] },
      relation: { kind: 'parallel' },
      legend: [
        { key: 'transit', label: '入射与上表面反射光' },
        { key: 'hazard', label: '下表面反射光（含半波损失）' },
        { key: 'pillar', label: '平凸透镜与平板剖切' },
      ],
      html: SECTIONS_HTML.film,
    },
    {
      id: 'single',
      number: '24.2',
      title: '单缝衍射波面与三维相量螺旋',
      figure: '三维连续波面、前向远屏光强与复相量螺旋',
      guide: '拖动 sinθ 探测远屏位置与相量螺旋闭合，或拖拽珊瑚球剖切波面',
      time: 1.55,
      timeRange: [1, 1.999],
      phaseLabel: '单缝波面传播',
      compass: { mode: 'axes', labels: ['x', 'I', 'y'] },
      relation: { kind: 'parallel' },
      legend: [
        { key: 'pillar', label: '三维衍射波面' },
        { key: 'transit', label: '远屏光强与相量螺旋' },
        { key: 'hazard', label: '狭缝挡板' },
      ],
      html: SECTIONS_HTML.single,
    },
    {
      id: 'double',
      number: '24.3',
      title: '双缝干涉调制与缺级（Assignment 09 Q3）',
      figure: '双缝三维波面叠加与前向远屏缺级包络',
      guide: '调节 d/a 观察双缝主极大如何滑过单缝零点形成缺级',
      time: 2.55,
      timeRange: [2, 2.999],
      phaseLabel: '双缝波面叠加',
      compass: { mode: 'axes', labels: ['x', 'I', 'y'] },
      relation: { kind: 'derives', from: '24.2', carriesOver: '沿用单缝 sinc²(β) 衍射包络与 λ=501.5 nm', adds: '插入中央隔板形成双缝，观察缺级与截止级次' },
      legend: [
        { key: 'transit', label: '双缝调制光强' },
        { key: 'pillar', label: '三维叠加波面与单缝包络' },
        { key: 'hazard', label: '狭缝与中央隔板' },
      ],
      html: SECTIONS_HTML.double,
    },
    {
      id: 'polar',
      number: '24.4',
      title: '横波三维矢量与三片偏振片复明',
      figure: '多方位自然光入射、E ⊥ B ⊥ k 右手定则与 P₂ 转角实操',
      guide: '直接在 3D 空间拖拽 P₂ 偏振片上的珊瑚球旋转 φ',
      time: 3.45,
      timeRange: [3, 4.0],
      phaseLabel: '横波三维传播',
      compass: { mode: 'axes', labels: ['k', 'E', 'B'] },
      relation: { kind: 'parallel' },
      legend: [
        { key: 'transit', label: '电场矢量 E' },
        { key: 'hazard', label: '磁场矢量 B' },
        { key: 'pillar', label: '偏振片 P₁ / P₂ / P₃' },
      ],
      html: SECTIONS_HTML.polar,
    },
  ],
  bind(reader, api) {
    const all = sel => [...reader.querySelectorAll(sel)];
    const sliders = all('[data-param]');
    const rows = all('[data-table="distribution"] tbody tr');
    const chips = all('[data-state]');
    const liveR1 = reader.querySelector('[data-live="r1"]');
    const liveAr = reader.querySelector('[data-live="ar"]');
    const livePhasor = reader.querySelector('[data-live="phasor"]');
    const liveSlitWidth = reader.querySelector('[data-live="slitWidth"]');
    const liveDouble = reader.querySelector('[data-live="double"]');
    const livePolar = reader.querySelector('[data-live="polar"]');
    const comparativeParams = new Set(['filmLambdaNm', 'lensR', 'slitWidthUm', 'slitRatio', 'midAngle']);
    let pinnedState = -1, prevStep = -1, verifyAnim = 0;

    const fmtSliderOut = (key, val) => {
      if (key === 'filmLambdaNm') return `${Math.round(val)} nm`;
      if (key === 'lensR') return `${Number(val).toFixed(1)} m`;
      if (key === 'slitWidthUm') return `${Number(val).toFixed(2)} μm`;
      if (key === 'slitRatio') return Number(val).toFixed(1);
      if (key === 'midAngle') return `${Math.round(val)}°`;
      return Number(val).toFixed(2);
    };

    const animateParam = (key, from, to, durationMs = 680) => {
      if (verifyAnim) cancelAnimationFrame(verifyAnim);
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        api.setParams({ [key]: to });
        return;
      }
      const start = performance.now();
      const stepFrame = now => {
        const p = Math.min(1, (now - start) / durationMs);
        const eased = p * p * (3 - 2 * p);
        api.setParams({ [key]: from + (to - from) * eased });
        if (p < 1) verifyAnim = requestAnimationFrame(stepFrame);
        else verifyAnim = 0;
      };
      verifyAnim = requestAnimationFrame(stepFrame);
    };

    reader.addEventListener('input', e => {
      const key = e.target.dataset.param;
      if (!key) return;
      const val = Number(e.target.value);
      e.target.nextElementSibling.value = fmtSliderOut(key, val);
      api.setParams({ [key]: val });
      if (comparativeParams.has(key)) api.setGhost(true);
    });

    reader.addEventListener('click', e => {
      const b = e.target.closest('button');
      const predBox = e.target.closest('[data-predict]');
      if (predBox && b?.dataset.opt !== undefined) {
        const ok = Number(b.dataset.opt) === Number(predBox.dataset.answer);
        for (const opt of predBox.querySelectorAll('[data-opt]')) opt.setAttribute('aria-pressed', String(opt === b));
        const fb = predBox.querySelector('.cb-predict-feedback');
        fb.hidden = false;
        fb.className = 'cb-predict-feedback ' + (ok ? 'is-ok' : '');
        const isSlit = predBox.dataset.predict === 'slit';
        const msg = isSlit
          ? (ok
              ? '✓ 正确：角宽 2λ/a 与缝宽成反比，a 减半后中央明纹加宽为 2 倍。'
              : '↺ 解析：角宽 2λ/a 与缝宽 a 成反比，a 减半后第一暗纹向外移至 ±2λ/a，明纹加宽为 2 倍。')
          : (ok
              ? '✓ 正确：P₂ 把偏振方向旋转 45° 后再向水平轴投影，透射 I₃ = (I₀/2)cos²45°sin²45° = I₀/8。'
              : '↺ 解析：P₂ 改变了中间偏振方向，使原本正交消光的光重新获得水平分量（I₀/8）。');
        fb.innerHTML = `${msg} <button type="button" class="cb-predict-verify">▶ 在右图验证</button>`;
        fb.querySelector('.cb-predict-verify').onclick = () => {
          if (isSlit) {
            api.setParams({ slitWidthUm: 1.40 });
            api.setGhost(true);
            api.goToStep(1);
            animateParam('slitWidthUm', 1.40, 0.70, 680);
          } else {
            api.setParams({ midAngle: 0 });
            api.setGhost(true);
            api.goToStep(3);
            animateParam('midAngle', 0, 45, 720);
          }
        };
        return;
      }
      if (b?.hasAttribute('data-state')) {
        const idx = Number(b.dataset.state);
        pinnedState = pinnedState === idx ? -1 : idx;
        api.select(pinnedState);
        api.goToStep(idx);
        return;
      }
      const row = e.target.closest('[data-table="distribution"] tbody tr');
      if (row) api.goToStep(row.sectionRowIndex);
    });

    return {
      state(index) {
        chips.forEach((c, i) => c.setAttribute('aria-pressed', String(i === index)));
      },
      refresh(snap, meta) {
        if (!snap?.params) return;
        const p = snap.params;
        for (const input of sliders) {
          const k = input.dataset.param;
          const v = p[k];
          if (document.activeElement !== input) input.value = String(v);
          input.nextElementSibling.value = fmtSliderOut(k, v);
        }
        if (liveR1) {
          const r1 = newtonDarkRingRadiusMm(1, p.lensR, p.filmLambdaNm);
          liveR1.textContent = `r₁ = ${r1.toFixed(3)} mm`;
        }
        if (liveAr) {
          const dAr = arThicknessNm(1.38, p.filmLambdaNm);
          liveAr.textContent = `λ = ${Math.round(p.filmLambdaNm)} nm 时 MgF₂ 增透膜厚 ${dAr.toFixed(1)} nm`;
        }
        if (livePhasor) {
          const beta = (Math.PI * p.slitWidthUm * p.probeSin) / LAMBDA_DIFF_UM;
          const inten = sinc(beta) ** 2;
          livePhasor.textContent = `β = ${(beta / Math.PI).toFixed(2)}π · I/I₀ = ${inten.toFixed(3)}`;
        }
        if (liveSlitWidth) {
          const w = Math.min(2, (2 * LAMBDA_DIFF_UM) / p.slitWidthUm);
          liveSlitWidth.textContent = `Δ(sinθ) = ${w.toFixed(3)}`;
        }
        if (liveDouble) {
          const ds = doubleSlitSummary(p.slitWidthUm, p.slitRatio, LAMBDA_DIFF_UM);
          const miss = ds.missing.length ? `±${ds.missing.join(', ±')}` : '无';
          liveDouble.textContent = `截止 m ≤ ${ds.mMax} · 缺级 ${miss} · 可见 ${ds.visibleCount} 条`;
        }
        if (livePolar) {
          const m = malusThreePolarizers(p.midAngle);
          livePolar.textContent = `I₃/I₀ = ${m.afterP3.toFixed(4)}`;
        }
        rows.forEach((tr, k) => {
          const r = snap.summaryRows[k];
          tr.cells[1].textContent = r.param;
          tr.cells[2].textContent = r.quantity;
          tr.cells[3].textContent = r.metric;
          tr.cells[4].textContent = meta?.ghost ? r.baseMetric : '—';
        });
      },
      time(t) {
        const k = Math.min(3, Math.floor(t >= 3.999 ? 3 : t));
        if (k === prevStep) return;
        rows[prevStep]?.removeAttribute('aria-current');
        rows[k]?.setAttribute('aria-current', 'step');
        prevStep = k;
      },
    };
  },
};
