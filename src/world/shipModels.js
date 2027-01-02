/* 船艦模型：載入 Blender 輸出的 GLB，並為每艘船建立可獨立變化的副本。
   模型檔由 tools/blender/ 產生，裡面除了外型，還有引擎、燈號、主砲與砲塔的位置。 */
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { glowTex } from '../core/glow.js';
import { V3, renderer } from '../core/scene.js';

const FLEET = ['fighter', 'shuttle', 'frigate', 'warship', 'cruiser', 'carrier', 'dread'];
const FRIENDLY = ['player', 'gun', 'drone']; // 玩家方用藍色調，敵方用紅色調
const FAR_BRIGHTNESS = 0.75; // 遠距離版沒有烘焙陰影，調暗一點才接得上
const ENEMY_GLOW = new THREE.Color(1, 0.42, 0.16);
const PLAYER_GLOW = new THREE.Color(0.35, 0.75, 1);
const ENEMY_RIM = new THREE.Color(0.36, 0.1, 0.04);
const PLAYER_RIM = new THREE.Color(0.1, 0.2, 0.32);
const REFLECTION = 1.7; // 反射亮度
const prototypes = {};

const loader = new GLTFLoader().setPath(`${import.meta.env.BASE_URL}models/`);
loader.setDRACOLoader(new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`));

const glowMaterial = (stops) =>
  new THREE.SpriteMaterial({ map: glowTex(stops), blending: THREE.AdditiveBlending, depthWrite: false });
const engineGlow = glowMaterial([
  [0, 'rgba(255,214,160,1)'],
  [0.22, 'rgba(255,120,50,0.6)'],
  [1, 'rgba(255,50,15,0)'],
]);
const playerEngineGlow = glowMaterial([
  [0, 'rgba(210,244,255,1)'],
  [0.25, 'rgba(90,180,255,0.6)'],
  [1, 'rgba(40,100,255,0)'],
]);
const lampGlow = glowMaterial([
  [0, 'rgba(255,235,225,1)'],
  [0.07, 'rgba(255,120,95,0.95)'],
  [0.2, 'rgba(255,40,25,0.32)'],
  [0.5, 'rgba(255,25,15,0.07)'],
  [1, 'rgba(255,20,10,0)'],
]);
const fireGlow = glowMaterial([
  [0, 'rgba(255,240,190,1)'],
  [0.3, 'rgba(255,130,30,0.75)'],
  [1, 'rgba(200,30,0,0)'],
]);

/* 金屬需要有東西可以反射，否則會一片黑。這裡畫一個簡單的星空漸層當作反射來源。 */
function createReflections() {
  const sky = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader:
      'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 dir;
      float spot(vec3 n, vec3 center, float tightness) { return pow(max(dot(n, normalize(center)), 0.0), tightness); }
      void main() {
        vec3 n = normalize(dir);
        vec3 c = mix(vec3(0.035, 0.03, 0.06), vec3(0.16, 0.22, 0.36), smoothstep(-0.4, 1.0, n.y));
        c += vec3(2.4, 1.8, 1.2) * spot(n, vec3(0.6, 0.5, 0.45), 16.0);
        c += vec3(0.3, 0.5, 1.0) * spot(n, vec3(-0.7, 0.1, -0.6), 6.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), material));
  const generator = new THREE.PMREMGenerator(renderer);
  const texture = generator.fromScene(sky).texture;
  generator.dispose();
  return texture;
}
let reflections = null;

/* 輪廓光：表面越側對鏡頭越亮。太空背景很暗，沒有這圈光，背光的敵艦會看不出形狀。 */
function addRimLight(material, color) {
  const rgb = color.toArray().map((value) => value.toFixed(3));
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.2);
      totalEmissiveRadiance += vec3(${rgb}) * rim;`,
    );
  };
  // three.js 用這個字串判斷能不能共用編譯結果；不同顏色要分開
  material.customProgramCacheKey = () => `rim-${rgb}`;
}

