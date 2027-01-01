import { camera } from '../core/scene.js';
import { ORDER } from '../data/solarSystem.js';
import { bodies, coolScars, sunPos } from '../world/planets.js';
import { timeU } from '../core/time.js';
import { sunGlow, sunMesh } from '../world/sun.js';
import { engGlow, fillLight, sunLight } from '../world/playerShip.js';
import { belt, rings, updateFieldDetail } from '../world/asteroids.js';
import { NL, lineBase, lineGeo, linePos, orbs } from '../world/orbs.js';
import { LB, lineMat } from '../fx/particles.js';
import { SPEED_BASE, SPEED_BOOST, forwardOf, fwd, game, mode, qTmp, tmpA } from '../game/session.js';
import { syncBullets } from '../combat/bullets.js';

export function syncScene(rdt) {
  timeU.value += rdt;
  const cp = camera.position;
  ORDER.forEach(function (id) {
    const P = bodies[id];
    if (P.state === 'dead') {
      P.group.visible = false;
      return;
    }
    P.group.visible = true;
    const w = P.state === 'dying' ? 1 + 0.012 * Math.sin(timeU.value * 60) : 1;
    P.group.scale.setScalar(w);
    if (P.ring) {
      P.tilt.getWorldQuaternion(qTmp);
      P.u.ringN.value.set(0, 1, 0).applyQuaternion(qTmp);
    }
  });
  const shp = game && mode !== 'menu' && mode !== 'brief' ? game.pos : camera.position;
  tmpA.copy(sunPos).sub(shp).normalize();
  sunLight.position.copy(shp).addScaledVector(tmpA, 100);
  sunLight.target.position.copy(shp);
  fillLight.position.copy(camera.position);
  fillLight.target.position.copy(shp);
  sunGlow.position.copy(sunPos);
  sunMesh.rotation.y += rdt * 0.01;
  const dSun = cp.length();
  sunGlow.material.opacity = Math.min(1, Math.max(0.4, dSun / 2500));
  const spd = game && mode === 'play' ? game.relSpeed || 0 : 0,
    boostK = spd > SPEED_BASE * 1.15 ? Math.min(1, (spd - SPEED_BASE) / (SPEED_BOOST - SPEED_BASE)) : 0;
  forwardOf(game ? game.yaw : 0, game ? game.pitch : 0, fwd);
  lineMat.opacity = mode === 'play' ? Math.min(0.42, 0.05 + (spd / SPEED_BOOST) * 0.38) : 0;
  let len = Math.min(70, spd * 0.045),
    svx = fwd.x,
    svy = fwd.y,
    svz = fwd.z;
  if (game && mode === 'play' && game.relSpeed > 5) {
    svx = game.relV.x / game.relSpeed;
    svy = game.relV.y / game.relSpeed;
    svz = game.relV.z / game.relSpeed;
  }
  for (let i = 0; i < NL; i++) {
    const bx = lineBase[i * 3],
      by = lineBase[i * 3 + 1],
      bz = lineBase[i * 3 + 2];
    const rx = ((((bx - shp.x) % (2 * LB)) + 3 * LB) % (2 * LB)) - LB,
      ry = ((((by - shp.y) % (2 * LB)) + 3 * LB) % (2 * LB)) - LB,
      rz = ((((bz - shp.z) % (2 * LB)) + 3 * LB) % (2 * LB)) - LB;
    const px = shp.x + rx,
      py = shp.y + ry,
      pz = shp.z + rz;
    linePos[i * 6] = px;
    linePos[i * 6 + 1] = py;
    linePos[i * 6 + 2] = pz;
    linePos[i * 6 + 3] = px - svx * len;
    linePos[i * 6 + 4] = py - svy * len;
    linePos[i * 6 + 5] = pz - svz * len;
  }
  lineGeo.attributes.position.needsUpdate = true;
  engGlow.scale.setScalar(3.6 + 2.6 * boostK + Math.sin(performance.now() / 60) * 0.2);
  orbs.forEach(function (o) {
    if (!o.got) {
      o.t += rdt;
      o.mesh.scale.setScalar(1 + 0.15 * Math.sin(o.t * 4));
    }
  });
  rings.spin.rotation.y += rdt * 0.05;
  coolScars(rdt);
  updateFieldDetail(belt, cp, 500, Infinity);
  updateFieldDetail(rings, cp, 120, 3200);
  syncBullets();
}
