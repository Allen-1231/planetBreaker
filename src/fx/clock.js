/* 特效共用的時鐘。很多特效只在產生時寫入「何時開始、持續多久」，
   之後的動畫全部由 GPU 依這個時間計算，CPU 不必每幀更新。 */
export const fxTime = { value: 0 };
export const advanceFxTime = (dt) => {
  fxTime.value += dt;
};
