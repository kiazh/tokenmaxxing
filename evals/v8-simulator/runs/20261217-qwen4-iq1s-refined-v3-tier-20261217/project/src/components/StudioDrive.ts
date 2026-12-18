import * as THREE from "three";

export interface DriveBundle {
  group: THREE.Group;
  update(crankAngleRad: number): void;
}

export function createStudioDrive(): DriveBundle {
  const group = new THREE.Group();
  group.name = "AccessoryDrive";

  // Reuse materials
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x2a2f38, metalness: 0.85, roughness: 0.35 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xd4dae2, metalness: 0.95, roughness: 0.25 });
  const altSilver = new THREE.MeshStandardMaterial({ color: 0xb8c0cb, metalness: 0.85, roughness: 0.3 });
  const altDark = new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.75, roughness: 0.45 });
  const altBody = new THREE.MeshStandardMaterial({ color: 0x20242c, metalness: 0.75, roughness: 0.45 });
  const orangeCap = new THREE.MeshStandardMaterial({ color: 0xff6600, metalness: 0.3, roughness: 0.6 });
  const beltRubber = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.9, metalness: 0.0 });
  const flywheelMat = new THREE.MeshStandardMaterial({ color: 0x6e747e, metalness: 0.9, roughness: 0.28 });
  const flywheelHub = new THREE.MeshStandardMaterial({ color: 0xc8ced6, metalness: 0.9, roughness: 0.25 });

  const setShadow = (m: THREE.Mesh) => { m.castShadow = true; m.receiveShadow = true; };

  // Crank damper/pulley at front
  const crankGroup = new THREE.Group();
  crankGroup.position.set(0, -0.02, -0.47);

  const damperCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 28), darkSteel);
  damperCyl.rotation.x = Math.PI / 2;
  setShadow(damperCyl);
  crankGroup.add(damperCyl);

  const hubCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 18), silver);
  hubCyl.rotation.x = Math.PI / 2;
  setShadow(hubCyl);
  crankGroup.add(hubCyl);

  const groove = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 8, 32), darkSteel);
  setShadow(groove);
  crankGroup.add(groove);

  group.add(crankGroup);

  // Water pump pulley group
  const waterGroup = new THREE.Group();
  waterGroup.position.set(-0.16, 0.10, -0.47);

  const wpCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.032, 24), altSilver);
  wpCyl.rotation.x = Math.PI / 2;
  setShadow(wpCyl);
  waterGroup.add(wpCyl);

  const wpHub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 16), altSilver);
  wpHub.rotation.x = Math.PI / 2;
  setShadow(wpHub);
  waterGroup.add(wpHub);

  group.add(waterGroup);

  // Alternator pulley group
  const altGroup = new THREE.Group();
  altGroup.position.set(0.18, 0.14, -0.47);

  const apCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 22), altDark);
  apCyl.rotation.x = Math.PI / 2;
  setShadow(apCyl);
  altGroup.add(apCyl);

  group.add(altGroup);

  // Static alternator body
  const altBodyMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.17, 18), altBody);
  altBodyMesh.rotation.x = Math.PI / 2;
  altBodyMesh.position.set(0.21, 0.14, -0.385);
  setShadow(altBodyMesh);
  group.add(altBodyMesh);

  // Orange terminal cap
  const termCap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), orangeCap);
  termCap.position.set(0.21, 0.22, -0.30);
  setShadow(termCap);
  group.add(termCap);

  // Serpentine belt (scaled torus)
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 8, 36), beltRubber);
  belt.position.set(0.01, 0.06, -0.475);
  belt.scale.set(1.55, 1.0, 1.0);
  setShadow(belt);
  group.add(belt);

  // Tensioner cylinder
  const tensioner = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 16), silver);
  tensioner.rotation.x = Math.PI / 2;
  tensioner.position.set(0.03, -0.015, -0.48);
  setShadow(tensioner);
  group.add(tensioner);

  // Flywheel at rear
  const flywheelGroup = new THREE.Group();
  flywheelGroup.position.set(0, -0.02, 0.345);

  const fwCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 44), flywheelMat);
  fwCyl.rotation.x = Math.PI / 2;
  setShadow(fwCyl);
  flywheelGroup.add(fwCyl);

  const ringGear = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.014, 8, 44), darkSteel);
  setShadow(ringGear);
  flywheelGroup.add(ringGear);

  const fwHub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.055, 20), flywheelHub);
  fwHub.rotation.x = Math.PI / 2;
  setShadow(fwHub);
  flywheelGroup.add(fwHub);

  group.add(flywheelGroup);

  return {
    group,
    update(crankAngleRad: number): void {
      crankGroup.rotation.z = crankAngleRad;
      waterGroup.rotation.z = crankAngleRad * 0.85;
      altGroup.rotation.z = crankAngleRad * 0.85;
      flywheelGroup.rotation.z = crankAngleRad;
    }
  };
}
