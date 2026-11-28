// 分房：把格子分成一間一間的長方形房間。每個數字是那間房的格數（數字所在的格子也算），每間房剛好有一個數字，
// 房間不能重疊，所有格子都要用完。解題與出題在 rooms-core.js（高難度出題要花一點時間，交給 rooms-worker.js 在背景做）；這裡負責畫面、提示、存檔與排行榜
(function () {
  const { createTimer, h, completionPanel, nextActions, openLeaderboard } = window.Common;
  const { buildCandidates, countSolutions, difficultyScore, randomRooms, makePuzzle, areaOf } = window.RoomsCore;
  const Store = window.Store;

  const GAME = 'rooms';
  const SAVE_KEY = `save:${GAME}`;
  const TITLE = '分房';
  const HISTORY_LIMIT = 200;

  // maxArea 是一間房最多幾格；minAvg 是每個數字一開始平均至少有幾種可能的房間；
  // minScore～maxScore 是推理難度分數的範圍（算法見 rooms-core.js 的 difficultyScore，書上 9×9 的範例約 67 分）；
  // climbMs 是出題時每次最多花幾毫秒挪動數字把難度往上爬（只有高難度需要）
  const LEVELS = [
    { key: 'easy', label: '簡單', size: 7, maxArea: 8, minAvg: 2.5, minScore: 3, maxScore: 15 },
    { key: 'medium', label: '中等', size: 9, maxArea: 11, minAvg: 3.4, minScore: 20, maxScore: 60 },
    { key: 'hard', label: '困難', size: 10, maxArea: 12, minAvg: 3.8, minScore: 100, maxScore: 200, climbMs: 500 },
    { key: 'expert', label: '專家', size: 12, maxArea: 14, minAvg: 4.3, minScore: 150, maxScore: Infinity, climbMs: 1000 },
  ];

  // ---- 檢查 ----

  const intersects = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
  const keyOf = (r) => r.join(',');

  // 每間房：剛好包含一個數字、而且格數等於那個數字才算對（ok），其餘是 bad。
  // 所有房間都對、而且房間數等於數字數，就完成（房間不重疊、格數加起來又剛好等於全部格子，所以一定蓋滿）
  function evaluate(puzzle, rooms) {
    const { n, clues } = puzzle;
    const status = rooms.map((room) => {
      const inside = clues.filter(([i]) => {
        const r = Math.floor(i / n);
        const c = i % n;
        return r >= room[0] && r <= room[2] && c >= room[1] && c <= room[3];
      });
      return inside.length === 1 && inside[0][1] === areaOf(room) ? 'ok' : 'bad';
    });
    const okCount = status.filter((v) => v === 'ok').length;
    return { status, okCount, complete: okCount === clues.length && rooms.length === clues.length };
  }

  // ---- 畫面 ----

  function isValidSave(data) {
    const p = data && data.puzzle;
    if (!p || !Number.isInteger(p.n) || !Array.isArray(p.clues) || !Array.isArray(p.solution) || p.solution.length !== p.clues.length) return false;
    if (!Array.isArray(data.rooms)) return false;
    const okRect = (r) => Array.isArray(r) && r.length === 4 && r.every(Number.isInteger) &&
      r[0] >= 0 && r[1] >= 0 && r[0] <= r[2] && r[1] <= r[3] && r[2] < p.n && r[3] < p.n;
    if (!data.rooms.every(okRect)) return false;
    return data.rooms.every((a, i) => data.rooms.every((b, j) => i === j || !intersects(a, b)));
  }

  function mount(root) {
    let level = LEVELS[0];
    let puzzle = null; // { n, clues, solution }
    let rooms = []; // 玩家畫的房間：[r0, c0, r1, c1]
    let done = false;
    let hints = 0;
    let hinted = new Set(); // 提示補上的房間（用 keyOf 當代號）
    let history = []; // 每次操作之前的 rooms 快照，供復原使用
    let stroke = null; // 進行中的拖曳：{ pointerId, start, cur, before }
    let layer = null;
    let numsEl = null;
    let waiting = null; // 正在等哪個難度的新題（高難度出題要花一點時間）
    let worker = null; // 背景出題的 Web Worker；建不起來就改在主執行緒出
    let workerFailed = false;
    let requested = null; // worker 正在出哪個難度
    const spare = new Map(); // 預先出好的下一題：難度 key → 題目

    const timerEl = h('span');
    const timer = createTimer(timerEl);
    const countEl = h('span');
    const hintEl = h('span');
    const msgEl = h('span', { class: 'msg' });
    const panelEl = h('div');
    const board = h('div', { class: 'rm-board' });

    const levelChips = LEVELS.map((lv) =>
      h('button', { class: 'chip', onclick: () => newGame(lv) }, lv.label)
    );

    const copy = (list) => list.map((r) => r.slice());

    function buildBoard() {
      const n = puzzle.n;
      board.style.setProperty('--n', String(n));
      board.replaceChildren();
      for (let i = 0; i < n * n; i++) board.append(h('div', { class: 'rm-cell' }));
      layer = h('div', { class: 'rm-rooms' });
      // 數字畫在房間的上面，才不會被房間的顏色蓋住
      numsEl = h('div', { class: 'rm-nums' });
      for (let i = 0; i < n * n; i++) numsEl.append(h('span', {}));
      puzzle.clues.forEach(([i, v]) => { numsEl.children[i].textContent = String(v); });
      board.append(layer, numsEl);
    }

    function persist() {
      if (!puzzle || done) {
        Store.remove(SAVE_KEY);
        return;
      }
      Store.write(SAVE_KEY, { level: level.key, puzzle, rooms, hints, hinted: [...hinted], elapsed: timer.elapsed() });
    }

    function setGame(data) {
      puzzle = data.puzzle;
      rooms = data.rooms;
      hints = data.hints;
      hinted = new Set(data.hinted);
      history = [];
      stroke = null;
      done = false;
      msgEl.textContent = '';
      panelEl.replaceChildren();
      levelChips.forEach((chip, i) => chip.classList.toggle('active', LEVELS[i] === level));
      buildBoard();
      timer.restore(data.elapsed);
      timer.start();
      render();
      persist();
    }

    // 出題交給背景的 worker，畫面不會卡住；開始玩的同時就先出好同難度的下一題，按「新局」可以馬上換
    function stopWorker() {
      if (worker) worker.terminate();
      worker = null;
      requested = null;
    }

    function request(lv) {
      if (workerFailed || spare.has(lv.key) || requested === lv.key) return !workerFailed;
      if (requested) stopWorker(); // 正在出別的難度：直接中止，不讓使用者等它
      if (!worker) {
        try {
          worker = new Worker('js/rooms-worker.js');
        } catch (err) {
          workerFailed = true;
          return false;
        }
        worker.onmessage = (e) => {
          const { key, puzzle: made } = e.data;
          requested = null;
          if (waiting === key) begin(made);
          else spare.set(key, made);
        };
        worker.onerror = () => {
          stopWorker();
          workerFailed = true;
          const lv = LEVELS.find((l) => l.key === waiting);
          if (lv) generateHere(lv);
        };
      }
      requested = lv.key;
      worker.postMessage({ key: lv.key, level: lv });
      return true;
    }

    // 沒有 worker 可用時的備案：先顯示「出題中」讓畫面有反應，再在主執行緒算
    function generateHere(lv) {
      setTimeout(() => {
        if (waiting === lv.key) begin(makePuzzle(lv));
      }, 30);
    }

    function begin(p) {
      waiting = null;
      board.classList.remove('wait');
      setGame({ puzzle: p, rooms: [], hints: 0, hinted: [], elapsed: 0 });
      request(level);
    }

    function newGame(lv) {
      if (waiting === lv.key) return;
      level = lv;
      levelChips.forEach((chip, i) => chip.classList.toggle('active', LEVELS[i] === level));
      const ready = spare.get(lv.key);
      if (ready) {
        spare.delete(lv.key);
        begin(ready);
        return;
      }
      waiting = lv.key;
      if (puzzle) {
        timer.stop();
        persist();
        board.classList.add('wait');
      }
      msgEl.textContent = '出題中…';
      if (!request(lv)) generateHere(lv);
    }

    function resume() {
      const data = Store.read(SAVE_KEY, null);
      if (!isValidSave(data)) return false;
      level = LEVELS.find((lv) => lv.key === data.level) || LEVELS[0];
      setGame({ puzzle: data.puzzle, rooms: data.rooms, hints: data.hints || 0, hinted: data.hinted || [], elapsed: data.elapsed || 0 });
      return true;
    }

    // 把一次操作之前的房間記進復原紀錄（沒變就不記），並存檔
    function commit(before) {
      if (JSON.stringify(before) !== JSON.stringify(rooms)) {
        history.push(before);
        if (history.length > HISTORY_LIMIT) history.shift();
      }
      persist();
    }

    function undo() {
      if (done || !history.length) return;
      rooms = history.pop();
      msgEl.textContent = '';
      render();
      persist();
    }

    function clearAll() {
      if (done || !rooms.length) return;
      const before = copy(rooms);
      rooms = [];
      hinted.clear();
      msgEl.textContent = '';
      render();
      commit(before);
    }

    // 指標在哪一格（拖到盤面外就算最靠近的邊緣格）
    function cellAt(e) {
      const n = puzzle.n;
      const rect = board.getBoundingClientRect();
      const size = board.clientWidth / n;
      const x = e.clientX - rect.left - board.clientLeft;
      const y = e.clientY - rect.top - board.clientTop;
      const c = Math.min(n - 1, Math.max(0, Math.floor(x / size)));
      const r = Math.min(n - 1, Math.max(0, Math.floor(y / size)));
      return r * n + c;
    }

    const rectBetween = (a, b) => {
      const n = puzzle.n;
      const ra = Math.floor(a / n);
      const ca = a % n;
      const rb = Math.floor(b / n);
      const cb = b % n;
      return [Math.min(ra, rb), Math.min(ca, cb), Math.max(ra, rb), Math.max(ca, cb)];
    };

    function onPointerDown(e) {
      if (done || !puzzle || stroke) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      const i = cellAt(e);
      stroke = { pointerId: e.pointerId, start: i, cur: i, before: copy(rooms) };
      try {
        board.setPointerCapture(e.pointerId);
      } catch (err) {
        // 沒有對應的指標（例如程式模擬的事件）時略過，拖曳仍可運作
      }
      renderPreview();
    }

    function onPointerMove(e) {
      if (!stroke || e.pointerId !== stroke.pointerId) return;
      const i = cellAt(e);
      if (i === stroke.cur) return;
      stroke.cur = i;
      renderPreview();
    }

    // 放開：拖出一塊長方形就成為新房間（和舊房間重疊的舊房間會被取代）；
    // 只點一格：點在房間上就擦掉那間房，點在數字 1 上就放一間 1 格的房
    function onPointerUp(e) {
      if (!stroke || e.pointerId !== stroke.pointerId) return;
      const { start, cur, before } = stroke;
      stroke = null;
      const rect = rectBetween(start, cur);
      if (areaOf(rect) > 1) {
        rooms = rooms.filter((r) => !intersects(r, rect));
        rooms.push(rect);
        hinted.delete(keyOf(rect));
      } else {
        const hit = rooms.findIndex((r) => intersects(r, rect));
        if (hit >= 0) rooms.splice(hit, 1);
        else if (puzzle.clues.some(([i, v]) => i === start && v === 1)) rooms.push(rect);
      }
      msgEl.textContent = '';
      render();
      commit(before);
    }

    // 提示：先改正一間畫錯的房間（和答案重疊但不一樣的），沒有畫錯的才補上一間還沒畫的
    function hint() {
      if (done || !puzzle) return;
      const have = new Set(rooms.map(keyOf));
      const missing = puzzle.solution.filter((r) => !have.has(keyOf(r)));
      if (!missing.length) return;
      const wrong = missing.filter((sol) => rooms.some((r) => intersects(r, sol)));
      const pool = wrong.length ? wrong : missing;
      const sol = pool[Math.floor(Math.random() * pool.length)];
      const before = copy(rooms);
      rooms = rooms.filter((r) => !intersects(r, sol));
      rooms.push(sol.slice());
      hinted.add(keyOf(sol));
      hints++;
      msgEl.textContent = wrong.length ? '改正了一間畫錯的房間' : '補上了一間房';
      render();
      commit(before);
    }

    function roomEl(rect, cls) {
      const n = puzzle.n;
      const el = h('div', { class: `rm-room ${cls}` });
      el.style.left = `${(rect[1] / n) * 100}%`;
      el.style.top = `${(rect[0] / n) * 100}%`;
      el.style.width = `${((rect[3] - rect[1] + 1) / n) * 100}%`;
      el.style.height = `${((rect[2] - rect[0] + 1) / n) * 100}%`;
      return el;
    }

    function renderPreview() {
      layer.querySelector('.preview')?.remove();
      if (!stroke) return;
      const rect = rectBetween(stroke.start, stroke.cur);
      const el = roomEl(rect, 'preview');
      el.dataset.area = String(areaOf(rect));
      layer.append(el);
    }

    function render() {
      const result = evaluate(puzzle, rooms);
      layer.replaceChildren(...rooms.map((rect, i) => roomEl(rect, `${result.status[i]}${hinted.has(keyOf(rect)) ? ' hint' : ''}`)));
      renderPreview();
      countEl.textContent = `房間 ${result.okCount} / ${puzzle.clues.length}`;
      hintEl.textContent = `提示 ${hints} 次`;
      if (result.complete && !done) finish();
    }

    function finish() {
      done = true;
      timer.stop();
      msgEl.textContent = '完成！';
      panelEl.replaceChildren(completionPanel({
        game: GAME,
        levelKey: level.key,
        levelLabel: level.label,
        timeMs: timer.elapsed(),
        hints,
        actions: nextActions(LEVELS, level, newGame),
      }));
      persist();
      // 背景閒著的話，順便先出好升級後的第一題，自動升級才不用等
      const harder = LEVELS[LEVELS.indexOf(level) + 1];
      if (harder && !requested) request(harder);
    }

    root.replaceChildren(
      h('div', { class: 'toolbar' },
        h('div', { class: 'chips' }, ...levelChips),
        h('div', { class: 'chips' },
          h('button', { onclick: hint }, '提示'),
          h('button', { onclick: undo }, '復原'),
          h('button', { onclick: clearAll }, '清除'),
          h('button', { onclick: () => newGame(level) }, '新局'),
          h('button', { onclick: () => openLeaderboard(GAME, TITLE, LEVELS) }, '排行榜'),
        ),
      ),
      h('div', { class: 'status' }, timerEl, countEl, hintEl, msgEl),
      h('p', { class: 'rules' }, '把格子分成一間一間的長方形房間（正方形也可以）。每個數字是那間房的格數，數字所在的格子也算；每間房剛好有一個數字，房間不能重疊，所有格子都要用完。手指（或滑鼠）從房間的一角拖到對角就會畫出房間，畫在舊房間上會取代它，點一下房間可以擦掉。房間變綠代表格數對了、變紅代表不對。從數字大的房間開始想會比較容易。'),
      panelEl,
      board,
    );

    board.addEventListener('pointerdown', onPointerDown);
    board.addEventListener('pointermove', onPointerMove);
    board.addEventListener('pointerup', onPointerUp);
    board.addEventListener('pointercancel', onPointerUp);
    board.addEventListener('contextmenu', (e) => e.preventDefault());

    if (resume()) request(level);
    else newGame(LEVELS[0]);
    const autosave = setInterval(persist, 5000);

    return function destroy() {
      clearInterval(autosave);
      waiting = null;
      stopWorker();
      timer.stop();
      if (puzzle) persist();
    };
  }

  window.Rooms = { mount, evaluate, countSolutions, buildCandidates, difficultyScore, makePuzzle, randomRooms, LEVELS };
})();
