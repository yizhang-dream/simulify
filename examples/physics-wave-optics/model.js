const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const STEPS = 4;
export const DURATION = STEPS;
export const LAMBDA_AR_NM = 550;
export const LAMBDA_Q3_NM = 501.5;
export const LAMBDA_DIFF_UM = 0.5015;
export const WAVE_STAGE_SCALE_UM = 0.6; // 1 stage unit = 0.6 μm

export const STEP_DEFAULT_CUE = [
  'film-wavelength',
  'single-huygens',
  'double-factor',
  'polar-transverse',
];

export const DEFAULTS = {
  filmLambdaNm: 550,
  filmN: 1.50,
  incidentDeg: 38,
  filmThicknessUm: 0.40,
  filmStack: 0,
  fringeMode: 0,
  lensR: 2.0,
  newtonN: 1.00,
  lensLiftUm: 0.00,
  slitWidthUm: 1.40,
  zoneCount: 2,
  probeSin: 0.25,
  slitRatio: 6.0,
  midAngle: 45,
  polarCount: 6,
  cutX: 1.55,
};

export const PARAM_BOUNDS = {
  filmLambdaNm: [400, 700],
  filmN: [1.00, 2.00],
  incidentDeg: [0, 75],
  filmThicknessUm: [0.10, 1.00],
  filmStack: [0, 2],
  fringeMode: [0, 1],
  lensR: [1.0, 4.0],
  newtonN: [1.00, 1.50],
  lensLiftUm: [0.00, 0.85],
  slitWidthUm: [0.50, 2.00],
  zoneCount: [2, 6],
  probeSin: [-0.95, 0.95],
  slitRatio: [2.5, 8.0],
  midAngle: [0, 90],
  polarCount: [1, 12],
  cutX: [-1.4, 2.0],
};

export const PRESETS = {
  default: {},
  highIndex: { filmN: 1.80 },
  steepAngle: { incidentDeg: 62 },
  arStack: { filmStack: 1 },
  equalInclination: { fringeMode: 1 },
  shortWave: { filmLambdaNm: 450 },
  largeLens: { lensR: 3.5 },
  liquidGap: { newtonN: 1.33 },
  halfSlit: { slitWidthUm: 0.70 },
  threeZones: { zoneCount: 3 },
  firstDark: { slitWidthUm: 1.40, probeSin: +(LAMBDA_DIFF_UM / 1.40).toFixed(4) },
  hwQ3: { slitWidthUm: 0.70, slitRatio: 4.0 },
  denseSlit: { slitWidthUm: 0.70, slitRatio: 3.0 },
  crossed: { midAngle: 0 },
  angle30: { midAngle: 30 },
  cascade10: { polarCount: 10 },
};

export function sinc(beta) {
  return Math.abs(beta) < 1e-8 ? 1 : Math.sin(beta) / beta;
}

export function arThicknessNm(nF, lambdaNm = LAMBDA_AR_NM) {
  return lambdaNm / (4 * nF);
}

export function wavelengthInMediumNm(lambdaNm, n) {
  return lambdaNm / Math.max(1e-6, n);
}

export function obliqueFilmOpticalPath(eUm, n1, n2, incidentDeg) {
  const iRad = (clamp(incidentDeg, 0, 89.5) * Math.PI) / 180;
  const sinR = clamp((n1 * Math.sin(iRad)) / Math.max(1e-6, n2), -0.999999, 0.999999);
  const rRad = Math.asin(sinR);
  const cosR = Math.cos(rRad);
  const abUm = eUm / cosR;
  const acUm = 2 * eUm * Math.tan(rRad);
  const adUm = acUm * Math.sin(iRad);
  const geomOpdUm = 2 * n2 * eUm * cosR;
  const wrongOpdUm = 2 * n2 * abUm;
  return {
    iRad,
    rRad,
    rDeg: (rRad * 180) / Math.PI,
    abUm,
    adUm,
    geomOpdUm,
    wrongOpdUm,
  };
}

