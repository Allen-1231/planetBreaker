import { state } from '../core/state.js';
import { V3 } from '../core/scene.js';
import { ORDER } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { burst } from '../fx/particles.js';
import { game, tmpA, tmpC } from '../game/session.js';
import { ring } from '../fx/explosions.js';
import { ENEMY_TYPES } from './enemyTypes.js';
import { FIGHT_CAP, eShot, enemies } from './enemies.js';
import { damage } from './damage.js';
import { hullDistance, turnShip } from './shipBody.js';
import { ENEMY_GRACE } from '../data/balance.js';

/* ---------- capital ships: frigate / warship / cruiser / carrier / dreadnought (they hunt the player) ---------- */
export const SHIPS = ['frigate', 'warship', 'cruiser', 'carrier', 'dread'];
export const SHIPAI = {
  frigate: { spd: 250, near: 450, far: 850, side: 100, k: 1.3 },
  warship: { spd: 190, near: 1000, far: 1500, side: 60, k: 0.9 },
  cruiser: { spd: 150, near: 1250, far: 1800, side: 70, k: 0.8 },
  carrier: { spd: 120, near: 1800, far: 2400, side: 30, k: 0.6 },
  dread: { spd: 105, near: 2000, far: 2700, side: 35, k: 0.5 },
};
export const sDir = new V3(),
  sWant = new V3(),
  sTan = new V3();
