import * as THREE from 'three';
import { TAU, V3, scene } from '../core/scene.js';
import { ORBITS, ORDER, PLANET_LOOK, orbitPos, posFromE } from '../data/solarSystem.js';
import { bodies, sunPos } from './planets.js';
import { belt, rings } from './asteroids.js';
import { GRAV, GRAVITY_SCALE, MU_SUN, gGrav } from '../game/session.js';

/* ---------- orbital motion (real elements, scaled) ---------- */
export const AZ = new V3(0, 0, 1),
  AY = new V3(0, 1, 0),
  tmpOP = new V3(),
  tmpRt = new V3(),
  tmpUp = new V3();
ORDER.forEach(function (id) {
  bodies[id].vel = new V3();
});
export const orbitLines = [];
ORDER.forEach(function (id) {
  const pts = [],
    tp = new V3(),
    el = ORBITS[id];
  el.xz = [];
  for (let k = 0; k <= 96; k++) {
    posFromE(el, (k / 96) * TAU, tp);
    pts.push(tp.clone());
    el.xz.push(tp.x, tp.z);
  }
  const ln = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({
      color: 0x7fa6e0,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  ln.frustumCulled = false;
  scene.add(ln);
  orbitLines.push(ln);
});
export function applyOrbits(dt) {
  ORDER.forEach(function (id) {
    const B = bodies[id];
    tmpOP.copy(B.pos);
    orbitPos(id, B.pos);
    B.group.position.copy(B.pos);
    B.sunDir.copy(sunPos).sub(B.pos).normalize();
    if (dt > 0) {
      B.vel
        .copy(B.pos)
        .sub(tmpOP)
        .multiplyScalar(1 / dt);
      B.mesh.rotation.y += PLANET_LOOK[id].spin * dt;
    }
  });
  rings.group.position.copy(bodies.saturn.pos);
  rings.group.quaternion.copy(bodies.saturn.tilt.quaternion);
}
export function updateOrbits(dt) {
  ORDER.forEach(function (id) {
    const el = ORBITS[id];
    el.M = (el.M + (TAU * dt) / el.Pg) % TAU;
  });
  belt.spin.rotation.y += dt * 0.008;
  applyOrbits(dt);
}
export const ovA = new V3(),
  ovB = new V3();
export function orbitVel(id, out) {
  const el = ORBITS[id],
    M = el.M,
    dM = 0.0006;
  orbitPos(id, ovA);
  el.M = M + dM;
  orbitPos(id, ovB);
  el.M = M;
  out
    .copy(ovB)
    .sub(ovA)
    .multiplyScalar(TAU / (dM * el.Pg));
}
export function gravityAt(p, out) {
  gGrav.copy(sunPos).sub(p);
  const r = Math.max(gGrav.length(), 1);
  out.copy(gGrav).multiplyScalar(MU_SUN / (r * r + 900) / r);
  if (r > 16000) out.addScaledVector(gGrav, ((r - 16000) * 0.002) / r);
  ORDER.forEach(function (id) {
    const B = bodies[id];
    if (B.state === 'dead') return;
    gGrav.copy(B.pos).sub(p);
    const rr = Math.max(gGrav.length(), B.R * 0.9);
    out.addScaledVector(
      gGrav,
      (GRAVITY_SCALE * GRAV[id] * B.R * B.R) / (rr * rr) / Math.max(gGrav.length(), 1),
    );
  });
  return out;
}
export function resetOrbits() {
  ORDER.forEach(function (id) {
    ORBITS[id].M = ORBITS[id].M0;
    bodies[id].mesh.rotation.y = 0;
  });
  applyOrbits(0);
  ORDER.forEach(function (id) {
    orbitVel(id, bodies[id].vel);
  });
}
