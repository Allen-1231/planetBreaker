/* 行星貼圖：圖片放在 public/textures/，這裡只負責載入與顯示進度。 */
import * as THREE from 'three';
import { msgEl, renderer } from './scene.js';

const TEXTURE_FILES = {
  sun: 'sun.jpg',
  mercury: 'mercury.jpg',
  mercuryBump: 'mercuryBump.jpg',
  venus: 'venus.jpg',
  earth: 'earth.jpg',
  earthNight: 'earthNight.jpg',
  clouds: 'clouds.jpg',
  mars: 'mars.jpg',
  marsBump: 'marsBump.jpg',
  jupiter: 'jupiter.jpg',
  saturn: 'saturn.jpg',
  ring: 'ring.png',
  uranus: 'uranus.jpg',
  neptune: 'neptune.jpg',
  pluto: 'pluto.jpg',
  plutoBump: 'plutoBump.jpg',
};

export const textures = {};

/* 全部貼圖載入完成後 resolve；main.js 會等它再預熱 shader。 */
export const texturesReady = new Promise((resolve, reject) => {
  const manager = new THREE.LoadingManager(resolve);
  manager.onProgress = (url, loaded, total) => {
    msgEl.textContent = `載入天體貼圖 ${loaded} / ${total}`;
  };
  manager.onError = (url) => reject(new Error(`貼圖載入失敗：${url}`));
  const loader = new THREE.TextureLoader(manager).setPath(`${import.meta.env.BASE_URL}textures/`);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const [name, file] of Object.entries(TEXTURE_FILES)) {
    const texture = loader.load(file);
    texture.anisotropy = anisotropy;
    if (name !== 'ring') texture.wrapS = THREE.RepeatWrapping;
    textures[name] = texture;
  }
});
