import { TAU, V3 } from '../core/scene.js';

/* ---------- world ---------- */
export const SUN_R = 420;
export const DEG = Math.PI / 180;
export const PLANETS = {
  mercury: { name: '水星', R: 38, km: 2440, col: '#b8b0a4', short: '水', atm: false },
  venus: { name: '金星', R: 78, km: 6052, col: '#e8c27a', short: '金', atm: false },
  earth: { name: '地球', R: 80, km: 6371, col: '#4a90e2', short: '地', atm: true },
  mars: { name: '火星', R: 45, km: 3390, col: '#d4683a', short: '火', atm: false },
  jupiter: { name: '木星', R: 380, km: 69911, col: '#d9a877', short: '木', atm: true },
  saturn: { name: '土星', R: 320, km: 58232, col: '#e8d49a', short: '土', atm: true },
  uranus: { name: '天王星', R: 140, km: 25362, col: '#8fe0e8', short: '天', atm: true },
  neptune: { name: '海王星', R: 135, km: 24622, col: '#5a7ff0', short: '海', atm: true },
  pluto: { name: '冥王星', R: 28, km: 1188, col: '#cdb7a4', short: '冥', atm: false },
};
export const ORDER = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
/* real orbital elements and rotation periods (same data as the solar-system viewer) */
export const ORBITS = {
  mercury: { a: 0.3871, e: 0.20563, L0: 252.251, w: 77.457, i: 7.005, Om: 48.331, P: 87.969, rotH: 1407.6 },
  venus: { a: 0.72333, e: 0.00677, L0: 181.98, w: 131.564, i: 3.395, Om: 76.68, P: 224.701, rotH: 5832.5 },
  earth: { a: 1.0, e: 0.01671, L0: 100.464, w: 102.937, i: 0, Om: 0, P: 365.256, rotH: 23.934 },
  mars: { a: 1.52368, e: 0.0934, L0: 355.453, w: 336.06, i: 1.85, Om: 49.558, P: 686.98, rotH: 24.623 },
  jupiter: { a: 5.2026, e: 0.04849, L0: 34.404, w: 14.753, i: 1.303, Om: 100.464, P: 4332.59, rotH: 9.925 },
  saturn: { a: 9.5549, e: 0.05551, L0: 49.944, w: 92.599, i: 2.489, Om: 113.666, P: 10759.22, rotH: 10.656 },
  uranus: { a: 19.2184, e: 0.0463, L0: 313.232, w: 170.954, i: 0.773, Om: 74.017, P: 30688.5, rotH: 17.24 },
  neptune: { a: 30.1104, e: 0.00899, L0: 304.88, w: 44.971, i: 1.77, Om: 131.784, P: 60182, rotH: 16.11 },
  pluto: { a: 39.482, e: 0.24883, L0: 238.929, w: 224.067, i: 17.16, Om: 110.299, P: 90560, rotH: 153.29 },
};
export const PLANET_LOOK = {
  mercury: {
    tex: 'mercury',
    bump: 'mercuryBump',
    bk: 2.0,
    atmo: [0.6, 0.55, 0.5, 0.0, 1.02],
    rim: [0.6, 0.55, 0.5, 0.1],
    tilt: 0.03,
    detail: 0.5,
    stretch: 1,
    flow: 0,
    seg: [96, 64],
  },
  venus: {
    tex: 'venus',
    atmo: [1.0, 0.8, 0.45, 0.95, 1.07],
    rim: [1.0, 0.85, 0.55, 0.45],
    tilt: 177.36,
    detail: 0.12,
    stretch: 2,
    flow: 0.0004,
    seg: [96, 64],
  },
  earth: {
    tex: 'earth',
    earth: true,
    atmo: [0.3, 0.56, 1.0, 1.0, 1.06],
    rim: [0.3, 0.56, 1.0, 0.55],
    tilt: 23.44,
    detail: 0.22,
    stretch: 1,
    flow: 0,
    seg: [128, 80],
  },
  mars: {
    tex: 'mars',
    bump: 'marsBump',
    bk: 2.6,
    atmo: [0.95, 0.62, 0.42, 0.45, 1.04],
    rim: [0.95, 0.6, 0.4, 0.25],
    tilt: 25.19,
    detail: 0.5,
    stretch: 1,
    flow: 0,
    seg: [96, 64],
  },
  jupiter: {
    tex: 'jupiter',
    atmo: [0.85, 0.78, 0.66, 0.3, 1.03],
    rim: [0.85, 0.78, 0.66, 0.2],
    tilt: 3.13,
    detail: 0.3,
    stretch: 4,
    flow: 0.0006,
    seg: [160, 96],
  },
  saturn: {
    tex: 'saturn',
    atmo: [0.95, 0.86, 0.62, 0.26, 1.03],
    rim: [0.9, 0.82, 0.6, 0.15],
    ring: true,
    tilt: 26.73,
    detail: 0.24,
    stretch: 4,
    flow: 0.0005,
    seg: [160, 96],
  },
  uranus: {
    tex: 'uranus',
    atmo: [0.55, 0.92, 0.96, 0.65, 1.04],
    rim: [0.55, 0.92, 0.96, 0.5],
    tilt: 97.77,
    detail: 0.1,
    stretch: 2,
    flow: 0.0003,
    seg: [96, 64],
  },
  neptune: {
    tex: 'neptune',
    atmo: [0.3, 0.5, 1.0, 0.75, 1.04],
    rim: [0.3, 0.5, 1.0, 0.45],
    tilt: 28.32,
    detail: 0.18,
    stretch: 3,
    flow: 0.0008,
    seg: [96, 64],
  },
  pluto: {
    tex: 'pluto',
    bump: 'plutoBump',
    bk: 1.6,
    atmo: [0.7, 0.65, 0.6, 0.0, 1.02],
    rim: [0.7, 0.65, 0.6, 0.1],
    tilt: 122.53,
    detail: 0.4,
    stretch: 1,
    flow: 0,
    seg: [96, 64],
  },
};
ORDER.forEach(function (id) {
  PLANET_LOOK[id].spin = 0.024 * TAU * (24 / ORBITS[id].rotH);
});
/* orbits: Kepler solver, real direction/inclination, compressed distances, sped-up periods */
export function kepler(M, e) {
  let E = M;
  for (let i = 0; i < 7; i++) E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}
