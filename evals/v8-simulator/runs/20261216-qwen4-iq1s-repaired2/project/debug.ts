import { computePistonPinPosition, getCylinderAxis, ENGINE_GEOMETRY } from './src/core/EngineKinematics';
import { Vector3 } from 'three';

// Debug: check rod length for cylinder 1 at various angles
for (let deg = 0; deg < 360; deg += 30) {
  const { pinPos } = computePistonPinPosition(1, deg);
  const phaseRad = (((0 + deg) % 360) * Math.PI) / 180;
  const q = new Vector3(0, ENGINE_GEOMETRY.crankRadius * Math.sin(phaseRad), ENGINE_GEOMETRY.crankRadius * Math.cos(phaseRad));
  const rodLen = pinPos.distanceTo(q);
  console.log(`deg=${deg}, rodLen=${rodLen.toFixed(4)}, expected=${ENGINE_GEOMETRY.rodLength}`);
}