export function updateShip(d, dt, dist) {
  const A = SHIPAI[d.type],
    T = ENEMY_TYPES[d.type];
  if (!d.awake) {
    d.ang += dt * 0.07;
    if (d.home) {
      const B = bodies[d.home];
      sWant.set(
        B.pos.x + Math.cos(d.ang) * d.pr,
        B.pos.y + Math.sin(d.ang * 2 + d.ph) * 40,
        B.pos.z + Math.sin(d.ang) * d.pr,
      );
      if (B.state === 'dead') d.awake = true;
    } else
      sWant.set(
        d.anchor.x + Math.cos(d.ang) * d.pr,
        d.anchor.y + Math.sin(d.ang * 2 + d.ph) * 30,
        d.anchor.z + Math.sin(d.ang) * d.pr,
      );
    d.vel.copy(sWant).sub(d.pos).multiplyScalar(2);
    d.pos.lerp(sWant, 1 - Math.exp(-dt * 2));
    if (dist < T.wake && game.t > ENEMY_GRACE) {
      d.awake = true;
      d.fireT = Math.max(d.fireT, 1 + Math.random());
    }
  } else {
    const dir = sDir.copy(game.pos).sub(d.pos).divideScalar(Math.max(dist, 1)),
      want = sWant.set(0, 0, 0);
    if (dist > A.far) want.copy(dir).multiplyScalar(A.spd);
    else if (dist < A.near) want.copy(dir).multiplyScalar(-A.spd * 0.6);
    sTan.set(-dir.z, 0, dir.x).multiplyScalar(d.side * A.side);
    want.add(sTan);
    want.addScaledVector(game.vel, 0.25);
    d.vel.lerp(want, 1 - Math.exp(-dt * A.k));
    d.pos.addScaledVector(d.vel, dt);
    if (d.charge > 0) {
      d.charge -= dt;
      if (d.charge <= 0) {
        for (let cq = -1; cq <= 1; cq++) eShot(d, 340, cq * 0.05, 2, 9, 72, [1, 0.45, 0.15], 6.5);
        ring(d.pos, d.r * 1.6, 0xffa060, 0.6);
        state.shake = Math.max(state.shake, 0.25);
      }
    }
    if (d.burst > 0) {
      d.burstT -= dt;
      if (d.burstT <= 0) {
        d.burstT = 0.16;
        d.burst--;
        eShot(d, 540, 0, 0, 2.2, 56, [1, 0.3, 0.15], 3.4 + d.r / 100);
      }
    }
    d.fireT -= dt;
    if (d.fireT <= 0 && dist > 90) {
      if (d.type === 'frigate' && dist < 1700) {
        if (++d.cnt % 3 === 0) {
          d.fireT = 2.4 + Math.random();
          for (let q = -1; q <= 1; q++) eShot(d, 450, q * 0.06, 1, 2.6, 36, [1, 0.45, 0.2], 3.8);
        } else {
          d.fireT = 1.9 + Math.random() * 0.8;
          d.burst = 4;
          d.burstT = 0;
        }
      } else if (d.type === 'warship' && dist < 1900) {
        if (Math.random() < 0.38) {
          d.fireT = 3.4 + Math.random() * 1.2;
          for (let q2 = -2; q2 <= 2; q2++) eShot(d, 380, q2 * 0.07, 1, 3.2, 40, [1, 0.35, 0.6], 4.4);
        } else {
          d.fireT = 2.6 + Math.random();
          d.burst = 3;
          d.burstT = 0;
        }
      } else if (d.type === 'cruiser' && dist < 2300) {
        d.fireT = 3.4 + Math.random() * 1.0;
        for (let q3 = -3; q3 <= 3; q3++) eShot(d, 520, q3 * 0.045, 0, 2.2, 50, [1, 0.3, 0.15], 4.2);
        if (++d.cnt % 2 === 0) {
          eShot(d, 340, -0.03, 2, 9, 70, [1, 0.45, 0.15], 6.5);
          eShot(d, 340, 0.03, 2, 9, 70, [1, 0.45, 0.15], 6.5);
        }
      } else if (d.type === 'carrier' && dist < 2700) {
        d.fireT = 2.2 + Math.random() * 0.9;
        eShot(d, 480, 0, 0, 2.0, 44, [1, 0.6, 0.2], 4.4);
      } else if (d.type === 'dread' && dist < 3400) {
        if (Math.random() < 0.55 && d.charge <= 0) {
          d.fireT = 5.2 + Math.random() * 1.5;
          d.charge = 1.1;
          ring(d.pos, d.r * 2.2, 0xff5a30, 1.1);
          state.events.push({ type: 'cannon', name: d.name });
        } else {
          d.fireT = 3.2 + Math.random();
          d.burst = 5;
          d.burstT = 0;
        }
      }
    }
    if (d.type === 'carrier') {
      d.spT -= dt;
      let awF = 0;
      if (d.spT <= 0)
        enemies.forEach(function (q) {
          if (q.alive && q.awake && q.type === 'fighter') awF++;
        });
      if (d.spT <= 0 && dist < 3200 && awF < FIGHT_CAP) {
        d.spT = 9;
        let made = 0;
        for (let di = 0; di < enemies.length && made < 3; di++) {
          const f = enemies[di];
          if (f.alive || !f.reserve || f.guard || f.type !== 'fighter') continue;
          f.alive = true;
          f.awake = true;
          f.hp = ENEMY_TYPES.fighter.hp;
          f.max = f.hp;
          f.fireT = 1.2;
          f.vel.set(0, 0, 0);
          f.pos.copy(d.pos).add(tmpA.set((Math.random() - 0.5) * d.r, -6, (Math.random() - 0.5) * d.r));
          f.g.position.copy(f.pos);
          f.g.visible = true;
          f.g.scale.setScalar(f.sc);
          made++;
          ring(f.pos, 50, 0xffaa55, 0.5);
        }
      }
    }
    if (hullDistance(d, game.pos) < 4 && !game.result && d.ramT <= 0) {
      d.ramT = 1.2;
      damage(d.type === 'dread' ? 25 : d.type === 'frigate' ? 10 : 16, 'drone');
      burst(game.pos, 12, 24, 1.0, 1, 0.5, 0.3, 0.6);
    }
  }
  ORDER.forEach(function (id) {
    const P = bodies[id];
    if (P.state === 'dead') return;
    const dd = d.pos.distanceTo(P.pos);
    if (dd < P.R * 1.12 + d.r) {
      tmpC.copy(d.pos).sub(P.pos).normalize();
      d.pos.copy(P.pos).addScaledVector(tmpC, P.R * 1.12 + d.r);
    }
  });
  d.g.position.copy(d.pos);
  d.g.scale.setScalar(d.sc * (1 + d.flash * 0.05));
  turnShip(d, dt);
}