export function gameDist(r) {
  return 3000 * Math.pow(r, 0.42);
}
export function posFromE(el, E, out) {
  const xv = el.a * (Math.cos(E) - el.e),
    yv = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E),
    r = Math.hypot(xv, yv),
    nu = Math.atan2(yv, xv);
  const u = nu + (el.w - el.Om) * DEG,
    Om = el.Om * DEG,
    inc = el.i * DEG,
    cu = Math.cos(u),
    su = Math.sin(u),
    cO = Math.cos(Om),
    sO = Math.sin(Om),
    ci = Math.cos(inc),
    si = Math.sin(inc);
  const X = r * (cO * cu - sO * su * ci),
    Y = r * (sO * cu + cO * su * ci),
    Z = r * su * si,
    s = gameDist(r) / r;
  out.set(X * s, Z * s, -Y * s);
  return r;
}
export const startDays = (Date.now() - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000;
ORDER.forEach(function (id) {
  const el = ORBITS[id];
  el.M0 = ((((el.L0 - el.w) * DEG + (TAU * startDays) / el.P) % TAU) + TAU) % TAU;
  el.M = el.M0;
  el.Pg = 180 * Math.pow(el.a, 0.75);
});
export function orbitPos(id, out) {
  const el = ORBITS[id];
  posFromE(el, kepler(el.M, el.e), out);
  return out;
}

/* ---------- layout ---------- */
export const UP = new V3(0, 1, 0);
export const BELT_R = 4750;
