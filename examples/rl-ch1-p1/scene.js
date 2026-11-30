import * as THREE from 'three';
import { GLASS_LAYER, IsometricStage } from '../../kit/stage-3d.js';
import { ActorChoreographer } from '../../kit/choreography.js';
import {
  createAirfoilVane, createArchSpan, createBeaconLighthouse, createBevelledProfile, createLathedSolid,
  createSculptedProbe, createSculptMaterial, createTaperedConduit, createXRayMaterial,
} from '../../kit/geo-sculpt.js';
import { ACTIONS, DECK_Y, FLOOR_Y, PITCH, STATES } from './model.js';

const GROUND = -0.85;
const POLICY_Y = 1.30;
const VESSEL_Y = 2.25;
const VESSEL_HEIGHT = 1;
const deg = Math.PI / 180;
const ceramic = (color, roughness = 0.86) => createSculptMaterial('ceramic', { color, roughness, metalness: 0 });
const brass = createSculptMaterial('satinBrass', { color: 0xbb8841 });
const porcelain = ceramic(0xeee0c6);
const travertine = ceramic(0xd2b993, 0.89);
const terracotta = ceramic(0xad4d2b, 0.88);
const amber = ceramic(0xe49a46, 0.84);
const basalt = ceramic(0x2d343d, 0.90);
const cobalt = ceramic(0x0072b2, 0.82);
const vermilion = ceramic(0xd55e00, 0.82);
const teal = createSculptMaterial('enamel', {
  color: 0x18887d, metalness: 0, roughness: 0.29, clearcoat: 0.85, reflective: true,
});
const windInk = ceramic(0x009e73, 0.82);
const silver = createSculptMaterial('satinSteel');
const glass = createXRayMaterial({ color: 0xa1c5c9, rimColor: 0xc9e8e7, opacity: 0.22, emissiveIntensity: 0 });
glass.userData.reflective = true;

