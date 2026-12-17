import * as THREE from "three";

export interface TimingBundle {
  group: THREE.Group;
  update(crankAngleRad: number): void;
}

export function createStudioTiming(): TimingBundle {
  const group = new THREE.Group();
  group.name = "TimingDrive";

  // Bright machined steel timing cover plate
  const coverMat = new THREE.MeshStandardMaterial({
    color: 0x4a5566,
    metalness: 0.75,
    roughness: 0.42,
  });
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.42, 0.025), coverMat);
  cover.position.set(0, 0.02, -0.335);
  cover.castShadow = true;
  cover.receiveShadow = true;
  group.add(cover);

  // Sprocket materials (shared) — bright machined steel
  const sprocketDiscMat = new THREE.MeshStandardMaterial({
    color: 0xd6dde6,
    metalness: 0.82,
    roughness: 0.26,
  });
  const sprocketTeethMat = new THREE.MeshStandardMaterial({
    color: 0x98a3b0,
    metalness: 0.8,
    roughness: 0.32,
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

  // Timing chain: instanced links around an approximate loop path — bright steel
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0xc2cbd6,
    metalness: 0.85,
    roughness: 0.3,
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

  // Orange tensioner shoe (kept unchanged)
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

  // Small silver bolt on the cover front (kept unchanged)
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

  // Visible rotating timing markers — cam sprockets (bright orange)
  const camMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xff7d1a,
    emissive: 0xff7d1a,
    emissiveIntensity: 1.3,
    roughness: 0.4,
    metalness: 0.2,
  });
  const camMarkerGeo = new THREE.BoxGeometry(0.022, 0.042, 0.036);

  const leftCamMarker = new THREE.Mesh(camMarkerGeo, camMarkerMat);
  leftCamMarker.position.set(0, 0.105, 0);
  leftCamMarker.castShadow = true;
  leftCamMarker.receiveShadow = true;
  leftCam.add(leftCamMarker);

  const rightCamMarker = new THREE.Mesh(camMarkerGeo, camMarkerMat);
  rightCamMarker.position.set(0, 0.105, 0);
  rightCamMarker.castShadow = true;
  rightCamMarker.receiveShadow = true;
  rightCam.add(rightCamMarker);

  // Visible rotating timing marker — crank sprocket (smaller silver/orange)
  const crankMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xffb347,
    emissive: 0xff7d1a,
    emissiveIntensity: 0.9,
    roughness: 0.4,
    metalness: 0.3,
  });
  const crankMarkerGeo = new THREE.BoxGeometry(0.018, 0.032, 0.034);

  const crankMarker = new THREE.Mesh(crankMarkerGeo, crankMarkerMat);
  crankMarker.position.set(0, 0.075, 0);
  crankMarker.castShadow = true;
  crankMarker.receiveShadow = true;
  crankSprocket.add(crankMarker);

  // Prominent cam sprocket rotation indicators — orange arc + radial spoke
  const camIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0xff7d1a,
    emissive: 0xff7d1a,
    emissiveIntensity: 1.25,
    roughness: 0.4,
    metalness: 0.2,
  });

  const arcGeo = new THREE.TorusGeometry(0.088, 0.013, 8, 14, Math.PI * 0.85);
  const spokeGeo = new THREE.BoxGeometry(0.022, 0.088, 0.034);

  function addCamIndicators(sprocket: THREE.Group): void {
    // Orange arc segment along the sprocket rim (TorusGeometry lies in XY plane)
    const arc = new THREE.Mesh(arcGeo, camIndicatorMat);
    arc.position.set(0, 0, 0.018);
    arc.castShadow = true;
    arc.receiveShadow = true;
    sprocket.add(arc);

    // Bright orange radial spoke extending from near center to the rim along +Y
    const spoke = new THREE.Mesh(spokeGeo, camIndicatorMat);
    spoke.position.set(0, 0.044, 0.014);
    spoke.castShadow = true;
    spoke.receiveShadow = true;
    sprocket.add(spoke);
  }

  addCamIndicators(leftCam);
  addCamIndicators(rightCam);

  return {
    group,
    update(crankAngleRad: number): void {
      crankSprocket.rotation.z = crankAngleRad;
      leftCam.rotation.z = crankAngleRad * 0.5;
      rightCam.rotation.z = crankAngleRad * 0.5;
    },
  };
}
