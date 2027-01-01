import * as THREE from 'three';
import { state } from '../core/state.js';
import { V3, scene } from '../core/scene.js';
import { ORDER } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { glowSprite } from '../core/glow.js';
import { burst } from '../fx/particles.js';
import { game, tmpA, tmpC } from '../game/session.js';
import { ring } from '../fx/explosions.js';
import { ENEMY_TYPES, eEngTex, eGlowTex } from './enemyTypes.js';
import { FIGHT_CAP, eShot, enemies } from './enemies.js';
import { damage } from './damage.js';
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
export function sMat(c, e, ei) {
  return new THREE.MeshStandardMaterial({
    color: c,
    emissive: e || 0x000000,
    emissiveIntensity: ei || 0,
    roughness: 0.5,
    metalness: 0.6,
  });
}
export function buildShipModel(type) {
  let g = new THREE.Group(),
    m,
    i;
  if (type === 'frigate') {
    m = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3, 26), sMat(0x4a6a78, 0x103040, 0.4));
    g.add(m);
    const pr = new THREE.Mesh(new THREE.ConeGeometry(3.3, 12, 4), sMat(0x5d8497));
    pr.rotation.x = Math.PI / 2;
    pr.rotation.z = Math.PI / 4;
    pr.position.z = 19;
    pr.scale.set(1, 1, 0.6);
    g.add(pr);
    [-1, 1].forEach(function (s) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 8), sMat(0x233844, 0xff3a2a, 0.35));
      f.position.set(s * 6, -0.4, -6);
      f.rotation.z = s * 0.18;
      g.add(f);
      const en = glowSprite(14, eEngTex);
      en.position.set(s * 1.6, 0, -14);
      g.add(en);
    });
    const tu = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 4), sMat(0x8a1f1a, 0xff3a2a, 0.6));
    tu.position.set(0, 2.4, 6);
    g.add(tu);
    g.add(glowSprite(34, eGlowTex));
  } else if (type === 'cruiser') {
    m = new THREE.Mesh(new THREE.BoxGeometry(11, 5.5, 70), sMat(0x39425f, 0x101830, 0.4));
    g.add(m);
    const pr2 = new THREE.Mesh(new THREE.ConeGeometry(6.6, 18, 4), sMat(0x4c5878));
    pr2.rotation.x = Math.PI / 2;
    pr2.rotation.z = Math.PI / 4;
    pr2.position.z = 44;
    pr2.scale.set(1, 1, 0.5);
    g.add(pr2);
    const br = new THREE.Mesh(new THREE.BoxGeometry(6, 9, 11), sMat(0x1f2638, 0xff6a40, 0.35));
    br.position.set(0, 7, -16);
    g.add(br);
    [-1, 1].forEach(function (s) {
      const pon = new THREE.Mesh(new THREE.BoxGeometry(5, 3.4, 52), sMat(0x2b3248));
      pon.position.set(s * 9, -1, -4);
      g.add(pon);
      for (i = 0; i < 3; i++) {
        const tr = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.2, 5), sMat(0x8a1f1a, 0xff3a2a, 0.5));
        tr.position.set(s * 8.5, 2.2, 14 - i * 16);
        g.add(tr);
        const ba = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 9), sMat(0x1a1d28));
        ba.position.set(s * 8.5, 2.6, 19 - i * 16);
        g.add(ba);
      }
      const en = glowSprite(30, eEngTex);
      en.position.set(s * 5, 0, -36);
      g.add(en);
    });
    const sl = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.5, 60), sMat(0x300000, 0xff2a1a, 1.1));
    sl.position.y = 2.8;
    sl.scale.set(0.35, 1, 1);
    g.add(sl);
    g.add(glowSprite(90, eGlowTex));
  } else if (type === 'carrier') {
    m = new THREE.Mesh(new THREE.BoxGeometry(40, 4.2, 96), sMat(0x6a6f7a, 0x202428, 0.3));
    g.add(m);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(46, 1.6, 70), sMat(0x474c57));
    fl.position.set(0, 2.4, -6);
    g.add(fl);
    for (i = 0; i < 6; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 8), sMat(0x301a00, 0xffb030, 1.0));
      st.position.set(0, 3.4, -30 + i * 12);
      g.add(st);
    }
    const isl = new THREE.Mesh(new THREE.BoxGeometry(6, 14, 18), sMat(0x353a45, 0xff6a40, 0.25));
    isl.position.set(18, 9, -10);
    g.add(isl);
    const hang = new THREE.Mesh(new THREE.BoxGeometry(30, 3, 50), sMat(0x1a1006, 0xff8a30, 0.9));
    hang.position.set(0, -3, 8);
    g.add(hang);
    const pr3 = new THREE.Mesh(new THREE.ConeGeometry(14, 16, 4), sMat(0x59606c));
    pr3.rotation.x = Math.PI / 2;
    pr3.rotation.z = Math.PI / 4;
    pr3.position.z = 56;
    pr3.scale.set(1.4, 1, 0.3);
    g.add(pr3);
    for (i = -1; i <= 1; i += 2) {
      const en2 = glowSprite(34, eEngTex);
      en2.position.set(i * 12, 0, -50);
      g.add(en2);
    }
    g.add(glowSprite(120, eGlowTex));
  } else {
    return null;
  }
  g.visible = false;
  scene.add(g);
  return g;
}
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
    if (dist < d.r + 3 && !game.result && d.ramT <= 0) {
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
  if (d.awake) {
    tmpC.copy(game.pos);
    d.g.lookAt(tmpC);
  } else if (d.vel.lengthSq() > 4) {
    tmpC.copy(d.pos).add(d.vel);
    d.g.lookAt(tmpC);
  }
}
