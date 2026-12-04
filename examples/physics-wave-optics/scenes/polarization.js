import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;

export function createPolarizationScene(stage, parent, pickTargets, registerFocus, onParamChange) {
  const { solid, vector } = stage;
  const box = new THREE.BoxGeometry();
  const sphereGeo = new THREE.SphereGeometry(0.085, 16, 12);
  const paperMat = stage.material('paper');
  const mutedMat = stage.material('muted');
  const accentMat = stage.material('accent');
  const hazardMat = stage.material('hazard');

  // 3A. Longitudinal Sound vs Transverse EM (polar-transverse)
  const longitudinalSub = new THREE.Group();
  parent.add(longitudinalSub);
  const longAxis = stage.ribbon({ segments: 4, parent: longitudinalSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.45, fillOpacity: 0 });
  longAxis.update(u => [-2.8 + 5.6 * u, 0.95, -1.15], u => [-2.8 + 5.6 * u, 0.95, -1.15], 0.45);
  const transAxis = stage.ribbon({ segments: 4, parent: longitudinalSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.45, fillOpacity: 0 });
  transAxis.update(u => [-2.8 + 5.6 * u, 0.95, 0.95], u => [-2.8 + 5.6 * u, 0.95, 0.95], 0.45);
  const longParticles = Array.from({ length: 14 }, (_, i) => {
    const m = solid(longitudinalSub, sphereGeo, i % 2 === 0 ? accentMat : mutedMat);
    m.scale.setScalar(1.20);
    m.userData.state = 3;
    pickTargets.push(m);
    return m;
  });
  const transE = stage.ribbon({ segments: 110, parent: longitudinalSub, color: '#E05A47', opacity: 0.96, fillOpacity: 0.30 });
  const transB = stage.ribbon({ segments: 110, parent: longitudinalSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.80, fillOpacity: 0.16 });
  const vecE = vector({ parent: longitudinalSub, color: '#E05A47', darkColor: '#E66E59', radius: 0.025 });
  const vecB = vector({ parent: longitudinalSub, color: '#1C1B19', darkColor: '#C8B9A6', radius: 0.025 });
  const vecK = vector({ parent: longitudinalSub, color: '#2E6480', darkColor: '#74B5D6', radius: 0.025 });

  // 3B. Natural Light 1/2 Attenuation & 3-Polarizer Assembly
  const threePolSub = new THREE.Group();
  parent.add(threePolSub);
  const p1Ring = solid(threePolSub, new THREE.TorusGeometry(0.95, 0.06, 12, 32), mutedMat);
  p1Ring.rotation.y = Math.PI / 2;
  p1Ring.position.set(-2.0, 0.95, 0);
  const p1Slats = solid(threePolSub, box, paperMat);
  p1Slats.position.set(-2.0, 0.95, 0);
  p1Slats.scale.set(0.05, 1.75, 0.10);

  const p2Ring = solid(threePolSub, new THREE.TorusGeometry(0.95, 0.065, 12, 32), accentMat);
  p2Ring.rotation.y = Math.PI / 2;
  p2Ring.position.set(0.0, 0.95, 0);
  const p2Slats = solid(threePolSub, box, accentMat);
  p2Slats.position.set(0.0, 0.95, 0);
  p2Slats.scale.set(0.06, 1.75, 0.10);
  p2Ring.userData.state = p2Slats.userData.state = 3;
  pickTargets.push(p2Ring, p2Slats);

  const p3Ring = solid(threePolSub, new THREE.TorusGeometry(0.95, 0.06, 12, 32), hazardMat);
  p3Ring.rotation.y = Math.PI / 2;
  p3Ring.position.set(2.0, 0.95, 0);
  const p3Slats = solid(threePolSub, box, hazardMat);
  p3Slats.position.set(2.0, 0.95, 0);
  p3Slats.scale.set(0.05, 0.10, 1.75);

  const polAxis = stage.ribbon({ segments: 4, parent: threePolSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.45, fillOpacity: 0 });
  polAxis.update(u => [-3.15 + 6.3 * u, 0.95, 0], u => [-3.15 + 6.3 * u, 0.95, 0], 0.45);

  const natAzimuths = [0, Math.PI / 6, Math.PI / 3, Math.PI / 2, (2 * Math.PI) / 3, (5 * Math.PI) / 6];
  const natPhases = [0, 1.0, 2.1, 3.1, 4.2, 5.2];
  const natWaves = natAzimuths.map((alpha, idx) => ({
    alpha,
    phaseOffset: natPhases[idx],
    eRib: stage.ribbon({ segments: 36, parent: threePolSub, color: '#E05A47', opacity: 0.68, fillOpacity: 0.10 }),
    bRib: stage.ribbon({ segments: 36, parent: threePolSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.50, fillOpacity: 0.06 }),
  }));
  const projVecP1 = vector({ parent: threePolSub, color: '#2E6480', darkColor: '#74B5D6', radius: 0.025 });

  const eWave = stage.ribbon({ segments: 120, parent: threePolSub, color: '#E05A47', opacity: 0.96, fillOpacity: 0.28 });
  const bWave = stage.ribbon({ segments: 120, parent: threePolSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.76, fillOpacity: 0.14 });
  const eGhost = stage.ribbon({ segments: 120, parent: threePolSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.68, fillOpacity: 0.12 });

  const polKnob = solid(threePolSub, new THREE.SphereGeometry(0.14, 14, 10), accentMat);
  stage.dragHandle(polKnob, {
    planeNormal: [1, 0, 0],
    planePoint: [0, 0.95, 0],
    onDrag(hit) {
      const dy = hit.y - 0.95;
      const dz = hit.z;
      const rawDeg = Math.abs(THREE.MathUtils.radToDeg(Math.atan2(dz, Math.max(0.01, dy))));
      const nextAngle = Math.round(clamp(rawDeg, 0, 90));
      onParamChange({ midAngle: nextAngle });
    },
  });

  // 3C. N-Polarizer Helical Cascade (polar-ncascade)
  const nCascadeSub = new THREE.Group();
  parent.add(nCascadeSub);
  const ncP1Ring = solid(nCascadeSub, new THREE.TorusGeometry(0.90, 0.05, 10, 28), mutedMat);
  ncP1Ring.rotation.y = Math.PI / 2;
  ncP1Ring.position.set(-2.3, 0.95, 0);
  const ncP1Slat = solid(nCascadeSub, box, paperMat);
  ncP1Slat.position.set(-2.3, 0.95, 0);
  ncP1Slat.scale.set(0.04, 1.65, 0.08);
  const ncP3Ring = solid(nCascadeSub, new THREE.TorusGeometry(0.90, 0.05, 10, 28), hazardMat);
  ncP3Ring.rotation.y = Math.PI / 2;
  ncP3Ring.position.set(2.3, 0.95, 0);
  const ncP3Slat = solid(nCascadeSub, box, hazardMat);
  ncP3Slat.position.set(2.3, 0.95, 0);
  ncP3Slat.scale.set(0.04, 0.08, 1.65);

  const ncPool = Array.from({ length: 12 }, () => {
    const ring = solid(nCascadeSub, new THREE.TorusGeometry(0.84, 0.04, 10, 24), accentMat);
    ring.rotation.y = Math.PI / 2;
    ring.userData.state = 3;
    const slat = solid(nCascadeSub, box, accentMat);
    slat.scale.set(0.04, 1.54, 0.07);
    slat.userData.state = 3;
    pickTargets.push(ring, slat);
    return { ring, slat };
  });
  const ncEWave = stage.ribbon({ segments: 140, parent: nCascadeSub, color: '#E05A47', opacity: 0.96, fillOpacity: 0.28 });
  const ncBWave = stage.ribbon({ segments: 140, parent: nCascadeSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.72, fillOpacity: 0.14 });
  const ncGhost = stage.ribbon({ segments: 140, parent: nCascadeSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.68, fillOpacity: 0.12 });

  function update(frame, cue, focusId, notes) {
    const { u, params: p, baseParams, ghostActive } = frame;
    longitudinalSub.visible = cue === 'polar-transverse';
    threePolSub.visible = cue === 'polar-natural' || cue === 'polar-three' || cue === 'polar-lab';
    nCascadeSub.visible = cue === 'polar-ncascade';
    const phase0 = u * Math.PI * 6;

    registerFocus('sound-longitudinal', { pos: [0, 0.95, -1.15], label: '声波纵振球列', visible: longitudinalSub.visible });
    registerFocus('em-transverse', { pos: [0, 1.35, 0.95], label: '电磁横波 E⊥B⊥k', visible: longitudinalSub.visible });
    registerFocus('natural-rosette', { pos: [-2.6, 1.25, 0], label: '自然光六方位波列', visible: threePolSub.visible });
    registerFocus('p2-projector', { pos: [0, 1.55, 0], label: `P₂ 矢量投影器 (${Math.round(p.midAngle)}°)`, visible: threePolSub.visible });
    registerFocus('ncascade-helix', { pos: [0, 1.45, 0], label: `${p.polarCount} 片螺旋偏振隧道`, visible: nCascadeSub.visible });

    if (longitudinalSub.visible) {
      longParticles.forEach((m, i) => {
        const x0 = -2.5 + (i / 13) * 5.0;
        m.position.set(x0 + 0.24 * Math.sin(2.4 * x0 - phase0), 0.95, -1.15);
      });
      transE.update(s => { const x = mix(-2.8, 2.8, s); return [x, 0.95 + 0.68 * Math.sin(3.6 * x - phase0), 0.95]; }, s => [mix(-2.8, 2.8, s), 0.95, 0.95], 0.96);
      transB.update(s => { const x = mix(-2.8, 2.8, s); return [x, 0.95, 0.95 + 0.50 * Math.sin(3.6 * x - phase0)]; }, s => [mix(-2.8, 2.8, s), 0.95, 0.95], 0.80);
      const xRef = 0.45, vRef = Math.sin(3.6 * xRef - phase0);
      vecE.update([xRef, 0.95, 0.95], [xRef, 0.95 + 0.72 * Math.sign(vRef || 1) * Math.max(0.25, Math.abs(vRef)), 0.95], 0.95);
      vecB.update([xRef, 0.95, 0.95], [xRef, 0.95, 0.95 + 0.55 * Math.sign(vRef || 1) * Math.max(0.25, Math.abs(vRef))], 0.95);
      vecK.update([xRef, 0.95, 0.95], [xRef + 0.78, 0.95, 0.95], 0.95);
      notes.push(
        { pos: [0, 1.32, -1.15], text: '声波纵振（沿 k 轴对称）', kind: 'pin' },
        { pos: [0, 1.65, 0.95], text: '光波横振 E ⊥ B ⊥ k', kind: 'pin' }
      );
    } else if (nCascadeSub.visible) {
      const N = p.polarCount, stepRad = (Math.PI / 2) / (N + 1);
      ncPool.forEach((item, idx) => {
        const vis = idx < N;
        item.ring.visible = item.slat.visible = vis;
        if (vis) {
          const x = mix(-1.85, 1.85, (idx + 1) / (N + 1));
          const ang = (idx + 1) * stepRad;
          item.ring.position.set(x, 0.95, 0);
          item.slat.position.set(x, 0.95, 0);
          item.slat.rotation.x = ang;
        }
      });
      const evalCascade = x => {
        if (x <= -2.3) return { ang: 0, amp: 0.72 };
        if (x >= 2.3) return { ang: Math.PI / 2, amp: 0.72 * Math.sqrt(frame.nCascade.ratioToI1) };
        const frac = (x + 2.3) / 4.6;
        const stageIdx = Math.min(N, Math.floor(frac * (N + 1)));
        return { ang: stageIdx * stepRad, amp: 0.72 * (Math.cos(stepRad) ** stageIdx) };
      };
      ncEWave.update(s => { const x = mix(-2.9, 2.9, s); const { ang, amp } = evalCascade(x); const v = amp * Math.sin(4.6 * x - phase0); return [x, 0.95 + v * Math.cos(ang), v * Math.sin(ang)]; }, s => [mix(-2.9, 2.9, s), 0.95, 0], 0.96);
      ncBWave.update(s => { const x = mix(-2.9, 2.9, s); const { ang, amp } = evalCascade(x); const v = amp * 0.70 * Math.sin(4.6 * x - phase0); return [x, 0.95 - v * Math.sin(ang), v * Math.cos(ang)]; }, s => [mix(-2.9, 2.9, s), 0.95, 0], 0.72);
      ncGhost.update(s => { const x = mix(-2.9, 2.9, s); const k = 4.6 * x - phase0; const amp = x < 0 ? 0.72 : x < 2.3 ? 0.72 * Math.SQRT1_2 : 0.36; const ang = x < 0 ? 0 : x < 2.3 ? Math.PI / 4 : Math.PI / 2; const v = amp * Math.sin(k); return [x, 0.95 + v * Math.cos(ang), v * Math.sin(ang)]; }, s => [mix(-2.9, 2.9, s), 0.95, 0], ghostActive ? 0.68 : 0);
      notes.push(
        { pos: [-2.3, 2.05, 0], text: 'P₁ (0°)', kind: 'pin' },
        { pos: [0, 2.15, 0], text: `N=${N} 片 (${frame.nCascade.stepDeg.toFixed(1)}°/步)`, kind: 'pin' },
        { pos: [2.3, 2.05, 0], text: 'P₃ (90°)', kind: 'pin' }
      );
    } else {
      const rad = (p.midAngle * Math.PI) / 180;
      const baseRad = (baseParams.midAngle * Math.PI) / 180;
      const showP3 = cue !== 'polar-natural';
      p3Ring.visible = p3Slats.visible = showP3;
      p2Slats.rotation.x = rad;
      polKnob.position.set(0, 0.95 + 0.95 * Math.cos(rad), 0.95 * Math.sin(rad));

      natWaves.forEach(({ alpha, phaseOffset, eRib, bRib }) => {
        const ca = Math.cos(alpha), sa = Math.sin(alpha);
        eRib.update(s => { const x = mix(-3.15, -2.0, s); const amp = 0.56 * Math.sin(4.6 * x - phase0 + phaseOffset); return [x, 0.95 + amp * ca, amp * sa]; }, s => [mix(-3.15, -2.0, s), 0.95, 0], 0.68);
        bRib.update(s => { const x = mix(-3.15, -2.0, s); const amp = 0.38 * Math.sin(4.6 * x - phase0 + phaseOffset); return [x, 0.95 - amp * sa, amp * ca]; }, s => [mix(-3.15, -2.0, s), 0.95, 0], 0.50);
      });
      projVecP1.update([-1.85, 0.95, 0], [-1.85, 0.95 + 0.72, 0], cue === 'polar-natural' ? 0.92 : 0);

      const polWaveState = (x, angleRad) => {
        const k = 4.6 * x - phase0;
        if (x < 0.0) return { alpha: 0, eAmp: 0.72 * Math.sin(k), bAmp: 0.52 * Math.sin(k) };
        if (!showP3 || x < 2.0) {
          const c = Math.cos(angleRad);
          return { alpha: angleRad, eAmp: 0.72 * c * Math.sin(k), bAmp: 0.52 * c * Math.sin(k) };
        }
        const cs = Math.cos(angleRad) * Math.sin(angleRad);
        return { alpha: Math.PI / 2, eAmp: 0.72 * cs * Math.sin(k), bAmp: 0.52 * cs * Math.sin(k) };
      };
      eWave.update(s => { const x = mix(-2.0, 3.15, s); const { alpha, eAmp } = polWaveState(x, rad); return [x, 0.95 + eAmp * Math.cos(alpha), eAmp * Math.sin(alpha)]; }, s => [mix(-2.0, 3.15, s), 0.95, 0], 0.96);
      bWave.update(s => { const x = mix(-2.0, 3.15, s); const { alpha, bAmp } = polWaveState(x, rad); return [x, 0.95 - bAmp * Math.sin(alpha), bAmp * Math.cos(alpha)]; }, s => [mix(-2.0, 3.15, s), 0.95, 0], 0.76);
      eGhost.update(s => { const x = mix(-2.0, 3.15, s); const { alpha, eAmp } = polWaveState(x, baseRad); return [x, 0.95 + eAmp * Math.cos(alpha), eAmp * Math.sin(alpha)]; }, s => [mix(-2.0, 3.15, s), 0.95, 0], ghostActive ? 0.65 : 0);

      notes.push(
        { pos: [-2.0, 2.20, 0], text: 'P₁ (0°)', kind: 'pin' },
        { pos: [0.0, 2.25, 0], text: `P₂ (${Math.round(p.midAngle)}°)`, kind: 'pin' }
      );
      if (showP3) notes.push({ pos: [2.0, 2.20, 0], text: 'P₃ (90°)', kind: 'pin' });
      else notes.push({ pos: [1.5, 1.65, 0], text: 'I₁ = I₀/2', kind: 'edge' });
      if (focusId === 'natural-rosette') notes.push({ pos: [-2.6, 1.55, 0], text: '⟨cos²α⟩ = 1/2', kind: 'edge' });
    }
  }

  return { update };
}
