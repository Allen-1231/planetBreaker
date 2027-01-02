import * as THREE from 'three';
import { state } from '../core/state.js';
import { TAU, scene } from '../core/scene.js';
import { PLANETS } from '../data/solarSystem.js';
import { ZERO, dummy, rockGeo } from '../world/asteroids.js';
import { burst } from './particles.js';
import { game } from '../game/session.js';
import { damage } from '../combat/damage.js';

/* debris */
export let ND = 1600,
  dPos = new Float32Array(ND * 3),
  dVel = new Float32Array(ND * 3),
  dSc = new Float32Array(ND),
  dLife = new Float32Array(ND),
  dMax = new Float32Array(ND),
  dRot = new Float32Array(ND * 3),
  dAng = new Float32Array(ND * 3),
  dNext = 0;
export const debMesh = new THREE.InstancedMesh(
  rockGeo,
  new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.05,
    emissive: 0x331100,
    emissiveIntensity: 0.0,
  }),
  ND,
);
debMesh.frustumCulled = false;
scene.add(debMesh);
(function () {
  const c = new THREE.Color(1, 1, 1);
  for (let i = 0; i < ND; i++) {
    debMesh.setMatrixAt(i, ZERO);
    debMesh.setColorAt(i, c);
  }
})();
export function spawnDebris(B, n) {
  const base = new THREE.Color(PLANETS[B.id].col),
    c = new THREE.Color();
  for (let k = 0; k < n; k++) {
    const i = dNext;
    dNext = (dNext + 1) % ND;
    const a = Math.random() * TAU,
      e = Math.random() * 2 - 1,
      kk = Math.sqrt(1 - e * e),
      r = Math.pow(Math.random(), 0.6) * B.R * 0.92;
    const dx = Math.cos(a) * kk,
      dy = e,
      dz = Math.sin(a) * kk;
    dPos[i * 3] = B.pos.x + dx * r;
    dPos[i * 3 + 1] = B.pos.y + dy * r;
    dPos[i * 3 + 2] = B.pos.z + dz * r;
    const sp = (30 + Math.random() * 1.0 * B.R * 0.7) * (0.4 + r / B.R);
    dVel[i * 3] = dx * sp;
    dVel[i * 3 + 1] = dy * sp;
    dVel[i * 3 + 2] = dz * sp;
    dSc[i] = 2 + Math.pow(Math.random(), 2.4) * Math.max(5, B.R * 0.075);
    dLife[i] = dMax[i] = 5 + Math.random() * 4;
    dRot[i * 3] = (Math.random() - 0.5) * 3;
    dRot[i * 3 + 1] = (Math.random() - 0.5) * 3;
    dRot[i * 3 + 2] = (Math.random() - 0.5) * 3;
    dAng[i * 3] = Math.random() * 6;
    dAng[i * 3 + 1] = Math.random() * 6;
    dAng[i * 3 + 2] = Math.random() * 6;
    const br = 0.12 + Math.random() * 0.4; // 壓暗成焦岩，主角是 planetBreak.js 的大塊地殼
    c.copy(base).multiplyScalar(br);
    debMesh.setColorAt(i, c);
  }
  debMesh.instanceColor.needsUpdate = true;
  state.dActive = Math.min(ND, state.dActive + n);
}
export function updateDebris(dt) {
  if (state.dActive <= 0) return;
  let any = 0,
    drag = Math.exp(-0.3 * dt);
  for (let i = 0; i < ND; i++) {
    if (dLife[i] <= 0) continue;
    dLife[i] -= dt;
    any++;
    if (dLife[i] <= 0) {
      debMesh.setMatrixAt(i, ZERO);
      continue;
    }
    dVel[i * 3] *= drag;
    dVel[i * 3 + 1] *= drag;
    dVel[i * 3 + 2] *= drag;
    dPos[i * 3] += dVel[i * 3] * dt;
    dPos[i * 3 + 1] += dVel[i * 3 + 1] * dt;
    dPos[i * 3 + 2] += dVel[i * 3 + 2] * dt;
    dAng[i * 3] += dRot[i * 3] * dt;
    dAng[i * 3 + 1] += dRot[i * 3 + 1] * dt;
    dAng[i * 3 + 2] += dRot[i * 3 + 2] * dt;
    dummy.position.set(dPos[i * 3], dPos[i * 3 + 1], dPos[i * 3 + 2]);
    dummy.rotation.set(dAng[i * 3], dAng[i * 3 + 1], dAng[i * 3 + 2]);
    const fade = Math.min(1, dLife[i] / 1.5);
    dummy.scale.setScalar(dSc[i] * fade);
    dummy.updateMatrix();
    debMesh.setMatrixAt(i, dummy.matrix);
    if (game && game.t > 0 && dSc[i] > 5 && dMax[i] - dLife[i] < 6 && !game.result) {
      const ddx = dPos[i * 3] - game.pos.x;
      if (ddx < 14 && ddx > -14) {
        const ddy = dPos[i * 3 + 1] - game.pos.y,
          ddz = dPos[i * 3 + 2] - game.pos.z,
          rr = dSc[i] * 0.9 + 2.6;
        if (ddx * ddx + ddy * ddy + ddz * ddz < rr * rr) {
          if (damage(5 + dSc[i] * 0.5, 'debris')) {
            game.speed *= 0.6;
            burst(game.pos, 10, 22, 1.0, 1, 0.7, 0.4, 0.6);
          }
          dLife[i] = Math.min(dLife[i], 0.3);
        }
      }
    }
  }
  debMesh.instanceMatrix.needsUpdate = true;
  state.dActive = any;
}
