// 在背景執行緒出題：大盤面（專家級）出一題要花零點幾秒，放在這裡就不會卡住畫面
importScripts('pond-core.js');

self.onmessage = (e) => {
  const { key, level } = e.data;
  self.postMessage({ key, puzzle: self.PondCore.makePuzzle(level) });
};
