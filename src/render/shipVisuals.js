/* 敵艦的外觀變化：遠近模型切換、砲塔瞄準、引擎亮度、受擊閃光與受損火光。
   只讀取戰鬥狀態，不會影響勝負計算。 */
import { FOV0, V3, camera } from '../core/scene.js';
import { timeU } from '../core/time.js';
import { enemies } from '../combat/enemies.js';
import { burst } from '../fx/particles.js';
import { game } from '../game/session.js';

const FAR_AT = 60; // 距離超過船體半徑的幾倍就改用簡化模型
const TURRET_SPEED = 1.4; // 砲塔每秒最多轉動的弧度
const FIRE_AT = [0.66, 0.4, 0.2]; // 剩餘血量低於這些比例時，依序冒出火光
const FULL_ENGINE_SPEED = 260;
const tanFull = Math.tan((FOV0 * Math.PI) / 360);
const local = new V3();
const spark = new V3();

function aimTurrets(enemy, dt) {
  const { root, turrets } = enemy.model;
  // 把玩家位置換算成這艘船自己的座標，砲塔只需要左右轉
  local.copy(game.pos);
  root.worldToLocal(local);
  for (const turret of turrets) {
    const wanted = enemy.awake ? Math.atan2(local.x - turret.position.x, local.z - turret.position.z) : 0;
    const turn = wanted - turret.rotation.y;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    const limit = TURRET_SPEED * dt;
    turret.rotation.y += Math.max(-limit, Math.min(limit, shortest));
  }
}

function updateFires(enemy, dt) {
  const { root, fires } = enemy.model;
  const health = enemy.hp / enemy.max;
  fires.forEach(({ sprite, size }, i) => {
    sprite.visible = health < FIRE_AT[i];
    if (!sprite.visible) return;
    sprite.scale.setScalar(size * (0.75 + 0.35 * Math.random()));
    if (Math.random() < dt * 5) {
      spark.copy(sprite.position);
      root.localToWorld(spark);
      const scale = size * enemy.sc;
      burst(spark, 3, scale * 0.9, scale * 0.07, 1, 0.55, 0.2, 0.9);
    }
  });
}

export function updateShipVisuals(dt) {
  const time = timeU.value;
  const zoom = Math.tan((camera.fov * Math.PI) / 360) / tanFull; // 開鏡時目標變大，要提早換成精細模型
  enemies.forEach((enemy, index) => {
    const model = enemy.model;
    if (!model || !enemy.g.visible) return;
    const isFar = enemy.pos.distanceTo(camera.position) * zoom > enemy.r * FAR_AT;
    model.near.visible = !isFar;
    model.far.visible = isFar;

    // 引擎：依速度變亮變長，再加一點閃爍
    const throttle = 0.45 + 0.55 * Math.min(1, enemy.vel.length() / FULL_ENGINE_SPEED);
    const flicker = 1 + 0.07 * Math.sin(time * 41 + index * 1.7);
    for (const { sprite, size } of model.engines) sprite.scale.setScalar(size * throttle * flicker);
    model.glow.color.copy(model.glowColor).multiplyScalar(0.7 + 0.8 * throttle);

    // 識別燈：每艘船錯開節奏
    const blink = 0.55 + 0.45 * Math.max(0, Math.sin(time * 3.2 + index * 2.1));
    for (const { sprite, size } of model.lights) sprite.scale.setScalar(size * blink);

    model.hull.emissive.setRGB(1, 0.5, 0.3).multiplyScalar(enemy.flash * 0.35);

    if (model.cannon) {
      const { sprite, size } = model.cannon;
      sprite.visible = enemy.charge > 0;
      if (sprite.visible) sprite.scale.setScalar(size * (1 + 5 * (1.1 - enemy.charge)) * flicker);
    }
    if (model.turrets.length) {
      model.root.updateWorldMatrix(true, false);
      aimTurrets(enemy, dt);
      updateFires(enemy, dt);
    }
  });
}
