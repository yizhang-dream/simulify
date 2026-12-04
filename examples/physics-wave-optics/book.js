import { createStage } from './stage.js';
import {
  arThicknessNm, DEFAULTS, doubleSlitIntensity, doubleSlitSummary,
  LAMBDA_DIFF_UM, malusNCascade, malusThreePolarizers, newtonDarkRingRadiusMm,
  obliqueFilmOpticalPath, singleSlitIntensity, sinc, threeLayerReflection,
  wavelengthInMediumNm,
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
    { label: '默认介质 n=1.50', section: 'film', cue: 'film-wavelength', patch: { filmN: 1.50 }, ghost: false, time: 0.45, active: s => Math.abs(s.params.filmN - 1.50) < 1e-3 },
    { label: '高折射率 n=1.80', section: 'film', cue: 'film-wavelength', patch: { filmN: 1.80 }, ghost: true, time: 0.45, active: s => Math.abs(s.params.filmN - 1.80) < 1e-3 },
    { label: '默认入射 i=38°', section: 'film', cue: 'film-oblique', patch: { incidentDeg: 38, filmThicknessUm: 0.40 }, ghost: false, time: 0.45, active: s => Math.round(s.params.incidentDeg) === 38 },
    { label: '大倾角 i=62°', section: 'film', cue: 'film-oblique', patch: { incidentDeg: 62 }, ghost: true, time: 0.45, active: s => Math.round(s.params.incidentDeg) === 62 },
    { label: '肥皂膜 δ′=λ/2', section: 'film', cues: ['film-halfwave', 'film-ar'], patch: { filmStack: 0 }, ghost: false, time: 0.45, active: s => Math.round(s.params.filmStack) === 0 },
    { label: 'MgF₂ 增透膜 δ′=0', section: 'film', cues: ['film-halfwave', 'film-ar'], patch: { filmStack: 1 }, ghost: false, time: 0.45, active: s => Math.round(s.params.filmStack) === 1 },
    { label: '等厚劈尖', section: 'film', cue: 'film-fringes', patch: { fringeMode: 0 }, ghost: false, time: 0.45, active: s => Math.round(s.params.fringeMode) === 0 },
    { label: '等倾平行板', section: 'film', cue: 'film-fringes', patch: { fringeMode: 1 }, ghost: false, time: 0.45, active: s => Math.round(s.params.fringeMode) === 1 },
    { label: '默认牛顿环', section: 'film', cue: 'film-newton', patch: { filmLambdaNm: 550, lensR: 2.0, newtonN: 1.00, lensLiftUm: 0 }, ghost: false, time: 0.45, active: s => Math.abs(s.params.filmLambdaNm - 550) < 1e-3 && Math.abs(s.params.lensR - 2.0) < 1e-3 && Math.abs(s.params.newtonN - 1.0) < 1e-3 },
    { label: '蓝光 λ=450 nm', section: 'film', cue: 'film-newton', patch: { filmLambdaNm: 450 }, ghost: true, time: 0.45, active: s => Math.abs(s.params.filmLambdaNm - 450) < 1e-3 },
    { label: '注水间隙 n=1.33', section: 'film', cue: 'film-newton', patch: { newtonN: 1.33 }, ghost: true, time: 0.45, active: s => Math.abs(s.params.newtonN - 1.33) < 1e-3 },

    { label: '默认单缝 a=1.40 μm', section: 'single', cues: ['single-huygens', 'single-integral', 'single-phasor', 'single-halving'], patch: { slitWidthUm: 1.40, probeSin: 0.25 }, ghost: false, time: 1.55, active: s => Math.abs(s.params.slitWidthUm - 1.40) < 1e-3 && Math.abs(s.params.probeSin - 0.25) < 1e-2 },
    { label: '缝宽减半 a=0.70 μm', section: 'single', cues: ['single-integral', 'single-halving'], patch: { slitWidthUm: 0.70 }, ghost: true, time: 1.55, active: s => Math.abs(s.params.slitWidthUm - 0.70) < 1e-3 },
    { label: '一级暗纹闭合 β=π', section: 'single', cue: 'single-phasor', patch: { slitWidthUm: 1.40, probeSin: +(LAMBDA_DIFF_UM / 1.40).toFixed(4) }, ghost: false, time: 1.55, active: s => Math.abs(s.params.slitWidthUm - 1.40) < 1e-3 && Math.abs(s.params.probeSin - LAMBDA_DIFF_UM / 1.40) < 1e-2 },
    { label: '2 条带（暗纹）', section: 'single', cue: 'single-zones', patch: { zoneCount: 2 }, ghost: false, time: 1.55, active: s => Math.round(s.params.zoneCount) === 2 },
    { label: '3 条带（余 1 次亮）', section: 'single', cue: 'single-zones', patch: { zoneCount: 3 }, ghost: false, time: 1.55, active: s => Math.round(s.params.zoneCount) === 3 },

    { label: '默认双缝 d/a=6', section: 'double', cues: ['double-factor', 'double-missing', 'double-summary'], patch: { slitWidthUm: 1.40, slitRatio: 6.0 }, ghost: false, time: 2.55, active: s => Math.abs(s.params.slitWidthUm - 1.40) < 1e-3 && Math.abs(s.params.slitRatio - 6.0) < 1e-3 },
    { label: '作业 Q3 (d/a=4)', section: 'double', cues: ['double-missing', 'double-q3', 'double-summary'], patch: { slitWidthUm: 0.70, slitRatio: 4.0 }, ghost: true, time: 2.55, active: s => Math.abs(s.params.slitWidthUm - 0.70) < 1e-3 && Math.abs(s.params.slitRatio - 4.0) < 1e-3 },
    { label: '非整数比 d/a=3.5', section: 'double', cue: 'double-missing', patch: { slitWidthUm: 1.40, slitRatio: 3.5 }, ghost: true, time: 2.55, active: s => Math.abs(s.params.slitRatio - 3.5) < 1e-3 },

    { label: '45° 最大复明', section: 'polar', cues: ['polar-three', 'polar-lab'], patch: { midAngle: 45 }, ghost: false, time: 3.45, active: s => Math.round(s.params.midAngle) === 45 },
    { label: '正交消光 φ=0°', section: 'polar', cues: ['polar-three', 'polar-lab'], patch: { midAngle: 0 }, ghost: true, time: 3.45, active: s => Math.round(s.params.midAngle) === 0 },
    { label: '30° 偏转', section: 'polar', cues: ['polar-three', 'polar-lab'], patch: { midAngle: 30 }, ghost: true, time: 3.45, active: s => Math.round(s.params.midAngle) === 30 },
    { label: 'N=2 片 (42.2% I₁)', section: 'polar', cue: 'polar-ncascade', patch: { polarCount: 2 }, ghost: true, time: 3.45, active: s => Math.round(s.params.polarCount) === 2 },
    { label: 'N=10 片 (79.5% I₁)', section: 'polar', cue: 'polar-ncascade', patch: { polarCount: 10 }, ghost: true, time: 3.45, active: s => Math.round(s.params.polarCount) === 10 },
  ],
  activeConditions(s) {
    const p = s.params;
    const out = [];
    if (Math.abs(p.filmN - DEFAULTS.filmN) > 0.01) {
      out.push({ section: 'film', label: `n=${p.filmN.toFixed(2)}`, reset: { filmN: DEFAULTS.filmN } });
    }
    if (Math.abs(p.incidentDeg - DEFAULTS.incidentDeg) > 0.5) {
      out.push({ section: 'film', label: `i=${Math.round(p.incidentDeg)}°`, reset: { incidentDeg: DEFAULTS.incidentDeg } });
    }
    if (Math.abs(p.filmLambdaNm - DEFAULTS.filmLambdaNm) > 1) {
      out.push({ section: 'film', label: `λ=${Math.round(p.filmLambdaNm)} nm`, reset: { filmLambdaNm: DEFAULTS.filmLambdaNm } });
    }
    if (Math.abs(p.lensR - DEFAULTS.lensR) > 0.05) {
      out.push({ section: 'film', label: `R=${p.lensR.toFixed(1)} m`, reset: { lensR: DEFAULTS.lensR } });
    }
    if (Math.abs(p.newtonN - DEFAULTS.newtonN) > 0.01) {
      out.push({ section: 'film', label: `液隙 n=${p.newtonN.toFixed(2)}`, reset: { newtonN: DEFAULTS.newtonN } });
    }
    if (Math.abs(p.lensLiftUm - DEFAULTS.lensLiftUm) > 0.01) {
      out.push({ section: 'film', label: `抬高 ${p.lensLiftUm.toFixed(2)} μm`, reset: { lensLiftUm: DEFAULTS.lensLiftUm } });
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
    if (Math.round(p.polarCount) !== DEFAULTS.polarCount) {
      out.push({ section: 'polar', label: `N=${Math.round(p.polarCount)} 片`, reset: { polarCount: DEFAULTS.polarCount } });
    }
    return out;
  },
  chart(snap, baseSnap, ghost) {
    if (snap.step === 0) {
      if (snap.cue === 'film-wavelength') {
        const nVals = Array.from({ length: 21 }, (_, i) => 1.0 + i * 0.05);
        return {
          title: '介质波长压缩 λₙ(n)',
          xAxis: { label: '介质折射率 n（拖动调节）', ticks: ['1.0', '1.25', '1.5', '1.75', '2.0'] },
          yAxis: { min: 200, max: 700 },
          scrub: { param: 'filmN', min: 1.0, max: 2.0, step: 0.05 },
          markerValue: snap.params.filmN,
          series: [{
            label: 'λₙ (nm)',
            values: nVals.map(n => wavelengthInMediumNm(snap.params.filmLambdaNm, n)),
            baseValues: ghost && baseSnap ? nVals.map(n => wavelengthInMediumNm(baseSnap.params.filmLambdaNm, n)) : null,
            color: 'var(--stripe)',
          }],
        };
      }
      if (snap.cue === 'film-oblique') {
        const iVals = Array.from({ length: 26 }, (_, idx) => idx * 3);
        return {
          title: '斜入射几何光程差 δ(i)',
          xAxis: { label: '空气入射角 i（拖动调节）', ticks: ['0°', '25°', '50°', '75°'] },
          yAxis: { min: 0, max: 3.0 },
          scrub: { param: 'incidentDeg', min: 0, max: 75, step: 1 },
          markerValue: snap.params.incidentDeg,
          series: [
            {
              label: '正确 δ (μm)',
              values: iVals.map(deg => obliqueFilmOpticalPath(snap.params.filmThicknessUm, 1.0, snap.params.filmN, deg).geomOpdUm),
              baseValues: ghost && baseSnap ? iVals.map(deg => obliqueFilmOpticalPath(baseSnap.params.filmThicknessUm, 1.0, baseSnap.params.filmN, deg).geomOpdUm) : null,
              color: 'var(--stripe)',
            },
            {
              label: '漏掉 AD (2n₂AB)',
              values: iVals.map(deg => obliqueFilmOpticalPath(snap.params.filmThicknessUm, 1.0, snap.params.filmN, deg).wrongOpdUm),
              color: 'var(--ink)',
            },
          ],
        };
      }
      if (snap.cue === 'film-halfwave' || snap.cue === 'film-ar') {
        const lamVals = Array.from({ length: 25 }, (_, i) => 400 + (300 * i) / 24);
        return {
          title: 'MgF₂ 最小增透膜厚 d(λ)',
          xAxis: { label: '设计波长 λ (nm)', ticks: ['400', '500', '600', '700'] },
          yAxis: { min: 60, max: 140 },
          scrub: { param: 'filmLambdaNm', min: 400, max: 700, step: 5 },
          markerValue: snap.params.filmLambdaNm,
          series: [{
            label: 'd (nm)',
            values: lamVals.map(lam => arThicknessNm(1.38, lam)),
            color: 'var(--stripe)',
          }],
        };
      }
      if (snap.cue === 'film-fringes') return null;
      const lamVals = Array.from({ length: 25 }, (_, i) => 400 + (300 * i) / 24);
      return {
        title: '牛顿环第一暗环半径 r₁(λ)',
        xAxis: { label: '入射波长 λ (nm，拖动调节)', ticks: ['400', '500', '600', '700'] },
        yAxis: { min: 0, max: 1.8 },
        scrub: { param: 'filmLambdaNm', min: 400, max: 700, step: 5 },
        markerValue: snap.params.filmLambdaNm,
        series: [{
          label: 'r₁ (mm)',
          values: lamVals.map(lam => newtonDarkRingRadiusMm(1, snap.params.lensR, lam, snap.params.newtonN, snap.params.lensLiftUm)),
          baseValues: ghost && baseSnap ? lamVals.map(lam => newtonDarkRingRadiusMm(1, baseSnap.params.lensR, lam, baseSnap.params.newtonN, baseSnap.params.lensLiftUm)) : null,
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
    if (snap.cue === 'polar-ncascade') {
      const nVals = Array.from({ length: 12 }, (_, i) => i + 1);
      return {
        title: 'N 片小步级联透射率 Iₙ/I₀(N)',
        xAxis: { label: '中间偏振片数量 N（拖动调节）', ticks: ['1', '4', '8', '12'] },
        yAxis: { min: 0, max: 0.55 },
        scrub: { param: 'polarCount', min: 1, max: 12, step: 1 },
        markerValue: snap.params.polarCount,
        series: [{
          label: 'Iₙ / I₀',
          values: nVals.map(n => malusNCascade(n).ratioToI0),
          baseValues: ghost && baseSnap ? nVals.map(() => malusNCascade(baseSnap.params.polarCount).ratioToI0) : null,
          color: 'var(--stripe)',
        }],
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
        { key: 'pillar', label: '介质薄膜与平板剖切' },
      ],
      cues: [
        {
          id: 'film-wavelength',
          label: '1 介质波长',
          figure: '介质中的波长压缩 λₙ = λ₀ / n',
          guide: '拖动折射率 n，观察光波进入介质后波长实时压缩与光程 L = nl',
          compass: { mode: 'axes', labels: ['x', 'E', 'z'] },
          time: 0.45,
        },
        {
          id: 'film-oblique',
          label: '2 斜入射 AD',
          figure: '斜入射平行膜光程差与膜外补偿段 AD',
          guide: '蓝色粗线标出膜外补偿段 AD 与等相位面 CD，拖动倾角 i 观察 cos r 反转',
          camera: { target: [-0.2, 0.45, 0.1], phi: 1.36, theta: 0.12, radius: 12.6, zoom: 1.12 },
          compass: { mode: 'axes', labels: ['x', 'y', 'z'] },
          time: 0.45,
        },
        {
          id: 'film-halfwave',
          label: '3 半波损失',
          figure: '三层折射率单调性与界面半波损失倒相',
          guide: '切换三层介质构型，对比疏→密反射 π 倒相与双倒相抵消',
          camera: { target: [0, 0.9, 0], phi: 1.18, theta: 0.35, radius: 12.6, zoom: 1.02 },
          compass: { mode: 'axes', labels: ['x', 'y', 'E'] },
          time: 0.45,
        },
        {
          id: 'film-fringes',
          label: '4 等厚/等倾',
          figure: '等厚劈尖直条纹 vs 等倾平行板透镜焦面圆环',
          guide: '切换等厚劈尖与等倾平行板，对比条纹定域位置与内疏外密分布',
          camera: { target: [0, 0.7, 0], phi: 0.72, theta: 0.58, radius: 12.6, zoom: 1.02 },
          compass: { mode: 'axes', labels: ['x', 'y', 'z'] },
          time: 0.45,
        },
        {
          id: 'film-newton',
          label: '5 牛顿环',
          figure: '平凸透镜空气劈三维剖切与上下表面反射光路',
          guide: '切至正视看抛物面空气隙，调节液隙折射率或抬高 Δh 看条纹向心收缩',
          camera: { target: [0, 0.48, 0], phi: 0.96, theta: 0.62, radius: 12.6, zoom: 1.05 },
          compass: { mode: 'axes', labels: ['r', 'e', 'z'] },
          time: 0.45,
        },
        {
          id: 'film-ar',
          label: '6 增透膜',
          figure: 'MgF₂ 增透膜三层双倒相抵消与绿光相消设计',
          guide: '上下界面同时半波损失互相抵消，仅剩几何光程差 2n₂d = λ/2',
          patch: { filmStack: 1 },
          compass: { mode: 'axes', labels: ['x', 'y', 'E'] },
          time: 0.45,
        },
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
      cues: [
        {
          id: 'single-huygens',
          label: '1 惠更斯次波',
          figure: '惠更斯-菲涅耳次波点源与几何阴影弥散',
          guide: '观察缝内 7 个次波点源的球面波阵面如何越过黑色几何阴影边界',
          time: 1.55,
        },
        {
          id: 'single-zones',
          label: '2 半波带法',
          figure: '菲涅耳半波带分割与相邻反相抵消',
          guide: '切换 2/3/4 条半波带，对比偶数条两两完全抵消与奇数条余 1 次亮',
          time: 1.55,
        },
        {
          id: 'single-integral',
          label: '3 sinc² 积分',
          figure: '夫琅禾费单缝衍射三维波面与 sinc²(β) 光强分布',
          guide: '观察远屏第一暗纹与次极大峰位向中心内移（β₁ = 1.430π）',
          time: 1.55,
        },
        {
          id: 'single-phasor',
          label: '4 相量螺旋',
          figure: '三维连续波面、前向远屏光强与复相量螺旋',
          guide: '拖动 sinθ 观察相量螺旋卷曲闭合，或拖拽珊瑚球横向剖切波面',
          camera: { target: [0.25, 0.85, 0], phi: 0.92, theta: 0.55, radius: 12.6, zoom: 1.08 },
          time: 1.55,
        },
        {
          id: 'single-halving',
          label: '5 缝宽减半',
          figure: '单缝缝宽减半（a = 1.40 → 0.70 μm）与中央角宽翻倍',
          guide: '对比蓝灰默认参考线与珊瑚色当前曲线，直观验证角宽 2λ/a 反比律',
          time: 1.55,
        },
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
      cues: [
        {
          id: 'double-factor',
          label: '1 因式分解',
          figure: '快变 cos²γ 干涉细纹 × 慢变 sinc²β 单缝包络',
          guide: '蓝线为未调制 cos²γ 参考，深炭线为单缝包络，珊瑚线为两者乘积',
          time: 2.55,
        },
        {
          id: 'double-missing',
          label: '2 缺级边界',
          figure: '整数比、非整数有理比与 |sinθ| ≤ 1 视野截止',
          guide: '切换 d/a = 4 / 3.5 / 6，观察两侧珊瑚立柱标出的物理视野截止',
          time: 2.55,
        },
        {
          id: 'double-q3',
          label: '3 作业 Q3',
          figure: 'Assignment 09 Q3：d/a = 4 缺级 ±4 与末级 m = ±5',
          guide: '在远屏上数出中央 7 条明纹、m=±4 缺级空位与外侧 0.0324 旁瓣',
          patch: { slitWidthUm: 0.70, slitRatio: 4.0 },
          time: 2.55,
        },
        {
          id: 'double-summary',
          label: '4 实操汇总',
          figure: '双缝调制交互探索与 Lecture 24 四模块汇总',
          guide: '调节 d/a 滑块对比包络固定而干涉细纹滑移的效果',
          time: 2.55,
        },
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
      cues: [
        {
          id: 'polar-transverse',
          label: '1 纵波 vs 横波',
          figure: '声波纵振（无偏振）vs 光波三维横波 E ⊥ B ⊥ k',
          guide: '对比后轨沿 k 轴对称压缩的声波与前轨满足右手螺旋的电磁横波',
          time: 3.45,
        },
        {
          id: 'polar-natural',
          label: '2 自然光减半',
          figure: '六方位自然光入射经起偏器 P₁ 严格减半为 I₀/2',
          guide: '左侧 6 组独立方位波列经 P₁ 投影后，仅剩竖直分量 E₁ = E₀/√2',
          time: 3.45,
        },
        {
          id: 'polar-three',
          label: '3 三片复明',
          figure: '三片偏振片矢量重置与 45° 最大复明 I₃ = I₀/8',
          guide: '正交 P₁⊥P₃ 中插入 P₂(φ) 重置偏振方向，重新产生水平分量',
          time: 3.45,
        },
        {
          id: 'polar-ncascade',
          label: '4 N 片螺旋导引',
          figure: 'N 片小步转角偏振片螺旋隧道与无损 90° 旋转',
          guide: '拖动 N 从 1 到 12，观察偏振面平缓扭转与透射率逼近 100% I₁',
          camera: { target: [0, 0.95, 0], phi: 1.08, theta: 0.45, radius: 12.6, zoom: 1.05 },
          time: 3.45,
        },
        {
          id: 'polar-lab',
          label: '5 三维实操',
          figure: '多方位自然光入射、E ⊥ B ⊥ k 右手定则与 P₂ 转角实操',
          guide: '直接在 3D 空间拖拽 P₂ 偏振片上的珊瑚球旋转 φ',
          time: 3.45,
        },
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
    const liveMediumLambda = reader.querySelector('[data-live="mediumLambda"]');
    const liveOblique = reader.querySelector('[data-live="oblique"]');
    const liveStack = reader.querySelector('[data-live="stack"]');
    const liveFringe = reader.querySelector('[data-live="fringe"]');
    const liveZones = reader.querySelector('[data-live="zones"]');
    const livePhasor = reader.querySelector('[data-live="phasor"]');
    const liveSlitWidth = reader.querySelector('[data-live="slitWidth"]');
    const liveDouble = reader.querySelector('[data-live="double"]');
    const liveNCascade = reader.querySelector('[data-live="ncascade"]');
    const livePolar = reader.querySelector('[data-live="polar"]');
    const stackBtns = all('[data-stack]');
    const fringeBtns = all('[data-fringe]');
    const zoneBtns = all('[data-zones]');
    const ratioBtns = all('[data-ratio-preset]');
    const comparativeParams = new Set([
      'filmN', 'incidentDeg', 'filmThicknessUm', 'filmLambdaNm', 'lensR', 'newtonN', 'lensLiftUm',
      'slitWidthUm', 'slitRatio', 'midAngle', 'polarCount',
    ]);
    let pinnedState = -1, prevStep = -1, verifyAnim = 0;

    const fmtSliderOut = (key, val) => {
      if (key === 'filmLambdaNm') return `${Math.round(val)} nm`;
      if (key === 'filmN' || key === 'newtonN') return Number(val).toFixed(2);
      if (key === 'incidentDeg' || key === 'midAngle') return `${Math.round(val)}°`;
      if (key === 'filmThicknessUm' || key === 'lensLiftUm' || key === 'slitWidthUm') return `${Number(val).toFixed(2)} μm`;
      if (key === 'lensR') return `${Number(val).toFixed(1)} m`;
      if (key === 'slitRatio') return Number(val).toFixed(1);
      if (key === 'polarCount') return `${Math.round(val)} 片`;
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
      if (b?.hasAttribute('data-stack')) {
        api.setParams({ filmStack: Number(b.dataset.stack) });
        return;
      }
      if (b?.hasAttribute('data-fringe')) {
        api.setParams({ fringeMode: Number(b.dataset.fringe) });
        return;
      }
      if (b?.hasAttribute('data-zones')) {
        api.setParams({ zoneCount: Number(b.dataset.zones) });
        return;
      }
      if (b?.hasAttribute('data-ratio-preset')) {
        const ratio = Number(b.dataset.ratioPreset);
        api.setParams({ slitRatio: ratio, slitWidthUm: ratio === 4 ? 0.70 : 1.40 });
        api.setGhost(true);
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
        if (liveMediumLambda) {
          const lamN = wavelengthInMediumNm(p.filmLambdaNm, p.filmN);
          liveMediumLambda.textContent = `λₙ = ${lamN.toFixed(1)} nm`;
        }
        if (liveOblique) {
          const ob = obliqueFilmOpticalPath(p.filmThicknessUm, 1.0, p.filmN, p.incidentDeg);
          liveOblique.textContent = `r = ${ob.rDeg.toFixed(1)}° · δ = ${ob.geomOpdUm.toFixed(3)} μm`;
        }
        if (liveStack) {
          const st = threeLayerReflection(p.filmStack);
          liveStack.textContent = `净附加 δ' = ${st.netHalfWave > 0 ? 'λ/2' : '0'}`;
        }
        stackBtns.forEach(btn => btn.setAttribute('aria-pressed', String(Number(btn.dataset.stack) === Math.round(p.filmStack))));
        if (liveFringe) {
          liveFringe.textContent = Math.round(p.fringeMode) === 1 ? '等倾模式：e 恒定，i 变化' : '等厚模式：i 恒定，e 变化';
        }
        fringeBtns.forEach(btn => btn.setAttribute('aria-pressed', String(Number(btn.dataset.fringe) === Math.round(p.fringeMode))));
        if (liveZones) {
          const even = Math.round(p.zoneCount) % 2 === 0;
          liveZones.textContent = `M = ${Math.round(p.zoneCount)} · ${even ? '两两抵消' : `余 1/${Math.round(p.zoneCount)} 次亮`}`;
        }
        zoneBtns.forEach(btn => btn.setAttribute('aria-pressed', String(Number(btn.dataset.zones) === Math.round(p.zoneCount))));
        ratioBtns.forEach(btn => btn.setAttribute('aria-pressed', String(Math.abs(Number(btn.dataset.ratioPreset) - p.slitRatio) < 0.05)));
        if (liveR1) {
          const r1 = newtonDarkRingRadiusMm(1, p.lensR, p.filmLambdaNm, p.newtonN, p.lensLiftUm);
          liveR1.textContent = `r₁ = ${r1.toFixed(3)} mm`;
        }
        if (liveNCascade) {
          const nc = malusNCascade(p.polarCount);
          liveNCascade.textContent = `每步 ${nc.stepDeg.toFixed(1)}° · ${(nc.ratioToI1 * 100).toFixed(1)}% I₁ (Iₙ/I₀ = ${nc.ratioToI0.toFixed(4)})`;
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
