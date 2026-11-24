import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { IsometricStage } from '../../kit/stage-3d.js';

export async function mountScene(canvas) {
  const stage = await IsometricStage.create(canvas, {
    theme: 'paper-ink', gridStyle: 'none', baseSpan: 5.4,
    target: [0, 0.56, 0.12], azimuth: 0.62, elevation: 0.53,
  });
  if (stage.backendKind === 'fallback') {
    stage.dispose();
    throw new Error('3D renderer unavailable');
  }
  const mat = (color, roughness = 0.72, metalness = 0.0) => new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });

  const matteBase = mat(0xece2ce, 0.84, 0.0);
  const matteBaseTrim = mat(0xd8cab1, 0.86, 0.0);
  const mattePath = mat(0xdcd0ba, 0.82);
  const matteSlate = mat(0x3a5278, 0.56, 0.0);
  const matteSlateTop = mat(0x56739e, 0.52, 0.0);
  const matteTeal = mat(0x2d8a7e, 0.52, 0.0);
  const matteTealLight = mat(0x52b0a2, 0.48, 0.0);
  const matteAmber = mat(0xe56a2c, 0.5, 0.0);
  const matteAmberSoft = mat(0xf4a466, 0.56, 0.0);
  const matteUserHead = mat(0xf0d6b8, 0.7, 0.0);
  const satinMetal = mat(0xbcc6d2, 0.32, 0.8);
  const dbMat = mat(0x465b80, 0.48, 0.0);
  const dbCapMat = mat(0x6982ab, 0.46, 0.0);
  const packetBlueMat = mat(0x3a7ca5, 0.44, 0.0);
  const packetGreenMat = mat(0x2a9d6f, 0.42, 0.0);

  const packetOrangeMat = mat(0xe56a2c, 0.42, 0.0);

  function tagPart(mesh, { reflective = false, ink = 1, inkNormals = undefined, exploreId = null } = {}) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.ink = ink;
    if (reflective) mesh.userData.reflective = true;
    if (inkNormals !== undefined) mesh.userData.inkNormals = inkNormals;
    if (exploreId) mesh.userData.exploreId = exploreId;
    return mesh;
  }

  const root = new THREE.Group();
  stage.scene.add(root);

  // 1. Rounded Tabletop Plinth (Generous bevels, warm parchment tones)
  const plinthGroup = new THREE.Group();
  const plinthMain = tagPart(new THREE.Mesh(new RoundedBoxGeometry(6.8, 0.28, 4.7, 4, 0.12), matteBase));
  plinthMain.position.set(0.0, 0.14, 0.15);
  const plinthRim = tagPart(new THREE.Mesh(new RoundedBoxGeometry(6.95, 0.12, 4.85, 4, 0.06), matteBaseTrim));
  plinthRim.position.set(0.0, 0.06, 0.15);
  plinthGroup.add(plinthRim, plinthMain);

  function makeCornerPebble(x, z, r, h, color) {
    const g = new THREE.Group();
    const body = tagPart(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, h, 18), mat(color, 0.78)), { inkNormals: 'none' });
    body.position.set(x, 0.28 + h / 2, z);
    g.add(body);
    return g;
  }
  plinthGroup.add(
    makeCornerPebble(-3.05, -1.78, 0.22, 0.16, 0x9ab093),
    makeCornerPebble(-2.72, -1.88, 0.14, 0.11, 0xb8c5ab),
    makeCornerPebble(2.95, 1.98, 0.2, 0.14, 0x9ab093),
  );
  root.add(plinthGroup);

  // 2. Users Cluster (Mini rounded figures on left platform)
  const usersGroup = new THREE.Group();
  usersGroup.userData.exploreId = 'users';
  const userPad = tagPart(new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.14, 2.0, 4, 0.06), mattePath), { exploreId: 'users' });
  userPad.position.set(-2.55, 0.35, 0.25);
  usersGroup.add(userPad);


  function createMiniFigure(x, z, shirtColor) {
    const fig = new THREE.Group();
    fig.position.set(x, 0.42, z);
    const body = tagPart(new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.2, 8, 16), mat(shirtColor, 0.62)), { inkNormals: 'none', exploreId: 'users' });
    body.position.y = 0.21;
    const head = tagPart(new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), matteUserHead), { inkNormals: 'none', exploreId: 'users' });
    head.position.y = 0.48;
    fig.add(body, head);
    return fig;
  }

  [
    [-2.52, -0.18, 0x2e4159],
    [-2.38, 0.26, 0x3b6e8c],
    [-2.58, 0.68, 0x4b5c74],
  ].forEach(([x, z, c]) => {
    const f = createMiniFigure(x, z, c);
    usersGroup.add(f);
  });

  [
    [-2.92, -0.45, 0xc85b35],
    [-2.92, 0.0, 0xd97336],
    [-2.92, 0.48, 0xc85b35],
    [-2.88, 0.92, 0x3a5278],
    [-2.2, -0.52, 0xd97336],
    [-2.18, 0.88, 0xc85b35],
  ].forEach(([x, z, c]) => {
    const f = createMiniFigure(x, z, c);
    usersGroup.add(f);
  });
  root.add(usersGroup);

  // 3. App Server Block (Centered at its own pivot so landing/scaling feels natural on the plinth)
  const appGroup = new THREE.Group();
  appGroup.position.set(-0.45, 0.28, 0.15);
  appGroup.userData.exploreId = 'app';
  const appBody = tagPart(new THREE.Mesh(new RoundedBoxGeometry(1.12, 1.06, 1.18, 4, 0.14), matteSlate), { exploreId: 'app' });
  appBody.position.set(0, 0.53, 0);
  const appCap = tagPart(new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.18, 0.98, 4, 0.07), matteSlateTop), { exploreId: 'app' });
  appCap.position.set(0, 1.1, 0);
  for (let i = 0; i < 3; i++) {
    const bar = tagPart(new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.08, 0.08, 3, 0.03), satinMetal), { reflective: true, exploreId: 'app', ink: 0.7 });
    bar.position.set(0, 0.3 + i * 0.23, 0.59);
    appGroup.add(bar);
  }
  appGroup.add(appBody, appCap);
  root.add(appGroup);

  // 4. Cache Block (Rounded tactile teal island in front)
  const cacheGroup = new THREE.Group();
  cacheGroup.position.set(0.35, 0.28, 1.65);
  cacheGroup.userData.exploreId = 'cache';
  const cachePad = tagPart(new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.16, 1.08, 4, 0.06), matteTealLight), { exploreId: 'cache' });
  cachePad.position.set(0, 0.08, 0);
  const cacheMain = tagPart(new THREE.Mesh(new RoundedBoxGeometry(1.16, 0.68, 0.86, 4, 0.12), matteTeal), { exploreId: 'cache' });
  cacheMain.position.set(0, 0.48, 0);
  const cacheTopChip = tagPart(new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.14, 0.44, 4, 0.05), satinMetal), { reflective: true, exploreId: 'cache' });
  cacheTopChip.position.set(0, 0.87, 0);
  cacheGroup.add(cachePad, cacheMain, cacheTopChip);
  root.add(cacheGroup);

  // 5. Message Queue Tray (Warm amber buffered channel behind main path)
  const queueGroup = new THREE.Group();
  queueGroup.position.set(0.85, 0.28, -1.18);
  queueGroup.userData.exploreId = 'queue';
  const queueBase = tagPart(new THREE.Mesh(new RoundedBoxGeometry(2.15, 0.24, 0.82, 4, 0.09), matteAmberSoft), { exploreId: 'queue' });
  queueBase.position.set(0, 0.12, 0);
  const railFront = tagPart(new THREE.Mesh(new RoundedBoxGeometry(2.05, 0.14, 0.11, 3, 0.04), matteAmber), { exploreId: 'queue' });
  railFront.position.set(0, 0.28, 0.36);
  const railBack = tagPart(new THREE.Mesh(new RoundedBoxGeometry(2.05, 0.14, 0.11, 3, 0.04), matteAmber), { exploreId: 'queue' });
  railBack.position.set(0, 0.28, -0.36);
  queueGroup.add(queueBase, railFront, railBack);

  const queueBlocks = [];
  for (let i = 0; i < 5; i++) {
    const blk = tagPart(new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.26, 0.46, 4, 0.06), matteAmber), { exploreId: 'queue' });
    blk.position.set(-0.8 + i * 0.39, 0.37, 0);
    queueBlocks.push(blk);
    queueGroup.add(blk);
  }
  root.add(queueGroup);

  // 6. Database Stack (3 stacked rounded cylinder platters, each smoothly staggered on entry)
  const dbGroup = new THREE.Group();
  dbGroup.position.set(2.25, 0.28, -0.25);
  dbGroup.userData.exploreId = 'db';

  for (let i = 0; i < 3; i++) {
    const tier = new THREE.Group();
    tier.position.set(0, 0.18 + i * 0.41, 0);
    const platter = tagPart(
      new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.34, 32), i === 2 ? dbCapMat : dbMat),
      { inkNormals: 'none', exploreId: 'db' }
    );
    tier.add(platter);

    if (i < 2) {
      const ring = tagPart(
        new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.09, 28), satinMetal),
        { reflective: true, inkNormals: 'none', exploreId: 'db' }
      );
      ring.position.set(0, 0.2, 0);
      tier.add(ring);
    }

    dbGroup.add(tier);
  }
  root.add(dbGroup);

  // 7. Smooth Rounded Conduits (Connecting modules cleanly, centered at their midpoint for smooth reveal)
  function makeConduit(points, radius = 0.065, color = 0xb8aa92) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const mid = curve.getPointAt(0.5);
    const localPts = points.map((p) => new THREE.Vector3(p[0] - mid.x, p[1] - mid.y, p[2] - mid.z));
    const localCurve = new THREE.CatmullRomCurve3(localPts);
    const geo = new THREE.TubeGeometry(localCurve, 28, radius, 14, false);
    const mesh = tagPart(new THREE.Mesh(geo, mat(color, 0.64)), { inkNormals: 'none', ink: 0.75 });
    mesh.position.copy(mid);
    return { curve, mesh };
  }

  const pathUserToApp = makeConduit([[-1.88, 0.42, 0.22], [-1.15, 0.42, 0.18], [-0.95, 0.42, 0.16]]);
  const pathAppToDb = makeConduit([[0.1, 0.42, 0.08], [0.92, 0.42, -0.05], [1.58, 0.42, -0.2]]);
  const pathAppToCache = makeConduit([[-0.35, 0.42, 0.74], [-0.15, 0.42, 1.38], [0.08, 0.42, 1.56]], 0.065, 0x62ada2);
  const pathAppToQueue = makeConduit([[-0.35, 0.42, -0.44], [-0.25, 0.42, -1.05], [-0.18, 0.42, -1.18]], 0.065, 0xe8945d);
  const pathQueueToDb = makeConduit([[1.9, 0.42, -1.18], [2.15, 0.42, -0.95], [2.25, 0.42, -0.78]], 0.065, 0xe8945d);

  root.add(pathUserToApp.mesh, pathAppToDb.mesh, pathAppToCache.mesh, pathAppToQueue.mesh, pathQueueToDb.mesh);

  // 8. Animated Request Packets (Smooth scale-in/out when flow channels engage/disengage)
  const packetGeo = new THREE.SphereGeometry(0.115, 18, 14);
  const packetPool = [];
  for (let i = 0; i < 4; i++) {
    const m = tagPart(new THREE.Mesh(packetGeo, packetBlueMat), { inkNormals: 'none', ink: 0.85 });
    m.visible = false;
    packetPool.push(m);
    root.add(m);
  }

  stage.applyEnvironment(root);
  stage.fitShadowFrustum(root);
  return function draw(state, observation) {
    const read = state.mode === 'read';
    const queued = state.mode === 'queue';
    cacheGroup.visible = pathAppToCache.mesh.visible = read;
    queueGroup.visible = pathAppToQueue.mesh.visible = pathQueueToDb.mesh.visible = queued;
    pathAppToDb.mesh.visible = !queued;
    // Tray blocks indicate occupancy. The unabridged count is in the adjacent readout.
    queueBlocks.forEach((block, index) => {
      block.visible = index < Math.ceil(observation.pending / 50);
    });
    packetPool.forEach(packet => { packet.visible = false; });
    function place(index, route, speed, material, roundTrip = false) {
      const packet = packetPool[index];
      packet.visible = true;
      packet.material = material;
      const phase = (0.36 + state.time * speed) % 1;
      const progress = roundTrip ? 1 - Math.abs(2 * phase - 1) : phase;
      packet.position.copy(route.curve.getPointAt(progress));
      packet.position.y += 0.14;
    }
    if (observation.arrivalRate) {
      place(0, pathUserToApp, 0.65, packetBlueMat);
      if (read) place(1, pathAppToCache, 0.75, packetGreenMat, true);
      if (queued) place(2, pathAppToQueue, 0.7, packetOrangeMat);
    }
    if (observation.serviceRate) {
      place(3, queued ? pathQueueToDb : pathAppToDb, 0.55, read ? packetBlueMat : packetOrangeMat);
    }
    stage.requestRender();
  };
}
