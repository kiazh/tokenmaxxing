import * as THREE from "three";

export function createStudioIntake(): THREE.Group {
  const group = new THREE.Group();
  group.name = "IntakeSystem";

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xb0b8c4,
    metalness: 0.85,
    roughness: 0.38,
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

  // Rounded cast-aluminum intake plenum (cylinder-style)
  const plenumGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.50, 24);
  const plenum = new THREE.Mesh(plenumGeo, aluminumMat);
  plenum.position.set(0, 0.47, 0);
  plenum.rotation.x = Math.PI / 2; // axis along Z
  plenum.castShadow = true;
  plenum.receiveShadow = true;
  group.add(plenum);

  // Two end caps at each end of the plenum
  const endCapGeo = new THREE.CylinderGeometry(0.099, 0.099, 0.025, 24);
  for (const z of [-0.262, 0.262]) {
    const endCap = new THREE.Mesh(endCapGeo, aluminumMat);
    endCap.position.set(0, 0.47, z);
    endCap.rotation.x = Math.PI / 2;
    endCap.castShadow = true;
    endCap.receiveShadow = true;
    group.add(endCap);
  }

  // 3 thin raised ribs on top of plenum
  const ribGeo = new THREE.BoxGeometry(0.02, 0.014, 0.42);
  for (const z of [-0.15, 0, 0.15]) {
    const rib = new THREE.Mesh(ribGeo, aluminumMat);
    rib.position.set(0, 0.565, z);
    rib.castShadow = true;
    rib.receiveShadow = true;
    group.add(rib);
  }

  // Runners as instanced mesh (8 instances)
  const runnerInstancedMesh = new THREE.InstancedMesh(runnerGeo, aluminumMat, 8);
  runnerInstancedMesh.castShadow = true;
  runnerInstancedMesh.receiveShadow = true;
  {
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const s of [-1, 1]) {
      for (const z of [-0.15, -0.05, 0.05, 0.15]) {
        dummy.position.set(s * 0.14, 0.385, z);
        dummy.rotation.set(0, 0, s * 0.62);
        dummy.updateMatrix();
        runnerInstancedMesh.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    runnerInstancedMesh.instanceMatrix.needsUpdate = true;
  }
  group.add(runnerInstancedMesh);

  // Port flanges as instanced mesh (8 instances)
  const portFlangeInstancedMesh = new THREE.InstancedMesh(portFlangeGeo, darkAluminumMat, 8);
  portFlangeInstancedMesh.castShadow = true;
  portFlangeInstancedMesh.receiveShadow = true;
  {
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const s of [-1, 1]) {
      for (const z of [-0.15, -0.05, 0.05, 0.15]) {
        dummy.position.set(s * 0.205, 0.325, z);
        dummy.rotation.set(0, 0, s * 0.62);
        dummy.updateMatrix();
        portFlangeInstancedMesh.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    portFlangeInstancedMesh.instanceMatrix.needsUpdate = true;
  }
  group.add(portFlangeInstancedMesh);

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

  // Ignition coil packs as instanced mesh (8 instances)
  const coilInstancedMesh = new THREE.InstancedMesh(coilGeo, coilMat, 8);
  coilInstancedMesh.castShadow = true;
  coilInstancedMesh.receiveShadow = true;
  {
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const s of [-1, 1]) {
      for (const z of [-0.15, -0.05, 0.05, 0.15]) {
        dummy.position.set(s * 0.235, 0.31, z);
        dummy.rotation.set(0, 0, s * 0.5);
        dummy.updateMatrix();
        coilInstancedMesh.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    coilInstancedMesh.instanceMatrix.needsUpdate = true;
  }
  group.add(coilInstancedMesh);

  return group;
}
