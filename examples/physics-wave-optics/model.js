const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const STEPS = 4;
export const DURATION = STEPS;
export const LAMBDA_AR_NM = 550;
export const LAMBDA_Q3_NM = 501.5;
export const LAMBDA_DIFF_UM = 0.5015;
export const WAVE_STAGE_SCALE_UM = 0.6; // 1 stage unit = 0.6 μm

export const DEFAULTS = {
  filmLambdaNm: 550,
  lensR: 2.0,
  slitWidthUm: 1.40,
  probeSin: 0.25,
  slitRatio: 6.0,
  midAngle: 45,
  cutX: 1.55,
};

export const PARAM_BOUNDS = {
  filmLambdaNm: [400, 700],
  lensR: [1.0, 4.0],
  slitWidthUm: [0.50, 2.00],
  probeSin: [-0.95, 0.95],
  slitRatio: [2.5, 8.0],
  midAngle: [0, 90],
  cutX: [-1.4, 2.0],
};

export const PRESETS = {
  default: {},
  shortWave: { filmLambdaNm: 450 },
  largeLens: { lensR: 3.5 },
  halfSlit: { slitWidthUm: 0.70 },
  firstDark: { slitWidthUm: 1.40, probeSin: +(LAMBDA_DIFF_UM / 1.40).toFixed(4) },
  hwQ3: { slitWidthUm: 0.70, slitRatio: 4.0 },
  denseSlit: { slitWidthUm: 0.70, slitRatio: 3.0 },
  crossed: { midAngle: 0 },
  angle30: { midAngle: 30 },
};

export function sinc(beta) {
  return Math.abs(beta) < 1e-8 ? 1 : Math.sin(beta) / beta;
}

export function arThicknessNm(nF, lambdaNm = LAMBDA_AR_NM) {
  return lambdaNm / (4 * nF);
}

export function newtonDarkRingRadiusMm(k, lensR, lambdaNm) {
  return Math.sqrt(Math.max(0, k) * lensR * lambdaNm * 1e-9) * 1000;
}

export function newtonAirGapUm(rMm, lensR) {
  return (rMm * rMm) / (2 * lensR);
}

export function singleSlitIntensity(sine, slitWidthUm, lambdaUm = LAMBDA_DIFF_UM) {
  const beta = (Math.PI * slitWidthUm * sine) / lambdaUm;
  return sinc(beta) ** 2;
}

export function doubleSlitIntensity(sine, slitWidthUm, ratio, lambdaUm = LAMBDA_DIFF_UM) {
  const beta = (Math.PI * slitWidthUm * sine) / lambdaUm;
  const gamma = (Math.PI * ratio * slitWidthUm * sine) / lambdaUm;
  return (Math.cos(gamma) ** 2) * (sinc(beta) ** 2);
}

export function missingOrders(ratio, maxOrder = 12) {
  const out = [];
  for (let m = 1; m <= maxOrder; m++) {
    const k = m / ratio;
    if (Math.abs(k - Math.round(k)) < 1e-6) out.push(m);
  }
  return out;
}

export function doubleSlitSummary(slitWidthUm, ratio, lambdaUm = LAMBDA_DIFF_UM) {
  const dUm = slitWidthUm * ratio;
  const mMax = Math.floor(dUm / lambdaUm);
  const missing = missingOrders(ratio, mMax);
  const missingSet = new Set(missing);
  const visibleCount = 2 * mMax + 1 - 2 * missing.length;
  let lastVisibleOrder = 0;
  for (let m = mMax; m >= 0; m--) {
    if (!missingSet.has(m)) {
      lastVisibleOrder = m;
      break;
    }
  }
  const lastVisibleSin = dUm > 0 ? (lastVisibleOrder * lambdaUm) / dUm : 0;
  const lastVisibleIntensity = singleSlitIntensity(lastVisibleSin, slitWidthUm, lambdaUm);
  return {
    dUm,
    mMax,
    missing,
    visibleCount,
    lastVisibleOrder,
    lastVisibleSin,
    lastVisibleIntensity,
  };
}

