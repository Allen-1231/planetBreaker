/* 光源，以及選單畫面上的玩家戰機（遊戲中是第一人稱，看不到自己的機身）。 */
import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { createShipModel, playerReady } from './shipModels.js';

export const sunLight = new THREE.DirectionalLight(0xfff1dc, 2.8);
export const fillLight = new THREE.DirectionalLight(0xbcd2ff, 0.9);
scene.add(sunLight, sunLight.target, fillLight, fillLight.target);
scene.add(new THREE.HemisphereLight(0x88a8d8, 0x2a2018, 1.1));

export const shipG = new THREE.Group();
scene.add(shipG);
let engines = [];

export const playerShipReady = playerReady.then(() => {
  const model = createShipModel('player');
  model.far.visible = false;
  model.root.scale.setScalar(1.25);
  model.root.rotation.y = Math.PI; // 模型朝 +z，戰機的前方是 -z
  engines = model.engines;
  shipG.add(model.root);
});

export function flickerPlayerEngines(time) {
  for (const { sprite, size } of engines) sprite.scale.setScalar(size * (1 + 0.06 * Math.sin(time * 38)));
}
