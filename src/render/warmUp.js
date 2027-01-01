/* 預先編譯 shader 並上傳貼圖。第一次用到才處理的話，開場與第一次爆炸都會卡一下。 */
import * as THREE from 'three';
import { V3, camera, renderer, scene } from '../core/scene.js';
import { textures } from '../core/textures.js';
import { fireball, ring } from '../fx/explosions.js';
import { pfx, pfxBolts } from '../fx/breakup.js';

export function warmUp() {
  for (const texture of Object.values(textures)) renderer.initTexture(texture);
  // 每種特效材質各放一個幾乎看不見的物件，讓它們在簡報畫面期間就完成編譯
  const ahead = camera.getWorldDirection(new V3()).multiplyScalar(50).add(camera.position);
  const hidden = { pos: ahead, col: 0x000000, op: 0.01, s0: 0.1, s1: 0.1, dur: 0.3 };
  pfx({ ...hidden, geo: 'ico1' });
  pfx({ ...hidden, geo: 'ico1', wire: true });
  pfx({ ...hidden, sprite: true });
  pfx({ ...hidden, lines: true, geoObj: pfxBolts(1, 2, 0.1) });
  fireball(ahead, 0.1, 0.2);
  ring(ahead, 0.1, 0x000000, 0.2);
  drawEverythingOnce();
}

/* 顯示卡驅動要到第一次實際繪製才會真正編譯 shader，只呼叫 renderer.compile 不夠。
   這裡暫時把所有物件設為可見，畫到一張小貼圖，再還原設定。 */
function drawEverythingOnce() {
  const target = new THREE.WebGLRenderTarget(32, 32);
  const saved = [];
  scene.traverse((object) => {
    saved.push([object, object.visible, object.frustumCulled]);
    object.visible = true;
    object.frustumCulled = false;
  });
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  for (const [object, visible, frustumCulled] of saved) {
    object.visible = visible;
    object.frustumCulled = frustumCulled;
  }
  target.dispose();
}
