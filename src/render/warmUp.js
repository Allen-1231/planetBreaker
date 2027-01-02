/* 預先編譯 shader 並上傳貼圖。第一次用到才處理的話，開場與第一次爆炸都會卡一下。

   全部擠在同一格做會讓簡報畫面停住一秒以上，所以拆成三步：
     1. 貼圖每格上傳一張
     2. shader 交給驅動在背景編譯，編譯期間畫面照常更新
     3. 每格只實際繪製幾種材質，直到全部畫過一次 */
import * as THREE from 'three';
import { V3, camera, renderer, scene } from '../core/scene.js';
import { textures } from '../core/textures.js';
import { pfx, pfxSpikes } from '../fx/pfx.js';
import { currentQuality } from './quality.js';

const WARM_LAYER = 31; // 只有預熱用的鏡頭看得到這一層
const MATERIALS_PER_FRAME = 3;
const OBJECTS_PER_FRAME = 40;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

export async function warmUp() {
  for (const texture of Object.values(textures)) {
    renderer.initTexture(texture);
    await nextFrame();
  }
  // 守衛的特效物件平常不存在，各放一個幾乎看不見的，讓它們的材質也能預先編譯
  const ahead = camera.getWorldDirection(new V3()).multiplyScalar(50).add(camera.position);
  const hidden = { pos: ahead, col: 0x000000, op: 0.01, s0: 0.1, s1: 0.1, dur: 3 };
  pfx({ ...hidden, geo: 'ico1' });
  pfx({ ...hidden, geo: 'ico1', wire: true });
  pfx({ ...hidden, sprite: true });
  pfx({ ...hidden, lines: true, geoObj: pfxSpikes(2, 0.1, 0.1) });

  // 驅動會依繪圖目標的格式分別編譯，所以要和 postfx.js 的後製貼圖用相同格式
  const target = new THREE.WebGLRenderTarget(64, 64, {
    type: THREE.HalfFloatType,
    samples: currentQuality().samples,
  });
  renderer.setRenderTarget(target);
  const compiled = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await compiled;

  for (const batch of splitByMaterial()) {
    await nextFrame();
    drawOnce(batch, target);
  }
  target.dispose();
}

/* 相同材質的物件排在一起，再切成每格畫得完的小批。 */
function splitByMaterial() {
  const groups = new Map();
  scene.traverse((object) => {
    if (!object.material) return;
    const key = Array.isArray(object.material) ? object.material[0] : object.material;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(object);
  });
  const batches = [];
  let batch = [];
  let materials = 0;
  for (const objects of groups.values()) {
    batch.push(...objects);
    materials++;
    if (materials < MATERIALS_PER_FRAME && batch.length < OBJECTS_PER_FRAME) continue;
    batches.push(batch);
    batch = [];
    materials = 0;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

/* 顯示卡驅動要到第一次實際繪製才會完成準備，只編譯不夠。
   隱藏中的物件也要畫到，所以暫時全部設為可見，再用圖層限制這次只畫哪些。 */
function drawOnce(objects, target) {
  const saved = [];
  scene.traverse((object) => {
    saved.push([object, object.visible, object.frustumCulled]);
    object.visible = true;
    object.frustumCulled = false;
    if (object.isLight) object.layers.enable(WARM_LAYER); // 燈光數量不同會編譯成另一個 shader
  });
  for (const object of objects) object.layers.enable(WARM_LAYER);
  const cameraLayers = camera.layers.mask;
  camera.layers.set(WARM_LAYER);

  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);

  camera.layers.mask = cameraLayers;
  for (const object of objects) object.layers.disable(WARM_LAYER);
  for (const [object, visible, frustumCulled] of saved) {
    object.visible = visible;
    object.frustumCulled = frustumCulled;
  }
}
