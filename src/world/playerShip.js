import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { glowSprite, glowTex } from '../core/glow.js';

/* ---------- lights, ship ---------- */
export const sunLight = new THREE.DirectionalLight(0xfff1dc, 2.8);
scene.add(sunLight);
scene.add(sunLight.target);
scene.add(new THREE.HemisphereLight(0x88a8d8, 0x2a2018, 1.1));
export const fillLight = new THREE.DirectionalLight(0xbcd2ff, 0.9);
scene.add(fillLight);
scene.add(fillLight.target);
export const shipG = new THREE.Group();
scene.add(shipG);
export const shipRoot = new THREE.Group();
shipG.add(shipRoot);
shipRoot.scale.setScalar(1.25);
(function () {
  const hull = new THREE.MeshStandardMaterial({ color: 0xdfe5ee, metalness: 0.25, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a3140, metalness: 0.3, roughness: 0.6 });
  const acc = new THREE.MeshStandardMaterial({
    color: 0xff8a3d,
    metalness: 0.1,
    roughness: 0.5,
    emissive: 0x401800,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x7fe3ff,
    metalness: 0.0,
    roughness: 0.1,
    emissive: 0x0a3a50,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 4.0, 14), hull);
  body.rotation.x = Math.PI / 2;
  shipRoot.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.0, 14), hull);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.0;
  shipRoot.add(nose);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), acc);
  tip.position.z = -4.0;
  shipRoot.add(tip);
  const cock = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), glass);
  cock.scale.set(0.8, 0.6, 1.5);
  cock.position.set(0, 0.5, -1.1);
  shipRoot.add(cock);
  [-1, 1].forEach(function (s) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.9), hull);
    w.position.set(s * 1.7, -0.05, 0.9);
    w.rotation.y = s * -0.35;
    shipRoot.add(w);
    const tp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 1.1), acc);
    tp.position.set(s * 2.95, 0.3, 1.45);
    shipRoot.add(tp);
    const en = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 1.3, 10), dark);
    en.rotation.x = Math.PI / 2;
    en.position.set(s * 0.85, -0.1, 2.3);
    shipRoot.add(en);
  });
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 1.2), acc);
  fin.position.set(0, 0.8, 1.9);
  shipRoot.add(fin);
})();
export const engGlow = glowSprite(
  4.6,
  glowTex([
    [0, 'rgba(200,240,255,0.95)'],
    [0.3, 'rgba(110,190,255,0.6)'],
    [1, 'rgba(60,120,255,0)'],
  ]),
);
engGlow.position.set(0, -0.1, 3.3);
shipRoot.add(engGlow);
