import * as THREE from 'three';
import {
  LAMBDA_DIFF_UM, doubleSlitIntensity, phasorSpiral, singleSlitIntensity,
  slitStageGeometry, wavefrontHeight,
} from '../model.js';

const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;

export function createDiffractionScene(stage, parent, pickTargets, registerFocus, onParamChange) {
  const { solid, glass, dashed } = stage;
  const box = new THREE.BoxGeometry();
  const sphereGeo = new THREE.SphereGeometry(0.08, 14, 10);
  const paperMat = stage.material('paper');
  const mutedMat = stage.material('muted');
  const accentMat = stage.material('accent');
  const hazardMat = stage.material('hazard');

  const waveClip = stage.clipPlane({ axis: 'x', initial: 1.55, size: [4.2, 2.5], parent });
  const waveMat = stage.material({ preset: 'paper', space: 'world', contourStep: 0.16 });
  waveMat.clippingPlanes = [waveClip.plane];
  const waveSurf = stage.surface({ nx: 52, nz: 34, xRange: [-2.2, 1.95], zRange: [-1.75, 1.75], parent, paint: waveMat });
  waveSurf.mesh.userData.state = 1;
  pickTargets.push(waveSurf.mesh);

  const jawLeft = solid(parent, box, hazardMat);
  const jawRight = solid(parent, box, hazardMat);
  const septum = solid(parent, box, hazardMat);
  jawLeft.userData.state = jawRight.userData.state = 1;
  septum.userData.state = 2;
  pickTargets.push(jawLeft, jawRight, septum);

  const screenSill = solid(parent, box, paperMat);
  screenSill.position.set(2.34, 0.08, 0);
  screenSill.scale.set(0.24, 0.16, 3.8);
  screenSill.userData.state = 2;
  pickTargets.push(screenSill);

  const postNear = solid(parent, box, mutedMat);
  postNear.position.set(2.34, 0.96, 1.84);
  postNear.scale.set(0.10, 1.82, 0.10);
  const postFar = solid(parent, box, mutedMat);
  postFar.position.set(2.34, 0.96, -1.84);
  postFar.scale.set(0.10, 1.82, 0.10);
  const topRail = solid(parent, box, mutedMat);
  topRail.position.set(2.34, 1.86, 0);
  topRail.scale.set(0.08, 0.07, 3.78);

  const backdropGeo = new THREE.PlaneGeometry(3.56, 1.66);
  backdropGeo.rotateY(Math.PI / 2);
  const backdropMat = new THREE.MeshBasicMaterial({
    color: '#1C1B19', transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false,
  });
  backdropMat.userData.theme = dark => backdropMat.color.set(dark ? '#F6EDDF' : '#1C1B19');
  const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
  backdropMesh.position.set(2.34, 0.99, 0);
  parent.add(backdropMesh);

  const screenRidge = stage.ribbon({ segments: 120, parent, color: '#E05A47', opacity: 0.96, fillOpacity: 0.34 });
  const singleEnvRidge = stage.ribbon({ segments: 120, parent, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.82, fillOpacity: 0.08 });
  const cosRefRidge = stage.ribbon({ segments: 120, parent, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.62, fillOpacity: 0.08 });
  const ghostRidge = stage.ribbon({ segments: 120, parent, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.74, fillOpacity: 0.14 });
  const probeLine = stage.ribbon({ segments: 4, parent, color: '#E05A47', opacity: 0.95, fillOpacity: 0 });
  const sideMaxPin = stage.ribbon({ segments: 4, parent, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.92, fillOpacity: 0 });
  const phasor3D = stage.ribbon({ segments: 48, parent, color: '#E05A47', opacity: 0.94, fillOpacity: 0.22 });
  const phasorResultant = stage.ribbon({ segments: 4, parent, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.88, fillOpacity: 0 });

  // Huygens secondary wavelets + geometric shadow lines + translucent converging lens
  const huygensGroup = new THREE.Group();
  parent.add(huygensGroup);
  const huygensPoints = Array.from({ length: 7 }, () => {
    const m = solid(huygensGroup, sphereGeo, accentMat);
    m.scale.setScalar(0.52);
    return m;
  });
  const huygensArcs = Array.from({ length: 7 }, () =>
    stage.ribbon({ segments: 32, parent: huygensGroup, color: '#E05A47', opacity: 0.85, fillOpacity: 0 })
  );
  const shadowRayA = dashed({ parent: huygensGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.78, dashSize: 0.14, gapSize: 0.08 });
  const shadowRayB = dashed({ parent: huygensGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.78, dashSize: 0.14, gapSize: 0.08 });
  const huygensLens = glass(huygensGroup, new THREE.CylinderGeometry(0.85, 0.85, 0.14, 32), { opacity: 0.14, edgeOpacity: 0.65 });
  huygensLens.rotation.z = Math.PI / 2;
  huygensLens.position.set(0.35, 0.82, 0);

  // Half-wave zones overlay (single-zones)
  const zonesGroup = new THREE.Group();
  parent.add(zonesGroup);
  const zoneStrips = Array.from({ length: 6 }, (_, i) => solid(zonesGroup, box, i % 2 === 0 ? accentMat : hazardMat));
  const zoneWaves = Array.from({ length: 6 }, (_, i) =>
    stage.ribbon({
      segments: 48, parent: zonesGroup,
      color: i % 2 === 0 ? '#E05A47' : '#1C1B19',
      darkColor: i % 2 === 0 ? '#E66E59' : '#C8B9A6',
      opacity: 0.88, fillOpacity: 0.14,
    })
  );

  // Horizon cutoff posts for double-missing
  const horizonNear = solid(parent, box, accentMat);
  horizonNear.position.set(2.30, 0.95, 1.72);
  horizonNear.scale.set(0.06, 1.65, 0.06);
  const horizonFar = solid(parent, box, accentMat);
  horizonFar.position.set(2.30, 0.95, -1.72);
  horizonFar.scale.set(0.06, 1.65, 0.06);

  const cutKnob = solid(parent, new THREE.SphereGeometry(0.13, 14, 10), accentMat);
  cutKnob.position.set(1.55, 1.48, 1.92);
  stage.dragHandle(cutKnob, {
    planeNormal: [0, 1, 0],
    planePoint: [0, 1.48, 0],
    onDrag(hit) {
      const nextCut = clamp(hit.x, -1.4, 2.0);
      onParamChange({ cutX: nextCut });
    },
  });

  function update(frame, cue, focusId, notes) {
    const { step, u, params: p, baseParams, ghostActive } = frame;
    const slitX = -2.2;
    const isDouble = step === 2;
    const { gap, sep } = slitStageGeometry(p.slitWidthUm, p.slitRatio, isDouble);
    waveClip.setPosition(p.cutX, true);
    cutKnob.position.set(p.cutX, 1.48, 1.92);
    cutKnob.visible = cue === 'single-phasor' || cue === 'single-integral' || cue === 'single-halving' || step === 2;

    if (!isDouble) {
      septum.visible = false;
      const jawLen = Math.max(0.2, 1.75 - gap);
      jawLeft.position.set(slitX, 0.42, -(gap + jawLen / 2));
      jawLeft.scale.set(0.22, 1.1, jawLen);
      jawRight.position.set(slitX, 0.42, gap + jawLen / 2);
      jawRight.scale.set(0.22, 1.1, jawLen);
    } else {
      septum.visible = true;
      const innerHalf = Math.max(0.08, sep - gap);
      septum.position.set(slitX, 0.42, 0);
      septum.scale.set(0.22, 1.1, innerHalf * 2);
      const outerStart = sep + gap;
      const jawLen = Math.max(0.2, 1.75 - outerStart);
      jawLeft.position.set(slitX, 0.42, -(outerStart + jawLen / 2));
      jawLeft.scale.set(0.22, 1.1, jawLen);
      jawRight.position.set(slitX, 0.42, outerStart + jawLen / 2);
      jawRight.scale.set(0.22, 1.1, jawLen);
    }

    waveSurf.update((x, z) => wavefrontHeight(x, z, u, p.slitWidthUm, p.slitRatio, isDouble, slitX));

    const intensityFn = s => {
      const sine = mix(-1.0, 1.0, s);
      return isDouble
        ? doubleSlitIntensity(sine, p.slitWidthUm, p.slitRatio, LAMBDA_DIFF_UM)
        : singleSlitIntensity(sine, p.slitWidthUm, LAMBDA_DIFF_UM);
    };
    const baseIntensityFn = s => {
      const sine = mix(-1.0, 1.0, s);
      return isDouble
        ? doubleSlitIntensity(sine, baseParams.slitWidthUm, baseParams.slitRatio, LAMBDA_DIFF_UM)
        : singleSlitIntensity(sine, baseParams.slitWidthUm, LAMBDA_DIFF_UM);
    };

    screenRidge.update(s => [2.30, 0.16 + 1.55 * intensityFn(s), mix(-1.72, 1.72, s)], s => [2.30, 0.16, mix(-1.72, 1.72, s)], 0.96);
    singleEnvRidge.update(
      s => [2.27, 0.16 + 1.55 * singleSlitIntensity(mix(-1.0, 1.0, s), p.slitWidthUm, LAMBDA_DIFF_UM), mix(-1.72, 1.72, s)],
      s => [2.27, 0.16, mix(-1.72, 1.72, s)],
      isDouble ? 0.84 : 0
    );
    cosRefRidge.update(
      s => {
        const sine = mix(-1.0, 1.0, s);
        const gamma = (Math.PI * p.slitRatio * p.slitWidthUm * sine) / LAMBDA_DIFF_UM;
        return [2.24, 0.16 + 1.55 * (Math.cos(gamma) ** 2), mix(-1.72, 1.72, s)];
      },
      s => [2.24, 0.16, mix(-1.72, 1.72, s)],
      cue === 'double-factor' ? 0.56 : 0
    );
    ghostRidge.update(
      s => [2.22, 0.16 + 1.55 * baseIntensityFn(s), mix(-1.72, 1.72, s)],
      s => [2.22, 0.16, mix(-1.72, 1.72, s)],
      ghostActive ? 0.74 : 0
    );

    huygensGroup.visible = cue === 'single-huygens';
    if (huygensGroup.visible) {
      const rWave = 0.35 + ((u * 2.2) % 2.2);
      huygensPoints.forEach((pt, idx) => {
        const z = mix(-gap * 0.85, gap * 0.85, idx / 6);
        pt.position.set(slitX + 0.08, 0.68, z);
        huygensArcs[idx].update(
          s => { const ang = mix(-Math.PI * 0.42, Math.PI * 0.42, s); return [slitX + 0.08 + rWave * Math.cos(ang), 0.70, z + rWave * Math.sin(ang)]; },
          null, 0.85
        );
      });
      shadowRayA.update([[slitX, 0.70, -gap], [2.30, 0.70, -gap]], 0.78);
      shadowRayB.update([[slitX, 0.70, gap], [2.30, 0.70, gap]], 0.78);
    }
    registerFocus('huygens-lens', { pos: [0.35, 0.82, 0], label: '夫琅禾费会聚透镜', visible: huygensGroup.visible });
    registerFocus('shadow-bound', { pos: [-0.2, 0.70, gap], label: '几何阴影边界', visible: huygensGroup.visible });

    zonesGroup.visible = cue === 'single-zones';
    if (zonesGroup.visible) {
      const M = p.zoneCount, stripW = (2 * gap) / M, omega = u * Math.PI * 4;
      for (let i = 0; i < 6; i++) {
        const vis = i < M;
        zoneStrips[i].visible = vis;
        if (vis) {
          const zc = -gap + (i + 0.5) * stripW;
          zoneStrips[i].position.set(slitX + 0.16, 0.78, zc);
          zoneStrips[i].scale.set(0.08, 0.52, stripW * 0.92);
          const phaseFlip = (i % 2) * Math.PI;
          zoneWaves[i].update(
            s => [mix(slitX + 0.2, 2.25, s), 0.82 + 0.22 * Math.sin(10 * s - omega + phaseFlip), zc * (1 - 0.5 * s)],
            s => [mix(slitX + 0.2, 2.25, s), 0.82, zc * (1 - 0.5 * s)],
            0.88
          );
        } else {
          zoneWaves[i].update(() => [0, 0, 0], null, 0);
        }
      }
    }
    registerFocus('halfwave-zones', { pos: [slitX + 0.16, 0.85, 0], label: `${p.zoneCount} 条半波带`, visible: zonesGroup.visible });

    const sideMaxSin = clamp((1.430 * LAMBDA_DIFF_UM) / p.slitWidthUm, -0.98, 0.98);
    const sideMaxZ = sideMaxSin * 1.72;
    sideMaxPin.update(s => [2.30, mix(0.16, 0.72, s), sideMaxZ], null, cue === 'single-integral' ? 0.92 : 0);
    registerFocus('side-max-143', { pos: [2.30, 0.72, sideMaxZ], label: '第一次极大 β₁=1.430π (4.72%)', visible: cue === 'single-integral' });

    const showPhasor = cue === 'single-phasor';
    const probeZ = p.probeSin * 1.72;
    const probeY = 0.16 + 1.55 * frame.iSingleSample;
    probeLine.update(s => [2.31, mix(0.16, probeY, s), probeZ], null, (step === 1 && (showPhasor || cue === 'single-integral')) ? 0.95 : 0);

    const spiral = phasorSpiral(frame.betaSample, 48, 1.45);
    const startPt = spiral[0], endPt = spiral[spiral.length - 1];
    phasor3D.update(
      s => {
        const pt = spiral[Math.min(spiral.length - 1, Math.floor(s * (spiral.length - 1)))];
        return [-0.35 + pt[2] * 0.85, 1.48 + pt[1] * 0.65, pt[0] * 0.65];
      },
      s => [-0.35 + mix(-1, 1, s) * 0.85, 1.48, 0],
      showPhasor ? 0.94 : 0
    );
    phasorResultant.update(
      s => [-0.35 + mix(startPt[2], endPt[2], s) * 0.85, 1.48 + mix(startPt[1], endPt[1], s) * 0.65, mix(startPt[0], endPt[0], s) * 0.65],
      s => [-0.35 + mix(startPt[2], endPt[2], s) * 0.85, 1.48, 0],
      showPhasor ? 0.88 : 0
    );
    registerFocus('phasor-chord', { pos: [-0.35, 1.68, 0], label: '相量合振幅直弦 |E|', visible: showPhasor });

    horizonNear.visible = horizonFar.visible = cue === 'double-missing' || cue === 'double-q3';
    registerFocus('single-envelope', { pos: [2.27, 1.15, 0.55], label: '单缝 sinc²(β) 包络', visible: isDouble });
    registerFocus('horizon-cutoff', { pos: [2.30, 1.05, 1.72], label: '物理视野截止 |sinθ|=1', visible: horizonNear.visible });
    const q3Sin4 = (4 * LAMBDA_DIFF_UM) / Math.max(0.1, frame.doubleSummary?.dUm || 2.8);
    registerFocus('q3-missing-4', { pos: [2.30, 0.36, clamp(q3Sin4, -1, 1) * 1.72], label: '缺级 m=±4', visible: cue === 'double-q3' });

    if (step === 1) {
      notes.push({ pos: [-2.2, 1.05, 0], text: `单缝 a=${p.slitWidthUm.toFixed(2)} μm`, kind: 'pin' });
      if (cue === 'single-huygens') notes.push({ pos: [0.35, 1.15, 0], text: '透镜焦平面成像', kind: 'edge' });
      else if (cue === 'single-zones') notes.push({ pos: [0.0, 1.25, 0], text: `${p.zoneCount} 个半波带`, kind: 'edge' });
      else if (cue === 'single-integral') notes.push({ pos: [2.30, 0.72, sideMaxZ], text: 'β₁=1.430π (4.72%)', kind: 'edge' });
      else if (showPhasor) notes.push({ pos: [-0.35, 1.90, 0.35], text: '相量螺旋 (Re E, Im E, s)', kind: 'pin' });
      if (focusId === 'shadow-bound') notes.push({ pos: [-0.2, 0.70, gap], text: '衍射越过几何阴影', kind: 'pin' });
    } else {
      notes.push(
        { pos: [-2.2, 1.05, 0], text: `双缝 d/a=${p.slitRatio.toFixed(1)}`, kind: 'pin' },
        { pos: [2.30, 1.78, 0], text: 'm=0', kind: 'edge' }
      );
      if (frame.doubleSummary?.missing?.length) {
        const m1 = frame.doubleSummary.missing[0];
        const sineM = (m1 * LAMBDA_DIFF_UM) / frame.doubleSummary.dUm;
        if (sineM <= 1.0) notes.push({ pos: [2.30, 0.36, sineM * 1.72], text: `缺级 m=±${m1}`, kind: 'edge' });
      }
      if (cue === 'double-q3') {
        notes.push({ pos: [2.30, 0.50, -(5 * LAMBDA_DIFF_UM / frame.doubleSummary.dUm) * 1.72], text: '末级 m=±5 (0.0324)', kind: 'edge' });
      }
    }
  }

  return { update };
}
