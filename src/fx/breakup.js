import * as THREE from 'three';
import { state } from '../core/state.js';
import { TAU, V3, scene } from '../core/scene.js';
import { glowTex } from '../core/glow.js';
import { emit } from './particles.js';

/* ---------- per-planet disintegration effects (space + tech look) ---------- */
export const PFX_TH = {
  mercury: { a: 0xffa347, b: 0xfff0d0, tilt: 0.0, lat: 'ico1' },
  venus: { a: 0xe6d84a, b: 0xfff6b0, tilt: 3.1, lat: 'dodeca' },
  earth: { a: 0x3ad0ff, b: 0x9dffd0, tilt: 0.41, lat: 'ico2' },
  mars: { a: 0xff5a2a, b: 0xffc08a, tilt: 0.44, lat: 'octa' },
  jupiter: { a: 0xffa860, b: 0xfff2d8, tilt: 0.05, lat: 'ico2' },
  saturn: { a: 0xf0cf7a, b: 0xfff3c8, tilt: 0.47, lat: 'ico1' },
  uranus: { a: 0x7fffe8, b: 0xe8ffff, tilt: 1.71, lat: 'octa' },
  neptune: { a: 0x3f6bff, b: 0xb48cff, tilt: 0.5, lat: 'ico2' },
  pluto: { a: 0xffd8e8, b: 0xffffff, tilt: 2.1, lat: 'octa' },
};
export const pfxGeo = {
  ring: new THREE.RingGeometry(0.94, 1, 96),
  annulus: new THREE.RingGeometry(1.25, 2.3, 96),
  sph: new THREE.SphereGeometry(1, 24, 16),
  ico1: new THREE.IcosahedronGeometry(1, 1),
  ico2: new THREE.IcosahedronGeometry(1, 2),
  octa: new THREE.OctahedronGeometry(1, 0),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
  tetra: new THREE.TetrahedronGeometry(1, 0),
};
export const pfxGlowTex = glowTex([
  [0, 'rgba(255,255,255,1)'],
  [0.3, 'rgba(255,255,255,0.45)'],
  [1, 'rgba(255,255,255,0)'],
]);
export const pfxList = [],
  pfxZ = new V3(0, 0, 1),
  pfxQ = new THREE.Quaternion(),
  pfxN = new V3();