export function q3LastVisibleIntensity() {
  // Assignment 09 Q3: lambda = 501.5 nm, a = 0.700 um, d = 2.80 um => d/a = 4, m_max = 5
  return doubleSlitSummary(0.70, 4.0, LAMBDA_DIFF_UM).lastVisibleIntensity; // 8 / (25 * pi^2) ~= 0.03242
}

export function phasorSpiral(beta, count = 48, length = 1.5) {
  const pts = [[0, 0, -1]];
  const step = length / count;
  for (let i = 0; i < count; i++) {
    const s = (2 * (i + 0.5)) / count - 1;
    const phi = beta * s;
    const prev = pts[i];
    pts.push([
      prev[0] + step * Math.cos(phi),
      prev[1] + step * Math.sin(phi),
      -1 + (2 * (i + 1)) / count,
    ]);
  }
  return pts;
}

export function slitStageGeometry(slitWidthUm, slitRatio, isDouble) {
  const gap = clamp(0.18 * slitWidthUm, 0.08, 0.42);
  const sep = isDouble ? clamp(0.18 * slitRatio * slitWidthUm * 0.5, gap + 0.14, 0.96) : 0;
  return { gap, sep };
}

export function wavefrontHeight(x, z, u, slitWidthUm, slitRatio, isDouble, slitX = -2.2) {
  const dx = Math.max(0.15, x - slitX);
  const kStage = (2 * Math.PI * WAVE_STAGE_SCALE_UM) / LAMBDA_DIFF_UM;
  const omega = u * Math.PI * 4;
  const { sep } = slitStageGeometry(slitWidthUm, slitRatio, isDouble);
  if (!isDouble) {
    const r = Math.hypot(dx, z);
    const sine = z / Math.max(0.6, r);
    const env = singleSlitIntensity(sine, slitWidthUm, LAMBDA_DIFF_UM);
    return 0.22 + 0.34 * Math.sqrt(env) * Math.cos(kStage * r - omega);
  }
  const r1 = Math.hypot(dx, z - sep);
  const r2 = Math.hypot(dx, z + sep);
  const sine = z / Math.max(0.7, Math.hypot(dx, z));
  const env = singleSlitIntensity(sine, slitWidthUm, LAMBDA_DIFF_UM);
  const sumAmp = 0.5 * (Math.cos(kStage * r1 - omega) + Math.cos(kStage * r2 - omega));
  return 0.22 + 0.36 * Math.sqrt(env) * sumAmp;
}

export function malusThreePolarizers(angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  const afterP1 = 0.5;
  const afterP2 = afterP1 * (Math.cos(rad) ** 2);
  const afterP3 = afterP2 * (Math.sin(rad) ** 2); // = (1/8) sin^2(2*phi)
  return { rad, afterP1, afterP2, afterP3 };
}

const PHASES = ['场源建立', '三维传播', '干涉/剖切', '远屏与读数'];

function sanitizeParams(raw = {}) {
  return {
    filmLambdaNm: clamp(Number.isFinite(raw.filmLambdaNm) ? raw.filmLambdaNm : DEFAULTS.filmLambdaNm, ...PARAM_BOUNDS.filmLambdaNm),
    lensR: clamp(Number.isFinite(raw.lensR) ? raw.lensR : DEFAULTS.lensR, ...PARAM_BOUNDS.lensR),
    slitWidthUm: clamp(Number.isFinite(raw.slitWidthUm) ? raw.slitWidthUm : DEFAULTS.slitWidthUm, ...PARAM_BOUNDS.slitWidthUm),
    probeSin: clamp(Number.isFinite(raw.probeSin) ? raw.probeSin : DEFAULTS.probeSin, ...PARAM_BOUNDS.probeSin),
    slitRatio: clamp(Number.isFinite(raw.slitRatio) ? raw.slitRatio : DEFAULTS.slitRatio, ...PARAM_BOUNDS.slitRatio),
    midAngle: clamp(Number.isFinite(raw.midAngle) ? raw.midAngle : DEFAULTS.midAngle, ...PARAM_BOUNDS.midAngle),
    cutX: clamp(Number.isFinite(raw.cutX) ? raw.cutX : DEFAULTS.cutX, ...PARAM_BOUNDS.cutX),
  };
}