function group(parent, name, x = 0, y = 0, z = 0) {
  const object = new THREE.Group();
  object.name = name;
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function lathe(parent, name, profile, material, { fillet = 0.02, thin = false, layer } = {}) {
  const mesh = createLathedSolid(profile, {
    name, material, profileFillet: fillet, segments: 32, layer,
    castShadow: layer !== GLASS_LAYER, receiveShadow: layer !== GLASS_LAYER,
  });
  mesh.userData.inkNormals = 'none';
  mesh.userData.inkThin = thin;
  parent.add(mesh);
  return mesh;
}

function washer(parent, name, radius, y, h, material, hole = radius * 0.72) {
  return lathe(parent, name, [[hole, y], [radius, y], [radius, y + h],
    [hole, y + h], [hole, y]], material, { fillet: h * 0.15 });
}

function rod(parent, name, a, b, radius, material = brass) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const delta = end.clone().sub(start);
  const geometry = new THREE.CapsuleGeometry(radius, Math.max(0.01, delta.length() - 2 * radius), 5, 12);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(start).addScaledVector(delta, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.inkThin = true;
  mesh.userData.inkNormals = 'none';
  parent.add(mesh);
  return mesh;
}

function tube(parent, name, points, radius, material, options = {}) {
  const mesh = createTaperedConduit(points, radius, {
    name, material, tubularSegments: 28, radialSegments: 12, ...options,
  });
  mesh.userData.inkNormals = 'none';
  mesh.userData.inkThin = true;
  parent.add(mesh);
  return mesh;
}

function pod(parent, state, pods) {
  const { id, x, z, hazard } = state;
  const p = group(parent, 'state-pod-' + id, x, 0, z);
  p.userData.state = id;
  pods.push(p);
  for (const a of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) {
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const foot = group(p, 'gantry-foot', 0.62 * dx, GROUND, 0.62 * dz);
    washer(foot, 'turned-shoe', 0.115, 0.006, 0.063, brass, 0);
    rod(p, 'gantry-leg', [0.62 * dx, -0.79, 0.62 * dz], [0.55 * dx, -0.13, 0.55 * dz], 0.032);
    rod(p, 'gantry-brace', [0.62 * dx, -0.74, 0.62 * dz],
      [0.34 * dx - 0.22 * dz, -0.21, 0.34 * dz + 0.22 * dx], 0.018);
  }
  washer(p, 'satin-brass-cradle', 0.69, -0.22, 0.115, brass, 0.50);
  if (hazard) {
    lathe(p, 'sunken-terracotta-well', [
      [0, -0.50], [0.36, -0.50], [0.51, -0.34], [0.68, -0.12], [0.71, -0.04],
      [0.69, DECK_Y], [0.63, DECK_Y], [0.58, -0.035], [0.48, -0.20],
      [0.38, -0.36], [0.29, FLOOR_Y], [0, FLOOR_Y],
    ], terracotta, { fillet: 0.02 });
    washer(p, 'chamfered-warning-rim', 0.706, -0.038, 0.073, amber, 0.627);
    const tower = group(p, 'telescoping-basalt-wall', 0, FLOOR_Y, 0);
    lathe(tower, 'flared-barrier-tower', [
      [0, 0], [0.43, 0], [0.61, 0.36], [0.61, 0.53], [0.54, 0.65],
      [0.51, 1.12], [0.43, 1.29], [0.31, 1.34], [0, 1.34],
    ], basalt, { fillet: 0.036 });
    washer(tower, 'barrier-collar', 0.553, 0.68, 0.065, amber, 0.48);
    washer(tower, 'basalt-cap-ridge', 0.43, 1.20, 0.09, basalt, 0.34);
    return tower;
  }
  lathe(p, 'filleted-ceramic-dish', [[0, -0.17], [0.48, -0.17], [0.65, -0.13], [0.70, -0.08],
    [0.70, 0.025], [0.65, 0.070], [0.57, 0.067], [0.49, DECK_Y], [0, DECK_Y]],
  id === 9 ? travertine : porcelain, { fillet: 0.029 });
  washer(p, 'ceramic-dish-engraved-rim', 0.638, 0.057, 0.016, travertine, 0.610);
  if (id === 9) {
    const beacon = createBeaconLighthouse({
      name: 'teal-enamel-beacon', height: 0.91, radius: 0.34, segments: 32,
      basePreset: 'satinBrass', trimPreset: 'satinBrass', color: 0x18887d,
    });
    beacon.position.set(0, DECK_Y, 0);
    beacon.parts.core.material = teal;
    beacon.parts.glass.material = glass;
    beacon.parts.glass.layers.set(GLASS_LAYER);
    beacon.parts.cupola.material = teal;
    beacon.traverse((child) => { child.userData.inkNormals = 'none'; });
    p.add(beacon);
  }
  return null;
}

function bridgesAndBumpers(parent) {
  for (const { x, z } of STATES) {
    for (const [dx, dz] of ACTIONS.slice(0, 4)) {
      const nx = x + dx * PITCH;
      const nz = z + dz * PITCH;
      const boundary = Math.abs(nx) > PITCH || Math.abs(nz) > PITCH;
      if (boundary) {
        const frame = group(parent, 'outer-spring-bumper', x + dx * 0.78, -0.08, z + dz * 0.78);
        frame.rotation.y = Math.atan2(dx, dz);
        tube(frame, 'bent-spring-rib', [[-0.33, 0, 0], [-0.25, 0.17, 0.07], [0, 0.25, 0.18],
          [0.25, 0.17, 0.07], [0.33, 0, 0]], [0.042, 0.042], brass);
        rod(frame, 'bumper-mount', [-0.33, 0.01, 0], [-0.21, -0.16, -0.20], 0.026);
        rod(frame, 'bumper-mount', [0.33, 0.01, 0], [0.21, -0.16, -0.20], 0.026);
      } else if (dx > 0 || dz > 0) {
        const arch = createArchSpan({
          span: 1.03, rise: 0.52, deckThickness: 0.088, archThickness: 0.105, depth: 0.23,
          bevel: 0.014, segments: 30, material: brass, name: 'open-gantry-arch', spandrelCutouts: false,
        });
        arch.position.set((x + nx) / 2, DECK_Y - 0.622, (z + nz) / 2);
        arch.rotation.y = dz ? Math.PI / 2 : 0;
        parent.add(arch);
        for (const sign of [-1, 1]) {
          rod(parent, 'bridge-deck-rib', [x + dx * 0.56 + dz * sign * 0.13, -0.014, z + dz * 0.56 + dx * sign * 0.13],
            [nx - dx * 0.56 + dz * sign * 0.13, -0.014, nz - dz * 0.56 + dx * sign * 0.13], 0.023);
        }
      }
    }
  }
}

function policyTurret(parent, state) {
  const { x, z, id } = state;
  const rotor = group(parent, 'five-way-policy-compass-' + id, x, POLICY_Y, z);
  // The mast is centered above the instrument. Its fork leaves the rover lane open.
  const mast = group(parent, 'split-policy-mast-' + id, x, 0, z);
  const lowerY = state.hazard ? 0.03 : 0.065;
  const fork = 0.46;
  for (const sign of [-1, 1]) {
    rod(mast, 'offset-foot', [sign * fork, lowerY, sign * fork], [sign * fork, 0.31 + lowerY, sign * fork], 0.024);
    const mount = group(mast, 'mast-socket', sign * fork, lowerY, sign * fork);
    washer(mount, 'turned-mast-socket', 0.043, -0.014, 0.044, brass, 0);
    rod(mast, 'satin-brass-mast', [sign * fork, 0.23 + lowerY, sign * fork],
      [sign * 0.10, POLICY_Y - 0.08, sign * 0.10], 0.027);
  }
  washer(rotor, 'turned-compass-rim', 0.24, -0.10, 0.11, brass, 0);
  const stay = lathe(rotor, 'domed-stay-collar', [[0.055, 0], [0.16, 0], [0.18, 0.06],
    [0.15, 0.105], [0.09, 0.116], [0.055, 0.09], [0.055, 0]], porcelain, { fillet: 0.016 });
  stay.userData.pick = { state: state.id, action: 4 };
  const paddles = ACTIONS.slice(0, 4).map(([dx, dz], action) => {
    const arm = group(rotor, 'policy-cantilever', 0.155 * dx, 0.014, 0.155 * dz);
    arm.rotation.y = Math.atan2(-dz, dx);
    const material = porcelain.clone();
    const points = [[0, -0.068], [0.162, -0.068], [0.162, -0.117], [0.382, 0],
      [0.162, 0.117], [0.162, 0.068], [0, 0.068]];
    const paddle = createBevelledProfile(points, {
      name: 'rounded-action-chevron', orient: 'xz', center: false, depth: 0.068,
      bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 4, curveSegments: 28, material,
    });
    arm.add(paddle);
    paddle.userData.pick = { state: state.id, action };
    const latch = group(arm, 'closed-action-latch', 0.105, 0.055, 0);
    rod(latch, 'lock-bar', [0, 0, -0.064], [0, 0, 0.064], 0.034, basalt);
    return { arm, paddle, latch };
  });
  return { rotor, mast, stay, paddles, lowerY };
}

function vessel(parent, { id, x, z }) {
  const rig = group(parent, 'graduated-probability-vessel-' + id, x, VESSEL_Y, z);
  const radius = 0.30;
  lathe(rig, 'glass-cylinder', [[radius, 0.001], [radius, 1], [0.277, 1],
    [0.277, 0.001], [radius, 0.001]], glass, { fillet: 0.011, layer: GLASS_LAYER });
  washer(rig, 'bottom-measurement-collar', 0.339, -0.079, 0.08, brass, 0.262);
  washer(rig, 'top-measurement-collar', 0.332, 0.945, 0.08, brass, 0.260);
  lathe(rig, 'instrument-sill', [[0, -0.073], [0.23, -0.073], [0.267, -0.022],
    [0.252, 0], [0, 0]], silver, { fillet: 0.009 });
  for (const theta of [-2.40, 0.45]) {
    const x = Math.cos(theta) * 0.305;
    const z = Math.sin(theta) * 0.305;
    rod(rig, 'graduation-rail', [x, 0.08, z], [x, 0.95, z], 0.010);
    for (const y of [0.20, 0.40, 0.60, 0.80]) {
      rod(rig, 'etched-graduation', [x - z * 0.12, y, z + x * 0.12], [x + z * 0.12, y, z - x * 0.12], 0.009);
    }
  }
  // The meniscus apex is at one normalized unit, so linear scaling gives exact height.
  const fill = lathe(rig, 'opaque-meniscus', [[0, 0], [0.253, 0], [0.259, 0.04],
    [0.259, 0.91], [0.248, 0.96], [0.179, 0.995], [0, 1]], id === 9 ? teal : cobalt, { fillet: 0.01 });
  return { rig, fill };
}

function windAssembly(parent) {
  const instrument = group(parent, 'northwest-crosswind-manifold', -3.17, 0, -3.07);
  const blades = [];
  rod(instrument, 'manifold-support', [0, -0.82, 0], [0, 0.83, 0], 0.066);
  washer(instrument, 'manifold-foot', 0.24, -0.83, 0.12, brass, 0);
  for (const y of [0.29, 0.53, 0.77]) {
    const blade = createAirfoilVane({
      name: 'sculpted-crosswind-airfoil', chord: 0.77, thicknessRatio: 0.24, camber: 0.08,
      span: 0.085, bevel: 0.017, segments: 28, orient: 'xz', material: teal,
    });
    blade.position.set(0, y, 0);
    blade.userData.inkNormals = 'none';
    instrument.add(blade);
    blades.push(blade);
  }
  const ribbons = [0, 1, 2].map((i) => {
    const y = 0.30 + i * 0.18;
    return tube(parent, 'crosswind-stream-ribbon', [[-3.08, y, -3.05], [-2.1, y, -2.40],
      [-0.70, y + 0.07, -2.05], [-0.24, y, -1.15], [0.03, 0.36 + y * 0.12, -0.36]],
    (u) => 0.012 + 0.024 * Math.sin(Math.PI * u), windInk, { castShadow: false });
  });
  return { blades, ribbons };
}

function makeRover(parent, ghost = false) {
  const rover = createSculptedProbe({
    name: ghost ? 'alternate-probe' : 'brass-ceramic-rover', radius: 0.23, height: 0.49,
    segments: 32, trimPreset: 'satinBrass',
  });
  rover.parts.body.material = porcelain;
  rover.parts.crown.material = teal;
  rover.parts.vane.material = vermilion;
  rover.traverse((child) => {
    child.userData.inkNormals = 'none';
    if (ghost && child.isMesh) {
      child.material = ghostMaterial;
      child.layers.set(GLASS_LAYER);
      child.castShadow = false;
    }
  });
  parent.add(rover);
  return rover;
}

const ghostMaterial = createXRayMaterial({ color: 0x0072b2, rimColor: 0xa4e0ed, opacity: 0.48, emissiveIntensity: 0 });
const trailMaterials = Object.fromEntries([[1, 0x0072b2], [3, 0x9e4b12], [7, 0x116c58]]
  .map(([id, color]) => [id, new THREE.LineDashedMaterial({ color, dashSize: 0.14, gapSize: 0.072 })]));

function placeRover(rover, pose) {
  rover.position.fromArray(pose.position);
  const direction = new THREE.Vector3(...pose.direction);
  if (direction.lengthSq() > 1e-12) {
    rover.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction.normalize());
  } else {
    rover.quaternion.identity();
  }
}

