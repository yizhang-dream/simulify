import * as THREE from 'three';
import {
  DEFAULTS, newtonDarkRingRadiusMm, obliqueFilmOpticalPath,
} from '../model.js';

const mix = THREE.MathUtils.lerp;

export function createFilmScene(stage, parent, pickTargets, registerFocus) {
  const { solid, glass, dashed, vector } = stage;
  const box = new THREE.BoxGeometry();
  const sphereGeo = new THREE.SphereGeometry(0.08, 16, 12);
  const paperMat = stage.material('paper');
  const mutedMat = stage.material('muted');
  const accentMat = stage.material('accent');
  const hazardMat = stage.material('hazard');

  // 0A. Medium Wavelength Compression Slab (film-wavelength)
  const slabSub = new THREE.Group();
  parent.add(slabSub);
  const slabGlass = glass(slabSub, box, { opacity: 0.14, edgeOpacity: 0.80 });
  slabGlass.position.set(0, 0.52, 0);
  slabGlass.scale.set(2.3, 1.04, 2.3);
  slabGlass.userData.state = 0;
  pickTargets.push(slabGlass);

  const slabBasePlate = solid(slabSub, box, mutedMat);
  slabBasePlate.position.set(0, -0.06, 0);
  slabBasePlate.scale.set(6.8, 0.14, 2.8);

  const slabWaveCoral = stage.ribbon({ segments: 140, parent: slabSub, color: '#E05A47', opacity: 0.96, fillOpacity: 0.34 });
  const slabWaveGhost = stage.ribbon({ segments: 140, parent: slabSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.72, fillOpacity: 0.14 });
  const slabCrestFrames = Array.from({ length: 4 }, () =>
    dashed({ parent: slabSub, color: '#E05A47', darkColor: '#E66E59', opacity: 0.78, dashSize: 0.08, gapSize: 0.06 })
  );

  // 0B. Oblique Film Compensation AD & CD (film-oblique)
  const obliqueSub = new THREE.Group();
  parent.add(obliqueSub);
  const oblFilmGlass = glass(obliqueSub, box, { opacity: 0.14, edgeOpacity: 0.80 });
  oblFilmGlass.position.set(0, 0.25, 0);
  oblFilmGlass.scale.set(5.4, 0.65, 2.4);
  oblFilmGlass.userData.state = 0;
  pickTargets.push(oblFilmGlass);

  const oblSubPlate = solid(obliqueSub, box, mutedMat);
  oblSubPlate.position.set(0, -0.11, 0);
  oblSubPlate.scale.set(5.6, 0.12, 2.6);

  const oblRayInc = vector({ parent: obliqueSub, color: '#E05A47', darkColor: '#E66E59', radius: 0.024 });
  const oblRayTop = vector({ parent: obliqueSub, color: '#E05A47', darkColor: '#E66E59', radius: 0.024 });
  const oblRayAB = vector({ parent: obliqueSub, color: '#1C1B19', darkColor: '#C8B9A6', radius: 0.024 });
  const oblRayBC = vector({ parent: obliqueSub, color: '#1C1B19', darkColor: '#C8B9A6', radius: 0.024 });
  const oblFrontCD = dashed({ parent: obliqueSub, color: '#E05A47', darkColor: '#E66E59', opacity: 0.92, dashSize: 0.09, gapSize: 0.06 });
  const oblAdHighlight = stage.ribbon({ segments: 8, parent: obliqueSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.94, fillOpacity: 0.26 });
  const oblGhostBot = stage.ribbon({ segments: 48, parent: obliqueSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.68, fillOpacity: 0.12 });
  const oblPulseTop = solid(obliqueSub, sphereGeo, accentMat);
  const oblPulseBot = solid(obliqueSub, sphereGeo, hazardMat);

  // 0C. 3-Layer Half-Wave Loss & AR Coating (film-halfwave, film-ar)
  const stackSub = new THREE.Group();
  parent.add(stackSub);
  const stackTopGlass = glass(stackSub, box, { opacity: 0.11, edgeOpacity: 0.62 });
  stackTopGlass.position.set(0, 1.32, 0);
  stackTopGlass.scale.set(4.8, 0.44, 2.2);
  const stackMidGlass = glass(stackSub, box, { color: '#E05A47', darkColor: '#E66E59', opacity: 0.16, edgeOpacity: 0.80 });
  stackMidGlass.position.set(0, 0.64, 0);
  stackMidGlass.scale.set(4.8, 0.56, 2.2);
  stackMidGlass.userData.state = 0;
  pickTargets.push(stackMidGlass);
  const stackBotLayer = solid(stackSub, box, mutedMat);
  stackBotLayer.position.set(0, 0.14, 0);
  stackBotLayer.scale.set(4.8, 0.42, 2.2);

  const stackIncRib = stage.ribbon({ segments: 48, parent: stackSub, color: '#E05A47', opacity: 0.88, fillOpacity: 0.16 });
  const stackRef1Rib = stage.ribbon({ segments: 64, parent: stackSub, color: '#E05A47', opacity: 0.94, fillOpacity: 0.22 });
  const stackRef2Rib = stage.ribbon({ segments: 64, parent: stackSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.90, fillOpacity: 0.16 });
  const stackSumRib = stage.ribbon({ segments: 64, parent: stackSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.88, fillOpacity: 0.24 });

  // 0D. Equal-Thickness Wedge vs Equal-Inclination Rings (film-fringes)
  const fringeSub = new THREE.Group();
  parent.add(fringeSub);
  const wedgeBot = solid(fringeSub, box, paperMat);
  wedgeBot.position.set(0, 0.06, 0);
  wedgeBot.scale.set(4.6, 0.24, 3.0);
  wedgeBot.userData.state = 0;
  pickTargets.push(wedgeBot);

  const wedgeTopGlass = glass(fringeSub, box, { opacity: 0.15, edgeOpacity: 0.82 });
  wedgeTopGlass.scale.set(4.6, 0.16, 3.0);

  const wedgeStripes = Array.from({ length: 8 }, (_, k) => {
    const m = solid(fringeSub, box, k % 2 === 0 ? accentMat : hazardMat);
    m.scale.set(0.14, 0.04, 2.8);
    return m;
  });

  const hLensPts = [new THREE.Vector2(0, 0)];
  for (let i = 1; i <= 16; i++) {
    const r = (1.35 * i) / 16;
    hLensPts.push(new THREE.Vector2(r, 0.22 * (1 - (r / 1.35) ** 2)));
  }
  for (let i = 16; i >= 0; i--) {
    const r = (1.35 * i) / 16;
    hLensPts.push(new THREE.Vector2(r, -0.22 * (1 - (r / 1.35) ** 2)));
  }
  const hLensMesh = solid(fringeSub, new THREE.LatheGeometry(hLensPts, 36), paperMat);
  hLensMesh.position.set(0, 1.10, 0);

  const hFocalRings = Array.from({ length: 5 }, (_, k) => {
    const r = 0.25 + Math.sqrt(k + 0.5) * 0.42;
    const rg = new THREE.RingGeometry(r, r + 0.036, 48);
    rg.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: k % 2 === 0 ? '#E05A47' : '#1C1B19',
      transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false,
    });
    mat.userData.theme = dark => mat.color.set(k % 2 === 0 ? (dark ? '#E66E59' : '#E05A47') : (dark ? '#C8B9A6' : '#1C1B19'));
    const m = new THREE.Mesh(rg, mat);
    m.position.y = 1.72;
    fringeSub.add(m);
    return m;
  });
  const fringeRays = Array.from({ length: 4 }, () =>
    stage.ribbon({ segments: 24, parent: fringeSub, color: '#E05A47', opacity: 0.78, fillOpacity: 0.12 })
  );

  // 0E. Newton's Rings Closed-Volume Lens & Ray Paths (film-newton)
  const newtonSub = new THREE.Group();
  parent.add(newtonSub);
  const filmClip = stage.clipPlane({ axis: 'z', initial: 0.02, size: [4.2, 2.2], parent: newtonSub });
  const glassPlate = solid(newtonSub, box, paperMat);
  glassPlate.position.set(0, 0.04, 0);
  glassPlate.scale.set(4.2, 0.28, 3.6);
  glassPlate.userData.state = 0;
  pickTargets.push(glassPlate);

  const lensRadius = 1.55;
  const lensPts = [new THREE.Vector2(0, 0.18)];
  for (let i = 1; i <= 24; i++) {
    const r = (lensRadius * i) / 24;
    lensPts.push(new THREE.Vector2(r, 0.18 + 0.36 * ((r / lensRadius) ** 2)));
  }
  lensPts.push(new THREE.Vector2(lensRadius, 0.80), new THREE.Vector2(0, 0.80));
  const lensGeo = new THREE.LatheGeometry(lensPts, 48);
  const lensMat = stage.material({ preset: 'paper', space: 'world', contourStep: 0.12 });
  lensMat.side = THREE.DoubleSide;
  lensMat.clippingPlanes = [filmClip.plane];
  const lensMesh = new THREE.Mesh(lensGeo, lensMat);
  lensMesh.userData.state = 0;
  newtonSub.add(lensMesh);
  pickTargets.push(lensMesh);

  const lensCutOutline = stage.ribbon({ segments: 64, parent: newtonSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.9, fillOpacity: 0.08 });
  const baseR1Ref = newtonDarkRingRadiusMm(1, DEFAULTS.lensR, DEFAULTS.filmLambdaNm);
  const ringMeshes = Array.from({ length: 6 }, (_, k) => {
    const r = 0.24 + k * 0.21;
    const rg = new THREE.RingGeometry(r, r + 0.042, 48);
    rg.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: k % 2 === 0 ? '#E05A47' : '#1C1B19',
      transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false,
    });
    mat.userData.theme = dark => mat.color.set(k % 2 === 0 ? (dark ? '#E66E59' : '#E05A47') : (dark ? '#C8B9A6' : '#1C1B19'));
    const m = new THREE.Mesh(rg, mat);
    m.position.y = 0.185;
    newtonSub.add(m);
    return m;
  });
  const ghostRingMeshes = Array.from({ length: 6 }, (_, k) => {
    const r = 0.24 + k * 0.21;
    const rg = new THREE.RingGeometry(r, r + 0.036, 48);
    rg.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#2E6480', transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false,
    });
    mat.userData.theme = dark => mat.color.set(dark ? '#74B5D6' : '#2E6480');
    const m = new THREE.Mesh(rg, mat);
    m.position.y = 0.186;
    m.visible = false;
    newtonSub.add(m);
    return m;
  });

  const rayInc = stage.ribbon({ segments: 48, parent: newtonSub, color: '#E05A47', opacity: 0.88, fillOpacity: 0.16 });
  const rayTop = stage.ribbon({ segments: 48, parent: newtonSub, color: '#E05A47', opacity: 0.92, fillOpacity: 0.18 });
  const rayBot = stage.ribbon({ segments: 48, parent: newtonSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.88, fillOpacity: 0.14 });
  const ghostRayBot = stage.ribbon({ segments: 48, parent: newtonSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.74, fillOpacity: 0.14 });

  function update(frame, cue, focusId, notes) {
    const { u, params: p, baseParams, ghostActive } = frame;
    slabSub.visible = cue === 'film-wavelength';
    obliqueSub.visible = cue === 'film-oblique';
    stackSub.visible = cue === 'film-halfwave' || cue === 'film-ar';
    fringeSub.visible = cue === 'film-fringes';
    newtonSub.visible = cue === 'film-newton';

    registerFocus('medium-slab', { pos: [0, 0.85, 0], label: '介质块', visible: slabSub.visible });

    const omega = u * Math.PI * 4;
    if (slabSub.visible) {
      const kAir = (2 * Math.PI * 550) / p.filmLambdaNm * 1.45;
      const kMed = kAir * p.filmN;
      const kBaseMed = kAir * baseParams.filmN;
      const phaseAtX = (x, kM) => (x < -1.15 ? kAir * (x + 1.15) : x <= 1.15 ? kM * (x + 1.15) : kM * 2.3 + kAir * (x - 1.15));
      slabWaveCoral.update(
        s => { const x = mix(-3.3, 3.3, s); return [x, 0.55 + 0.36 * Math.sin(phaseAtX(x, kMed) - omega), 0.15]; },
        s => [mix(-3.3, 3.3, s), 0.55, 0.15],
        0.96
      );
      slabWaveGhost.update(
        s => { const x = mix(-3.3, 3.3, s); return [x, 0.55 + 0.36 * Math.sin(phaseAtX(x, kBaseMed) - omega), -0.35]; },
        s => [mix(-3.3, 3.3, s), 0.55, -0.35],
        ghostActive ? 0.74 : 0
      );
      slabCrestFrames.forEach((df, idx) => {
        const x = -2.6 + ((idx * 1.65 + u * 5.2) % 5.2);
        const y = 0.55 + 0.36 * Math.sin(phaseAtX(x, kMed) - omega);
        df.update([[x, 0.08, 0.15], [x, y, 0.15]], 0.78);
      });
      notes.push(
        { pos: [-2.3, 1.05, 0.15], text: `空气 λ₀=${Math.round(p.filmLambdaNm)} nm`, kind: 'pin' },
        { pos: [2.3, 1.05, 0.15], text: `介质 λₙ=${frame.mediumLambdaNm.toFixed(0)} nm`, kind: 'edge' }
      );
      if (focusId === 'medium-slab') notes.push({ pos: [0, 1.14, 0], text: `介质折射率 n = ${p.filmN.toFixed(2)}`, kind: 'pin' });
    } else if (obliqueSub.visible) {
      const { iRad, rRad, adUm, geomOpdUm } = frame.oblique;
      const { rRad: bRRad } = obliqueFilmOpticalPath(baseParams.filmThicknessUm, 1.0, baseParams.filmN, baseParams.incidentDeg);
      const hFilm = 0.65, xA = -1.2, xB = xA + hFilm * Math.tan(rRad), xC = xB + hFilm * Math.tan(rRad);
      const yTop = 0.575, yBot = -0.075, dxIn = 1.45 * Math.sin(iRad), dyIn = 1.45 * Math.cos(iRad);
      const dLen = (xC - xA) * Math.sin(iRad);
      const xD = xA + dLen * Math.sin(iRad), yD = yTop + dLen * Math.cos(iRad);

      oblRayInc.update([xA - dxIn, yTop + dyIn, 0.15], [xA, yTop, 0.15], 0.94);
      oblRayTop.update([xA, yTop, 0.15], [xA + dxIn + 0.5, yTop + dyIn + 0.35, 0.15], 0.94);
      oblRayAB.update([xA, yTop, 0.15], [xB, yBot, 0.15], 0.94);
      oblRayBC.update([xB, yBot, 0.15], [xC, yTop, 0.15], 0.94);
      oblFrontCD.update([[xC, yTop, 0.15], [xD, yD, 0.15]], 0.92);
      oblAdHighlight.update(s => [mix(xA, xD, s), mix(yTop, yD, s), 0.18], s => [mix(xA, xD, s), mix(yTop, yD, s), 0.18], 0.94);

      const bxB = xA + hFilm * Math.tan(bRRad), bxC = bxB + hFilm * Math.tan(bRRad);
      oblGhostBot.update(
        s => (s < 0.5 ? [mix(xA, bxB, s * 2), mix(yTop, yBot, s * 2), -0.25] : [mix(bxB, bxC, (s - 0.5) * 2), mix(yBot, yTop, (s - 0.5) * 2), -0.25]),
        null,
        ghostActive ? 0.68 : 0
      );
      const pTopPos = u < 0.5 ? [mix(xA - dxIn, xA, u * 2), mix(yTop + dyIn, yTop, u * 2), 0.15] : [mix(xA, xD + 0.4 * Math.sin(iRad), (u - 0.5) * 2), mix(yTop, yD + 0.4 * Math.cos(iRad), (u - 0.5) * 2), 0.15];
      const pBotPos = u < 0.5 ? [mix(xA, xB, u * 2), mix(yTop, yBot, u * 2), 0.15] : [mix(xB, xC, (u - 0.5) * 2), mix(yBot, yTop, (u - 0.5) * 2), 0.15];
      oblPulseTop.position.set(...pTopPos);
      oblPulseBot.position.set(...pBotPos);

      registerFocus('seg-ad', { pos: [(xA + xD) / 2, (yTop + yD) / 2, 0.18], label: `膜外补偿段 AD = ${adUm.toFixed(2)} μm`, visible: true });
      registerFocus('wavefront-cd', { pos: [(xC + xD) / 2, (yTop + yD) / 2, 0.15], label: '等相位面 CD', visible: true });
      notes.push(
        { pos: [xA, yTop + 0.12, 0.15], text: 'A', kind: 'edge' },
        { pos: [xB, yBot - 0.08, 0.15], text: `B (r=${frame.oblique.rDeg.toFixed(1)}°)`, kind: 'pin' },
        { pos: [(xA + xD) / 2, (yTop + yD) / 2 + 0.18, 0.18], text: `补偿段 AD=${adUm.toFixed(2)}μm`, kind: 'edge' }
      );
      if (focusId === 'wavefront-cd') notes.push({ pos: [(xC + xD) / 2, (yTop + yD) / 2, 0.15], text: '等相位面 CD ⊥ 反射光', kind: 'pin' });
    } else if (stackSub.visible) {
      const { topFlip, botFlip, netHalfWave, n1, n2, n3 } = frame.stackInfo;
      const flip1 = topFlip ? Math.PI : 0, flip2 = botFlip ? Math.PI : 0;
      stackIncRib.update(s => [-1.45, mix(2.05, 0.92, s), 0.25 * Math.sin(10 * s - omega)], s => [-1.45, mix(2.05, 0.92, s), 0], 0.88);
      stackRef1Rib.update(s => [-0.45, mix(0.92, 2.15, s), 0.26 * Math.sin(10 * s - omega + flip1)], s => [-0.45, mix(0.92, 2.15, s), 0], 0.94);
      stackRef2Rib.update(s => [0.55, mix(0.36, 2.15, s), 0.26 * Math.sin(12 * s - omega + flip2)], s => [0.55, mix(0.36, 2.15, s), 0], 0.90);
      stackSumRib.update(
        s => [1.55, mix(0.92, 2.15, s), 0.20 * (Math.sin(10 * s - omega + flip1) + Math.sin(10 * s - omega + flip2 + (cue === 'film-ar' ? Math.PI : 0)))],
        s => [1.55, mix(0.92, 2.15, s), 0],
        0.88
      );
      registerFocus('top-reflect', { pos: [-0.45, 1.35, 0.2], label: `上反射 ${topFlip ? 'π 倒相' : '无倒相'}`, visible: true });
      registerFocus('bot-reflect', { pos: [0.55, 0.65, 0.2], label: `下反射 ${botFlip ? 'π 倒相' : '无倒相'}`, visible: true });
      notes.push(
        { pos: [-0.45, 1.15, 0.25], text: `上反射 ${topFlip ? 'π 倒相' : '无倒相'}`, kind: 'edge' },
        { pos: [0.55, 0.48, 0.25], text: `下反射 ${botFlip ? 'π 倒相' : '无倒相'}`, kind: 'edge' },
        { pos: [1.55, 1.90, 0], text: `n₁=${n1.toFixed(2)}/n₂=${n2.toFixed(2)}/n₃=${n3.toFixed(2)} · δ'=${netHalfWave > 0 ? 'λ/2' : '0'}`, kind: 'pin' }
      );
    } else if (fringeSub.visible) {
      const isIncl = p.fringeMode === 1;
      wedgeTopGlass.position.set(0, isIncl ? 0.56 : 0.42, 0);
      wedgeTopGlass.rotation.z = isIncl ? 0 : 0.14;
      hLensMesh.visible = isIncl;
      hFocalRings.forEach((m, idx) => {
        m.visible = isIncl;
        const sc = 0.85 + 0.12 * Math.sin(omega * 0.25 + idx * 0.1);
        m.scale.set(sc, 1, sc);
      });
      wedgeStripes.forEach((m, idx) => {
        m.visible = !isIncl;
        m.position.set(-1.75 + idx * 0.50, 0.20 + 0.04 * idx + 0.015 * Math.sin(omega + idx), 0);
      });
      fringeRays.forEach((rib, idx) => {
        const x0 = -1.35 + idx * 0.9;
        if (!isIncl) rib.update(s => [x0, mix(1.9, 0.42, s), 0.12 * Math.sin(10 * s - omega)], s => [x0, mix(1.9, 0.42, s), 0], 0.78);
        else {
          const ang = (idx - 1.5) * 0.38;
          rib.update(s => [mix(x0, Math.sin(ang) * 0.95, s), mix(0.56, 1.72, s), 0.08 * Math.sin(8 * s - omega)], null, 0.80);
        }
      });
      registerFocus('wedge-fringes', { pos: [0, isIncl ? 1.72 : 0.32, 0], label: isIncl ? '后焦面等倾环' : '劈尖表面等厚条纹', visible: true });
      notes.push(
        { pos: [0, isIncl ? 1.85 : 1.30, 0], text: isIncl ? '后焦面等倾环（内疏外密）' : '平行正入射等厚直条纹', kind: 'pin' },
        { pos: [1.4, 0.48, 0.8], text: isIncl ? '平行平板 e 恒定' : '空气劈尖 e(x) 线性增', kind: 'pin' }
      );
    } else {
      filmClip.setPosition(0.02, true);
      const liftY = (p.lensLiftUm / 0.85) * 0.26;
      lensMesh.position.y = liftY;
      lensCutOutline.update(
        s => { const r = mix(-lensRadius, lensRadius, s); return [r, liftY + 0.18 + 0.36 * ((r / lensRadius) ** 2), 0.03]; },
        s => [mix(-lensRadius, lensRadius, s), liftY + 0.80, 0.03],
        0.9
      );
      const r1Live = newtonDarkRingRadiusMm(1, p.lensR, p.filmLambdaNm, p.newtonN, p.lensLiftUm);
      const r1Base = newtonDarkRingRadiusMm(1, baseParams.lensR, baseParams.filmLambdaNm, baseParams.newtonN, baseParams.lensLiftUm);
      const scaleLive = Math.max(0.15, r1Live / baseR1Ref);
      const scaleBase = Math.max(0.15, r1Base / baseR1Ref);
      ringMeshes.forEach(m => { m.scale.set(scaleLive, 1, scaleLive); m.material.opacity = 0.72; });
      ghostRingMeshes.forEach(m => { m.visible = ghostActive; m.scale.set(scaleBase, 1, scaleBase); });

      const rRay = 0.72, yLens = liftY + 0.18 + 0.36 * ((rRay / lensRadius) ** 2);
      const kRay = (2 * Math.PI * 550) / p.filmLambdaNm * 2.2;
      const gapPhase = ((2 * p.newtonN * (yLens - 0.18)) / 0.16) * Math.PI * (550 / p.filmLambdaNm);
      const baseGapPhase = ((2 * baseParams.newtonN * (yLens - 0.18)) / 0.16) * Math.PI * (550 / baseParams.filmLambdaNm);

      rayInc.update(s => [mix(-0.85, rRay, s), mix(1.75, yLens, s), 0.22 + 0.08 * Math.sin(kRay * s - omega)], s => [mix(-0.85, rRay, s), mix(1.75, yLens, s), 0.22], 0.88);
      rayTop.update(s => [mix(rRay, rRay + 0.92, s), mix(yLens, 1.75, s), 0.22 + 0.08 * Math.sin(kRay * (1 + s) - omega)], s => [mix(rRay, rRay + 0.92, s), mix(yLens, 1.75, s), 0.22], 0.92);
      rayBot.update(
        s => (s < 0.18 ? [mix(rRay, rRay + 0.14, s / 0.18), mix(yLens, 0.19, s / 0.18), 0.22 + 0.08 * Math.sin(kRay * (1 + 0.15 * (s / 0.18)) - omega)] : [mix(rRay + 0.14, rRay + 1.08, (s - 0.18) / 0.82), mix(0.19, 1.75, (s - 0.18) / 0.82), 0.22 + 0.08 * Math.sin(kRay * (1 + (s - 0.18) / 0.82) - omega + Math.PI + gapPhase)]),
        s => (s < 0.18 ? [mix(rRay, rRay + 0.14, s / 0.18), mix(yLens, 0.19, s / 0.18), 0.22] : [mix(rRay + 0.14, rRay + 1.08, (s - 0.18) / 0.82), mix(0.19, 1.75, (s - 0.18) / 0.82), 0.22]),
        0.88
      );
      ghostRayBot.update(
        s => (s < 0.18 ? [mix(rRay, rRay + 0.14, s / 0.18), mix(yLens, 0.19, s / 0.18), 0.22] : [mix(rRay + 0.14, rRay + 1.08, (s - 0.18) / 0.82), mix(0.19, 1.75, (s - 0.18) / 0.82), 0.22 + 0.08 * Math.sin(kRay * (1 + (s - 0.18) / 0.82) - omega + Math.PI + baseGapPhase)]),
        null,
        ghostActive ? 0.74 : 0
      );
      registerFocus('newton-gap', { pos: [0.0, 0.22, 1.15], label: `间隙 e(r) · n=${p.newtonN.toFixed(2)}`, visible: true });
      notes.push(
        { pos: [-1.05, 0.88 + liftY, 0.2], text: '平凸透镜', kind: 'pin' },
        { pos: [0.0, 0.22, 1.15], text: `间隙 n=${p.newtonN.toFixed(2)}`, kind: 'pin' },
        { pos: [1.35, 0.45, 0.35], text: '半波损失 π', kind: 'pin' }
      );
    }
  }

  return { update };
}
