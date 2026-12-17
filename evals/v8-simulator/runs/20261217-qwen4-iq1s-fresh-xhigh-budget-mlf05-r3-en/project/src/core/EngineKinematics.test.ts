import { describe, it, expect } from 'vitest';
import { EngineKinematics } from './EngineKinematics';
import { EngineSimulation } from './EngineSimulation';
import { buildCylinderGeometry, ROD_LENGTH_M, CRANK_RADIUS_M, FIRING_ORDER } from './EngineConstants';

/**
 * 엔진 운동학 자동 검증 (SPEC §5 검증 조건).
 *
 * 1. 모든 피스톤이 실린더 중심축 위에 유지.
 * 2. 모든 커맨드 로브 양끝이 실제 핀 중심에 정확히 연결.
 * 3. 커맨드 로브 중심-중심 길이가 회전 내내 상수.
 * 4. 크랭크핀/주저널 위상이 크로스플레인 구조와 일치 (핀별 위상 일관성).
 * 5. 각 실린더가 720° 동안 정확히 1회 파워 stroke (이벤트 카운트).
 * 6. 발화 interval이 실제 크랭크机构的 TDC와 일치.
 */

const sim = new EngineSimulation();
const kin = sim.kinematics;
const cyls = sim.getCylinders();

describe('엔진 운동학 검증', () => {
  describe('조건 1: 피스톤이 실린더 중심축 위에 유지', () => {
    it('모든 실린더, 전 720° 각도에서 피스톤이 축선 위', () => {
      cyls.forEach((cyl) => {
        for (let deg = 0; deg < 720; deg += 1) {
          const theta = (deg * Math.PI) / 180;
          const st = kin.getPistonState(cyl.number, theta);
          const u = cyl.axis;
          const ref = cyl.axisRef;
          const dx = st.pinCenter.x - ref.x;
          const dy = st.pinCenter.y - ref.y;
          const dz = st.pinCenter.z - ref.z;
          expect(Math.abs(dz)).toBeLessThan(1e-9);
          const cross = dx * u.y - dy * u.x;
          expect(Math.abs(cross)).toBeLessThan(1e-6);
        }
      });
    });
  });

  describe('조건 2: 커맨드 로브 양끝이 핀 중심에 정확히 연결', () => {
    it('로브 big end = 크랭크핀, small end = 피스톤핀 (길이 L)', () => {
      cyls.forEach((cyl) => {
        for (let deg = 0; deg < 720; deg += 5) {
          const theta = (deg * Math.PI) / 180;
          const st = kin.getPistonState(cyl.number, theta);
          const q = kin.getCrankPinCenter(cyl.crankPinIndex, theta);
          const len = Math.hypot(st.pinCenter.x - q.x, st.pinCenter.y - q.y, st.pinCenter.z - q.z);
          expect(Math.abs(len - ROD_LENGTH_M)).toBeLessThan(1e-9);
        }
      });
    });
  });

  describe('조건 3: 커맨드 로브 중심-중심 길이 상수', () => {
    it('전 각도에서 로브 길이 = L (상수)', () => {
      cyls.forEach((cyl) => {
        for (let deg = 0; deg < 720; deg += 1) {
          const theta = (deg * Math.PI) / 180;
          const st = kin.getPistonState(cyl.number, theta);
          expect(st.rodLength).toBe(ROD_LENGTH_M);
          const q = kin.getCrankPinCenter(cyl.crankPinIndex, theta);
          const len = Math.hypot(st.pinCenter.x - q.x, st.pinCenter.y - q.y, st.pinCenter.z - q.z);
          expect(Math.abs(len - ROD_LENGTH_M)).toBeLessThan(1e-9);
        }
      });
    });
  });

  describe('조건 4: 크로스플레인 위상 (핀별 일관성)', () => {
    it('각 핀은 두 실린더(한 뱅크의 좌/우)가 공유', () => {
      cyls.forEach((cyl) => {
        expect(cyl.crankPinIndex).toBe(Math.floor((cyl.number - 1) / 2));
      });
      // 핀 0: 실린더 1&2, 핀 1: 3&4, 핀 2: 5&6, 핀 3: 7&8
      expect(cyls[0].crankPinIndex).toBe(0);
      expect(cyls[1].crankPinIndex).toBe(0);
      expect(cyls[2].crankPinIndex).toBe(1);
      expect(cyls[3].crankPinIndex).toBe(1);
    });

    it('핀이 공유하는 두 실린더는 같은 위상', () => {
      const byPin = new Map<number, number[]>();
      cyls.forEach((c) => {
        if (!byPin.has(c.crankPinIndex)) byPin.set(c.crankPinIndex, []);
        byPin.get(c.crankPinIndex)!.push(c.pinPhase);
      });
      byPin.forEach((phases) => {
        expect(phases.length).toBe(2);
        const consistent = phases.every((p) => Math.abs(p - phases[0]) < 1e-9);
        expect(consistent).toBe(true);
      });
    });

    it('크랭크핀 Z 위치: 핀별 4개, 실린더 Z와 일치', () => {
      cyls.forEach((c) => {
        const pinZ = kin.getCrankPinCenter(c.crankPinIndex, 0).z;
        expect(Math.abs(pinZ - c.zCenter)).toBeLessThan(1e-9);
      });
    });
  });

  describe('조건 5: 각 실린더 720° 동안 1회 파워 stroke (이벤트)', () => {
    it('파워 stroke 이벤트는 1회 (래퍼 처리)', () => {
      cyls.forEach((cyl) => {
        const strokes: string[] = [];
        for (let deg = 0; deg < 720; deg += 1) {
          strokes.push(sim.cycle.getCylinderState(cyl.number, deg).stroke);
        }
        // 순환 배열: 각 인덱스 i에서 cur->nxt 전이 카운트 (래퍼 포함)
        let events = 0;
        for (let i = 0; i < 720; i += 1) {
          const cur = strokes[i];
          const nxt = strokes[(i + 1) % 720];
          if (cur !== 'power' && nxt === 'power') events++;
        }
        expect(events).toBe(1);
      });
    });

    it('각 스톤은 1회 이벤트 (래퍼 처리)', () => {
      cyls.forEach((cyl) => {
        const strokes: string[] = [];
        for (let deg = 0; deg < 720; deg += 1) {
          strokes.push(sim.cycle.getCylinderState(cyl.number, deg).stroke);
        }
        const counts: Record<string, number> = { intake: 0, compression: 0, power: 0, exhaust: 0 };
        for (let i = 0; i < 720; i += 1) {
          const cur = strokes[i];
          const nxt = strokes[(i + 1) % 720];
          if (cur !== nxt) counts[nxt]++;
        }
        expect(counts.intake).toBe(1);
        expect(counts.compression).toBe(1);
        expect(counts.power).toBe(1);
        expect(counts.exhaust).toBe(1);
      });
    });
  });

  describe('조건 6: 발화 interval이 TDC와 일치', () => {
    it('발화 순서: 각 실린더 90° 간격', () => {
      const fireAngles = new Map<number, number>();
      FIRING_ORDER.forEach((cyl, idx) => fireAngles.set(cyl, idx * 90));
      cyls.forEach((cyl) => {
        expect(cyl.fireAngle).toBe(fireAngles.get(cyl.number));
      });
      const intervals: number[] = [];
      for (let i = 0; i < FIRING_ORDER.length; i++) {
        const next = FIRING_ORDER[(i + 1) % FIRING_ORDER.length];
        const cur = fireAngles.get(FIRING_ORDER[i])!;
        const nxt = fireAngles.get(next)!;
        intervals.push(((nxt - cur) + 720) % 720);
      }
      intervals.forEach((iv) => expect(iv).toBe(90));
    });

    it('발화 실린더는 크랭크 각도 C에 따라 결정', () => {
      for (let deg = 0; deg < 720; deg += 10) {
        const firingCyl = sim.cycle.getFiringCylinder(deg);
        const idx = Math.floor((((deg % 720) + 720) % 720) / 90) % 8;
        expect(firingCyl).toBe(FIRING_ORDER[idx]);
      }
    });

    it('각 실린더의 컴프레션 TDC는 발화 각도와 일치', () => {
      cyls.forEach((cyl) => {
        const fireDeg = cyl.fireAngle;
        const thetaAtFire = (fireDeg * Math.PI) / 180;
        const st = kin.getPistonState(cyl.number, thetaAtFire);
        const tdcPos = kin.getTDCPosition(cyl.number);
        expect(Math.abs(st.axialPosition - tdcPos)).toBeLessThan(0.02);
      });
    });

    it('발화 시 피스톤은 TDC (최대 위치)', () => {
      cyls.forEach((cyl) => {
        const fireDeg = cyl.fireAngle;
        const thetaAtFire = (fireDeg * Math.PI) / 180;
        const st = kin.getPistonState(cyl.number, thetaAtFire);
        // 실제 피스톤 motion의 최대 위치와 비교
        let maxS = -Infinity;
        for (let deg = 0; deg < 720; deg += 1) {
          const s = kin.getPistonState(cyl.number, (deg * Math.PI) / 180).axialPosition;
          if (s > maxS) maxS = s;
        }
        expect(Math.abs(st.axialPosition - maxS)).toBeLessThan(0.02);
      });
    });
  });

  describe('추가: 90° V 레이아웃 및 뱅크 각도', () => {
    it('뱅크 각도 = 45° (cos45)', () => {
      const cos45 = Math.cos(Math.PI / 4);
      cyls.forEach((cyl) => {
        const u = cyl.axis;
        const mag = Math.hypot(u.x, u.y, u.z);
        const cosY = u.y / mag;
        expect(Math.abs(cosY - cos45)).toBeLessThan(1e-9);
      });
    });

    it('좌뱅크(1,3,5,7) X=-, 우뱅크(2,4,6,8) X=+', () => {
      cyls.forEach((cyl) => {
        if (cyl.bank === 'L') expect(cyl.axis.x).toBeLessThan(0);
        else expect(cyl.axis.x).toBeGreaterThan(0);
      });
    });

    it('실린더 Z 위치: 뱅크 내 4개, 간격 0.12m', () => {
      const leftZ = cyls.filter((c) => c.bank === 'L').map((c) => c.zCenter).sort((a, b) => a - b);
      const rightZ = cyls.filter((c) => c.bank === 'R').map((c) => c.zCenter).sort((a, b) => a - b);
      expect(leftZ.length).toBe(4);
      expect(rightZ.length).toBe(4);
      for (let i = 0; i < leftZ.length - 1; i++) {
        expect(Math.abs(leftZ[i + 1] - leftZ[i] - 0.12)).toBeLessThan(1e-9);
      }
    });

    it('크랭크 람 = 0.045m (stroke/2)', () => {
      expect(CRANK_RADIUS_M).toBe(0.045);
    });
  });

  describe('캠 shaft 속도: 크랭크의 1/2', () => {
    it('cam 각도 = cycle 각도 / 2', () => {
      sim.setCrankAngle(360);
      const snap = sim.getSnapshot();
      // cycle 각도 360 -> cam 각도 180
      expect(snap.camAngleDeg).toBeCloseTo(180, 1);
    });

    it('cycle 각도 = 크랭크 각도 (mod 720)', () => {
      sim.setCrankAngle(720);
      const snap = sim.getSnapshot();
      expect(snap.cycleAngleDeg).toBeCloseTo(0, 1);
    });
  });
});