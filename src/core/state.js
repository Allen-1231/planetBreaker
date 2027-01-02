/* 會被多個模組改寫的畫面狀態。ES module 匯入的變數是唯讀的，所以集中放在一個物件裡。 */
export const state = {
  capTimer: 0,
  capSeen: {},
  shake: 0,
  flashVig: 0,
  redVig: 0,
  slowT: 0,
  crossHit: 0,
  crossKind: '', // 上一次命中的對象：planet | weak | enemy | kill | rock
  hitStop: 0, // 擊殺瞬間的短暫停頓（秒）
  acid: 0, // 酸霧造成的綠色暈影
  kick: 0,
  rush: 0, // 加速的臨場感 0～1，由鏡頭計算
  shieldFlash: 0, // 護盾閃現的亮度
  events: [],
  dActive: 0,
  accDx: 0,
  accDy: 0,
  touchScope: false,
  scopeShown: false,
  keys: {},
  mouseL: false,
  mouseR: false,
  touchStick: null,
  bombReq: false,
  mkDirty: false,
  last: performance.now(),
};
