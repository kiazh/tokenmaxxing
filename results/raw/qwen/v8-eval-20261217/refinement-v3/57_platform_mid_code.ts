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

  // Shallow cylinder platform — dimly lit grey studio stage disc (midtones)
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0, 1.0, 0.025, 48),
    new THREE.MeshStandardMaterial({ color: 0x58636e, roughness: 0.6, metalness: 0.2, emissive: 0x2b333c, emissiveIntensity: 0.55 })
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

  return { stand, floor };
}
