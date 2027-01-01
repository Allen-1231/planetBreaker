import * as THREE from 'three';
import { V3, scene } from '../core/scene.js';
import { ORDER } from '../data/solarSystem.js';
import { bodies } from './planets.js';
import { glowSprite, glowTex } from '../core/glow.js';

/* energy orbs */
export const orbs = [];
(function () {
  const pts = [bodies.earth.pos.clone().add(new V3(-40, 36, -560))].concat(
    ORDER.map(function (id) {
      return bodies[id].pos;
    }),
  );
  const geo = new THREE.SphereGeometry(5, 14, 10),
    mat = new THREE.MeshBasicMaterial({ color: 0x7fe3ff }),
    gtex = glowTex([
      [0, 'rgba(160,240,255,0.9)'],
      [0.4, 'rgba(90,200,255,0.3)'],
      [1, 'rgba(60,160,255,0)'],
    ]);
  for (let i = 0; i < pts.length - 1; i++) {
    for (let k = 1; k <= 3; k++) {
      const t = k / 4,
        p = pts[i].clone().lerp(pts[i + 1], t);
      p.x += (Math.random() - 0.5) * 160;
      p.y += (Math.random() - 0.5) * 120;
      p.z += (Math.random() - 0.5) * 160;
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(p);
      m.add(glowSprite(40, gtex));
      scene.add(m);
      orbs.push({ mesh: m, got: false, t: Math.random() * 6 });
    }
  }
})();

/* speed lines & trail particles */
export const NL = 420,
  linePos = new Float32Array(NL * 6),
  lineBase = new Float32Array(NL * 3);
export const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