const THREE_LAYER_STACKS = [
  { name: '肥皂膜（空气/水膜/空气）', n1: 1.00, n2: 1.33, n3: 1.00 },
  { name: 'MgF₂ 增透膜（空气/MgF₂/玻璃）', n1: 1.00, n2: 1.38, n3: 1.52 },
  { name: '空气劈（玻璃/空气/玻璃）', n1: 1.52, n2: 1.00, n3: 1.52 },
];

export function threeLayerReflection(stackId = 0) {
  const idx = clamp(Math.round(stackId), 0, THREE_LAYER_STACKS.length - 1);
  const s = THREE_LAYER_STACKS[idx];
  const r12 = (s.n1 - s.n2) / (s.n1 + s.n2);
  const r23 = (s.n2 - s.n3) / (s.n2 + s.n3);
  const topFlip = r12 < 0;
  const botFlip = r23 < 0;
  const netHalfWave = topFlip !== botFlip ? 0.5 : 0;
  return { ...s, stackId: idx, r12, r23, topFlip, botFlip, netHalfWave };
}

export function newtonDarkRingRadiusMm(k, lensR, lambdaNm, gapN = 1.0, liftUm = 0) {
  const term = (Math.max(0, k) * lensR * lambdaNm * 1e-9) / Math.max(1e-6, gapN) - 2 * lensR * Math.max(0, liftUm) * 1e-6;
  return Math.sqrt(Math.max(0, term)) * 1000;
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

export function malusNCascade(nIntermediate) {
  const N = Math.max(1, Math.round(nIntermediate));
  const stepDeg = 90 / (N + 1);
  const stepRad = (stepDeg * Math.PI) / 180;
  const ratioToI1 = (Math.cos(stepRad) ** 2) ** (N + 1);
  return { N, stepDeg, ratioToI1, ratioToI0: 0.5 * ratioToI1 };
}

const PHASES = ['场源建立', '三维传播', '干涉/剖切', '远屏与读数'];

function sanitizeParams(raw = {}) {
  return {
    filmLambdaNm: clamp(Number.isFinite(raw.filmLambdaNm) ? raw.filmLambdaNm : DEFAULTS.filmLambdaNm, ...PARAM_BOUNDS.filmLambdaNm),
    filmN: clamp(Number.isFinite(raw.filmN) ? raw.filmN : DEFAULTS.filmN, ...PARAM_BOUNDS.filmN),
    incidentDeg: clamp(Number.isFinite(raw.incidentDeg) ? raw.incidentDeg : DEFAULTS.incidentDeg, ...PARAM_BOUNDS.incidentDeg),
    filmThicknessUm: clamp(Number.isFinite(raw.filmThicknessUm) ? raw.filmThicknessUm : DEFAULTS.filmThicknessUm, ...PARAM_BOUNDS.filmThicknessUm),
    filmStack: Math.round(clamp(Number.isFinite(raw.filmStack) ? raw.filmStack : DEFAULTS.filmStack, ...PARAM_BOUNDS.filmStack)),
    fringeMode: Math.round(clamp(Number.isFinite(raw.fringeMode) ? raw.fringeMode : DEFAULTS.fringeMode, ...PARAM_BOUNDS.fringeMode)),
    lensR: clamp(Number.isFinite(raw.lensR) ? raw.lensR : DEFAULTS.lensR, ...PARAM_BOUNDS.lensR),
    newtonN: clamp(Number.isFinite(raw.newtonN) ? raw.newtonN : DEFAULTS.newtonN, ...PARAM_BOUNDS.newtonN),
    lensLiftUm: clamp(Number.isFinite(raw.lensLiftUm) ? raw.lensLiftUm : DEFAULTS.lensLiftUm, ...PARAM_BOUNDS.lensLiftUm),
    slitWidthUm: clamp(Number.isFinite(raw.slitWidthUm) ? raw.slitWidthUm : DEFAULTS.slitWidthUm, ...PARAM_BOUNDS.slitWidthUm),
    zoneCount: Math.round(clamp(Number.isFinite(raw.zoneCount) ? raw.zoneCount : DEFAULTS.zoneCount, ...PARAM_BOUNDS.zoneCount)),
    probeSin: clamp(Number.isFinite(raw.probeSin) ? raw.probeSin : DEFAULTS.probeSin, ...PARAM_BOUNDS.probeSin),
    slitRatio: clamp(Number.isFinite(raw.slitRatio) ? raw.slitRatio : DEFAULTS.slitRatio, ...PARAM_BOUNDS.slitRatio),
    midAngle: clamp(Number.isFinite(raw.midAngle) ? raw.midAngle : DEFAULTS.midAngle, ...PARAM_BOUNDS.midAngle),
    polarCount: Math.round(clamp(Number.isFinite(raw.polarCount) ? raw.polarCount : DEFAULTS.polarCount, ...PARAM_BOUNDS.polarCount)),
    cutX: clamp(Number.isFinite(raw.cutX) ? raw.cutX : DEFAULTS.cutX, ...PARAM_BOUNDS.cutX),
  };
}

export function solve(rawParams = DEFAULTS, time = 0, selected = -1, ghost = false, rawBaseline = DEFAULTS, rawCue = '') {
  const params = sanitizeParams(rawParams);
  const baseParams = sanitizeParams(rawBaseline);
  const t = clamp(Number.isFinite(time) ? time : 0, 0, DURATION);
  const step = Math.min(STEPS - 1, Math.floor(t));
  const u = t === DURATION ? 1 : t - step;
  const phase = u < 0.22 ? 0 : u < 0.65 ? 1 : u < 0.82 ? 2 : 3;
  const cue = rawCue || STEP_DEFAULT_CUE[step];

  const mediumLambdaNm = wavelengthInMediumNm(params.filmLambdaNm, params.filmN);
  const baseMediumLambdaNm = wavelengthInMediumNm(baseParams.filmLambdaNm, baseParams.filmN);
  const oblique = obliqueFilmOpticalPath(params.filmThicknessUm, 1.0, params.filmN, params.incidentDeg);
  const baseOblique = obliqueFilmOpticalPath(baseParams.filmThicknessUm, 1.0, baseParams.filmN, baseParams.incidentDeg);
  const stackInfo = threeLayerReflection(params.filmStack);
  const r1 = newtonDarkRingRadiusMm(1, params.lensR, params.filmLambdaNm, params.newtonN, params.lensLiftUm);
  const baseR1 = newtonDarkRingRadiusMm(1, baseParams.lensR, baseParams.filmLambdaNm, baseParams.newtonN, baseParams.lensLiftUm);
  const centralWidth = Math.min(2, (2 * LAMBDA_DIFF_UM) / params.slitWidthUm);
  const baseCentralWidth = Math.min(2, (2 * LAMBDA_DIFF_UM) / baseParams.slitWidthUm);

  const betaSample = (Math.PI * params.slitWidthUm * params.probeSin) / LAMBDA_DIFF_UM;
  const iSingleSample = sinc(betaSample) ** 2;
  const doubleSummary = doubleSlitSummary(params.slitWidthUm, params.slitRatio, LAMBDA_DIFF_UM);
  const baseDoubleSummary = doubleSlitSummary(baseParams.slitWidthUm, baseParams.slitRatio, LAMBDA_DIFF_UM);

  const malus = malusThreePolarizers(params.midAngle);
  const baseMalus = malusThreePolarizers(baseParams.midAngle);
  const nCascade = malusNCascade(params.polarCount);
  const baseNCascade = malusNCascade(baseParams.polarCount);

  let note = '';
  let equation = '';
  let readout = '';
  let notePos = [0, 1.58, 0];

  if (cue === 'film-wavelength') {
    note = `n = ${params.filmN.toFixed(2)} · λₙ = ${mediumLambdaNm.toFixed(1)} nm`;
    equation = `λₙ = λ₀/n = ${Math.round(params.filmLambdaNm)}/${params.filmN.toFixed(2)} → ${mediumLambdaNm.toFixed(1)} nm`;
    if (ghost && Math.abs(mediumLambdaNm - baseMediumLambdaNm) > 0.5) {
      const diff = mediumLambdaNm - baseMediumLambdaNm;
      equation += ` ｜ 对照 ${baseMediumLambdaNm.toFixed(1)} nm · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)} nm`;
    }
    readout = `折射率 n = ${params.filmN.toFixed(2)} · 真空 λ₀ = ${Math.round(params.filmLambdaNm)} nm · 介质波长 λₙ = ${mediumLambdaNm.toFixed(1)} nm`;
    notePos = [0, 1.48, 0];
  } else if (cue === 'film-oblique') {
    note = `i = ${Math.round(params.incidentDeg)}° · r = ${oblique.rDeg.toFixed(1)}° · δ = ${oblique.geomOpdUm.toFixed(3)} μm`;
    equation = `δ = 2e√(n₂²−sin²i) = ${oblique.geomOpdUm.toFixed(3)} μm (扣除 AD = ${oblique.adUm.toFixed(3)} μm)`;
    if (ghost && Math.abs(oblique.geomOpdUm - baseOblique.geomOpdUm) > 1e-3) {
      const diff = oblique.geomOpdUm - baseOblique.geomOpdUm;
      equation += ` ｜ 对照 ${baseOblique.geomOpdUm.toFixed(3)} μm · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(3)} μm`;
    }
    readout = `入射角 i = ${Math.round(params.incidentDeg)}° · 折射角 r = ${oblique.rDeg.toFixed(1)}° · 补偿段 AD = ${oblique.adUm.toFixed(3)} μm`;
    notePos = [0, 1.62, 0];
  } else if (cue === 'film-halfwave' || cue === 'film-ar') {
    const arD = arThicknessNm(1.38, params.filmLambdaNm);
    note = `${stackInfo.name} · δ' = ${stackInfo.netHalfWave > 0 ? 'λ/2' : '0'}`;
    equation = `r₁₂ = ${stackInfo.r12.toFixed(2)} (${stackInfo.topFlip ? 'π 倒相' : '无倒相'}) · r₂₃ = ${stackInfo.r23.toFixed(2)} (${stackInfo.botFlip ? 'π 倒相' : '无倒相'}) · 净附加 δ' = ${stackInfo.netHalfWave > 0 ? 'λ/2' : '0'}`;
    if (cue === 'film-ar') equation += ` ｜ MgF₂ 最小膜厚 d = ${arD.toFixed(1)} nm`;
    readout = `n₁=${stackInfo.n1.toFixed(2)} / n₂=${stackInfo.n2.toFixed(2)} / n₃=${stackInfo.n3.toFixed(2)} · 净半波损失 δ' = ${stackInfo.netHalfWave > 0 ? 'λ/2' : '0'}`;
    notePos = [0, 1.56, 0];
  } else if (cue === 'film-fringes') {
    const isIncl = params.fringeMode === 1;
    note = isIncl ? '等倾条纹：e 恒定，同心环内疏外密' : '等厚劈尖：i 恒定，条纹即厚度等高线';
    equation = isIncl
      ? `等倾条纹 (e=${params.filmThicknessUm.toFixed(2)} μm 恒定)：δ = 2e√(n²−sin²i) + δ'，环心 i=0 级次最高`
      : `等厚条纹 (i≈0° 恒定)：Δe = λ/(2n) = ${(wavelengthInMediumNm(params.filmLambdaNm, params.filmN) / 2).toFixed(1)} nm 移动一级`;
    readout = isIncl ? '等倾干涉 · 扩展光源 + 会聚透镜后焦面圆环' : '等厚干涉 · 平行光正入射劈尖表面直条纹';
    notePos = [0, 1.66, 0];
  } else if (step === 0) {
    note = `λ = ${Math.round(params.filmLambdaNm)} nm · n = ${params.newtonN.toFixed(2)} · r₁ = ${r1.toFixed(3)} mm`;
    equation = `r₁ = √(Rλ/n − 2R·Δh) → ${r1.toFixed(3)} mm`;
    if (ghost && Math.abs(r1 - baseR1) > 1e-3) {
      const diff = r1 - baseR1;
      equation += ` ｜ 对照 ${baseR1.toFixed(3)} mm · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(3)} mm`;
    }
    readout = `波长 λ = ${Math.round(params.filmLambdaNm)} nm · R = ${params.lensR.toFixed(1)} m · 液隙 n = ${params.newtonN.toFixed(2)} · 抬高 ${params.lensLiftUm.toFixed(2)} μm`;
    notePos = [0, 1.58, 0];
  } else if (cue === 'single-zones') {
    const even = params.zoneCount % 2 === 0;
    note = `半波带数 M = ${params.zoneCount} · ${even ? '两两完全抵消（暗纹）' : '余 1 条未抵消（次亮）'}`;
    equation = `a sinθ = (${params.zoneCount}/2)λ · 分成 ${params.zoneCount} 个半波带 → 净剩 ${even ? '0' : `1/${params.zoneCount}`} 缝宽`;
    readout = `半波带分割 M = ${params.zoneCount} · ${even ? '偶数对消 → 暗纹' : '奇数余 1 → 次级明纹'}`;
    notePos = [1.1, 1.92, 0];
  } else if (step === 1) {
    note = `sinθ = ${params.probeSin.toFixed(2)} · β = ${(betaSample / Math.PI).toFixed(2)}π · I/I₀ = ${iSingleSample.toFixed(3)}`;
    equation = `Δ(sinθ) = 2λ/a = ${centralWidth.toFixed(3)} ｜ β = ${(betaSample / Math.PI).toFixed(2)}π · I/I₀ = ${iSingleSample.toFixed(3)}`;
    if (ghost && Math.abs(centralWidth - baseCentralWidth) > 1e-4) {
      const diff = centralWidth - baseCentralWidth;
      equation += ` ｜ 对照 ${baseCentralWidth.toFixed(3)} · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(3)}`;
    }
    readout = `缝宽 a = ${params.slitWidthUm.toFixed(2)} μm · 中央角宽 Δ(sinθ) = ${centralWidth.toFixed(3)}`;
    notePos = [1.25, 2.05, -0.5];
  } else if (step === 2) {
    const missText = doubleSummary.missing.length ? `±${doubleSummary.missing.join(', ±')}` : '无整数缺级';
    note = `d/a = ${params.slitRatio.toFixed(1)} · 缺级 ${missText} · 可见 ${doubleSummary.visibleCount} 条`;
    equation = `d/a = ${params.slitRatio.toFixed(2)} · 截止 |m| ≤ ${doubleSummary.mMax} · 可见 ${doubleSummary.visibleCount} 条 · 末级 m=±${doubleSummary.lastVisibleOrder} I/I₀ = ${doubleSummary.lastVisibleIntensity.toFixed(4)}`;
    if (ghost && (Math.abs(doubleSummary.lastVisibleIntensity - baseDoubleSummary.lastVisibleIntensity) > 1e-4 || doubleSummary.visibleCount !== baseDoubleSummary.visibleCount)) {
      const diff = doubleSummary.lastVisibleIntensity - baseDoubleSummary.lastVisibleIntensity;
      equation += ` ｜ 对照 ${baseDoubleSummary.visibleCount} 条 (${baseDoubleSummary.lastVisibleIntensity.toFixed(4)}) · Δ ${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(4)}`;
    }
    readout = `缝距比 d/a = ${params.slitRatio.toFixed(1)} · 截止级次 m ≤ ${doubleSummary.mMax} · 可见 ${doubleSummary.visibleCount} 条`;
    notePos = [1.25, 2.05, -0.5];
  } else if (cue === 'polar-transverse') {
    note = '纵波（声波）沿 k 压缩 vs 横波（光波）E ⊥ B ⊥ k';
    equation = '麦克斯韦横波约束：E ⊥ k, B ⊥ k, E × B ∥ k, E = cB';
    readout = '后轨：声波纵振无偏振 · 前轨：电磁横波 E ⊥ B ⊥ k';
    notePos = [0, 1.72, 0];
  } else if (cue === 'polar-natural') {
    note = '自然光各方位等概率 → 过 P₁ 严格减半 I₁ = I₀/2';
    equation = '⟨cos²α⟩ = (1/2π)∫₀²π cos²α dα = 1/2 ⇒ I₁ = 0.500 I₀';
    readout = `自然光 6 方位等权入射 · P₁ 竖直透振 I₁/I₀ = 0.500 · P₂(${Math.round(params.midAngle)}°) 检偏`;
    notePos = [0.2, 1.72, 0];
  } else if (cue === 'polar-ncascade') {
    note = `N = ${nCascade.N} 片（每步 ${nCascade.stepDeg.toFixed(1)}°）· 透射 ${ (nCascade.ratioToI1 * 100).toFixed(1) }% I₁`;
    equation = `Iₙ/I₀ = (1/2)[cos²(90°/${nCascade.N + 1})]^${nCascade.N + 1} → ${nCascade.ratioToI0.toFixed(4)} (${(nCascade.ratioToI1 * 100).toFixed(1)}% I₁)`;
    if (ghost && Math.abs(nCascade.ratioToI0 - baseNCascade.ratioToI0) > 1e-4) {
      const diff = nCascade.ratioToI0 - baseNCascade.ratioToI0;
      equation += ` ｜ 对照 N=${baseNCascade.N}: ${baseNCascade.ratioToI0.toFixed(4)} · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(4)}`;
    }
    readout = `插入 N = ${nCascade.N} 片偏振片 · 每步转角 ${nCascade.stepDeg.toFixed(1)}° · 透射 Iₙ/I₀ = ${nCascade.ratioToI0.toFixed(4)}`;
    notePos = [0.2, 1.72, 0];
  } else {
    note = `φ = ${Math.round(params.midAngle)}° · I₃/I₀ = ${malus.afterP3.toFixed(4)}`;
    equation = `I₃/I₀ = (1/8)sin²(2×${Math.round(params.midAngle)}°) → ${malus.afterP3.toFixed(4)}`;
    if (ghost && Math.abs(malus.afterP3 - baseMalus.afterP3) > 1e-4) {
      const diff = malus.afterP3 - baseMalus.afterP3;
      equation += ` ｜ 对照 ${baseMalus.afterP3.toFixed(4)} · Δ ${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(4)}`;
    }
    readout = `P₂ 转角 φ = ${Math.round(params.midAngle)}° · 透射 I₃/I₀ = ${malus.afterP3.toFixed(4)}`;
    notePos = [1.1, 1.68, 0];
  }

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
    cue,
    u,
    phase,
    phaseName: PHASES[phase],
    params,
    baseParams,
    selected,
    ghostActive: Boolean(ghost),
    mediumLambdaNm,
    oblique,
    stackInfo,
    r1,
    centralWidth,
    betaSample,
    iSingleSample,
    doubleSummary,
    missing: doubleSummary.missing,
    malus,
    nCascade,
    note,
    noteAlpha: 1,
    equation,
    readout,
    summaryRows,
    notePos,
  };
}
