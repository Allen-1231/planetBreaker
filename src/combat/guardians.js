import * as THREE from 'three';
import { state } from '../core/state.js';
import { TAU, V3, scene } from '../core/scene.js';
import { SUN_R } from '../data/solarSystem.js';
import { glowSprite, glowTex } from '../core/glow.js';
import { burst } from '../fx/particles.js';
import { game, tmpA, tmpB, tmpC } from '../game/session.js';
import { UPV, clearBeam, setBeam, spawnBullet } from './bullets.js';
import { ring } from '../fx/explosions.js';
import { pfx, pfxGeo, pfxSpikes, pfxZ } from '../fx/breakup.js';
import { ENEMY_TYPES, GUARD_SCALE, guardTime } from './enemyTypes.js';
import { eShot, enemies } from './enemies.js';
import { segDist, tmpD, tmpE } from '../game/score.js';
import { damage } from './damage.js';

/* ---------- boss-stage guardians (four different designs) ---------- */
export const GTYPES = ['g_bulwark', 'g_lancer', 'g_hive', 'g_reaper'];

pfxGeo.cap = new THREE.SphereGeometry(1, 14, 8, 0, 1.0, 0.9, 1.0);
export function gMat(c, e, ei) {
  return new THREE.MeshStandardMaterial({
    color: c,
    emissive: e || 0x000000,
    emissiveIntensity: ei || 0,
    roughness: 0.3,
    metalness: 0.7,
    side: THREE.DoubleSide,
  });
}
export function gBasic(c) {
  return new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}
export function energyMat(ca, cb) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: guardTime, uA: { value: new THREE.Color(ca) }, uB: { value: new THREE.Color(cb) } },
    vertexShader:
      'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }',
    fragmentShader:
      'uniform float uT; uniform vec3 uA; uniform vec3 uB; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float rim = f * f; float w = 0.5 + 0.5 * sin(vP.y * 0.16 + uT * 1.8 + sin(vP.x * 0.12 - uT * 1.1) * 2.4 + sin(vP.z * 0.1 + uT) * 1.6); vec3 c = mix(uA, uB, w) * (0.45 + rim * 1.5); gl_FragColor = vec4(c, (0.2 + rim * 0.8) * 0.85); }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