function nozzle(root, state, vx, vz, radius) {
  const base = new THREE.Vector3(state.x + vx * 0.30, -0.037, state.z + vz * 0.30);
  const axis = new THREE.Vector3(vx, 0, vz);
  const fitting = lathe(root, 'turned-siphon-nozzle', [[0, 0], [radius, 0], [radius, 0.105],
    [radius * 1.13, 0.113], [radius * 1.13, 0.159], [0, 0.159]], brass, { fillet: 0.008, thin: true });
  fitting.position.copy(base);
  fitting.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  return [base.clone().addScaledVector(axis, 0.128).toArray(), base.addScaledVector(axis, 0.26).toArray()];
}

function siphon(parent, edge) {
  const { from, to, kind, action, mass } = edge;
  const a = STATES[from];
  const b = STATES[to];
  const [dx, dz] = ACTIONS[action];
  if (kind === 'stay') return null;
  const flowRoot = group(parent, 'docked-siphon');
  const width = 0.022 + 0.041 * Math.sqrt(mass);
  let points;
  if (from === to) {
    const reach = kind === 'wall' ? 1.48 : 0.84;
    const [start, exit] = nozzle(flowRoot, a, 0.8 * dx - 0.6 * dz, 0.8 * dz + 0.6 * dx, width + 0.014);
    const [end, entry] = nozzle(flowRoot, a, 0.8 * dx + 0.6 * dz, 0.8 * dz - 0.6 * dx, width * 0.61 + 0.014);
    points = [start, exit,
      [a.x + dx * reach - dz * 0.26, 0.47, a.z + dz * reach + dx * 0.26],
      [a.x + dx * reach + dz * 0.20, 0.58, a.z + dz * reach - dx * 0.20], entry, end];
  } else {
    const angle = Math.atan2(b.z - a.z, b.x - a.x);
    const vx = Math.cos(angle);
    const vz = Math.sin(angle);
    const lane = kind === 'wind' ? 0.30 : 0;
    const [start, exit] = nozzle(flowRoot, a, vx, vz, width + 0.014);
    const [end, entry] = nozzle(flowRoot, b, -vx, -vz, width * 0.61 + 0.014);
    points = [start, exit,
      [(a.x + b.x) / 2 - vz * lane, lane ? 0.58 : 0.37, (a.z + b.z) / 2 + vx * lane], entry, end];
  }
  const material = kind === 'wind' ? windInk : (action === 1 || action === 3 ? cobalt : vermilion);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const conduit = tube(flowRoot, 'tapered-kernel-siphon', curve, [width, width * 0.61], material, { castShadow: false });
  const bead = lathe(flowRoot, 'in-transit-mass', [[0, -0.089], [0.071, -0.068],
    [0.102, 0], [0.071, 0.068], [0, 0.089]], material, { fillet: 0.017 });
  bead.castShadow = false;
  return { flowRoot, conduit, bead, curve };
}

