import * as THREE from "three";

export interface StandBundle { stand: THREE.Group; floor: THREE.Group; }

export function createStudioStand(): StandBundle {
  const stand = new THREE.Group();
  stand.name = "TestStand";

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x6e7986, metalness: 0.60, roughness: 0.42, emissive: 0x090d13, emissiveIntensity: 0.10 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xff7d1a, emissive: 0xff7d1a, emissiveIntensity: 0.35 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x20242c, metalness: 0.8, roughness: 0.4 });

  function box(size: [number, number, number], mat: THREE.Material, pos: [number, number, number]): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    m.position.set(...pos);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // Top rails along Z
  stand.add(box([0.10, 0.08, 1.06], steelMat, [0.56, -0.33, 0]));
  stand.add(box([0.10, 0.08, 1.06], steelMat, [-0.56, -0.33, 0]));

  // Top cross rails along X
  stand.add(box([1.22, 0.08, 0.10], steelMat, [0, -0.33, 0.46]));
  stand.add(box([1.22, 0.08, 0.10], steelMat, [0, -0.33, -0.46]));

  // Four legs
  for (const x of [0.56, -0.56]) {
    for (const z of [0.44, -0.44]) {
      stand.add(box([0.10, 0.56, 0.10], steelMat, [x, -0.61, z]));
    }
  }

  // Four lower rails at y=-0.78 (thinner 0.07)
  stand.add(box([0.07, 0.07, 1.06], steelMat, [0.56, -0.78, 0]));
  stand.add(box([0.07, 0.07, 1.06], steelMat, [-0.56, -0.78, 0]));
  stand.add(box([1.22, 0.07, 0.07], steelMat, [0, -0.78, 0.46]));
  stand.add(box([1.22, 0.07, 0.07], steelMat, [0, -0.78, -0.46]));

  // Two diagonal braces across front/back in X plane (rotation.x)
  const braceF = box([0.05, 0.62, 0.05], steelMat, [0, -0.61, 0.44]);
  braceF.rotation.x = 0.62;
  stand.add(braceF);

  const braceB = box([0.05, 0.62, 0.05], steelMat, [0, -0.61, -0.44]);
  braceB.rotation.x = -0.62;
  stand.add(braceB);

  // Two engine mount pads
  for (const x of [0.24, -0.24]) {
    for (const z of [0.10, -0.10]) {
      stand.add(box([0.22, 0.05, 0.28], darkSteel, [x, -0.305, z]));
    }
  }

  // Orange rubber isolator cylinders on top of pads
  const cylGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.045, 16);
  for (const x of [0.24, -0.24]) {
    for (const z of [0.10, -0.10]) {
      const cyl = new THREE.Mesh(cylGeo, orangeMat);
      cyl.position.set(x, -0.27, z);
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      stand.add(cyl);
    }
  }

  // Thin orange hazard stripes on front/back faces of top cross rails
  stand.add(box([1.24, 0.028, 0.012], orangeMat, [0, -0.33, 0.515]));
  stand.add(box([1.24, 0.028, 0.012], orangeMat, [0, -0.33, -0.515]));

  // Four vivid BLUE LED accent strips along the outer sides of the two long top rails
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x2f8cff, emissive: 0x1e78ff, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.1 });
  for (const x of [0.625, -0.625]) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.98), ledMat);
    led.position.set(x, -0.315, 0);
    stand.add(led);
  }

  // Four black rubber feet at the bottom of the four legs
  const footMat = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.95, metalness: 0.0 });
  for (const x of [0.56, -0.56]) {
    for (const z of [0.44, -0.44]) {
      stand.add(box([0.16, 0.035, 0.16], footMat, [x, -0.885, z]));
    }
  }

  // --- Hazard stripe bands on front and back top cross rails (instanced) ---
  const hazardYellowMat = new THREE.MeshStandardMaterial({ color: 0xffb21f, emissive: 0xb8720a, emissiveIntensity: 0.38, roughness: 0.5, metalness: 0.1 });
  const hazardBlackMat = new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.6, metalness: 0.2 });

  const hazardGeo = new THREE.BoxGeometry(0.072, 0.078, 0.012);
  const hazardYellowInst = new THREE.InstancedMesh(hazardGeo, hazardYellowMat, 28);
  const hazardBlackInst = new THREE.InstancedMesh(hazardGeo, hazardBlackMat, 28);

  const dummy = new THREE.Object3D();
  let yellowIdx = 0;
  let blackIdx = 0;

  for (const z of [0.512, -0.512]) {
    for (let i = 0; i < 14; i++) {
      const cx = -0.48 + i * 0.08;
      dummy.position.set(cx, -0.33, z);
      dummy.updateMatrix();

      if (i % 2 === 0) {
        hazardYellowInst.setMatrixAt(yellowIdx, dummy.matrix);
        yellowIdx++;
      } else {
        hazardBlackInst.setMatrixAt(blackIdx, dummy.matrix);
        blackIdx++;
      }
    }
  }

  hazardYellowInst.instanceMatrix.needsUpdate = true;
  hazardBlackInst.instanceMatrix.needsUpdate = true;
  hazardYellowInst.castShadow = true;
  hazardYellowInst.receiveShadow = true;
  hazardBlackInst.castShadow = true;
  hazardBlackInst.receiveShadow = true;

  stand.add(hazardYellowInst);
  stand.add(hazardBlackInst);

  // --- Long-rail outer hazard bands (instanced) ---
  const railHazardGeo = new THREE.BoxGeometry(0.012, 0.078, 0.072);
  const railHazardYellowInst = new THREE.InstancedMesh(railHazardGeo, hazardYellowMat, 10);
  const railHazardBlackInst = new THREE.InstancedMesh(railHazardGeo, hazardBlackMat, 10);

  let railYellowIdx = 0;
  let railBlackIdx = 0;

  for (const x of [-0.612, 0.612]) {
    for (let i = 0; i < 10; i++) {
      const z = -0.36 + i * 0.08;
      dummy.position.set(x, -0.33, z);
      dummy.updateMatrix();

      if (i % 2 === 0) {
        railHazardYellowInst.setMatrixAt(railYellowIdx, dummy.matrix);
        railYellowIdx++;
      } else {
        railHazardBlackInst.setMatrixAt(railBlackIdx, dummy.matrix);
        railBlackIdx++;
      }
    }
  }

  railHazardYellowInst.instanceMatrix.needsUpdate = true;
  railHazardBlackInst.instanceMatrix.needsUpdate = true;
  railHazardYellowInst.castShadow = true;
  railHazardYellowInst.receiveShadow = true;
  railHazardBlackInst.castShadow = true;
  railHazardBlackInst.receiveShadow = true;

  stand.add(railHazardYellowInst);
  stand.add(railHazardBlackInst);

  // --- Lower front rail hazard band (instanced) ---
  const lowerHazardGeo = new THREE.BoxGeometry(0.072, 0.078, 0.012);
  const lowerHazardYellowInst = new THREE.InstancedMesh(lowerHazardGeo, hazardYellowMat, 7);
  const lowerHazardBlackInst = new THREE.InstancedMesh(lowerHazardGeo, hazardBlackMat, 7);

  let lowerYellowIdx = 0;
  let lowerBlackIdx = 0;

  for (let i = 0; i < 14; i++) {
    const cx = -0.48 + i * 0.08;
    dummy.position.set(cx, -0.78, -0.512);
    dummy.updateMatrix();

    if (i % 2 === 0) {
      lowerHazardYellowInst.setMatrixAt(lowerYellowIdx, dummy.matrix);
      lowerYellowIdx++;
    } else {
      lowerHazardBlackInst.setMatrixAt(lowerBlackIdx, dummy.matrix);
      lowerBlackIdx++;
    }
  }

  lowerHazardYellowInst.instanceMatrix.needsUpdate = true;
  lowerHazardBlackInst.instanceMatrix.needsUpdate = true;
  lowerHazardYellowInst.castShadow = true;
  lowerHazardYellowInst.receiveShadow = true;
  lowerHazardBlackInst.castShadow = true;
  lowerHazardBlackInst.receiveShadow = true;

  stand.add(lowerHazardYellowInst);
  stand.add(lowerHazardBlackInst);

  // --- White LED work-light strips (bright highlights) ---
  const whiteLedMat = new THREE.MeshStandardMaterial({ color: 0xfff4e2, emissive: 0xfff4e2, emissiveIntensity: 3.0, roughness: 0.4, metalness: 0.1 });
  const whiteLedGeo = new THREE.BoxGeometry(0.56, 0.024, 0.024);

  const whiteLedPositions: [number, number, number][] = [
    [0, -0.255, 0.515],
    [0, -0.255, -0.515],
    [0.625, -0.255, 0],
    [-0.625, -0.255, 0],
  ];

  for (const pos of whiteLedPositions) {
    const strip = new THREE.Mesh(whiteLedGeo, whiteLedMat);
    strip.position.set(...pos);
    strip.castShadow = false;
    strip.receiveShadow = false;
    stand.add(strip);
  }

  // --- Two vertical white LED strips on the front faces of the two front legs ---
  const legLedGeo = new THREE.BoxGeometry(0.022, 0.42, 0.022);
  const legLedPositions: [number, number, number][] = [
    [-0.56, -0.56, -0.505],
    [0.56, -0.56, -0.505],
  ];

  for (const pos of legLedPositions) {
    const strip = new THREE.Mesh(legLedGeo, whiteLedMat);
    strip.position.set(...pos);
    strip.castShadow = false;
    strip.receiveShadow = false;
    stand.add(strip);
  }

  // --- Two more warm-white LED strips under the FRONT top cross rail ---
  const frontTopLedGeo = new THREE.BoxGeometry(0.26, 0.020, 0.020);
  const frontTopLedPositions: [number, number, number][] = [
    [-0.34, -0.255, -0.515],
    [0.34, -0.255, -0.515],
  ];

  for (const pos of frontTopLedPositions) {
    const strip = new THREE.Mesh(frontTopLedGeo, whiteLedMat);
    strip.position.set(...pos);
    strip.castShadow = false;
    strip.receiveShadow = false;
    stand.add(strip);
  }

  const floor = new THREE.Group();
  floor.name = "StudioFloor";

  // Large dark studio floor plane — near-black backdrop that does not brighten under lights
  const floorPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
    new THREE.MeshStandardMaterial({ color: 0x02040a, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.05 })
  );
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.y = -0.905;
  floorPlane.receiveShadow = true;
  floorPlane.renderOrder = -1;
  floor.add(floorPlane);

  // Grid helper with transparent material
  const grid = new THREE.GridHelper(12, 48, 0x06162c, 0x030b18);
  grid.position.y = -0.90;
  const gm = grid.material as THREE.LineBasicMaterial | THREE.LineBasicMaterial[];
  const mats = Array.isArray(gm) ? gm : [gm];
  for (const mat of mats) {
    if (mat instanceof THREE.LineBasicMaterial) {
      mat.transparent = true;
      mat.opacity = 0.45;
    }
  }
  floor.add(grid);

  // Shallow cylinder platform — darker stage disc
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0, 1.0, 0.025, 48),
    new THREE.MeshStandardMaterial({ color: 0x0b0f15, roughness: 0.85, metalness: 0.15, emissive: 0x05070b, emissiveIntensity: 0.10 })
  );
  platform.position.y = -0.895;
  platform.receiveShadow = true;
  floor.add(platform);

  // Yellow safety-zone floor lines (industrial floor marking)
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf2c230, emissive: 0xb88a12, emissiveIntensity: 0.35, roughness: 0.6, metalness: 0.1 });

  // Two strips along Z at x = ±0.88
  const stripZ1 = box([0.035, 0.008, 1.50], yellowMat, [0.88, -0.885, 0]);
  stripZ1.receiveShadow = true;
  floor.add(stripZ1);

  const stripZ2 = box([0.035, 0.008, 1.50], yellowMat, [-0.88, -0.885, 0]);
  stripZ2.receiveShadow = true;
  floor.add(stripZ2);

  // Two strips along X at z = ±0.74
  const stripX1 = box([1.79, 0.008, 0.035], yellowMat, [0, -0.885, 0.74]);
  stripX1.receiveShadow = true;
  floor.add(stripX1);

  const stripX2 = box([1.79, 0.008, 0.035], yellowMat, [0, -0.885, -0.74]);
  stripX2.receiveShadow = true;
  floor.add(stripX2);

  // --- Floor front hazard chevron strip (instanced) ---
  const floorHazardGeo = new THREE.BoxGeometry(0.072, 0.008, 0.10);
  const floorHazardYellowInst = new THREE.InstancedMesh(floorHazardGeo, hazardYellowMat, 11);
  const floorHazardBlackInst = new THREE.InstancedMesh(floorHazardGeo, hazardBlackMat, 11);

  let floorYellowIdx = 0;
  let floorBlackIdx = 0;

  for (let i = 0; i < 22; i++) {
    const cx = -0.88 + 0.04 + i * 0.08;
    dummy.position.set(cx, -0.885, -0.82);
    dummy.updateMatrix();

    if (i % 2 === 0) {
      floorHazardYellowInst.setMatrixAt(floorYellowIdx, dummy.matrix);
      floorYellowIdx++;
    } else {
      floorHazardBlackInst.setMatrixAt(floorBlackIdx, dummy.matrix);
      floorBlackIdx++;
    }
  }

  floorHazardYellowInst.instanceMatrix.needsUpdate = true;
  floorHazardBlackInst.instanceMatrix.needsUpdate = true;
  floorHazardYellowInst.castShadow = true;
  floorHazardYellowInst.receiveShadow = true;
  floorHazardBlackInst.castShadow = true;
  floorHazardBlackInst.receiveShadow = true;

  floor.add(floorHazardYellowInst);
  floor.add(floorHazardBlackInst);

  // --- Side floor runners (mid-tone shop floor lanes) ---
  const runnerMat = new THREE.MeshStandardMaterial({ color: 0x525d6a, roughness: 0.65, metalness: 0.25, emissive: 0x28313b, emissiveIntensity: 0.38 });
  const runnerLeft = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.012, 2.9), runnerMat);
  runnerLeft.position.set(-1.62, -0.902, 0);
  runnerLeft.receiveShadow = true;
  floor.add(runnerLeft);

  const runnerRight = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.012, 2.9), runnerMat);
  runnerRight.position.set(1.62, -0.902, 0);
  runnerRight.receiveShadow = true;
  floor.add(runnerRight);

  // --- Dyno control cabinet on the floor to the LEFT of the stand ---
  const dynoGroup = new THREE.Group();
  dynoGroup.name = "DynoCabinet";

  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x7b8592, metalness: 0.45, roughness: 0.45 });
  const cabinetBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.40, 0.22), cabinetMat);
  cabinetBody.position.set(-1.12, -0.70, 0.05);
  cabinetBody.castShadow = true;
  cabinetBody.receiveShadow = true;
  dynoGroup.add(cabinetBody);

  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0b1118, emissive: 0x0a2138, emissiveIntensity: 0.8 });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.12, 0.20), screenMat);
  screen.position.set(-0.975, -0.63, 0.05);
  screen.castShadow = true;
  screen.receiveShadow = true;
  dynoGroup.add(screen);

  const topMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b0 });
  const cabinetTop = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.03, 0.24), topMat);
  cabinetTop.position.set(-1.12, -0.485, 0.05);
  cabinetTop.castShadow = true;
  cabinetTop.receiveShadow = true;
  dynoGroup.add(cabinetTop);

  const indicatorGeo = new THREE.BoxGeometry(0.02, 0.02, 0.02);

  const orangeIndicatorMat = new THREE.MeshStandardMaterial({ color: 0xff7d1a, emissive: 0xff7d1a, emissiveIntensity: 1.2 });
  const orangeIndicator = new THREE.Mesh(indicatorGeo, orangeIndicatorMat);
  orangeIndicator.position.set(-0.968, -0.56, -0.02);
  orangeIndicator.castShadow = true;
  orangeIndicator.receiveShadow = true;
  dynoGroup.add(orangeIndicator);

  const greenIndicatorMat = new THREE.MeshStandardMaterial({ color: 0x38ff8a, emissive: 0x22cc66, emissiveIntensity: 1.0 });
  const greenIndicator = new THREE.Mesh(indicatorGeo, greenIndicatorMat);
  greenIndicator.position.set(-0.968, -0.56, 0.05);
  greenIndicator.castShadow = true;
  greenIndicator.receiveShadow = true;
  dynoGroup.add(greenIndicator);

  const blueIndicatorMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x1e78ff, emissiveIntensity: 1.0 });
  const blueIndicator = new THREE.Mesh(indicatorGeo, blueIndicatorMat);
  blueIndicator.position.set(-0.968, -0.56, 0.12);
  blueIndicator.castShadow = true;
  blueIndicator.receiveShadow = true;
  dynoGroup.add(blueIndicator);

  floor.add(dynoGroup);

  return { stand, floor };
}