export function solve(rawParams = DEFAULTS, time = 0, selected = -1, ghost = false, rawBaseline = DEFAULTS) {
  const params = sanitizeParams(rawParams);
  const baseParams = sanitizeParams(rawBaseline);
  const t = clamp(Number.isFinite(time) ? time : 0, 0, DURATION);
  const step = Math.min(STEPS - 1, Math.floor(t));
  const u = t === DURATION ? 1 : t - step;
  const phase = u < 0.22 ? 0 : u < 0.65 ? 1 : u < 0.82 ? 2 : 3;

  const r1 = newtonDarkRingRadiusMm(1, params.lensR, params.filmLambdaNm);
  const baseR1 = newtonDarkRingRadiusMm(1, baseParams.lensR, baseParams.filmLambdaNm);
  const centralWidth = Math.min(2, (2 * LAMBDA_DIFF_UM) / params.slitWidthUm);
  const baseCentralWidth = Math.min(2, (2 * LAMBDA_DIFF_UM) / baseParams.slitWidthUm);

  const betaSample = (Math.PI * params.slitWidthUm * params.probeSin) / LAMBDA_DIFF_UM;
  const iSingleSample = sinc(betaSample) ** 2;
  const doubleSummary = doubleSlitSummary(params.slitWidthUm, params.slitRatio, LAMBDA_DIFF_UM);
  const baseDoubleSummary = doubleSlitSummary(baseParams.slitWidthUm, baseParams.slitRatio, LAMBDA_DIFF_UM);

  const malus = malusThreePolarizers(params.midAngle);
  const baseMalus = malusThreePolarizers(baseParams.midAngle);

  let note = '';
  let equation = '';
  if (step === 0) {
    note = `λ = ${Math.round(params.filmLambdaNm)} nm · r₁ = ${r1.toFixed(3)} mm`;
    equation = `r₁ = √(Rλ) = √(${params.lensR.toFixed(1)}×${Math.round(params.filmLambdaNm)} nm) → ${r1.toFixed(3)} mm`;
    if (ghost && Math.abs(r1 - baseR1) > 1e-3) {
      const diff = r1 - baseR1;
      equation += ` ｜ 对照 ${baseR1.toFixed(3)} mm · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(3)} mm`;
    }
  } else if (step === 1) {
    note = `sinθ = ${params.probeSin.toFixed(2)} · β = ${(betaSample / Math.PI).toFixed(2)}π · I/I₀ = ${iSingleSample.toFixed(3)}`;
    equation = `Δ(sinθ) = 2λ/a = ${centralWidth.toFixed(3)} ｜ β = ${(betaSample / Math.PI).toFixed(2)}π · I/I₀ = ${iSingleSample.toFixed(3)}`;
    if (ghost && Math.abs(centralWidth - baseCentralWidth) > 1e-4) {
      const diff = centralWidth - baseCentralWidth;
      equation += ` ｜ 对照 ${baseCentralWidth.toFixed(3)} · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(3)}`;
    }
  } else if (step === 2) {
    const missText = doubleSummary.missing.length ? `±${doubleSummary.missing.join(', ±')}` : '无整数缺级';
    note = `d/a = ${params.slitRatio.toFixed(1)} · 缺级 ${missText} · 可见 ${doubleSummary.visibleCount} 条`;
    equation = `d/a = ${params.slitRatio.toFixed(2)} · 可见 ${doubleSummary.visibleCount} 条 · 末级 m=±${doubleSummary.lastVisibleOrder} I/I₀ = ${doubleSummary.lastVisibleIntensity.toFixed(4)}`;
    if (ghost && (Math.abs(doubleSummary.lastVisibleIntensity - baseDoubleSummary.lastVisibleIntensity) > 1e-4 || doubleSummary.visibleCount !== baseDoubleSummary.visibleCount)) {
      const diff = doubleSummary.lastVisibleIntensity - baseDoubleSummary.lastVisibleIntensity;
      equation += ` ｜ 对照 ${baseDoubleSummary.visibleCount} 条 (${baseDoubleSummary.lastVisibleIntensity.toFixed(4)}) · Δ ${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(4)}`;
    }
  } else {
    note = `φ = ${Math.round(params.midAngle)}° · I₃/I₀ = ${malus.afterP3.toFixed(4)}`;
    equation = `I₃/I₀ = (1/8)sin²(2×${Math.round(params.midAngle)}°) → ${malus.afterP3.toFixed(4)}`;
    if (ghost && Math.abs(malus.afterP3 - baseMalus.afterP3) > 1e-4) {
      const diff = malus.afterP3 - baseMalus.afterP3;
      equation += ` ｜ 对照 ${baseMalus.afterP3.toFixed(4)} · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(4)}`;
    }
  }

  const readout = step === 0
    ? `波长 λ = ${Math.round(params.filmLambdaNm)} nm · R = ${params.lensR.toFixed(1)} m · r₁ = ${r1.toFixed(3)} mm`
    : step === 1
      ? `缝宽 a = ${params.slitWidthUm.toFixed(2)} μm · 中央角宽 Δ(sinθ) = ${centralWidth.toFixed(3)}`
      : step === 2
        ? `缝距比 d/a = ${params.slitRatio.toFixed(1)} · 截止级次 m ≤ ${doubleSummary.mMax} · 可见 ${doubleSummary.visibleCount} 条`
        : `P₂ 转角 φ = ${Math.round(params.midAngle)}° · 透射 I₃/I₀ = ${malus.afterP3.toFixed(4)}`;

  const missShort = doubleSummary.missing.length ? `±${doubleSummary.missing[0]}` : '无';
  const baseMissShort = baseDoubleSummary.missing.length ? `±${baseDoubleSummary.missing[0]}` : '无';

  const summaryRows = [
    {
      label: 'k = 0 · 薄膜',
      quantity: '第一暗环半径 r₁ (mm)',
      param: `λ=${Math.round(params.filmLambdaNm)} nm, R=${params.lensR.toFixed(1)} m`,
      metric: `${r1.toFixed(3)} mm`,
      baseMetric: `${baseR1.toFixed(3)} mm`,
      val: r1,
      baseVal: baseR1,
    },
    {
      label: 'k = 1 · 单缝',
      quantity: '中央角宽 Δ(sinθ)',
      param: `a=${params.slitWidthUm.toFixed(2)} μm`,
      metric: centralWidth.toFixed(3),
      baseMetric: baseCentralWidth.toFixed(3),
      val: centralWidth,
      baseVal: baseCentralWidth,
    },
    {
      label: 'k = 2 · 双缝',
      quantity: '可见条纹（缺级）',
      param: `d/a=${params.slitRatio.toFixed(1)}, a=${params.slitWidthUm.toFixed(2)} μm`,
      metric: `${doubleSummary.visibleCount} 条（缺 ${missShort}）`,
      baseMetric: `${baseDoubleSummary.visibleCount} 条（缺 ${baseMissShort}）`,
      val: doubleSummary.lastVisibleIntensity,
      baseVal: baseDoubleSummary.lastVisibleIntensity,
    },
    {
      label: 'k = 3 · 偏振',
      quantity: '透射光强比 I₃/I₀',
      param: `φ=${Math.round(params.midAngle)}°`,
      metric: malus.afterP3.toFixed(4),
      baseMetric: baseMalus.afterP3.toFixed(4),
      val: malus.afterP3 * 8,
      baseVal: baseMalus.afterP3 * 8,
    },
  ];

  return {
    t,
    step,
    u,
    phase,
    phaseName: PHASES[phase],
    params,
    baseParams,
    selected,
    ghostActive: Boolean(ghost),
    r1,
    centralWidth,
    betaSample,
    iSingleSample,
    doubleSummary,
    missing: doubleSummary.missing,
    malus,
    note,
    noteAlpha: 1,
    equation,
    readout,
    summaryRows,
    notePos: step === 0 ? [0, 1.58, 0] : step === 1 ? [1.25, 2.05, -0.5] : step === 2 ? [1.25, 2.05, -0.5] : [1.1, 1.68, 0],
  };
}
