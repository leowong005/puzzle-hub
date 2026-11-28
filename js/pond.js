// 池塘：把格子塗成「一整片連在一起的池塘」。左方與上方的數字是該列、該行要塗的格數，★ 是大岩石不能塗。
// 解題與出題在 pond-core.js（大盤面出題要花一點時間，交給 pond-worker.js 在背景做）；這裡負責畫面、提示、存檔與排行榜
(function () {
  const { createTimer, h, completionPanel, nextActions, openLeaderboard } = window.Common;
  const { makePuzzle, evaluate } = window.PondCore;
  const Store = window.Store;

  const GAME = 'pond';
  const SAVE_KEY = `save:${GAME}`;
  const TITLE = '池塘';

  // fill 是池塘約佔幾成格子；extra 是岩石至少要有「非池塘格子」的幾成（答案唯一所需的岩石不夠時再補，線索太少會變成純猜）；
  // seed、nodes 見 pond-core.js 的 makePuzzle，只有大盤面需要
  const LEVELS = [
    { key: 'easy', label: '簡單', size: 5, fill: 0.5, extra: 0.4 },
    { key: 'medium', label: '中等', size: 7, fill: 0.5, extra: 0.3 },
    { key: 'hard', label: '困難', size: 9, fill: 0.5, extra: 0.25 },
    { key: 'expert', label: '專家', size: 11, fill: 0.5, extra: 0.2, seed: 0.3, nodes: 20000 },
  ];

  const HISTORY_LIMIT = 200;

  // ---- 畫面 ----

  function isValidSave(data) {
    const p = data && data.puzzle;
    return Boolean(p) && Number.isInteger(p.n) && Array.isArray(p.rows) && Array.isArray(p.cols) &&
      Array.isArray(p.rocks) && Array.isArray(p.solution) && p.solution.length === p.n * p.n &&
      p.rows.length === p.n && p.cols.length === p.n &&
      Array.isArray(data.state) && data.state.length === p.n * p.n;
  }

  function mount(root) {
    let level = LEVELS[0];
    let puzzle = null; // { n, rows, cols, rocks, solution }
    let rockSet = new Set();
    let state = null; // 每格：0 空白、1 水、2 標記「不是水」
    let brush = 1; // 目前的筆：1 水、2 標記不是水
    let done = false;
    let waiting = null; // 正在等哪個難度的新題（出題要花一點時間）
    let worker = null; // 背景出題的 Web Worker；建不起來就改在主執行緒出
    let workerFailed = false;
    let requested = null; // worker 正在出哪個難度
    const spare = new Map(); // 預先出好的下一題：難度 key → 題目
    let hints = 0;
    let hinted = new Set();
    let history = []; // 每次操作之前的 state 快照，供復原使用
    let stroke = null; // 進行中的拖曳：{ pointerId, mode, brush, first, last, before }
    let cellEls = [];
    let rowEls = [];
    let colEls = [];

    const timerEl = h('span');
    const timer = createTimer(timerEl);
    const hintEl = h('span');
    const msgEl = h('span', { class: 'msg' });
    const panelEl = h('div');
    const board = h('div', { class: 'pd-board' });

    const levelChips = LEVELS.map((lv) =>
      h('button', { class: 'chip', onclick: () => newGame(lv) }, lv.label)
    );
    const brushChips = [
      h('button', { class: 'chip', onclick: () => setBrush(1) }, '塗水'),
      h('button', { class: 'chip', onclick: () => setBrush(2) }, '標記不是水'),
    ];

    function setBrush(b) {
      brush = b;
      brushChips.forEach((chip, i) => chip.classList.toggle('active', i + 1 === brush));
    }

    function buildBoard() {
      const n = puzzle.n;
      board.style.setProperty('--n', String(n));
      board.replaceChildren();
      board.append(h('div', { class: 'pd-corner' }));
      colEls = puzzle.cols.map((v) => h('div', { class: 'pd-clue pd-col' }, String(v)));
      board.append(...colEls);
      rowEls = [];
      cellEls = [];
      for (let r = 0; r < n; r++) {
        const clue = h('div', { class: 'pd-clue pd-row' }, String(puzzle.rows[r]));
        rowEls.push(clue);
        board.append(clue);
        for (let c = 0; c < n; c++) {
          const i = r * n + c;
          const cell = h('div', { class: 'pd-cell' });
          cell.dataset.i = String(i);
          if (rockSet.has(i)) cell.textContent = '★';
          cellEls[i] = cell;
          board.append(cell);
        }
      }
    }

    function persist() {
      if (!puzzle || done) {
        Store.remove(SAVE_KEY);
        return;
      }
      Store.write(SAVE_KEY, {
        level: level.key,
        puzzle,
        state,
        hints,
        hinted: [...hinted],
        elapsed: timer.elapsed(),
      });
    }

    function setGame(data) {
      puzzle = data.puzzle;
      rockSet = new Set(puzzle.rocks);
      state = data.state;
      hints = data.hints;
      hinted = new Set(data.hinted);
      history = [];
      stroke = null;
      done = false;
      msgEl.textContent = '';
      panelEl.replaceChildren();
      levelChips.forEach((chip, i) => chip.classList.toggle('active', LEVELS[i] === level));
      setBrush(1);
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
          worker = new Worker('js/pond-worker.js');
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
      setGame({ puzzle: p, state: new Array(p.n * p.n).fill(0), hints: 0, hinted: [], elapsed: 0 });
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
      setGame({
        puzzle: data.puzzle,
        state: data.state,
        hints: data.hints || 0,
        hinted: data.hinted || [],
        elapsed: data.elapsed || 0,
      });
      return true;
    }

    // 把一次操作之前的狀態記進復原紀錄（內容沒變就不記），並存檔
    function commit(before) {
      if (before.some((v, i) => v !== state[i])) {
        history.push(before);
        if (history.length > HISTORY_LIMIT) history.shift();
      }
      persist();
    }

    function undo() {
      if (done || !history.length) return;
      state = history.pop();
      msgEl.textContent = '';
      render();
      persist();
    }

    // 指標下面是哪一格（手指、Apple Pencil、滑鼠都走這條路），岩石和格子外回傳 -1
    function cellAt(e) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const i = el && el.classList.contains('pd-cell') ? Number(el.dataset.i) : -1;
      return i >= 0 && !rockSet.has(i) ? i : -1;
    }

    // 套用到一格：塗的時候把格子改成這支筆；擦的時候只擦掉和這支筆一樣的格子。
    // 拖曳「標記不是水」經過水格時跳過，免得不小心蓋掉已經塗好的水（第一下明確點到的格子除外）
    function paint(i) {
      if (stroke.mode === 'paint' && stroke.brush === 2 && state[i] === 1 && i !== stroke.first) return;
      if (stroke.mode === 'paint') state[i] = stroke.brush;
      else if (state[i] === stroke.brush) state[i] = 0;
      hinted.delete(i);
      render();
    }

    function onPointerDown(e) {
      if (done || !puzzle || stroke) return;
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
      const i = cellAt(e);
      if (i < 0) return;
      e.preventDefault();
      const useBrush = e.pointerType === 'mouse' && e.button === 2 ? 2 : brush; // 滑鼠右鍵＝標記不是水
      stroke = {
        pointerId: e.pointerId,
        brush: useBrush,
        mode: state[i] === useBrush ? 'erase' : 'paint',
        first: i,
        last: i,
        before: state.slice(),
      };
      try {
        board.setPointerCapture(e.pointerId);
      } catch (err) {
        // 沒有對應的指標（例如程式模擬的事件）時略過，拖曳仍可運作
      }
      paint(i);
    }

    function onPointerMove(e) {
      if (!stroke || e.pointerId !== stroke.pointerId || done) return;
      const i = cellAt(e);
      if (i < 0 || i === stroke.last) return;
      stroke.last = i;
      paint(i);
    }

    function onPointerUp(e) {
      if (!stroke || e.pointerId !== stroke.pointerId) return;
      const s = stroke;
      stroke = null;
      commit(s.before);
    }

    function clearAll() {
      if (!puzzle) return;
      const before = state.slice();
      state.fill(0);
      hinted.clear();
      if (done) {
        done = false;
        panelEl.replaceChildren();
        msgEl.textContent = '';
        timer.start();
      }
      render();
      commit(before);
    }

    // 提示：先把一格畫錯的改正（多塗的水改成標記、漏塗的補上水），沒有畫錯的才補一格漏掉的水
    function hint() {
      if (done || !puzzle) return;
      const wrong = [];
      const missing = [];
      state.forEach((s, i) => {
        if (rockSet.has(i)) return;
        if (s === 1 && !puzzle.solution[i]) wrong.push(i);
        if (s !== 1 && puzzle.solution[i]) missing.push(i);
      });
      const pool = wrong.length ? wrong : missing;
      if (!pool.length) return;

      const before = state.slice();
      const i = pool[Math.floor(Math.random() * pool.length)];
      state[i] = puzzle.solution[i] ? 1 : 2;
      hinted.add(i);
      hints++;
      render();
      commit(before);
      if (!done && wrong.length) msgEl.textContent = '改正了一格畫錯的水';
    }

    function render() {
      const result = evaluate(puzzle, state);
      cellEls.forEach((cell, i) => {
        if (rockSet.has(i)) {
          cell.className = 'pd-cell rock';
          return;
        }
        const s = state[i];
        cell.className = `pd-cell${s === 1 ? ' water' : ''}${s === 2 ? ' dry' : ''}${hinted.has(i) ? ' hint' : ''}`;
        cell.textContent = s === 2 ? '×' : '';
      });
      rowEls.forEach((el, r) => {
        el.className = `pd-clue pd-row ${result.rowStatus[r]}`;
      });
      colEls.forEach((el, c) => {
        el.className = `pd-clue pd-col ${result.colStatus[c]}`;
      });
      hintEl.textContent = `提示 ${hints} 次`;
      if (!done) {
        msgEl.textContent = result.countsOk && result.pieces > 1 ? `數字都對了，但池塘分成 ${result.pieces} 塊，要連在一起` : '';
      }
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
      h('div', { class: 'status' }, timerEl, hintEl, msgEl),
      h('p', { class: 'rules' }, '把格子塗成一整片連在一起的池塘（上下左右相連）。左方與上方的數字是該列、該行要塗的格數；★ 是大岩石，不能塗。點一下塗水，在水上再點一下擦掉，手指可以拖曳連續塗；「標記不是水」可以先記下確定不是水的格子。數字變綠代表剛好、變紅代表塗太多了。'),
      panelEl,
      h('div', { class: 'chips pd-brush' }, ...brushChips),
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

  window.Pond = { mount, LEVELS, ...window.PondCore };
})();
