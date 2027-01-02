import { HP_SCALE } from '../data/balance.js';

/* ---------- enemies: fighters, shuttles, warships (scattered across the system) ---------- */
export const ENEMY_TYPES = {
  fighter: { name: '戰鬥機', hp: 30, r: 15, wake: 1400, score: 60, bump: 1, sc: 2.3 },
  shuttle: { name: '太空梭', hp: 90, r: 23, wake: 1150, score: 160, bump: 2, sc: 2.2 },
  frigate: { name: '護衛艦', hp: 600, r: 32, wake: 6500, score: 500, bump: 4, sc: 2.2 },
  warship: { name: '戰艦', hp: 1100, r: 190, wake: 6500, score: 1000, bump: 5, sc: 6.6 },
  cruiser: { name: '巡洋艦', hp: 1800, r: 250, wake: 6000, score: 1600, bump: 6, sc: 6.3 },
  carrier: { name: '航空母艦', hp: 2600, r: 380, wake: 5500, score: 2200, bump: 7, sc: 8 },
  g_bulwark: { name: '盾衛', hp: 18000, r: 252, wake: 3800, score: 2500, bump: 8, sc: 3.6 },
  g_lancer: { name: '光矛', hp: 13000, r: 260, wake: 3800, score: 2500, bump: 8, sc: 5.4 },
  g_hive: { name: '蜂后', hp: 15000, r: 216, wake: 3800, score: 2500, bump: 8, sc: 3.6 },
  g_reaper: { name: '旋刃', hp: 12000, r: 151, wake: 3800, score: 2500, bump: 8, sc: 3.6 },
  dread: { name: '巨型戰艦', hp: 4000, r: 550, wake: 5000, score: 3500, bump: 8, sc: 21 },
};
for (const type of Object.values(ENEMY_TYPES)) type.hp = Math.round(type.hp * HP_SCALE);

export const guardTime = { value: 0 },
  GUARD_SCALE = 3.6;
