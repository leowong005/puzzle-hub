// 本機儲存：進度存檔與排行榜都放在瀏覽器的 localStorage
// 注意：資料只存在這台瀏覽器，換裝置不會同步，清除網站資料也會一併消失
(function () {
  const PREFIX = 'puzzle-hub:';
  const MAX_SCORES = 10;

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (e) {
      // 無法寫入時（例如隱私模式）略過，遊戲照常進行
    }
  }

  function remove(key) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch (e) {
      // 同上
    }
  }

  const scoreKey = (game, level) => `scores:${game}:${level}`;
  const byScore = (a, b) => a.score - b.score || a.seconds - b.seconds;

  const scores = {
    top(game, level) {
      return read(scoreKey(game, level), []);
    },
    // 加入一筆成績，依分數排序後只保留前 MAX_SCORES 名，回傳排行榜
    add(game, level, entry) {
      const list = scores.top(game, level).concat(entry).sort(byScore).slice(0, MAX_SCORES);
      write(scoreKey(game, level), list);
      return list;
    },
  };

  window.Store = { read, write, remove, scores };
})();
