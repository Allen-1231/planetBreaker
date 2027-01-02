/* 行星攻擊的設定表。要調整節奏、傷害或文字，只改這個檔案即可。

   每顆行星有兩招一般攻擊輪流使用；血量低於 enragedBelow 後，多一招終極技穿插其中。
   kind 對應 combat/attackKinds.js 裡的攻擊型態，其餘欄位是那個型態的參數。 */

export const ATTACK_TIMING = {
  firstAttackAt: 12, // 開場幾秒內不攻擊，讓玩家先熟悉操作
  charge: 2.0, // 蓄力（預警）秒數
  ultimateCharge: 2.6, // 終極技的蓄力秒數，招式較複雜所以給更多時間
  cooldown: 4.2, // 破綻結束到下次蓄力
  exposed: 3.0, // 攻擊後露出破綻的秒數
  ultimateExposed: 4.0, // 撐過終極技的獎勵：破綻更久
  exposedMultiplier: 2, // 破綻期間玩家傷害倍率
  dodgeRepair: 8, // 整招都沒被打中時修復的船體
  enragedBelow: 0.5, // 血量低於此比例進入狂暴
  enragedSpeed: 0.65, // 狂暴時冷卻縮短為幾倍
};

const ICE = [0.55, 0.95, 1.0];
const FIRE = [1.0, 0.42, 0.12];
const SOLAR = [1.0, 0.72, 0.25];
const ACID = [0.65, 1.0, 0.25];
const LASER = [0.35, 0.75, 1.0];
const STORM = [0.65, 0.8, 1.0];
const GOLD = [1.0, 0.88, 0.55];
const DEEP = [0.4, 0.5, 1.0];
const VIOLET = [0.85, 0.65, 1.0];

const SWAY = '左右移動閃避彈幕';
const LEAVE_LINE = '離開瞄準線！';
const DASH_THROUGH = '衝擊波到達時，按住方向＋Shift 側閃穿過！';

