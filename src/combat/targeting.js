import { V3 } from '../core/scene.js';
import { PLANETS, SUN_R } from '../data/solarSystem.js';
import { fwd, game, tmpC } from '../game/session.js';
import { enemies } from './enemies.js';
import { clampN } from '../game/score.js';
import { boss } from './sunBoss.js';

export function findTarget(maxAng, maxDist) {
  let best = null,
    ba = maxAng;
  function consider(pos, vel, ext, ref) {
    tmpC.copy(pos).sub(game.pos);
    const dl = tmpC.length();
    if (dl > maxDist || dl < 20) return;
    const ang = Math.acos(clampN(tmpC.dot(fwd) / dl, -1, 1)) - ext / dl;
    if (ang < ba) {
      ba = ang;
      best = ref;
      best.p = pos;
      best.v = vel;
    }
  }
  for (let i = 0; i < enemies.length; i++) {
    const d = enemies[i];
    if (d.alive) consider(d.pos, d.vel, d.r, d);
  }
  if (boss.alive && boss.stage === 2) consider(boss.pos, ZV, SUN_R, boss);
  return best;
}
export const ZV = new V3(0, 0, 0);

export function objective() {
  if (boss.alive) {
    if (boss.stage === 1) {
      let gt = null,
        gd = 1e12,
        tot = 0;
      enemies.forEach(function (d) {
        if (!d.guard || !d.alive) return;
        tot++;
        const q = d.pos.distanceTo(game.pos);
        if (q < gd) {
          gd = q;
          gt = d;
        }
      });
      if (gt)
        return {
          pos: gt.pos,
          R: gt.r,
          label: gt.name,
          name: '守衛・' + gt.name + '（剩 ' + tot + '/4）',
          frac: gt.hp / gt.max,
          boss: true,
        };
    }
    return {
      pos: boss.pos,
      R: SUN_R,
      label: '太陽',
      name: '太陽・第 ' + boss.ph + ' 階段' + (boss.inv > 0 ? '・無敵' : ''),
      frac: boss.hp / boss.max,
      boss: true,
    };
  }
  const T = game.tgt;
  if (!T || T.state === 'dead' || boss.dying > 0 || game.bossT > 0) return null;
  return {
    pos: T.pos,
    R: T.R,
    label: PLANETS[T.id].name,
    name:
      PLANETS[T.id].name + (T.state === 'dying' ? '・崩解中' : '・血量 ' + Math.ceil(T.hp) + '/' + T.maxHp),
    frac: T.state === 'dying' ? 0 : T.hp / T.maxHp,
  };
}
