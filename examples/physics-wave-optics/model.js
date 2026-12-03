const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const STEPS = 4;
export const DURATION = STEPS;
export const WAVELENGTH_NORM = 0.16;
export const LAMBDA_AR_NM = 550;
export const LAMBDA_Q3_NM = 501.5;

export const DEFAULTS = {
  filmN: 1.38,
  slitWidth: 1.0,
  slitRatio: 6.0,
  midAngle: 45,
  cutX: 1.55,
};

export const PARAM_BOUNDS = {
  filmN: [1.2, 1.8],
  slitWidth: [0.5, 2.0],
  slitRatio: [3.0, 8.0],
  midAngle: [0, 90],
  cutX: [-1.4, 2.2],
};

export const PRESETS = {
  default: {},
  halfSlit: { slitWidth: 0.5 },
  hwQ3: { slitRatio: 4.0 },
  crossed: { midAngle: 0 },
  arCoating: { filmN: 1.38, midAngle: 45 },
};

export function sinc(beta) {
  return Math.abs(beta) < 1e-8 ? 1 : Math.sin(beta) / beta;
}

export function arThicknessNm(nF, lambdaNm = LAMBDA_AR_NM) {
  return lambdaNm / (4 * nF);
}

export function singleSlitIntensity(sine, slitWidth, lambda = WAVELENGTH_NORM) {
  const beta = Math.PI * slitWidth * sine / lambda;
  return sinc(beta) ** 2;
}

