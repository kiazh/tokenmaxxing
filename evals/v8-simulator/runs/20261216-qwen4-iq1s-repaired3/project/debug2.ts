import { getCylinderAxis, ENGINE_GEOMETRY } from './src/core/EngineKinematics';
import { Vector3 } from 'three';

const axis = getCylinderAxis(1);
console.log('axis:', axis.x.toFixed(4), axis.y.toFixed(4), axis.z.toFixed(4));

const lengthAxis = new Vector3(1, 0, 0);
const v = new Vector3().crossVectors(axis, lengthAxis).normalize();
console.log('v:', v.x.toFixed(4), v.y.toFixed(4), v.z.toFixed(4));

// Check dot(q,v) for various crank angles
for (let deg = 0; deg < 360; deg += 30) {
  const phaseRad = (deg * Math.PI) / 180;
  const q = new Vector3(0, ENGINE_GEOMETRY.crankRadius * Math.sin(phaseRad), ENGINE_GEOMETRY.crankRadius * Math.cos(phaseRad));
  const dotV = q.dot(v);
  console.log(`deg=${deg}, dot(q,v)=${dotV.toFixed(4)}`);
}