/* 從正上方往下找船體表面，受損時的火光才會貼在甲板上。 */
function findFirePoints(far) {
  const box = new THREE.Box3().setFromObject(far);
  const size = box.getSize(new V3());
  const ray = new THREE.Raycaster();
  const points = [];
  for (const [side, along] of [
    [0.16, 0.66],
    [-0.2, 0.36],
    [0.1, 0.16],
  ]) {
    const above = new V3(side * size.x, box.max.y + 1, box.min.z + along * size.z);
    ray.set(above, new V3(0, -1, 0));
    const hit = ray.intersectObject(far, false)[0];
    if (hit) points.push(hit.point);
  }
  return points;
}

async function loadPrototype(name) {
  const { scene } = await loader.loadAsync(`${name}.glb`);
  reflections ??= createReflections();
  scene.updateMatrixWorld(true);
  const far = scene.getObjectByName('far');
  far.material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: new THREE.Color().setScalar(FAR_BRIGHTNESS),
    roughness: 0.5,
    metalness: 0.4,
    envMap: reflections,
    envMapIntensity: REFLECTION,
  });
  addRimLight(far.material, FRIENDLY.includes(name) ? PLAYER_RIM : ENEMY_RIM);
  scene.traverse((object) => {
    if (!object.isMesh || !object.material.map) return;
    object.material.envMap = reflections;
    object.material.envMapIntensity = REFLECTION;
    object.material.map.anisotropy = object.material.normalMap.anisotropy = 4;
  });
  prototypes[name] = { scene, firePoints: findFirePoints(far) };
}

export const playerReady = loadPrototype('player');
export const fleetReady = Promise.all([...FLEET, 'gun', 'drone'].map(loadPrototype));
fleetReady.catch(() => {}); // 失敗時由簡報畫面顯示訊息

function addSprite(parent, material, position, size) {
  const sprite = new THREE.Sprite(material);
  sprite.position.copy(position);
  sprite.scale.setScalar(size);
  parent.add(sprite);
  return { sprite, size };
}

/* 建立一艘船。幾何與貼圖全部共用，只有材質各自一份，才能單獨閃光、調整引擎亮度。 */
export function createShipModel(name) {
  const { scene, firePoints } = prototypes[name];
  const friendly = FRIENDLY.includes(name);
  const root = scene.clone();
  const near = root.getObjectByName('hull');
  const far = root.getObjectByName('far');
  const glow = new THREE.MeshBasicMaterial({ color: friendly ? PLAYER_GLOW : ENEMY_GLOW });
  const windows = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.76, 0.46) });
  let hullMaterial = null;
  const model = {
    root,
    near,
    far,
    glow,
    glowColor: glow.color.clone(),
    turrets: [],
    engines: [],
    lights: [],
    fires: [],
    cannon: null,
    nextMuzzle: 0,
  };

  const marks = [];
  root.traverse((object) => {
    if (object.isMesh && object !== far) {
      if (object.material.map) {
        if (!hullMaterial) {
          hullMaterial = object.material.clone();
          addRimLight(hullMaterial, friendly ? PLAYER_RIM : ENEMY_RIM);
        }
        object.material = hullMaterial;
      } else object.material = object.material.name === 'window' ? windows : glow;
    }
    if (object.name.startsWith('turret')) model.turrets.push(object);
    else if (/^(engine|light|cannon)_/.test(object.name)) marks.push(object);
  });
  model.hull = hullMaterial;
  for (const mark of marks) {
    const size = mark.scale.x;
    if (mark.name.startsWith('engine'))
      model.engines.push(
        addSprite(root, friendly ? playerEngineGlow : engineGlow, mark.position, size * 4.6),
      );
    else if (mark.name.startsWith('light'))
      model.lights.push(addSprite(root, lampGlow, mark.position, size * 1.5));
    else model.cannon = addSprite(root, engineGlow, mark.position, size);
    mark.removeFromParent();
  }
  if (model.cannon) model.cannon.sprite.visible = false;
  if (model.turrets.length && !friendly)
    for (const point of firePoints) {
      const fire = addSprite(
        root,
        fireGlow,
        point,
        new THREE.Box3().setFromObject(far).getSize(new V3()).z * 0.1,
      );
      fire.sprite.visible = false;
      model.fires.push(fire);
    }
  return model;
}
