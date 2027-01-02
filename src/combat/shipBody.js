/* 敵艦的船身：朝向、命中範圍與砲口位置。 */
import { Object3D, Quaternion } from 'three';
import { V3 } from '../core/scene.js';
import { game } from '../game/session.js';

/* 命中範圍用長方體貼合船身（模型座標的中心與半長寬高）。
   主力艦又長又扁，用球體的話子彈會在船身外的空中爆開。沒有列出的敵人維持球體。 */
const HULL_BOX = {
  frigate: { center: new V3(0, 0, 5), half: new V3(6, 2, 20) },
  warship: { center: new V3(0, 1.5, 2.5), half: new V3(7.5, 5, 31) },
  cruiser: { center: new V3(0, 1.5, 7.5), half: new V3(11, 5.5, 45) },
  carrier: { center: new V3(0, -1, 5), half: new V3(20, 7, 58) },
  dread: { center: new V3(0, 1, 2), half: new V3(12, 5.5, 32) },
};
/* 主力艦面對玩家時斜開的角度（弧度）：露出側面輪廓，也讓多數砲塔都能瞄準。 */
const BROADSIDE = { frigate: 0.35, warship: 0.85, cruiser: 0.4, carrier: 1.0, dread: 0.5 };
const TURN_RATE = { frigate: 1.6, warship: 0.9, cruiser: 0.8, carrier: 0.6, dread: 0.5 };

const dummy = new Object3D();
const inverse = new Quaternion();
const local = new V3();
const before = new V3();
const after = new V3();
const ahead = new V3();
const UP = new V3(0, 1, 0);

/* 某個點到船身表面的距離，在船身內為 0。 */
export function hullDistance(enemy, point) {
  const box = HULL_BOX[enemy.type];
  if (!box) return Math.max(0, enemy.pos.distanceTo(point) - enemy.r);
  inverse.copy(enemy.g.quaternion).invert();
  local.copy(point).sub(enemy.pos).applyQuaternion(inverse).divideScalar(enemy.sc).sub(box.center);
  const dx = Math.max(0, Math.abs(local.x) - box.half.x);
  const dy = Math.max(0, Math.abs(local.y) - box.half.y);
  const dz = Math.max(0, Math.abs(local.z) - box.half.z);
  return Math.hypot(dx, dy, dz) * enemy.sc;
}

/* 主力艦慢慢轉向：待命時朝航行方向，交戰時斜側面對玩家，主砲蓄力時轉為正對。 */
export function turnShip(enemy, dt) {
  if (enemy.awake) {
    const angle = enemy.charge > 0 ? 0 : BROADSIDE[enemy.type] * enemy.side;
    ahead.copy(game.pos).sub(enemy.pos);
    ahead.y *= 0.5; // 大船不會大幅抬頭或低頭
    ahead.applyAxisAngle(UP, angle);
  } else {
    if (enemy.vel.lengthSq() < 4) return;
    ahead.copy(enemy.vel);
  }
  dummy.position.copy(enemy.pos);
  dummy.lookAt(ahead.add(enemy.pos));
  enemy.g.quaternion.slerp(dummy.quaternion, 1 - Math.exp(-dt * TURN_RATE[enemy.type]));
}

/* 小型機：機鼻朝飛行方向，接近玩家時轉向瞄準；轉彎時機身會傾斜。 */
export function turnFighter(enemy, dt, distance) {
  if (enemy.vel.lengthSq() < 4) return;
  ahead.copy(enemy.vel).normalize();
  if (enemy.awake && distance < 950) {
    after.copy(game.pos).sub(enemy.pos).normalize();
    ahead.multiplyScalar(0.5).add(after);
  }
  before.set(0, 0, 1).applyQuaternion(enemy.g.quaternion);
  dummy.position.copy(enemy.pos);
  dummy.lookAt(ahead.add(enemy.pos));
  dummy.rotateZ(-enemy.bank);
  enemy.g.quaternion.slerp(dummy.quaternion, 1 - Math.exp(-dt * 6));
  after.set(0, 0, 1).applyQuaternion(enemy.g.quaternion);
  const turning = before.cross(after).y / Math.max(dt, 1e-3);
  const wanted = Math.max(-1.1, Math.min(1.1, turning * 0.9));
  enemy.bank += (wanted - enemy.bank) * (1 - Math.exp(-dt * 3));
}

/* 子彈從哪裡射出：重砲走艦首主砲，其餘由各砲塔輪流。沒有砲塔就回傳 false。 */
export function muzzlePosition(enemy, heavy, out) {
  const model = enemy.model;
  if (!model || !model.turrets.length) return false;
  if (heavy && model.cannon) out.copy(model.cannon.sprite.position);
  else {
    const turret = model.turrets[model.nextMuzzle++ % model.turrets.length];
    out.copy(turret.position);
  }
  out.multiplyScalar(enemy.sc).applyQuaternion(enemy.g.quaternion).add(enemy.pos);
  return true;
}
