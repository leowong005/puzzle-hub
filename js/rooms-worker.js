// 在背景執行緒出題：高難度的盤面要一格一格挪動數字找出夠難的題目，放在這裡就不會卡住畫面
importScripts('rooms-core.js');

self.onmessage = (e) => {
  const { key, level } = e.data;
  self.postMessage({ key, puzzle: self.RoomsCore.makePuzzle(level) });
};