export async function mountApparatus(canvas, badgeDock, links, onEdit) {
  const iso = { azimuth: -19 * deg, elevation: 37 * deg, target: [0, 1.12, -0.08], zoom: 1 };
  let placeBadges;
  const stage = await IsometricStage.create(canvas, {
    theme: 'paper-ink', groundY: GROUND, baseSpan: 8.1, ...iso, gridStyle: 'cartesian',
    onViewChange: () => placeBadges?.(),
  });
  const root = group(stage.scene, 'suspended-three-strata-apparatus');
  const terrain = group(root, 'environment-and-gantry');
  const policies = group(root, 'policy-compasses');
  const probability = group(root, 'probability-and-kernel');
  const pods = [];
  const towers = STATES.map((state) => pod(terrain, state, pods)).filter(Boolean);
  bridgesAndBumpers(terrain);
  const wind = windAssembly(terrain);
  const turrets = STATES.map((state) => policyTurret(policies, state));
  const vessels = STATES.map((state) => vessel(probability, state));
  const flowRoot = group(probability, 'active-kernel-siphons', 0, VESSEL_Y, 0);
  const rover = makeRover(terrain);
  const ghosts = [];
  const trails = group(terrain, 'completed-policy-routes');
  const up = new THREE.Vector3(0, 1, 0);
  const supports = STATES.flatMap(({ x, z }) => [-1, 1].map((sign) => {
    const base = new THREE.Vector3(x + sign * 0.62, -0.12, z + sign * 0.22);
    const top = new THREE.Vector3(x + sign * 0.29, VESSEL_Y - 0.04, z + sign * 0.147);
    const mesh = rod(terrain, 'satin-brass-vessel-guide', [0, 0, 0], [0, 1, 0], 0.018);
    return { base, top, mesh };
  }));
  function placeSupports(height, visible) {
    for (const { base, top, mesh } of supports) {
      top.y = height - 0.04;
      const delta = top.clone().sub(base);
      mesh.visible = visible;
      mesh.position.copy(base).lerp(top, 0.5);
      mesh.scale.y = delta.length();
      mesh.quaternion.setFromUnitVectors(up, delta.normalize());
    }
  }
  placeSupports(VESSEL_Y, true);
  for (const { x, z } of STATES) {
    stage.addContactBlobShadow({ position: [x, GROUND, z], radiusX: 0.72, radiusZ: 0.72, opacity: 0.16 });
  }
  stage.applyEnvironment(root);
  stage.fitShadowFrustum(root, 1.12);

  const choreographer = new ActorChoreographer({
    initialCamera: { ...iso, target: [0, 0.10, -0.08], elevation: 40 * deg, zoom: 1.02 },
  });
  // Reveal poses act on empty nodes because opaque scenery shares the actors' materials.
  choreographer.register('rover', new THREE.Object3D());
  turrets.forEach(({ rotor }, i) => {
    const { id } = STATES[i];
    choreographer.register('policy-' + id, new THREE.Object3D(), { restPos: rotor.position.toArray() });
    choreographer.enter('policy-' + id, id === 1 ? 1.15 : 13 + (id - 2) * 0.09, 1, 'rise', { offset: 0.95 });
  });
  choreographer.register('vessels', new THREE.Object3D());
  choreographer.enter('vessels', 20, 0.85, 'rise', { offset: 1.15 });
  choreographer.cameraBeat(1.15, 1.4, { target: [0, 0.30, -0.08] });
  choreographer.cameraBeat(6, 1.1, { elevation: 35 * deg });
  choreographer.cameraBeat(13, 1.3, { elevation: 41 * deg, target: [0, 0.52, -0.08] });
  choreographer.cameraBeat(20, 1.1, iso);

  const badges = STATES.map(({ id }) => {
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'state-badge';
    badge.textContent = 's' + '₁₂₃₄₅₆₇₈₉'[id - 1];
    badge.setAttribute('aria-label', '查看状态 s' + id);
    badge.addEventListener('click', () => links.select(String(id), 'badge'));
    badgeDock.append(badge);
    return badge;
  });
  const anchor = new THREE.Vector3();
  placeBadges = () => {
    const { azimuth } = stage.view;
    const dx = Math.sin(azimuth);
    const dz = Math.cos(azimuth);
    const occupied = [];
    for (const { id, x, z } of [...STATES].sort((a, b) => (b.x - a.x) * dx + (b.z - a.z) * dz)) {
      const pos = stage.projectToScreen(anchor.set(x + dx * 0.70, -0.04, z + dz * 0.70));
      const badge = badges[id - 1];
      badge.hidden = !pos.visible || pos.x < 15 || pos.x > stage.size.width - 15
        || pos.y < 10 || pos.y > stage.size.height - 10
        || occupied.some(([x, y]) => Math.abs(pos.x - x) < 30 && Math.abs(pos.y - y) < 21);
      if (!badge.hidden) occupied.push([pos.x, pos.y]);
      badge.style.translate = `${pos.x}px ${pos.y}px`;
    }
  };
  placeBadges();
  links.onSelect((id) => badges.forEach((badge, i) => badge.setAttribute('aria-pressed', String(Number(id) === i + 1))));

  let down;
  const ray = new THREE.Raycaster();
  canvas.addEventListener('pointerdown', (event) => {
    down = event.button === 0 ? [event.clientX, event.clientY, event.pointerId] : null;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!down || event.pointerId !== down[2] || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
    down = null;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(
      (event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2,
    ), stage.camera);
    for (const { object } of ray.intersectObjects([...pods, ...turrets.map(({ rotor }) => rotor)], true)) {
      const pick = object.userData.pick;
      let parent = object;
      while (parent && parent.visible) parent = parent.parent;
      if (parent) continue;
      parent = object;
      while (parent && !parent.userData.state) parent = parent.parent;
      if (pick) {
        links.select(String(pick.state), 'paddle');
        onEdit(pick.state, pick.action);
        break;
      }
      if (parent) {
        links.select(String(parent.userData.state), 'pod');
        break;
      }
    }
  });

  let previousFlow = '';
  let previousTrails = '';
  let siphons = [];
  function update(snapshot) {
    const { actorStates } = choreographer.evaluate(snapshot.tau, { stage });
    const { policy, locked, wallLift, layerExplode, windProb, vesselFill, inTransit, phase } = snapshot;
    const vesselY = VESSEL_Y + (layerExplode - 1) * 1.95;
    for (const tower of towers) {
      tower.visible = wallLift > 0;
      tower.scale.y = Math.max(0.001, wallLift);
    }
    for (const [i, { rotor, mast, stay, paddles, lowerY }] of turrets.entries()) {
      const { pos, visible } = actorStates['policy-' + (i + 1)];
      const fan = Math.max(0, Math.min(1, (pos[1] - POLICY_Y + 0.95) / 0.95));
      const policyY = pos[1] + (layerExplode - 1) * 0.95;
      rotor.position.y = policyY;
      mast.visible = rotor.visible = visible;
      mast.scale.y = (policyY - lowerY) / (POLICY_Y - lowerY);
      mast.position.y = lowerY * (1 - mast.scale.y);
      stay.scale.y = 0.42 + 0.58 * policy[i][4];
      stay.material = policy[i][4] ? teal : porcelain;
      for (const [a, { arm, paddle, latch }] of paddles.entries()) {
        const p = policy[i][a];
        arm.scale.setScalar(0.12 + 0.88 * fan);
        paddle.scale.set(locked[i][a] ? 0.22 : 0.35 + 0.65 * p, 1, 0.54 + 0.46 * p);
        paddle.material.color.copy(p > 0 ? (a % 2 ? cobalt : vermilion).color : porcelain.color);
        latch.visible = locked[i][a];
      }
    }
    probability.visible = actorStates.vessels.visible;
    probability.position.y = actorStates.vessels.pos[1];
    placeSupports(vesselY + probability.position.y, probability.visible);
    for (const [i, { fill, rig }] of vessels.entries()) {
      rig.position.y = vesselY;
      fill.visible = vesselFill[i] > 0;
      fill.scale.y = VESSEL_HEIGHT * vesselFill[i];
    }
    flowRoot.position.y = vesselY;
    // Topology and total edge mass are stable within a discrete step.
    const edges = probability.visible ? snapshot.activeTransitions : [];
    const flowKey = JSON.stringify(edges);
    if (flowKey !== previousFlow) {
      for (const child of [...flowRoot.children]) {
        child.traverse((mesh) => mesh.geometry?.dispose());
        child.removeFromParent();
      }
      siphons = edges.map((edge) => siphon(flowRoot, edge));
      previousFlow = flowKey;
    }
    for (const [i, siphon] of siphons.entries()) {
      if (!siphon) continue;
      const { flowRoot: assembly, bead, curve } = siphon;
      const mass = inTransit[i].mass;
      assembly.visible = true;
      bead.visible = mass > 0;
      bead.position.copy(curve.getPointAt(phase));
      bead.scale.setScalar(0.4 + 1.4 * Math.sqrt(mass));
    }
    const gust = snapshot.demo?.edge.kind === 'wind' ? snapshot.demo.edge.probability : windProb;
    for (const [i, blade] of wind.blades.entries()) {
      blade.rotation.y = (0.24 + 1.55 * gust) * (0.9 + i * 0.10);
      wind.ribbons[i].visible = gust > 0 && snapshot.beatIndex > 0;
    }
    const trailKey = JSON.stringify(snapshot.trails);
    if (trailKey !== previousTrails) {
      for (const child of [...trails.children]) {
        child.geometry.dispose();
        child.removeFromParent();
      }
      for (const [i, { id, points }] of snapshot.trails.entries()) {
        const geometry = new THREE.BufferGeometry().setFromPoints(points.map(([x, y, z]) =>
          new THREE.Vector3(x, y + 0.21 + i * 0.045, z)));
        const line = new THREE.Line(geometry, trailMaterials[id] ?? trailMaterials[1]);
        line.userData.state = id;
        line.computeLineDistances();
        trails.add(line);
      }
      previousTrails = trailKey;
    }
    for (const line of trails.children) {
      const count = line.geometry.attributes.position.count;
      line.geometry.setDrawRange(0, line.userData.state === snapshot.startState
        ? Math.min(count, Math.floor(snapshot.u * 13) + 1) : count);
    }
    placeRover(rover, snapshot.probe);
    for (const [i, pose] of snapshot.ghosts.entries()) {
      ghosts[i] ??= makeRover(terrain, true);
      placeRover(ghosts[i], pose);
    }
    for (const [i, ghost] of ghosts.entries()) ghost.visible = i < snapshot.ghosts.length && phase > 0;
    stage.requestRender();
  }
  return { stage, choreographer, update };
}

