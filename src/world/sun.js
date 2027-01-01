import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { textures } from '../core/textures.js';
import { SUN_R } from '../data/solarSystem.js';
import { SUN_FS, SUN_VS } from './planets.js';
import { timeU } from '../core/time.js';
import { glowSprite, glowTex } from '../core/glow.js';

/* sun */
export const sunU = { time: timeU };
export const sunMesh = new THREE.Mesh(
  new THREE.SphereGeometry(SUN_R, 96, 64),
  new THREE.ShaderMaterial({
    uniforms: { map: { value: textures.sun }, time: sunU.time },
    vertexShader: SUN_VS,
    fragmentShader: SUN_FS,
  }),
);
scene.add(sunMesh);
export const sunGlow = glowSprite(
  SUN_R * 5.6,
  glowTex([
    [0, 'rgba(255,240,200,0.95)'],
    [0.2, 'rgba(255,196,110,0.55)'],
    [0.45, 'rgba(255,140,50,0.18)'],
    [1, 'rgba(255,100,20,0)'],
  ]),
);
scene.add(sunGlow);
