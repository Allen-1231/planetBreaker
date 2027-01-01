/* 行星攻擊的設定表。要調整節奏、傷害或文字，只改這個檔案即可。

   每顆行星輪流使用兩招。kind 對應 combat/planetAttacks.js 裡的攻擊型態，
   其餘欄位是那個型態的參數。 */

export const ATTACK_TIMING = {
  firstAttackAt: 12, // 開場幾秒內不攻擊，讓玩家先熟悉操作
  charge: 2.0, // 蓄力（預警）秒數
  cooldown: 4.2, // 破綻結束到下次蓄力
  exposed: 3.0, // 攻擊後露出破綻的秒數
  exposedMultiplier: 2, // 破綻期間玩家傷害倍率
  dodgeRepair: 8, // 整招都沒被打中時修復的船體
  enragedBelow: 0.5, // 血量低於此比例進入狂暴
  enragedSpeed: 0.65, // 狂暴時冷卻與蓄力縮短為幾倍
};

const ICE = [0.55, 0.95, 1.0];
const FIRE = [1.0, 0.42, 0.12];
const ACID = [0.65, 1.0, 0.25];
const LASER = [0.35, 0.75, 1.0];

export const PLANET_ATTACKS = {
  mercury: [
    { kind: 'beam', name: '太陽聚焰', hint: '離開瞄準線！', color: [1.0, 0.72, 0.25], damage: 22 },
    {
      kind: 'volley',
      name: '熔岩散射',
      hint: '左右閃避彈幕',
      color: FIRE,
      waves: 3,
      count: 7,
      spread: 0.075,
      speed: 520,
      damage: 6,
    },
  ],
  venus: [
    { kind: 'cloud', name: '強酸霧彈', hint: '別停在綠色酸霧裡！', color: ACID, count: 6, damage: 10 },
    {
      kind: 'volley',
      name: '硫酸齊射',
      hint: '左右閃避彈幕',
      color: ACID,
      waves: 3,
      count: 9,
      spread: 0.07,
      speed: 460,
      damage: 6,
    },
  ],
  earth: [
    {
      kind: 'missiles',
      name: '軌道飛彈',
      hint: '加速並急轉甩開！',
      color: [1.0, 0.55, 0.25],
      count: 6,
      damage: 9,
    },
    { kind: 'beam', name: '行星防衛雷射', hint: '離開瞄準線！', color: LASER, damage: 20 },
  ],
  mars: [
    {
      kind: 'strikes',
      name: '火山轟炸',
      hint: '離開紅色標記！',
      color: FIRE,
      count: 8,
      radius: 105,
      damage: 16,
    },
    {
      kind: 'volley',
      name: '熔岩散射',
      hint: '左右閃避彈幕',
      color: FIRE,
      waves: 4,
      count: 6,
      spread: 0.08,
      speed: 500,
      damage: 6,
    },
  ],
  jupiter: [
    {
      kind: 'strikes',
      name: '閃電風暴',
      hint: '離開標記，別直線飛行！',
      color: [0.65, 0.8, 1.0],
      count: 11,
      radius: 95,
      damage: 11,
      lightning: true,
    },
    {
      kind: 'pull',
      name: '大紅斑重力井',
      hint: '反向推進，別被吸進去！',
      color: [1.0, 0.45, 0.25],
      force: 120,
      seconds: 4.2,
      damage: 5,
    },
  ],
  saturn: [
    {
      kind: 'rings',
      name: '環刃',
      hint: '垂直離開環的平面！',
      color: [1.0, 0.88, 0.55],
      waves: 3,
      speed: 620,
      damage: 12,
    },
    {
      kind: 'volley',
      name: '冰晶霰彈',
      hint: '左右閃避彈幕',
      color: ICE,
      waves: 3,
      count: 13,
      spread: 0.055,
      speed: 540,
      damage: 5,
    },
  ],
  uranus: [
    {
      kind: 'spiral',
      name: '極寒螺旋',
      hint: '被擊中會凍結推進器！',
      color: ICE,
      seconds: 3.4,
      speed: 430,
      damage: 5,
      chill: true,
    },
    { kind: 'beam', name: '冰凍射線', hint: '離開瞄準線！', color: ICE, damage: 16, chill: true },
  ],
  neptune: [
    {
      kind: 'gust',
      name: '超音速風暴',
      hint: '逆風推進！',
      color: [0.35, 0.55, 1.0],
      force: 190,
      seconds: 4.0,
      damage: 6,
    },
    {
      kind: 'strikes',
      name: '深海暴雷',
      hint: '離開標記，別直線飛行！',
      color: [0.45, 0.55, 1.0],
      count: 9,
      radius: 95,
      damage: 15,
      lightning: true,
    },
  ],
  pluto: [
    {
      kind: 'strikes',
      name: '冰岩墜擊',
      hint: '離開標記！',
      color: [0.9, 0.85, 1.0],
      count: 8,
      radius: 95,
      damage: 14,
    },
    {
      kind: 'missiles',
      name: '暗影追獵',
      hint: '加速並急轉甩開！',
      color: [0.85, 0.65, 1.0],
      count: 5,
      damage: 8,
    },
  ],
};

/* 玩家躲在射程外狙擊時，行星改用這招反擊。 */
export const LONG_RANGE_ATTACK = {
  kind: 'beam',
  name: '遠程反擊光束',
  hint: '離開瞄準線！',
  color: [1.0, 0.45, 0.35],
  damage: 20,
};