export const PLANET_ATTACKS = {
  mercury: {
    normal: [
      { kind: 'beam', name: '太陽聚焰', hint: LEAVE_LINE, color: SOLAR, radius: 30, damage: 22 },
      {
        kind: 'volley',
        name: '熔岩散射',
        hint: SWAY,
        color: FIRE,
        waves: 3,
        count: 7,
        spread: 0.075,
        speed: 520,
        damage: 6,
      },
    ],
    ultimate: {
      kind: 'nova',
      name: '日冕爆發',
      hint: DASH_THROUGH,
      color: SOLAR,
      waves: 2,
      speed: 480,
      damage: 20,
    },
  },
  venus: {
    normal: [
      { kind: 'cloud', name: '強酸霧彈', hint: '別停在綠色酸霧裡！', color: ACID, count: 6, damage: 10 },
      {
        kind: 'volley',
        name: '硫酸齊射',
        hint: SWAY,
        color: ACID,
        waves: 3,
        count: 9,
        spread: 0.07,
        speed: 460,
        damage: 6,
      },
    ],
    ultimate: {
      kind: 'mines',
      name: '酸蝕孢子',
      hint: '擊落孢子，別讓它靠近！',
      color: ACID,
      count: 11,
      damage: 13,
    },
  },
  earth: {
    normal: [
      {
        kind: 'missiles',
        name: '軌道飛彈',
        hint: '急轉甩開，或側閃躲過！',
        color: [1.0, 0.55, 0.25],
        count: 6,
        damage: 9,
      },
      { kind: 'beam', name: '行星防衛雷射', hint: LEAVE_LINE, color: LASER, radius: 30, damage: 20 },
    ],
    ultimate: {
      kind: 'lattice',
      name: '軌道雷射網',
      hint: '留在光束之間的空隙！',
      color: LASER,
      beams: 7,
      spacing: 175,
      radius: 15,
      waves: 1,
      seconds: 4.2,
      damage: 15,
    },
  },
  mars: {
    normal: [
      {
        kind: 'rocks',
        name: '奧林帕斯隕石',
        hint: '擊落隕石，或橫移閃開！',
        color: FIRE,
        count: 8,
        speed: 430,
        damage: 14,
      },
      {
        kind: 'strikes',
        name: '火山轟炸',
        hint: '離開紅色標記！',
        color: FIRE,
        count: 8,
        radius: 105,
        damage: 16,
      },
    ],
    ultimate: {
      kind: 'spiral',
      name: '熔岩漩渦',
      hint: '跟著空隙旋轉移動！',
      color: FIRE,
      arms: 3,
      seconds: 4,
      speed: 430,
      damage: 6,
    },
  },
  jupiter: {
    normal: [
      {
        kind: 'strikes',
        name: '閃電風暴',
        hint: '離開標記，別直線飛行！',
        color: STORM,
        count: 11,
        radius: 95,
        damage: 11,
        lightning: true,
      },
      {
        kind: 'pull',
        name: '大紅斑重力井',
        hint: '按 S 反向推進，別被吸進去！',
        color: [1.0, 0.45, 0.25],
        force: 290,
        seconds: 4.2,
        damage: 5,
      },
    ],
    ultimate: {
      kind: 'nova',
      name: '雷神三重震',
      hint: DASH_THROUGH,
      color: STORM,
      waves: 3,
      speed: 620,
      damage: 18,
      lightning: true,
    },
  },
  saturn: {
    normal: [
      {
        kind: 'rings',
        name: '環刃',
        hint: '垂直離開環的平面！',
        color: GOLD,
        waves: 3,
        interval: 1,
        speed: 620,
        damage: 12,
      },
      {
        kind: 'volley',
        name: '冰晶霰彈',
        hint: SWAY,
        color: ICE,
        waves: 3,
        count: 13,
        spread: 0.055,
        speed: 540,
        damage: 5,
        ice: true,
      },
    ],
    ultimate: {
      kind: 'rings',
      name: '千環裁決',
      hint: '斜向飛離，或側閃穿過環刃！',
      color: GOLD,
      waves: 4,
      interval: 0.95,
      cross: true,
      speed: 560,
      damage: 11,
    },
  },
  uranus: {
    normal: [
      {
        kind: 'spiral',
        name: '極寒螺旋',
        hint: '被擊中會凍結推進器！',
        color: ICE,
        arms: 2,
        seconds: 3.4,
        speed: 430,
        damage: 5,
        chill: true,
        ice: true,
      },
      { kind: 'beam', name: '冰凍射線', hint: LEAVE_LINE, color: ICE, radius: 30, damage: 16, chill: true },
    ],
    ultimate: {
      kind: 'mines',
      name: '冰晶雷區',
      hint: '擊碎靠近的冰晶！',
      color: ICE,
      count: 13,
      damage: 12,
    },
  },
  neptune: {
    normal: [
      {
        kind: 'gust',
        name: '超音速風暴',
        hint: '逆風推進！',
        color: [0.35, 0.55, 1.0],
        force: 430,
        seconds: 4.0,
        damage: 6,
      },
      {
        kind: 'strikes',
        name: '深海暴雷',
        hint: '離開標記，別直線飛行！',
        color: DEEP,
        count: 9,
        radius: 95,
        damage: 15,
        lightning: true,
      },
    ],
    ultimate: {
      kind: 'lattice',
      name: '海神三叉戟',
      hint: '每次瞄準後立刻離開原位！',
      color: DEEP,
      beams: 3,
      spacing: 66,
      radius: 26,
      waves: 3,
      seconds: 0.9,
      damage: 15,
    },
  },
  pluto: {
    normal: [
      {
        kind: 'rocks',
        name: '冰岩墜擊',
        hint: '擊落冰岩，或橫移閃開！',
        color: [0.75, 0.8, 1.0],
        count: 7,
        speed: 400,
        damage: 12,
      },
      {
        kind: 'missiles',
        name: '暗影追獵',
        hint: '急轉甩開，或側閃躲過！',
        color: VIOLET,
        count: 5,
        damage: 8,
      },
    ],
    ultimate: {
      kind: 'nova',
      name: '寂滅脈衝',
      hint: DASH_THROUGH,
      color: VIOLET,
      waves: 2,
      speed: 420,
      damage: 17,
      chill: true,
    },
  },
};

/* 玩家躲在射程外狙擊時，行星改用這招反擊。 */
export const LONG_RANGE_ATTACK = {
  kind: 'beam',
  name: '遠程反擊光束',
  hint: LEAVE_LINE,
  color: [1.0, 0.45, 0.35],
  radius: 30,
  damage: 20,
};
