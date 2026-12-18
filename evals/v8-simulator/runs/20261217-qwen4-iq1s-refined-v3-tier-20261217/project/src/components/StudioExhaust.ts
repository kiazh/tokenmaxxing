import * as THREE from "three";

export function createStudioExhaust(): THREE.Group {
  const group = new THREE.Group();
  group.name = "ExhaustSystem";

  // Shared geometries
  const upperRunnerGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.16, 10);
  const lowerElbowGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.19, 10);
  const collectorGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.50, 14);
  const branchStubGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.08, 10);
  const tailpipeGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.28, 14);
  const heatRingGeo = new THREE.TorusGeometry(0.056, 0.012, 8, 20);
  const shieldGeo = new THREE.BoxGeometry(0.03, 0.1, 0.22);

  // Shared materials
  const hotCopperMat = new THREE.MeshStandardMaterial({
    color: 0xc06a32, metalness: 0.75, roughness: 0.35,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x8a8f98, metalness: 0.8, roughness: 0.38,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x3a4048, metalness: 0.7, roughness: 0.45,
  });
  const heatGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff6a00, emissive: 0xff6a00, emissiveIntensity: 1.2,
    roughness: 0.4, metalness: 0.2,
  });
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0xff8c00, metalness: 0.3, roughness: 0.6,
  });

  const zPositions = [-0.15, -0.05, 0.05, 0.15];

  for (const s of [-1, 1]) {
    // Upper runners (4 per side)
    for (const z of zPositions) {
      const runner = new THREE.Mesh(upperRunnerGeo, hotCopperMat);
      runner.position.set(s * 0.385, 0.20, z);
      runner.rotation.z = s * 1.05;
      runner.castShadow = true;
      runner.receiveShadow = true;
      group.add(runner);
    }

    // Lower elbows (4 per side)
    for (const z of zPositions) {
      const elbow = new THREE.Mesh(lowerElbowGeo, steelMat);
      elbow.position.set(s * 0.455, 0.055, z);
      elbow.rotation.z = s * 0.35;
      elbow.castShadow = true;
      elbow.receiveShadow = true;
      group.add(elbow);
    }

    // Collector tube (1 per side)
    const collector = new THREE.Mesh(collectorGeo, steelMat);
    collector.position.set(s * 0.485, -0.12, 0.06);
    collector.rotation.x = Math.PI / 2;
    collector.castShadow = true;
    collector.receiveShadow = true;
    group.add(collector);

    // Branch stubs between elbows and collector (3 per side)
    const stubZPositions = [-0.12, 0, 0.12];
    for (const z of stubZPositions) {
      const stub = new THREE.Mesh(branchStubGeo, steelMat);
      stub.position.set(s * 0.485, -0.07, z);
      stub.rotation.z = s * 0.25;
      stub.castShadow = true;
      stub.receiveShadow = true;
      group.add(stub);
    }

    // Tailpipe (1 per side)
    const tailpipe = new THREE.Mesh(tailpipeGeo, darkSteelMat);
    tailpipe.position.set(s * 0.485, -0.12, 0.40);
    tailpipe.rotation.x = Math.PI / 2;
    tailpipe.castShadow = true;
    tailpipe.receiveShadow = true;
    group.add(tailpipe);

    // Heat-glow ring for bloom (1 per side)
    const heatRing = new THREE.Mesh(heatRingGeo, heatGlowMat);
    heatRing.position.set(s * 0.485, -0.12, 0.24);
    heatRing.castShadow = true;
    heatRing.receiveShadow = true;
    group.add(heatRing);

    // Heat-shield brackets (2 per side)
    const shieldPositions: [number, number, number][] = [
      [s * 0.52, -0.10, 0.02],
      [s * 0.52, -0.10, 0.14],
    ];
    for (const [x, y, z] of shieldPositions) {
      const shield = new THREE.Mesh(shieldGeo, shieldMat);
      shield.position.set(x, y, z);
      shield.castShadow = true;
      shield.receiveShadow = true;
      group.add(shield);
    }
  }

  return group;
}
