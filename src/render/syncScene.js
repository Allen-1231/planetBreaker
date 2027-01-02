import { camera } from '../core/scene.js';
import { state } from '../core/state.js';
import { ORDER } from '../data/solarSystem.js';
import { bodies, coolScars, sunPos } from '../world/planets.js';
import { timeU } from '../core/time.js';
import { sunGlow, sunMesh } from '../world/sun.js';
import { fillLight, flickerPlayerEngines, sunLight } from '../world/playerShip.js';
import { belt, rings, updateFieldDetail } from '../world/asteroids.js';
import { orbs } from '../world/orbs.js';
import { collapseScale } from '../fx/planetBreak.js';
import { updateSpeedLines } from '../fx/speedLines.js';
import { syncMeteors } from '../combat/meteors.js';
import { hotZone } from '../combat/weapons.js';
import { syncAttackVisuals } from './attackVisuals.js';
import { updateCockpit } from './cockpit.js';
import { forwardOf, fwd, game, mode, qTmp, tmpA } from '../game/session.js';
import { updateShipVisuals } from './shipVisuals.js';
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
    P.group.scale.setScalar(P.state === 'dying' ? collapseScale(P) : 1);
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
  forwardOf(game ? game.yaw : 0, game ? game.pitch : 0, fwd);
  updateSpeedLines(game.relV, state.rush, mode === 'play' || mode === 'ready');
  flickerPlayerEngines(timeU.value);
  updateShipVisuals(rdt);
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
  syncMeteors();
  syncAttackVisuals();
  updateCockpit(rdt, game.heat >= hotZone());
  syncBullets();
}
