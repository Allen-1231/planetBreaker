/* 全域平衡數值。血量想再調整時改 HP_SCALE 即可，行星、太陽、守衛與敵艦會一起變動。 */
export const HP_SCALE = 0.9;
export const ENEMY_GRACE = 12; // 開場幾秒內敵人不會主動攻擊或增援
export const planetHp = (radius) => Math.round(8 * (40 + 0.9 * Math.pow(radius, 1.4)) * HP_SCALE);