export function pfxNormal(tilt, out) {
  return (out || new V3()).set(Math.sin(tilt), Math.cos(tilt), 0.12).normalize();
}
export function pfxQuat(n) {
  return new THREE.Quaternion().setFromUnitVectors(pfxZ, n);
}
export function pfx(o) {
  let m;
  if (o.sprite)
    m = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: pfxGlowTex,
        color: o.col,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
  else if (o.lines)
    m = new THREE.LineSegments(
      o.geoObj,
      new THREE.LineBasicMaterial({
        color: o.col,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
  else
    m = new THREE.Mesh(
      pfxGeo[o.geo],
      new THREE.MeshBasicMaterial({
        color: o.col,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        wireframe: !!o.wire,
      }),
    );
  m.position.copy(o.pos);
  if (o.q) m.quaternion.copy(o.q);
  m.scale.setScalar(Math.max(0.001, o.s0));
  m.visible = false;
  m.frustumCulled = false;
  m.renderOrder = 6;
  scene.add(m);
  o.m = m;
  o.t = 0;
  pfxList.push(o);
  return o;
}
export function pfxFree(o) {
  scene.remove(o.m);
  if (o.m.material) o.m.material.dispose();
  if (o.geoObj) o.geoObj.dispose();
}
export function clearPfx() {
  for (let i = pfxList.length - 1; i >= 0; i--) pfxFree(pfxList[i]);
  pfxList.length = 0;
}
export function updatePfx(dt) {
  for (let i = pfxList.length - 1; i >= 0; i--) {
    const o = pfxList[i];
    o.t += dt;
    const tt = o.t - (o.delay || 0);
    if (tt < 0) continue;
    const u = tt / o.dur;
    if (u >= 1) {
      pfxFree(o);
      pfxList.splice(i, 1);
      continue;
    }
    const m = o.m;
    m.visible = true;
    const e = o.ease === 'in' ? u * u : o.ease === 'lin' ? u : 1 - Math.pow(1 - u, 2.2),
      s = o.s0 + (o.s1 - o.s0) * e;
    if (o.sy) m.scale.set(s, s * o.sy, s);
    else m.scale.setScalar(Math.max(0.001, s));
    if (o.vel) m.position.addScaledVector(o.vel, dt);
    if (o.rz) m.rotateZ(o.rz * dt);
    if (o.spin) {
      m.rotation.x += o.spin[0] * dt;
      m.rotation.y += o.spin[1] * dt;
      m.rotation.z += o.spin[2] * dt;
    }
    const fi = o.fin ? Math.min(1, tt / o.fin) : 1,
      fl = o.flick ? 0.65 + 0.35 * Math.sin(o.t * o.flick) : 1;
    m.material.opacity = o.op * fi * fl * Math.pow(1 - u, o.k === undefined ? 1.3 : o.k);
    if (o.upd) o.upd(o, u, dt);
  }
}
export function pfxSpikes(n, inner, jit) {
  const arr = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU,
      e = Math.random() * 2 - 1,
      kk = Math.sqrt(1 - e * e),
      dx = Math.cos(a) * kk,
      dz = Math.sin(a) * kk,
      l = inner + Math.random() * jit;
    arr.push(dx * inner, e * inner, dz * inner, dx * l, e * l, dz * l);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr), 3));
  return g;
}
export function pfxBolts(n, segs, R) {
  const arr = [];
  for (let i = 0; i < n; i++) {
    let a = Math.random() * TAU,
      e = Math.random() * 1.6 - 0.8,
      kk = Math.sqrt(1 - e * e),
      d = new V3(Math.cos(a) * kk, e, Math.sin(a) * kk),
      pr = new V3(0, 0, 0);
    for (let s = 0; s < segs; s++) {
      const nx = d
        .clone()
        .multiplyScalar(((s + 1) / segs) * R)
        .add(
          new V3(
            (Math.random() - 0.5) * 0.18 * R,
            (Math.random() - 0.5) * 0.18 * R,
            (Math.random() - 0.5) * 0.18 * R,
          ),
        );
      arr.push(pr.x, pr.y, pr.z, nx.x, nx.y, nx.z);
      pr = nx;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr), 3));
  return g;
}
export function pfxRingAt(P, n, col, s0, s1, dur, delay, op, extra) {
  const o = {
    geo: 'ring',
    col: col,
    op: op || 0.95,
    pos: P.clone(),
    q: pfxQuat(n),
    s0: s0,
    s1: s1,
    dur: dur,
    delay: delay || 0,
    k: 1.1,
  };
  if (extra) for (const k in extra) o[k] = extra[k];
  return pfx(o);
}
export function pfxGlow(P, col, s0, s1, dur, delay, op) {
  return pfx({
    sprite: true,
    col: col,
    op: op || 0.9,
    pos: P.clone(),
    s0: s0,
    s1: s1,
    dur: dur,
    delay: delay || 0,
    k: 1.6,
  });
}
export function pfxRandQ() {
  return new THREE.Quaternion().setFromUnitVectors(
    pfxZ,
    new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
  );
}
/* the 1.5 s collapse before the break: scanning lattice + contracting lock rings + a sweeping scan plane */
export function pfxDying(B) {
  const th = PFX_TH[B.id],
    R = B.R,
    n = pfxNormal(th.tilt),
    P = B.pos.clone(),
    follow = function (o) {
      o.m.position.copy(B.pos);
    };
  pfx({
    geo: th.lat,
    wire: true,
    col: th.a,
    op: 0.9,
    pos: P,
    s0: R * 1.04,
    s1: R * 1.12,
    dur: 1.5,
    k: 0.2,
    fin: 0.15,
    flick: 34,
    rz: 0.8,
    upd: follow,
  });
  for (let i = 0; i < 3; i++)
    pfxRingAt(P, n, i === 1 ? th.b : th.a, R * 2.6, R * 1.02, 0.55, i * 0.45, 0.9, {
      fin: 0.1,
      k: 0.3,
      ease: 'in',
      upd: follow,
    });
  pfx({
    geo: 'ring',
    col: th.b,
    op: 0.9,
    pos: P,
    q: pfxQuat(n),
    s0: R,
    s1: R,
    dur: 1.4,
    k: 0.1,
    ease: 'lin',
    upd: function (o, u) {
      const h = (u * 2 - 1) * 0.95;
      o.m.position.copy(B.pos).addScaledVector(n, h * R);
      o.m.scale.setScalar(R * 1.03 * Math.sqrt(Math.max(0.02, 1 - h * h)));
    },
  });
}
export function planetFx(B) {
  let id = B.id,
    th = PFX_TH[id],
    R = B.R,
    P = B.pos.clone(),
    n = pfxNormal(th.tilt),
    i,
    c = new THREE.Color(th.a);
  pfxGlow(P, th.b, R * 2.2, R * 5.5, 0.7, 0, 1);
  state.shake = Math.max(state.shake, 1.2);
  if (id === 'mercury') {
    pfx({
      lines: true,
      geoObj: pfxSpikes(70, R * 1.0, R * 1.6),
      col: th.b,
      op: 1,
      pos: P,
      s0: 1,
      s1: 3.6,
      dur: 0.8,
      k: 1.0,
    });
    pfx({
      lines: true,
      geoObj: pfxSpikes(50, R * 1.0, R * 2.6),
      col: th.a,
      op: 0.9,
      pos: P,
      s0: 1,
      s1: 4.8,
      dur: 1.1,
      k: 1.2,
    });
    for (i = 0; i < 4; i++)
      pfx({
        geo: 'ring',
        col: i % 2 ? th.b : th.a,
        op: 0.95,
        pos: P,
        q: pfxRandQ(),
        s0: R,
        s1: R * (7 + i * 1.6),
        dur: 0.55 + i * 0.18,
        k: 1.0,
      });
    pfx({
      geo: 'ico1',
      wire: true,
      col: th.a,
      op: 0.9,
      pos: P,
      s0: R,
      s1: R * 3.4,
      dur: 0.9,
      rz: 3,
      spin: [1.5, 2, 0],
    });
  } else if (id === 'venus') {
    pfx({
      geo: 'dodeca',
      wire: true,
      col: th.a,
      op: 0.95,
      pos: P,
      s0: R * 1.2,
      s1: R * 0.55,
      dur: 0.4,
      k: 0.2,
      ease: 'in',
      spin: [0, 3, 0],
    });
    for (i = 0; i < 3; i++)
      pfx({
        geo: 'sph',
        col: i === 0 ? 0xffe97a : i === 1 ? 0xc9d83a : 0xff9a3a,
        op: 0.22,
        pos: P,
        s0: R * 0.5,
        s1: R * (3.2 + i * 1.1),
        dur: 2.4 + i * 0.5,
        delay: 0.38 + i * 0.12,
        k: 1.1,
        ease: 'out',
      });
    pfxRingAt(P, n, th.a, R * 1.0, R * 5.5, 2.2, 0.4, 0.8);
    pfxRingAt(P, n, th.b, R * 1.0, R * 8, 2.8, 0.55, 0.5);
    pfx({
      geo: 'dodeca',
      wire: true,
      col: th.b,
      op: 0.7,
      pos: P,
      s0: R * 0.6,
      s1: R * 3.4,
      dur: 2.4,
      delay: 0.38,
      rz: 1.5,
      spin: [0.6, 0.9, 0],
    });
  } else if (id === 'earth') {
    for (i = 0; i < 6; i++) {
      const h = ((i / 5) * 2 - 1) * 0.82;
      pfx({
        geo: 'ring',
        col: i % 2 ? th.a : th.b,
        op: 0.95,
        pos: P.clone().addScaledVector(n, h * R),
        q: pfxQuat(n),
        s0: R * Math.sqrt(1 - h * h),
        s1: R * Math.sqrt(1 - h * h) * 3.6,
        dur: 1.5 + i * 0.1,
        delay: i * 0.07,
        vel: n.clone().multiplyScalar(h * R * 0.9),
        k: 1.0,
      });
    }
    pfx({
      geo: 'ico2',
      wire: true,
      col: th.a,
      op: 0.9,
      pos: P,
      s0: R,
      s1: R * 2.6,
      dur: 1.4,
      rz: 0.5,
      k: 0.9,
    });
    pfxRingAt(P, n, 0xffffff, R, R * 9, 1.0, 0.1);
    pfxRingAt(P, n, th.a, R, R * 12, 1.6, 0.25, 0.7);
    pfx({ geo: 'sph', col: 0x3aa0ff, op: 0.18, pos: P, s0: R, s1: R * 3.5, dur: 1.8 });
  } else if (id === 'mars') {
    for (i = 0; i < 3; i++)
      pfx({
        geo: 'sph',
        col: i === 0 ? 0xff5a2a : i === 1 ? 0xc0391a : 0xffa070,
        op: 0.25,
        pos: P,
        s0: R * 0.8,
        s1: R * (4 + i * 1.2),
        dur: 2.0 + i * 0.4,
        delay: i * 0.08,
        k: 1.0,
      });
    pfx({
      lines: true,
      geoObj: pfxSpikes(90, R * 1.0, R * 2.2),
      col: th.b,
      op: 0.9,
      pos: P,
      s0: 1,
      s1: 3.8,
      dur: 1.2,
      k: 1.1,
    });
    pfx({
      geo: 'ring',
      col: th.a,
      op: 0.9,
      pos: P,
      q: pfxQuat(new V3(0, 1, 0)),
      s0: R,
      s1: R * 9,
      dur: 1.8,
      k: 1.0,
    });
    pfxRingAt(P, n, th.b, R, R * 6, 1.2, 0.15);
    pfx({
      geo: 'octa',
      wire: true,
      col: th.a,
      op: 0.95,
      pos: P,
      s0: R * 1.1,
      s1: R * 3.0,
      dur: 1.1,
      rz: 2,
      spin: [1, 1.4, 0],
    });
  } else if (id === 'jupiter') {
    for (i = 0; i < 7; i++) {
      const hh = ((i / 6) * 2 - 1) * 0.75;
      pfx({
        geo: 'ring',
        col: i % 2 ? 0xfff2d8 : 0xff9a50,
        op: 0.95,
        pos: P.clone().addScaledVector(n, hh * R),
        q: pfxQuat(n),
        s0: R * Math.sqrt(1 - hh * hh),
        s1: R * (3.5 + (i % 3) * 1.8) * Math.sqrt(1 - hh * hh) + R * 1.5,
        dur: 1.3 + (i % 3) * 0.35,
        vel: n.clone().multiplyScalar(hh * R * 0.5),
        rz: (i % 2 ? 1 : -1) * 2,
        k: 1.0,
      });
    }
    for (i = 0; i < 3; i++)
      pfx({
        lines: true,
        geoObj: pfxBolts(14, 7, R * (2.4 + i * 0.7)),
        col: i === 0 ? 0xffffff : 0xb8d8ff,
        op: 1,
        pos: P,
        s0: 1,
        s1: 1.15,
        dur: 0.35 + i * 0.12,
        delay: i * 0.16,
        k: 0.8,
        flick: 90,
      });
    pfx({ geo: 'ico2', wire: true, col: th.a, op: 0.8, pos: P, s0: R, s1: R * 2.4, dur: 1.2 });
  } else if (id === 'saturn') {
    pfx({
      geo: 'annulus',
      col: th.a,
      op: 0.75,
      pos: P,
      q: pfxQuat(n),
      s0: R,
      s1: R * 2.8,
      dur: 2.0,
      rz: 1.4,
      k: 1.0,
    });
    pfx({
      geo: 'annulus',
      col: th.b,
      op: 0.5,
      pos: P,
      q: pfxQuat(n),
      s0: R * 0.8,
      s1: R * 3.6,
      dur: 2.4,
      rz: -0.9,
      delay: 0.1,
      k: 1.0,
    });
    for (i = 0; i < 3; i++)
      pfxRingAt(P, n, i === 1 ? th.b : th.a, R * 1.2, R * (6 + i * 2.2), 1.2 + i * 0.3, i * 0.12, 0.9, {
        rz: 2,
      });
    pfx({ geo: 'ico1', wire: true, col: th.a, op: 0.8, pos: P, s0: R, s1: R * 2.4, dur: 1.2, rz: 1 });
    pfx({
      upd: function (o, u, dt) {
        for (let q = 0; q < 6; q++) {
          const a = Math.random() * TAU,
            rr = R * (1.3 + u * 2.2 + Math.random() * 0.8),
            s = 40 + u * 90;
          const d = new V3(Math.cos(a), 0, Math.sin(a)).applyQuaternion(pfxQuat(n));
          emit(
            P.x + d.x * rr,
            P.y + d.y * rr,
            P.z + d.z * rr,
            d.x * s,
            d.y * s,
            d.z * s,
            1.1,
            Math.max(2, R * 0.03),
            c.r,
            c.g,
            c.b,
          );
        }
      },
      sprite: true,
      col: 0,
      op: 0,
      pos: P,
      s0: 1,
      s1: 1,
      dur: 1.4,
    });
  } else if (id === 'uranus') {
    for (i = 0; i < 3; i++)
      pfxRingAt(P, n, i === 0 ? th.b : th.a, R * 1.1, R * (5.5 + i * 2), 1.1 + i * 0.3, i * 0.1, 0.95, {
        rz: 1 + i,
      });
    for (i = 0; i < 14; i++) {
      const sd = new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        sz = R * (0.12 + Math.random() * 0.2);
      pfx({
        geo: i % 3 ? 'octa' : 'tetra',
        wire: i % 2 === 0,
        col: i % 2 ? 0xffffff : th.a,
        op: 0.95,
        pos: P.clone().addScaledVector(sd, R * 0.4),
        s0: sz,
        s1: sz * 0.7,
        dur: 1.8 + Math.random() * 0.8,
        vel: sd.clone().multiplyScalar(R * (1.4 + Math.random() * 1.6)),
        spin: [Math.random() * 4, Math.random() * 4, Math.random() * 4],
        k: 0.6,
        ease: 'lin',
      });
    }
    pfx({
      geo: 'octa',
      wire: true,
      col: th.a,
      op: 0.9,
      pos: P,
      s0: R * 1.05,
      s1: R * 3.2,
      dur: 1.3,
      spin: [0.5, 1.2, 0.3],
    });
    pfx({
      lines: true,
      geoObj: pfxSpikes(36, R * 1.0, R * 2.0),
      col: th.b,
      op: 0.9,
      pos: P,
      s0: 1,
      s1: 3.4,
      dur: 1.0,
    });
  } else if (id === 'neptune') {
    pfx({
      geo: 'ico2',
      wire: true,
      col: th.a,
      op: 0.9,
      pos: P,
      s0: R * 1.2,
      s1: R * 0.7,
      dur: 0.35,
      ease: 'in',
      k: 0.2,
    });
    for (i = 0; i < 4; i++)
      pfxRingAt(P, n, i % 2 ? th.b : th.a, R * 0.9, R * (7 + i * 1.5), 0.7 + i * 0.2, 0.3 + i * 0.07, 0.95, {
        rz: 3,
      });
    pfx({ geo: 'sph', col: 0x2a46d8, op: 0.25, pos: P, s0: R * 0.6, s1: R * 4.2, dur: 1.8, delay: 0.3 });
    pfx({
      geo: 'ico2',
      wire: true,
      col: th.b,
      op: 0.8,
      pos: P,
      s0: R * 0.7,
      s1: R * 3.4,
      dur: 1.5,
      delay: 0.3,
      rz: 2,
    });
    const bq = pfxQuat(n);
    pfx({
      upd: function (o, u, dt) {
        const base = o.t * 7;
        for (let arm = 0; arm < 4; arm++)
          for (let j = 0; j < 3; j++) {
            const a = base + (arm * Math.PI) / 2 + j * 0.5,
              rr = R * (0.8 + u * 3.2 + j * 0.25),
              d = new V3(Math.cos(a), (Math.random() - 0.5) * 0.2, Math.sin(a)).applyQuaternion(bq),
              tc = arm % 2 ? th.b : th.a,
              cc = new THREE.Color(tc);
            emit(
              P.x + d.x * rr,
              P.y + d.y * rr,
              P.z + d.z * rr,
              -d.z * 90,
              d.y * 20,
              d.x * 90,
              0.9,
              Math.max(2, R * 0.03),
              cc.r,
              cc.g,
              cc.b,
            );
          }
      },
      sprite: true,
      col: 0,
      op: 0,
      pos: P,
      s0: 1,
      s1: 1,
      dur: 1.7,
      delay: 0.3,
    });
  } else {
    pfx({
      geo: 'octa',
      wire: true,
      col: th.a,
      op: 0.95,
      pos: P,
      s0: R * 1.15,
      s1: R * 0.6,
      dur: 0.5,
      ease: 'in',
      k: 0.2,
      spin: [0, 2, 0],
    });
    pfxRingAt(P, n, th.b, R, R * 7, 2.2, 0.5, 0.7);
    pfxRingAt(P, n, th.a, R, R * 11, 3.0, 0.7, 0.45);
    for (i = 0; i < 16; i++) {
      const sd2 = new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        sz2 = R * (0.1 + Math.random() * 0.22);
      pfx({
        geo: i % 2 ? 'tetra' : 'octa',
        wire: i % 3 === 0,
        col: i % 2 ? 0xffffff : th.a,
        op: 0.95,
        pos: P.clone().addScaledVector(sd2, R * 0.3),
        s0: sz2,
        s1: sz2 * 0.8,
        dur: 3.0 + Math.random() * 1.5,
        delay: 0.5,
        vel: sd2.clone().multiplyScalar(R * (0.5 + Math.random() * 1.0)),
        spin: [Math.random() * 2, Math.random() * 2, Math.random() * 2],
        k: 0.7,
        ease: 'lin',
      });
    }
    pfx({ geo: 'sph', col: 0xffffff, op: 0.3, pos: P, s0: R * 0.5, s1: R * 2.4, dur: 1.2, delay: 0.5 });
  }
}
