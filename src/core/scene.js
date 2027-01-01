/* 共用的 three.js 場景、相機與 renderer。所有模組都從這裡取用。 */
import * as THREE from 'three';

export const $ = (id) => document.getElementById(id);
export const TAU = Math.PI * 2;
export const V3 = THREE.Vector3;

export const canvas = $('c');
export const msgEl = $('msg');

/* 背景分頁或低階裝置可能拿不到 WebGL，先給使用者看得懂的訊息再中止。 */
function createRenderer() {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch (error) {
    msgEl.textContent = '這個瀏覽器無法啟動 WebGL，無法執行遊戲。';
    throw error;
  }
}

/* 後製（泛光）會先把畫面畫到離屏貼圖，three.js 在這種情況會改輸出線性色彩；
   但本專案的自訂 shader 都直接輸出螢幕色彩。這裡讓內建材質也固定輸出 sRGB，
   兩種材質的顏色才會一致。必須在建立任何材質之前執行。 */
THREE.ShaderChunk.colorspace_fragment = 'gl_FragColor = sRGBTransferOETF( gl_FragColor );';

export const renderer = createRenderer();
renderer.setClearColor(0x03050a, 1);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

export const scene = new THREE.Scene();
export const FOV0 = 62;
export const camera = new THREE.PerspectiveCamera(FOV0, 1, 0.5, 90000);
export const DPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR);
