import * as THREE from 'three';

/**
 * Shared PBR materials and geometry cache. Materials and geometries are
 * reused across components to keep draw calls and memory low.
 */
export class MaterialLibrary {
  readonly aluminum: THREE.MeshStandardMaterial;
  readonly castAluminum: THREE.MeshStandardMaterial;
  readonly steel: THREE.MeshStandardMaterial;
  readonly darkSteel: THREE.MeshStandardMaterial;
  readonly pistonAluminum: THREE.MeshStandardMaterial;
  readonly rodSteel: THREE.MeshStandardMaterial;
  readonly crankSteel: THREE.MeshStandardMaterial;
  readonly valveSteel: THREE.MeshStandardMaterial;
  readonly springSteel: THREE.MeshStandardMaterial;
  readonly copper: THREE.MeshStandardMaterial;
  readonly blackPlastic: THREE.MeshStandardMaterial;
  readonly glass: THREE.MeshPhysicalMaterial;

  /** All materials in a flat list for disposal. */
  readonly all: THREE.Material[] = [];

  constructor() {
    this.aluminum = this.make('aluminum', { color: 0xb8b8c0, metalness: 0.9, roughness: 0.35 });
    this.castAluminum = this.make('castAluminum', { color: 0x9a9aa2, metalness: 0.7, roughness: 0.6 });
    this.steel = this.make('steel', { color: 0xc0c0c8, metalness: 1.0, roughness: 0.3 });
    this.darkSteel = this.make('darkSteel', { color: 0x55555e, metalness: 0.9, roughness: 0.5 });
    this.pistonAluminum = this.make('pistonAluminum', { color: 0xd0d0d8, metalness: 0.8, roughness: 0.4 });
    this.rodSteel = this.make('rodSteel', { color: 0x8a8a92, metalness: 1.0, roughness: 0.35 });
    this.crankSteel = this.make('crankSteel', { color: 0x707078, metalness: 1.0, roughness: 0.4 });
    this.valveSteel = this.make('valveSteel', { color: 0xa0a0a8, metalness: 1.0, roughness: 0.25 });
    this.springSteel = this.make('springSteel', { color: 0x606068, metalness: 0.9, roughness: 0.5 });
    this.copper = this.make('copper', { color: 0xb87330, metalness: 1.0, roughness: 0.4 });
    this.blackPlastic = this.make('blackPlastic', { color: 0x202024, metalness: 0.1, roughness: 0.8 });
    this.glass = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.1,
      transmission: 0.9,
      thickness: 0.5,
      transparent: true,
    });
    this.all.push(
      this.aluminum, this.castAluminum, this.steel, this.darkSteel,
      this.pistonAluminum, this.rodSteel, this.crankSteel, this.valveSteel,
      this.springSteel, this.copper, this.blackPlastic, this.glass,
    );
  }

  private make(name: string, params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ name, ...params });
    return m;
  }

  dispose(): void {
    for (const m of this.all) m.dispose();
  }
}