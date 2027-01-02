import { state } from '../core/state.js';
import { V3 } from '../core/scene.js';
import { PLANETS } from '../data/solarSystem.js';
import { shipG } from '../world/playerShip.js';
import { burst } from '../fx/particles.js';
import { sfx } from '../audio/sfx.js';
import { caption, news } from '../ui/news.js';
import { DESTROY_NEWS, PLANET_REWARDS, game } from './session.js';
import { fireball } from '../fx/explosions.js';
import { offerUpgrades } from './upgrades.js';
import { showVictory } from '../ui/overlays.js';

const offset = new V3();
const right = new V3();

/* 依聲源位置算出左右聲道與音量。沒有位置的事件以正中央、最大音量播放。 */
function placeSound(position) {
  if (!position) return [0, 1];
  offset.copy(position).sub(game.pos);
  const distance = Math.max(1, offset.length());
  right.set(Math.cos(game.yaw), 0, -Math.sin(game.yaw));
  return [(offset.dot(right) / distance) * 0.8, Math.max(0.25, Math.min(1, 900 / distance))];
}

export function handleEvents() {
  const ev = state.events;
  state.events = [];
  ev.forEach(function (e) {
    if (e.type === 'shot') sfx.shot(e.hot);
    else if (e.type === 'railShot') sfx.railShot();
    else if (e.type === 'swarm') sfx.swarm();
    else if (e.type === 'dash') sfx.dash();
    else if (e.type === 'boostStart') sfx.boostStart();
    else if (e.type === 'dashThrough') {
      sfx.dashThrough();
      news('穿過衝擊波！', 'good', true);
    } else if (e.type === 'shieldHit') {
      sfx.shieldHit();
      state.shieldFlash = 1;
      news('護盾擋下了攻擊', 'good', true);
    } else if (e.type === 'shieldReady') {
      sfx.shieldReady();
      state.shieldFlash = 0.4;
    } else if (e.type === 'meteorDown') sfx.kill(...placeSound(e.p));
    else if (e.type === 'phit') sfx.hitPlanet(e.weak);
    else if (e.type === 'tick') sfx.hitEnemy();
    else if (e.type === 'gunReady') sfx.gunReady();
    else if (e.type === 'planetCharge') sfx.planetCharge(e.seconds, e.ultimate);
    else if (e.type === 'planetFire') sfx.planetFire(e.kind);
    else if (e.type === 'planetExposed') sfx.exposed();
    else if (e.type === 'strikeMark') sfx.strikeMark();
    else if (e.type === 'strikeBlast') {
      sfx.strikeBlast(e.lightning, 0.9);
    } else if (e.type === 'enemyDown') {
      news('擊沉' + e.name + '！補充能量', 'good');
    } else if (e.type === 'cannon') {
      news(e.name + ' 正在裝填火炮！快閃避！', 'warn');
    } else if (e.type === 'reinforce') {
      news('敵機來襲！注意四周！', 'warn');
    } else if (e.type === 'pick') offerUpgrades();
    else if (e.type === 'comboBreak') news('連擊中斷', 'bad');
    else if (e.type === 'bossWarn') news('最後一顆行星消失了……太陽似乎有動靜。', 'bad', true);
    else if (e.type === 'bossStart') {
      sfx.roar();
      news('太陽的四位守衛現身！飛向太陽，先擊敗全部守衛。', 'bad', true);
    } else if (e.type === 'sunWarn') {
      sfx.warn();
      news('危險！太陽引力正在把你拉進去，立刻反向推進！', 'bad');
      state.redVig = Math.max(state.redVig, 0.5);
    } else if (e.type === 'guardDown') {
      sfx.explosion();
      news('擊破' + e.name + '！' + (e.left ? '還剩 ' + e.left + ' 位守衛' : '守衛全滅'), 'good', true);
    } else if (e.type === 'sunAwake') {
      sfx.roar();
      news('太陽甦醒了！躲開烈焰，擊倒太陽！', 'bad', true);
    } else if (e.type === 'sunShielded') {
      news('太陽被守衛庇護著，先擊敗守衛！', 'warn');
    } else if (e.type === 'lancerCharge') {
      sfx.warn();
      news('光矛蓄力中，離開瞄準線！', 'bad');
    } else if (e.type === 'reaperCharge') {
      sfx.warn();
    } else if (e.type === 'novaCharge') {
      sfx.warn();
      news('太陽閃焰蓄力！準備找縫隙閃避！', 'bad', true);
    } else if (e.type === 'novaBlast') {
      sfx.explosion();
    } else if (e.type === 'sunRain') {
      sfx.planetFire('bolts');
    } else if (e.type === 'bossPhase') {
      sfx.explosion();
      news(
        e.n === 2 ? '太陽第二階段：日冕環、烈焰噴流與增援！' : '太陽第三階段：狂暴！小心太陽閃焰！',
        'bad',
        true,
      );
    } else if (e.type === 'bossCharge') {
      sfx.warn();
      news('光炮蓄力中，離開紅線！', 'bad', true);
    } else if (e.type === 'bossBeam') sfx.planetFire('beam');
    else if (e.type === 'bossBoom') {
      sfx.explosion(0, 0.7);
    } else if (e.type === 'bossDie') {
      sfx.planetDestroyed();
      news('太陽失去穩定，即將崩解！', 'good', true);
    } else if (e.type === 'sunNova') {
      sfx.explosion();
      sfx.explosion();
      sfx.roar();
      news('太陽爆發崩解！', 'good', true);
      showVictory();
    } else if (e.type === 'bombLaunch') sfx.bombLaunch();
    else if (e.type === 'boom') sfx.explosion(...placeSound(e.p));
    else if (e.type === 'drone') sfx.kill(...placeSound(e.p));
    else if (e.type === 'dying') {
      sfx.collapse();
      news(PLANETS[e.id].name + ' 即將崩解！', 'good', true);
    } else if (e.type === 'pdie') {
      sfx.planetDestroyed();
      news(
        DESTROY_NEWS[e.id] + '（+' + PLANET_REWARDS[e.id].score + ' × 連擊，船體 +25，炸彈 +1）',
        'good',
        true,
      );
    } else if (e.type === 'orb') {
      sfx.orb();
      burst(e.p, 10, 14, 1.0, 0.5, 0.9, 1, 0.6);
    } else if (e.type === 'overheat') {
      sfx.overheat();
      news('機炮過熱！降到 15% 才能再開火', 'bad');
    } else if (e.type === 'hit') {
      if (e.kind !== 'heat') {
        sfx.hurt(Math.min(1, e.amount / 20));
        if (e.kind !== 'bullet') {
          const lbl =
            {
              rock: '撞上小行星',
              ring: '被環冰擊中',
              planet: '擦撞行星表面',
              drone: '被無人機撞擊',
              debris: '被行星碎片擊中',
              planetAttack: '被行星攻擊命中',
              boss: '撞上太陽守衛',
              beam: '被光炮擊中',
            }[e.kind] || '受損';
          news(lbl + ' −' + Math.round(e.amount) + '% 船體', 'bad');
        }
      }
    } else if (e.type === 'heat') {
      sfx.warn();
      news('大氣層過熱！快拉高離開表面。', 'bad', true);
    } else if (e.type === 'cap') {
      caption(e.key);
    } else if (e.type === 'sunburn') {
      news('你太靠近太陽了。', 'bad', true);
    } else if (e.type === 'win') {
      sfx.win();
      news('行星與太陽守衛全數擊碎——任務完成！', 'good', true);
    } else if (e.type === 'lose') {
      sfx.lose();
      state.shake = 3;
      state.redVig = 1;
      burst(game.pos, 70, 60, 2.4, 1, 0.7, 0.3, 1.4);
      fireball(game.pos, 70, 1);
      shipG.visible = false;
    }
  });
}
