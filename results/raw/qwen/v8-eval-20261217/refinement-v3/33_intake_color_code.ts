import * as THREE from "three";

export function createStudioIntake(): THREE.Group {
  const group = new THREE.Group();
  group.name = "IntakeSystem";

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0x8f99a6,
    metalness: 0.82,
    roughness: 0.42,
  });

  const darkAluminumMat = new THREE.MeshStandardMaterial({
    color: 0x8a93a0,
    metalness: 0.75,
    roughness: 0.4,
  });

  const throttleBodyMat = new THREE.MeshStandardMaterial({
    color: 0x3a4048,
    metalness: 0.8,
    roughness: 0.35,
  });

  const orangeFlangeMat = new THREE.MeshStandardMaterial({
    color: 0xff7d1a,
    emissive: 0xff7d1a,
    emissiveIntensity: 0.4,
    metalness: 0.6,
    roughness: 0.35,
  });

  const coilMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1a,
    emissive: 0xff5a1a,
    emissiveIntensity: 0.9,
    metalness: 0.35,
    roughness: 0.45,
  });

  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xc0c8d0,
    metalness: 0.85,
    roughness: 0.25,
  });

  // Reusable geometries
  const runnerGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.17, 10);
  const portFlangeGeo = new THREE.BoxGeometry(0.07, 0.025, 0.055);
  const coilGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.085, 10);

  // Intake plenum
  const plenumGeo = new THREE.BoxGeometry(0.22, 0.13, 0.50);
  const plenum = new THREE.Mesh(plenumGeo, aluminumMat);
  plenum.position.set(0, 0.47, 0);
  plenum.castShadow = true;
  plenum.receiveShadow = true;
  group.add(plenum);

  // 3 raised ribs on top of plenum
  const ribGeo = new THREE.BoxGeometry(0.23, 0.018, 0.035);
  for (const z of [-0.15, 0, 0.15]) {
    const rib = new THREE.Mesh(ribGeo, aluminumMat);
    rib.position.set(0, 0.54, z);
    rib.castShadow = true;
    rib.receiveShadow = true;
    group.add(rib);
  }

  // Runners and port flanges
  for (const s of [-1, 1]) {
    for (const z of [-0.15, -0.05, 0.05, 0.15]) {
      const runner = new THREE.Mesh(runnerGeo, aluminumMat);
      runner.position.set(s * 0.14, 0.385, z);
      runner.rotation.z = s * 0.62;
      runner.castShadow = true;
      runner.receiveShadow = true;
      group.add(runner);

      const flange = new THREE.Mesh(portFlangeGeo, darkAluminumMat);
      flange.position.set(s * 0.205, 0.325, z);
      flange.rotation.z = s * 0.62;
      flange.castShadow = true;
      flange.receiveShadow = true;
      group.add(flange);
    }
  }

  // Throttle body
  const tbGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.075, 20);
  const throttleBody = new THREE.Mesh(tbGeo, throttleBodyMat);
  throttleBody.position.set(0, 0.46, -0.30);
  throttleBody.rotation.x = Math.PI / 2;
  throttleBody.castShadow = true;
  throttleBody.receiveShadow = true;
  group.add(throttleBody);

  // Butterfly disc
  const butterflyGeo = new THREE.BoxGeometry(0.078, 0.010, 0.006);
  const butterfly = new THREE.Mesh(butterflyGeo, silverMat);
  butterfly.position.set(0, 0.46, -0.325);
  butterfly.castShadow = true;
  butterfly.receiveShadow = true;
  group.add(butterfly);

  // Orange flange ring
  const flangeRingGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.018, 20);
  const flangeRing = new THREE.Mesh(flangeRingGeo, orangeFlangeMat);
  flangeRing.position.set(0, 0.46, -0.255);
  flangeRing.rotation.x = Math.PI / 2;
  flangeRing.castShadow = true;
  flangeRing.receiveShadow = true;
  group.add(flangeRing);

  // Ignition coil packs
  for (const s of [-1, 1]) {
    for (const z of [-0.15, -0.05, 0.05, 0.15]) {
      const coil = new THREE.Mesh(coilGeo, coilMat);
      coil.position.set(s * 0.235, 0.31, z);
      coil.rotation.z = s * 0.5;
      coil.castShadow = true;
      coil.receiveShadow = true;
      group.add(coil);
    }
  }

  return group;
}