export function doubleSlitIntensity(sine, slitWidth, ratio, lambda = WAVELENGTH_NORM) {
  const beta = Math.PI * slitWidth * sine / lambda;
  const gamma = Math.PI * ratio * slitWidth * sine / lambda;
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

export function phasorSpiral(beta, count = 24, length = 1.6) {
  const pts = [[0, 0, -1]];
  const step = length / count;
  for (let i = 0; i < count; i++) {
    const s = 2 * (i + 0.5) / count - 1;
    const phi = beta * s;
    const prev = pts[i];
    pts.push([
      prev[0] + step * Math.cos(phi),
      prev[1] + step * Math.sin(phi),
      -1 + 2 * (i + 1) / count,
    ]);
  }
  return pts;
}

export function malusThreePolarizers(angleDeg) {
  const rad = angleDeg * Math.PI / 180;
  const afterP1 = 0.5;
  const afterP2 = afterP1 * (Math.cos(rad) ** 2);
  const afterP3 = afterP2 * (Math.sin(rad) ** 2); // = (1/8) sin^2(2*phi)
  return { rad, afterP1, afterP2, afterP3 };
}

export function q3LastVisibleIntensity() {
  // Assignment 09 Q3: lambda = 501.5 nm, a = 0.700 um, d = 2.80 um => d/a = 4, m_max = 5
  const beta = (5 * Math.PI) / 4;
  return sinc(beta) ** 2; // 8 / (25 * pi^2) ~= 0.03242
}

const PHASES = ['场源建立', '三维传播', '干涉/剖切', '远屏与读数'];

function sanitizeParams(raw = {}) {
  return {
    filmN: clamp(Number.isFinite(raw.filmN) ? raw.filmN : DEFAULTS.filmN, ...PARAM_BOUNDS.filmN),
    slitWidth: clamp(Number.isFinite(raw.slitWidth) ? raw.slitWidth : DEFAULTS.slitWidth, ...PARAM_BOUNDS.slitWidth),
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

  const dMin = arThicknessNm(params.filmN);
  const baseDMin = arThicknessNm(baseParams.filmN);
  const centralWidth = (2 * WAVELENGTH_NORM) / params.slitWidth;
  const baseCentralWidth = (2 * WAVELENGTH_NORM) / baseParams.slitWidth;
  const malus = malusThreePolarizers(params.midAngle);
  const baseMalus = malusThreePolarizers(baseParams.midAngle);
  const missing = missingOrders(params.slitRatio, 10);

  const betaSample = step === 1 ? Math.PI * (0.25 + 1.25 * u) : Math.PI * 0.75;
  const iSingleSample = sinc(betaSample) ** 2;
  const iDoubleSample = doubleSlitIntensity(0.18, params.slitWidth, params.slitRatio);
  const baseDoubleSample = doubleSlitIntensity(0.18, baseParams.slitWidth, baseParams.slitRatio);

  const stageNames = ['薄膜干涉 · 牛顿环剖切', '单缝衍射 · 三维相量螺旋', '双缝调制 · 缺级规律', '横波偏振 · 三片复明'];
  let note = stageNames[step];
  let equation = '';
  if (step === 0) {
    note = `d_min = λ/(4n_f) = ${dMin.toFixed(1)} nm`;
    equation = `d_min = 550 / (4 × ${params.filmN.toFixed(2)}) → ${dMin.toFixed(1)} nm`;
    if (ghost && Math.abs(dMin - baseDMin) > 0.2) {
      const diff = dMin - baseDMin;
      equation += ` ｜ 基线 ${baseDMin.toFixed(1)} nm · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)} nm`;
    }
  } else if (step === 1) {
    note = `β = ${(betaSample / Math.PI).toFixed(2)}π · I/I₀ = ${iSingleSample.toFixed(3)}`;
    equation = `Δ(sinθ) = 2λ/a = ${centralWidth.toFixed(3)} ｜ I(β) = ${iSingleSample.toFixed(3)}`;
    if (ghost && Math.abs(centralWidth - baseCentralWidth) > 1e-4) {
      const diff = centralWidth - baseCentralWidth;
      equation += ` ｜ 基线 ${baseCentralWidth.toFixed(3)} · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(3)}`;
    }
  } else if (step === 2) {
    note = `d/a = ${params.slitRatio.toFixed(1)} · 缺级 m = ${missing.length ? '±' + missing.join(', ±') : '无整数缺级'}`;
    equation = `d/a = ${params.slitRatio.toFixed(2)} → 缺级 ±${missing[0] ?? '—'} ｜ I(0.18) = ${iDoubleSample.toFixed(3)}`;
    if (ghost && Math.abs(iDoubleSample - baseDoubleSample) > 1e-4) {
      const diff = iDoubleSample - baseDoubleSample;
      equation += ` ｜ 基线 ${baseDoubleSample.toFixed(3)} · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(3)}`;
    }
  } else {
    note = `φ = ${Math.round(params.midAngle)}° · I₃/I₀ = ${malus.afterP3.toFixed(3)}`;
    equation = `I₃/I₀ = (1/8)sin²(2×${Math.round(params.midAngle)}°) → ${malus.afterP3.toFixed(4)}`;
    if (ghost && Math.abs(malus.afterP3 - baseMalus.afterP3) > 1e-4) {
      const diff = malus.afterP3 - baseMalus.afterP3;
      equation += ` ｜ 基线 ${baseMalus.afterP3.toFixed(4)} · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(4)}`;
    }
  }

  const readout = step === 0
    ? `折射率 n_f = ${params.filmN.toFixed(2)} · 增透膜厚 ${dMin.toFixed(1)} nm`
    : step === 1
      ? `缝宽 a = ${params.slitWidth.toFixed(2)} · 中心角宽 Δ(sinθ) = ${centralWidth.toFixed(3)}`
      : step === 2
        ? `缝距比 d/a = ${params.slitRatio.toFixed(2)} · 剖切 x = ${params.cutX.toFixed(2)}`
        : `P2 转角 φ = ${Math.round(params.midAngle)}° · 透射 I₃/I₀ = ${malus.afterP3.toFixed(4)}`;

  // 4-row summary table values matching step 0..3
  const summaryRows = [
    { label: 'k = 0 · 薄膜', param: `n_f=${params.filmN.toFixed(2)}`, metric: `${dMin.toFixed(1)} nm`, baseMetric: `${baseDMin.toFixed(1)} nm`, val: dMin / 140, baseVal: baseDMin / 140 },
    { label: 'k = 1 · 单缝', param: `a=${params.slitWidth.toFixed(2)}`, metric: centralWidth.toFixed(3), baseMetric: baseCentralWidth.toFixed(3), val: centralWidth / 0.7, baseVal: baseCentralWidth / 0.7 },
    { label: 'k = 2 · 双缝', param: `d/a=${params.slitRatio.toFixed(1)}`, metric: missing.length ? `±${missing[0]}` : '无', baseMetric: `±${missingOrders(baseParams.slitRatio, 10)[0] ?? '—'}`, val: iDoubleSample, baseVal: baseDoubleSample },
    { label: 'k = 3 · 偏振', param: `φ=${Math.round(params.midAngle)}°`, metric: malus.afterP3.toFixed(4), baseMetric: baseMalus.afterP3.toFixed(4), val: malus.afterP3 * 8, baseVal: baseMalus.afterP3 * 8 },
  ];

  return {
    t, step, u, phase, phaseName: PHASES[phase],
    params, baseParams, selected, ghostActive: Boolean(ghost),
    dMin, centralWidth, missing, betaSample, iSingleSample, iDoubleSample, malus,
    note, noteAlpha: 1, equation, readout, summaryRows,
    notePos: step === 0 ? [0, 1.55, 0] : step === 1 ? [1.3, 2.05, -0.5] : step === 2 ? [1.3, 2.05, -0.5] : [1.1, 1.65, 0],
  };
}
