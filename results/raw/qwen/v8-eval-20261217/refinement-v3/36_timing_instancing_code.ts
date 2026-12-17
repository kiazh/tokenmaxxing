import * as THREE from "three";

export interface TimingBundle {
  group: THREE.Group;
  update(crankAngleRad: number): void;
}

export function createStudioTiming(): TimingBundle {
  const group = new THREE.Group();
  group.name = "TimingDrive";

  // Dark timing cover plate
  const coverMat = new THREE.MeshStandardMaterial({
    color: 0x1f242c,
    metalness: 0.7,
    roughness: 0.45,
  });
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.42, 0.025), coverMat);
  cover.position.set(0, 0.02, -0.335);
  cover.castShadow = true;
  cover.receiveShadow = true;
  group.add(cover);

  // Sprocket materials (shared)
  const sprocketDiscMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3ae,
    metalness: 0.85,
    roughness: 0.35,
  });
  const sprocketTeethMat = new THREE.MeshStandardMaterial({
    color: 0x3a4048,
    metalness: 0.8,
    roughness: 0.4,
  });

  function makeSprocket(radius: number, thickness: number, teeth: number): THREE.Group {
    const g = new THREE.Group();

    // Disc (axis along Z)
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, thickness, 32),
      sprocketDiscMat
    );
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = true;
    disc.receiveShadow = true;
    g.add(disc);

    // Teeth around the rim — instanced to cut draw calls
    const toothGeo = new THREE.BoxGeometry(0.018, 0.012, thickness);
    const teethMesh = new THREE.InstancedMesh(toothGeo, sprocketTeethMat, teeth);
    teethMesh.castShadow = true;
    teethMesh.receiveShadow = true;

    const m = new THREE.Matrix4();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      m.makeRotationZ(a);
      m.setPosition(
        Math.cos(a) * (radius + 0.008),
        Math.sin(a) * (radius + 0.008),
        0
      );
      teethMesh.setMatrixAt(i, m);
    }
    teethMesh.instanceMatrix.needsUpdate = true;

    g.add(teethMesh);

    return g;
  }

  // Crank sprocket
  const crankSprocket = makeSprocket(0.055, 0.03, 9);
  crankSprocket.position.set(0, -0.02, -0.385);
  group.add(crankSprocket);

  // Left cam sprocket
  const leftCam = makeSprocket(0.085, 0.03, 14);
  leftCam.position.set(-0.21, 0.20, -0.385);
  group.add(leftCam);

  // Right cam sprocket
  const rightCam = makeSprocket(0.085, 0.03, 14);
  rightCam.position.set(0.21, 0.20, -0.385);
  group.add(rightCam);

  // Timing chain: instanced links around an approximate loop path
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    metalness: 0.8,
    roughness: 0.4,
  });
  const linkGeo = new THREE.BoxGeometry(0.020, 0.015, 0.012);
  const chain = new THREE.InstancedMesh(linkGeo, chainMat, 44);
  chain.castShadow = true;
  chain.receiveShadow = true;

  const m = new THREE.Matrix4();
  for (let i = 0; i < 44; i++) {
    const t = (i / 44) * Math.PI * 2;
    const x = 0.215 * Math.sin(t);
    const y = 0.085 + 0.235 * Math.cos(t);
    const z = -0.395;
    m.makeRotationZ(t);
    m.setPosition(x, y, z);
    chain.setMatrixAt(i, m);
  }
  chain.instanceMatrix.needsUpdate = true;
  group.add(chain);

  // Orange tensioner shoe
  const tensionerMat = new THREE.MeshStandardMaterial({
    color: 0xff7d1a,
    emissive: 0xff7d1a,
    emissiveIntensity: 0.45,
    metalness: 0.3,
    roughness: 0.5,
  });
  const tensioner = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.075, 0.026),
    tensionerMat
  );
  tensioner.position.set(-0.17, 0.02, -0.405);
  tensioner.castShadow = true;
  tensioner.receiveShadow = true;
  group.add(tensioner);

  // Small silver bolt on the cover front
  const boltMat = new THREE.MeshStandardMaterial({
    color: 0xd4dae2,
    metalness: 0.95,
    roughness: 0.25,
  });
  const bolt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.02, 16),
    boltMat
  );
  bolt.rotation.x = Math.PI / 2;
  bolt.position.set(0.18, -0.14, -0.352);
  bolt.castShadow = true;
  bolt.receiveShadow = true;
  group.add(bolt);

  return {
    group,
    update(crankAngleRad: number): void {
      crankSprocket.rotation.z = crankAngleRad;
      leftCam.rotation.z = crankAngleRad * 0.5;
      rightCam.rotation.z = crankAngleRad * 0.5;
    },
  };
}