export function buildGuard(type) {
  let g = new THREE.Group(),
    spin = new THREE.Group(),
    m,
    i,
    ud = g.userData;
  g.add(spin);
  g.scale.setScalar(GUARD_SCALE);
  if (type === 'g_bulwark') {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(22, 40, 28), gMat(0x1a2a46, 0x2a7fff, 0.9)));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(31, 40, 28), energyMat(0x2a7fff, 0x7ff0ff));
    g.add(shell);
    const belt = new THREE.Group();
    belt.rotation.x = Math.PI / 2;
    spin.add(belt);
    for (i = 0; i < 6; i++)
      belt.add(
        new THREE.Mesh(
          new THREE.SphereGeometry(62, 24, 12, (i / 6) * TAU + 0.07, TAU / 6 - 0.15, 0.75, 1.64),
          gMat(0x233a5c, 0x1c5cc0, 0.55),
        ),
      );
    [1, -1].forEach(function (s) {
      const e = new THREE.Mesh(new THREE.TorusGeometry(42.2, 1.3, 10, 96), gBasic(0x7fe8ff));
      e.rotation.x = Math.PI / 2;
      e.position.y = s * 45.3;
      belt.add(e);
    });
    const ra = new THREE.Mesh(new THREE.TorusGeometry(50, 1.4, 12, 110), gBasic(0x66ccff)),
      rb = new THREE.Mesh(new THREE.TorusGeometry(54, 1.1, 12, 110), gBasic(0x99ddff));
    ra.rotation.x = 1.2;
    rb.rotation.y = 1.1;
    g.add(ra);
    g.add(rb);
    g.add(
      glowSprite(
        190,
        glowTex([
          [0, 'rgba(120,190,255,0.8)'],
          [0.4, 'rgba(60,120,255,0.3)'],
          [1, 'rgba(40,80,255,0)'],
        ]),
      ),
    );
    ud.anim = function (t) {
      ra.rotation.y = t * 0.7;
      rb.rotation.x = -t * 0.9;
      shell.scale.setScalar(1 + 0.04 * Math.sin(t * 3));
    };
  } else if (type === 'g_lancer') {
    const pts = [
      [0, -100],
      [5, -96],
      [11, -80],
      [15, -50],
      [14, -10],
      [12, 30],
      [9, 60],
      [5, 90],
      [0, 118],
    ].map(function (q) {
      return new THREE.Vector2(q[0], q[1]);
    });
    m = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), gMat(0x4a4020, 0xffb000, 0.4));
    m.rotation.x = Math.PI / 2;
    g.add(m);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 22), energyMat(0xffa000, 0xfff0a0));
    sh.scale.set(22, 22, 125);
    sh.position.z = 8;
    g.add(sh);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(8, 20, 14), gBasic(0xfff2b0));
    lens.position.z = 104;
    g.add(lens);
    for (i = 0; i < 3; i++) {
      const fa = (i / 3) * TAU,
        fg = new THREE.Group();
      fg.rotation.z = fa;
      const fin = new THREE.Mesh(
        new THREE.TorusGeometry(46, 2.2, 10, 48, 1.2),
        gMat(0x3a3220, 0xffa000, 0.6),
      );
      fin.rotation.x = -Math.PI / 2;
      fin.position.set(-8, 0, -10);
      fg.add(fin);
      g.add(fg);
    }
    const rr = [];
    for (i = 0; i < 3; i++) {
      const rg = new THREE.Mesh(new THREE.TorusGeometry(20, 1.6, 10, 64), gBasic(0xffd060));
      g.add(rg);
      rr.push(rg);
    }
    g.add(
      glowSprite(
        150,
        glowTex([
          [0, 'rgba(255,230,120,0.85)'],
          [0.4, 'rgba(255,170,40,0.3)'],
          [1, 'rgba(255,120,0,0)'],
        ]),
      ),
    );
    ud.anim = function (t) {
      for (let k = 0; k < 3; k++) {
        const u = (t * 0.5 + k / 3) % 1;
        rr[k].position.z = -80 + u * 180;
        rr[k].scale.setScalar(0.8 + 0.5 * Math.sin(u * Math.PI));
      }
    };
  } else if (type === 'g_hive') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 32), gMat(0x2a1f3a, 0x8a3cff, 0.7));
    body.scale.set(1.0, 0.9, 1.55);
    g.add(body);
    const hs = new THREE.Mesh(new THREE.SphereGeometry(37, 48, 32), energyMat(0x8a3cff, 0x77ff99));
    hs.scale.set(1.0, 0.9, 1.55);
    g.add(hs);
    const core = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), gBasic(0x9dffb0));
    core.position.z = 4;
    g.add(core);
    const tm = gMat(0x1b3a2a, 0x55ff77, 0.9),
      tipM = gBasic(0x66ff88);
    for (i = 0; i < 6; i++) {
      const ta = (i / 6) * TAU + 0.3;
      const cvp = [
        [22, 34, 0],
        [46, 76, 0.5],
        [40, 122, 1.0],
        [16, 150, 1.5],
      ].map(function (q) {
        const an = ta + q[2];
        return new V3(Math.cos(an) * q[0], Math.sin(an) * q[0] * 0.82, q[1]);
      });
      const cv = new THREE.CatmullRomCurve3(cvp);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 56, 1.0, 10, false), tm));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(2.8, 16, 12), tipM);
      tip.position.copy(cvp[3]);
      g.add(tip);
    }
    const halo = glowTex([
      [0, 'rgba(170,255,170,0.95)'],
      [0.4, 'rgba(90,255,120,0.35)'],
      [1, 'rgba(60,255,100,0)'],
    ]);
    ud.pods = [];
    for (i = 0; i < 10; i++) {
      const tt = i / 10,
        ha = tt * TAU * 2,
        pr = 56 - 8 * Math.sin(tt * Math.PI),
        pod = new THREE.Mesh(new THREE.SphereGeometry(7.5, 24, 16), gMat(0x1c3a22, 0x44ee66, 0.9));
      pod.position.set(Math.cos(ha) * pr, Math.sin(ha) * pr * 0.82, -50 + tt * 100);
      pod.add(glowSprite(26, halo));
      spin.add(pod);
      ud.pods.push(pod);
    }
    const wingM = new THREE.MeshBasicMaterial({
      color: 0x9a60ff,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (i = 0; i < 4; i++) {
      const wg = new THREE.Group();
      wg.rotation.z = (i / 4) * TAU + Math.PI / 4;
      wg.position.z = -30;
      const wm = new THREE.Mesh(new THREE.RingGeometry(34, 86, 48, 1, 0, 0.9), wingM);
      wm.rotation.z = -0.45;
      wg.add(wm);
      const we = new THREE.Mesh(new THREE.TorusGeometry(86, 1.6, 8, 64, 0.9), gBasic(0xb98cff));
      we.rotation.z = -0.45;
      wg.add(we);
      spin.add(wg);
    }
    const o2 = new THREE.Mesh(new THREE.TorusGeometry(64, 1.2, 10, 120), gBasic(0x77ff99));
    o2.rotation.y = Math.PI / 2;
    g.add(o2);
    g.add(
      glowSprite(
        190,
        glowTex([
          [0, 'rgba(150,255,160,0.8)'],
          [0.4, 'rgba(120,80,255,0.3)'],
          [1, 'rgba(100,40,255,0)'],
        ]),
      ),
    );
    ud.anim = function (t) {
      const pl = 1 + 0.05 * Math.sin(t * 2.4);
      hs.scale.set(pl, 0.9 * pl, 1.55 * pl);
      core.scale.setScalar(1 + 0.2 * Math.sin(t * 5));
      o2.rotation.x = t * 0.5;
    };
  } else {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(12, 32, 22), gMat(0x120a0a, 0xff2a1a, 1.6)));
    const rs = new THREE.Mesh(new THREE.SphereGeometry(19, 32, 22), energyMat(0xff2a1a, 0xffb070));
    g.add(rs);
    for (i = 0; i < 4; i++) {
      const bl = new THREE.Mesh(new THREE.TorusGeometry(34, 3, 8, 48, 1.5), gMat(0x3a0f12, 0xff3a2a, 0.9));
      bl.scale.z = 0.5;
      bl.rotation.z = (i / 4) * TAU;
      spin.add(bl);
    }
    const ri = new THREE.Mesh(new THREE.TorusGeometry(24, 1, 8, 64), gBasic(0xff6a50));
    spin.add(ri);
    g.add(
      glowSprite(
        140,
        glowTex([
          [0, 'rgba(255,90,70,0.9)'],
          [0.4, 'rgba(255,40,30,0.3)'],
          [1, 'rgba(255,20,10,0)'],
        ]),
      ),
    );
    ud.anim = function (t) {
      rs.scale.setScalar(1 + 0.08 * Math.sin(t * 9));
    };
  }
  g.visible = false;
  scene.add(g);
  ud.spin = spin;
  return g;
}
export function gQ(from, to) {
  return new THREE.Quaternion().setFromUnitVectors(from, to);
}
export function guardDeathFx(d) {
  let p = d.pos.clone(),
    S = d.r,
    i,
    a,
    v,
    t = d.type;
  if (t === 'g_bulwark') {
    burst(p, 80, 260, 3, 0.4, 0.75, 1, 1.3);
    pfx({ sprite: 1, pos: p, col: 0xaadfff, s0: S * 1.2, s1: S * 4.5, dur: 0.5, op: 1, k: 1.6 });
    pfx({
      geo: 'ico2',
      wire: true,
      pos: p,
      col: 0x4aa8ff,
      s0: S * 0.9,
      s1: S * 2.4,
      dur: 0.8,
      op: 0.8,
      spin: [0.6, 0.9, 0.3],
    });
    pfx({ geo: 'sph', pos: p, col: 0x66bbff, s0: S * 0.7, s1: S * 2.6, dur: 0.45, op: 0.35 });
    for (i = 0; i < 3; i++) ring(p, S * (2.4 + i * 0.9), i ? 0x66ccff : 0xffffff, 0.55 + i * 0.15);
    for (i = 0; i < 6; i++) {
      a = (i / 6) * TAU;
      v = new V3(Math.cos(a), (Math.random() - 0.5) * 0.8, Math.sin(a)).normalize();
      pfx({
        geo: 'cap',
        pos: p.clone().addScaledVector(v, S * 0.5),
        col: 0x8fd0ff,
        s0: S * 0.5,
        s1: S * 0.35,
        dur: 1.2,
        op: 1,
        vel: v.clone().multiplyScalar(300 + Math.random() * 160),
        spin: [Math.random() * 4, Math.random() * 4, Math.random() * 4],
        k: 1.0,
      });
    }
  } else if (t === 'g_lancer') {
    v = new V3(0, 0, 1).applyQuaternion(d.g.quaternion);
    const q = gQ(pfxZ, v),
      qy = gQ(new V3(0, 1, 0), v);
    burst(p, 70, 300, 2.6, 1, 0.85, 0.35, 1.1);
    pfx({ sprite: 1, pos: p, col: 0xffe9a0, s0: S * 1.4, s1: S * 4, dur: 0.4, op: 1, k: 1.5 });
    pfx({
      geo: 'sph',
      pos: p,
      q: qy,
      sy: 11,
      col: 0xffe27a,
      s0: S * 0.5,
      s1: S * 0.05,
      dur: 0.5,
      op: 1,
      ease: 'lin',
      k: 0.8,
    });
    for (i = 0; i < 4; i++)
      pfx({
        geo: 'ring',
        pos: p.clone().addScaledVector(v, (i - 1.5) * S * 0.9),
        q: q,
        col: i % 2 ? 0xffc040 : 0xfff0b0,
        s0: S * 0.3,
        s1: S * (2.2 + i * 0.5),
        dur: 0.5 + i * 0.08,
        delay: i * 0.06,
        op: 0.95,
      });
    [1, -1].forEach(function (sg) {
      pfx({
        geo: 'sph',
        pos: p.clone(),
        q: qy,
        sy: 6,
        col: 0xffd060,
        s0: S * 0.1,
        s1: S * 0.05,
        dur: 0.7,
        op: 1,
        vel: v.clone().multiplyScalar(sg * 800),
        k: 0.8,
      });
    });
    pfx({
      lines: true,
      geoObj: pfxSpikes(60, S * 0.4, S * 2.0),
      pos: p,
      col: 0xffd870,
      s0: 0.6,
      s1: 2.4,
      dur: 0.7,
      op: 0.9,
    });
  } else if (t === 'g_hive') {
    burst(p, 60, 200, 2.4, 0.45, 1, 0.5, 1.2);
    burst(p, 40, 260, 2.4, 0.7, 0.4, 1, 1.2);
    (d.g.userData.pods || []).forEach(function (pod, k) {
      const w = pod.getWorldPosition(new V3());
      v = w.clone().sub(p).normalize();
      pfx({
        sprite: 1,
        pos: w,
        col: 0x77ff99,
        s0: S * 0.2,
        s1: S * 1.1,
        dur: 0.45,
        delay: k * 0.05,
        op: 1,
        vel: v.multiplyScalar(60),
        k: 1.4,
      });
    });
    ring(p, S * 3.2, 0x77ff99, 0.7);
    pfx({ sprite: 1, pos: p, col: 0xa070ff, s0: S * 0.8, s1: S * 4.5, dur: 0.6, delay: 0.4, op: 1, k: 1.5 });
    pfx({ geo: 'sph', pos: p, col: 0x9a60ff, s0: S * 0.8, s1: S * 2.6, dur: 0.5, delay: 0.4, op: 0.35 });
    pfx({
      lines: true,
      geoObj: pfxSpikes(50, S * 0.4, S * 1.6),
      pos: p,
      col: 0xaaff99,
      s0: 0.6,
      s1: 2.2,
      dur: 0.8,
      delay: 0.4,
      op: 0.9,
    });
  } else {
    burst(p, 90, 380, 2.2, 1, 0.3, 0.2, 1.0);
    pfx({ sprite: 1, pos: p, col: 0xff3a2a, s0: S * 3, s1: S * 0.15, dur: 0.25, op: 1, ease: 'in', k: 0.2 });
    pfx({ sprite: 1, pos: p, col: 0xffd0b0, s0: S * 0.6, s1: S * 5, dur: 0.55, delay: 0.25, op: 1, k: 1.5 });
    for (i = 0; i < 3; i++) {
      v = new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      pfx({
        geo: 'ring',
        pos: p,
        q: gQ(pfxZ, v),
        col: 0xff4030,
        s0: S * 0.3,
        s1: S * (3 + i),
        dur: 0.5 + i * 0.1,
        delay: 0.25,
        op: 0.95,
      });
    }
    pfx({
      lines: true,
      geoObj: pfxSpikes(70, S * 0.3, S * 2.8),
      pos: p,
      col: 0xff6a50,
      s0: 0.6,
      s1: 2.6,
      dur: 0.7,
      delay: 0.25,
      op: 1,
    });
    for (i = 0; i < 2; i++) {
      v = new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      pfx({
        geo: 'sph',
        pos: p,
        q: gQ(new V3(0, 1, 0), v),
        sy: 14,
        col: 0xff6a50,
        s0: S * 0.06,
        s1: S * 0.02,
        dur: 0.5,
        delay: 0.25,
        op: 1,
        k: 0.7,
      });
    }
  }
}
export function ringShot(origin, n, speed, kind, w, len, col, life, nrm) {
  tmpD.copy(nrm);
  tmpE.crossVectors(tmpD, UPV);
  if (tmpE.lengthSq() < 1e-4) tmpE.set(1, 0, 0);
  tmpE.normalize();
  const tw = tmpA.crossVectors(tmpD, tmpE).normalize();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    tmpC.copy(tmpE).multiplyScalar(Math.cos(a)).addScaledVector(tw, Math.sin(a));
    tmpB.copy(origin).addScaledVector(tmpC, 30);
    tmpC.multiplyScalar(speed);
    spawnBullet(false, tmpB, tmpC, life, { kind: kind, len: len, w: w, col: col });
  }
}
export const gDir = new V3();
export function guardsLeft() {
  let n = 0;
  enemies.forEach(function (d) {
    if (d.guard && d.alive) n++;
  });
  return n;
}
/* 守衛輪流上場：同時只有兩隻出手，倒下一隻才由下一隻補上。其餘在太陽旁待命。 */
const GUARD_ORDER = ['g_bulwark', 'g_hive', 'g_lancer', 'g_reaper'];
const GUARDS_FIGHTING = 2;
export const MAX_ESCORTS = 4; // Boss 戰中同時存在的護衛戰鬥機上限
function isFighting(guard) {
  const waitingLine = GUARD_ORDER.filter((type) => enemies.some((d) => d.type === type && d.alive));
  return waitingLine.indexOf(guard.type) < GUARDS_FIGHTING;
}
export function updateGuard(d, dt, dist) {
  const T = ENEMY_TYPES[d.type],
    spin = d.g.userData.spin;
  spin.rotation.z +=
    dt * (d.type === 'g_reaper' ? (d.st === 2 ? 14 : 5) : d.type === 'g_bulwark' ? 0.6 : 0.9);
  if (d.type === 'g_lancer') spin.rotation.z = 0;
  if (!d.awake || !isFighting(d)) {
    d.ang += dt * 0.12;
    tmpB.set(Math.cos(d.ang) * d.pr, Math.sin(d.ang * 2 + d.ph) * 120, Math.sin(d.ang) * d.pr);
    d.vel.copy(tmpB).sub(d.pos).multiplyScalar(1.5);
    d.pos.lerp(tmpB, 1 - Math.exp(-dt * 2));
    if (dist < T.wake) d.awake = true;
  } else {
    const dir = gDir.copy(game.pos).sub(d.pos).divideScalar(Math.max(dist, 1)),
      want = tmpB.set(0, 0, 0);
    if (d.type === 'g_bulwark') {
      if (dist > 1300) want.copy(dir).multiplyScalar(130);
      else if (dist < 900) want.copy(dir).multiplyScalar(-110);
      tmpC.set(-dir.z, 0, dir.x).multiplyScalar(d.side * 45);
      want.add(tmpC);
      d.vel.lerp(want, 1 - Math.exp(-dt * 0.8));
    } else if (d.type === 'g_lancer') {
      if (dist > 1600) want.copy(dir).multiplyScalar(200);
      else if (dist < 1100) want.copy(dir).multiplyScalar(-170);
      tmpC.set(-dir.z, 0, dir.x).multiplyScalar(d.side * 150);
      want.add(tmpC);
      want.y += Math.sin(game.t * 0.8 + d.ph) * 60;
      d.vel.lerp(want, 1 - Math.exp(-dt * 1.0));
    } else if (d.type === 'g_hive') {
      if (dist > 1400) want.copy(dir).multiplyScalar(110);
      else if (dist < 900) want.copy(dir).multiplyScalar(-90);
      tmpC.set(-dir.z, 0, dir.x).multiplyScalar(d.side * 60);
      want.add(tmpC);
      d.vel.lerp(want, 1 - Math.exp(-dt * 0.8));
    } else {
      d.stT -= dt;
      if (d.st === 0) {
        if (dist > 600) want.copy(dir).multiplyScalar(260);
        else if (dist < 380) want.copy(dir).multiplyScalar(-200);
        tmpC.set(-dir.z, 0, dir.x).multiplyScalar(d.side * 240);
        want.add(tmpC);
        d.vel.lerp(want, 1 - Math.exp(-dt * 2));
        if (d.stT <= 0) {
          d.st = 1;
          d.stT = 1.0;
          d.dashDir.copy(dir);
          ring(d.pos, 80, 0xff3322, 1.0);
          state.events.push({ type: 'reaperCharge' });
        }
      } else if (d.st === 1) {
        d.vel.multiplyScalar(Math.exp(-dt * 4));
        d.dashDir.lerp(dir, 0.06).normalize();
        if (d.stT <= 0) {
          d.st = 2;
          d.stT = 0.95;
        }
      } else {
        d.vel.copy(d.dashDir).multiplyScalar(820);
        if (d.stT <= 0) {
          d.st = 0;
          d.stT = 3.2 + Math.random();
          for (let q = -2; q <= 2; q++) eShot(d, 480, q * 0.08, 0, 2.0, 44, [1, 0.25, 0.2], 3.6);
        }
      }
    }
    d.pos.addScaledVector(d.vel, dt);
    const sl = d.pos.length();
    if (sl > 3400) d.pos.multiplyScalar(3400 / sl);
    if (sl < SUN_R + d.r + 80) d.pos.multiplyScalar((SUN_R + d.r + 80) / Math.max(sl, 1));
    d.fireT -= dt;
    if (d.type === 'g_bulwark') {
      if (d.fireT <= 0 && dist < 2400) {
        d.fireT = 3.4 + Math.random();
        for (let s = -1; s <= 1; s++) eShot(d, 350, s * 0.06, 2, 9, 70, [0.5, 0.8, 1], 6.5);
        if (Math.random() < 0.5) {
          tmpC.copy(dir);
          ringShot(d.pos, 16, 230, 1, 2.6, 30, [0.5, 0.85, 1], 6, tmpC);
        }
      }
    } else if (d.type === 'g_lancer') {
      if (d.ls === 0) {
        if (d.fireT <= 0 && dist < 3000) {
          d.ls = 1;
          d.lT = 0;
          d.aim.copy(game.pos).addScaledVector(game.vel, 1.2);
          state.events.push({ type: 'lancerCharge' });
        } else if (d.fireT > 1.6 && Math.random() < dt * 0.5 && dist < 2200) {
          eShot(d, 760, 0, 0, 2.2, 60, [1, 0.9, 0.4], 3.4);
        }
      } else if (d.ls === 1) {
        d.lT += dt;
        if (d.lT < 1.1)
          d.aim.lerp(tmpA.copy(game.pos).addScaledVector(game.vel, Math.max(0.4, 1.2 - d.lT)), 0.07);
        d.bdir.copy(d.aim).sub(d.pos).normalize();
        tmpB.copy(d.pos).addScaledVector(d.bdir, 3200);
        setBeam(4, d.pos, tmpB, 0.3 + d.lT * 0.6, 1, 0.8, 0.2, 0.35 + d.lT * 0.4);
        if (d.lT >= 1.3) {
          d.ls = 2;
          d.lT = 0;
          d.bhit = false;
          state.events.push({ type: 'bossBeam' });
          state.shake = Math.max(state.shake, 0.8);
        }
      } else {
        d.lT += dt;
        tmpB.copy(d.pos).addScaledVector(d.bdir, 3200);
        setBeam(4, d.pos, tmpB, 11, 1, 0.9, 0.4, 1.0);
        if (!d.bhit && segDist(game.pos, d.pos, tmpB) < 24) {
          d.bhit = true;
          if (damage(18, 'beam')) burst(game.pos, 18, 34, 1.3, 1, 0.8, 0.3, 0.7);
        }
        if (d.lT > 0.5) {
          d.ls = 0;
          d.fireT = 4 + Math.random() * 1.5;
          clearBeam(4);
        }
      }
    } else if (d.type === 'g_hive') {
      if (d.fireT <= 0 && dist < 2600) {
        d.fireT = 4 + Math.random();
        tmpC.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
        ringShot(d.pos, 14, 240, 1, 2.6, 28, [0.6, 1, 0.5], 6.5, tmpC);
      }
      d.spT -= dt;
      if (d.spT <= 0) {
        d.spT = 9;
        const escorts = enemies.filter((e) => e.alive && !e.guard).length;
        const wanted = Math.min(2, MAX_ESCORTS - escorts);
        let made = 0;
        for (let di = 0; di < enemies.length && made < wanted; di++) {
          const f = enemies[di];
          if (f.alive || !f.reserve || f.guard || f.type !== 'fighter') continue;
          f.alive = true;
          f.awake = true;
          f.hp = ENEMY_TYPES.fighter.hp;
          f.max = f.hp;
          f.fireT = 1.4;
          f.vel.set(0, 0, 0);
          f.pos
            .copy(d.pos)
            .add(
              tmpA.set((Math.random() - 0.5) * 120, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 120),
            );
          f.g.position.copy(f.pos);
          f.g.visible = true;
          f.g.scale.setScalar(f.sc);
          made++;
          ring(f.pos, 50, 0x77ff88, 0.5);
        }
      }
    }
    if (dist < d.r + 3 && !game.result && d.ramT <= 0) {
      d.ramT = 1.0;
      damage(d.type === 'g_reaper' && d.st === 2 ? 16 : 10, 'drone');
      burst(game.pos, 12, 24, 1.0, 1, 0.5, 0.3, 0.6);
    }
  }
  guardTime.value = game.t;
  if (d.g.userData.anim) d.g.userData.anim(game.t);
  d.g.position.copy(d.pos);
  d.g.scale.setScalar(d.sc * (1 + d.flash * 0.05));
  if (d.type === 'g_reaper' && d.st >= 1 && d.awake) {
    tmpC.copy(d.pos).add(d.dashDir);
    d.g.lookAt(tmpC);
  } else {
    tmpC.copy(game.pos);
    if (d.awake) d.g.lookAt(tmpC);
  }
}
