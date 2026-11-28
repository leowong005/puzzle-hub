// 跳格：從左上的「開始」出發，每個格子裡的數字是從那格往上下左右直接跳幾格，落腳的格子一定要有數字，要跳到右下的「終點」。
// 出題時隨機填數字，只留下「最短路線只有一條」、夠長、而且有足夠多死路的盤面；提示用從終點倒推的距離
(function () {
  const { createTimer, h, formatTime, scoreOf, completionPanel, nextActions, openLeaderboard } = window.Common;
  const Store = window.Store;

  const GAME = 'jump';
  const SAVE_KEY = `save:${GAME}`;
  const SHOW_KEY = 'pref:jump-show';
  const TITLE = '跳格';

  // density 是有數字的格子佔幾成，maxJump 是最大的數字；minLen～maxLen 是最短路線要跳幾次，minTrap 是「走得到、但走了就到不了終點」的死路格至少幾格
  const LEVELS = [
    { key: 'easy', label: '簡單', size: 6, density: 0.5, maxJump: 3, minLen: 6, maxLen: 8, minTrap: 3 },
    { key: 'medium', label: '中等', size: 8, density: 0.46, maxJump: 4, minLen: 8, maxLen: 11, minTrap: 6 },
    { key: 'hard', label: '困難', size: 10, density: 0.44, maxJump: 4, minLen: 10, maxLen: 14, minTrap: 11 },
    { key: 'expert', label: '專家', size: 12, density: 0.43, maxJump: 5, minLen: 14, maxLen: 20, minTrap: 18 },
  ];

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const NS = 'http://www.w3.org/2000/svg';

  // ---- 規則與解題 ----

  // cells：長度 n*n，0 是空格（不能落腳），大於 0 是數字；0 號格是「開始」、最後一格是「終點」，都不放數字。
  // 從 i 出發能跳到哪些格：往上下左右各跳「i 的數字」格，落腳點要有數字或是終點；「開始」只能走到右邊或下面一格
  function jumpsFrom(n, cells, i) {
    const last = n * n - 1;
    const d = i === 0 ? 1 : cells[i];
    if (!d || i === last) return [];
    const r = Math.floor(i / n);
    const c = i % n;
    const out = [];
    for (const [dr, dc] of DIRS) {
      const nr = r + dr * d;
      const nc = c + dc * d;
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      const j = nr * n + nc;
      if (j === last || (j !== 0 && cells[j] > 0)) out.push(j);
    }
    return out;
  }

  // 每一格離終點最少還要跳幾次（從終點倒著找），到不了終點的是 -1
  function distToEnd(n, cells) {
    const last = n * n - 1;
    const rev = Array.from({ length: n * n }, () => []);
    for (let i = 0; i < n * n; i++) for (const j of jumpsFrom(n, cells, i)) rev[j].push(i);
    const dist = new Int16Array(n * n).fill(-1);
    dist[last] = 0;
    const queue = [last];
    for (let head = 0; head < queue.length; head++) {
      for (const p of rev[queue[head]]) {
        if (dist[p] < 0) {
          dist[p] = dist[queue[head]] + 1;
          queue.push(p);
        }
      }
    }
    return dist;
  }

  // 分析一個盤面：沒辦法到終點回傳 null；否則回傳 { len 最短幾跳, ways 最短路線有幾條, reach 從開始走得到的數字格, trap 其中到不了終點的死路格 }
  function analyse(n, cells) {
    const last = n * n - 1;
    const toEnd = distToEnd(n, cells);
    if (toEnd[0] < 0) return null;

    const ways = new Float64Array(n * n);
    ways[last] = 1;
    const order = [];
    for (let i = 0; i < n * n; i++) if (toEnd[i] > 0) order.push(i);
    order.sort((a, b) => toEnd[a] - toEnd[b]);
    for (const i of order) {
      for (const j of jumpsFrom(n, cells, i)) if (toEnd[j] === toEnd[i] - 1) ways[i] += ways[j];
    }

    const seen = new Uint8Array(n * n);
    seen[0] = 1;
    const queue = [0];
    let reach = 0;
    let trap = 0;
    for (let head = 0; head < queue.length; head++) {
      for (const j of jumpsFrom(n, cells, queue[head])) {
        if (seen[j]) continue;
        seen[j] = 1;
        queue.push(j);
        if (j !== last) {
          reach++;
          if (toEnd[j] < 0) trap++;
        }
      }
    }
    return { len: toEnd[0], ways: ways[0], reach, trap };
  }

  // ---- 出題 ----

  function randomCells(n, density, maxJump) {
    const cells = new Array(n * n).fill(0);
    const top = Math.min(maxJump, n - 1);
    for (let i = 1; i < n * n - 1; i++) {
      if (Math.random() < density) cells[i] = 1 + Math.floor(Math.random() * top);
    }
    return cells;
  }

  // 便宜的初篩（不配置新陣列）：只從開始往前找一遍，最短路線要跳 minLen～maxLen 次、而且只有一條才算過。
  // 99% 以上的隨機盤面在這裡就被淘汰，剩下的才做完整分析
  const DR = [1, -1, 0, 0];
  const DC = [0, 0, 1, -1];

  function quickCheck(n, cells, minLen, maxLen, ws) {
    const last = n * n - 1;
    const { dist, ways, queue } = ws;
    dist.fill(-1);
    ways.fill(0);
    dist[0] = 0;
    ways[0] = 1;
    queue[0] = 0;
    let tail = 1;
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      const d = i === 0 ? 1 : cells[i];
      if (!d || i === last || dist[i] >= maxLen) continue;
      const r = Math.floor(i / n);
      const c = i - r * n;
      for (let k = 0; k < 4; k++) {
        const nr = r + DR[k] * d;
        const nc = c + DC[k] * d;
        if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
        const j = nr * n + nc;
        if (j !== last && (j === 0 || cells[j] === 0)) continue;
        if (dist[j] < 0) {
          dist[j] = dist[i] + 1;
          ways[j] = ways[i];
          queue[tail++] = j;
        } else if (dist[j] === dist[i] + 1) {
          ways[j] += ways[i];
        }
      }
    }
    return dist[last] >= minLen && ways[last] === 1;
  }

  // 出一題：{ n, cells, len（最短幾跳）}，最短路線保證只有一條。真的太久出不來就放寬一點條件
  function makePuzzle(level) {
    const n = level.size;
    let { minLen, maxLen, minTrap } = level;
    const ws = { dist: new Int16Array(n * n), ways: new Float64Array(n * n), queue: new Int16Array(n * n) };
    for (let tries = 1; ; tries++) {
      const cells = randomCells(n, level.density, level.maxJump);
      if (quickCheck(n, cells, minLen, maxLen, ws)) {
        const a = analyse(n, cells);
        if (a && a.ways === 1 && a.len >= minLen && a.len <= maxLen && a.trap >= minTrap) return { n, cells, len: a.len };
      }
      if (tries % 100000 === 0) {
        minTrap = Math.max(0, minTrap - 1);
        minLen = Math.max(2, minLen - 1);
        maxLen += 1;
      }
    }
  }

  // ---- 畫面 ----

  function isValidSave(data) {
    const p = data && data.puzzle;
    if (!p || !Number.isInteger(p.n) || !Array.isArray(p.cells) || p.cells.length !== p.n * p.n) return false;
    if (!p.cells.every((v) => Number.isInteger(v) && v >= 0)) return false;
    const path = data.path;
    if (!Array.isArray(path) || path[0] !== 0 || path[path.length - 1] === p.n * p.n - 1) return false;
    return path.every((v, k) => k === 0 || (Number.isInteger(v) && jumpsFrom(p.n, p.cells, path[k - 1]).includes(v)));
  }

  function mount(root) {
    let level = LEVELS[0];
    let puzzle = null; // { n, cells, len }
    let path = [0]; // 走過的格子，最後一個是現在的位置
    let hintCell = -1;
    let hints = 0;
    let done = false;
    let showMoves = Store.read(SHOW_KEY, true);
    let cellEls = [];
    let line = null;

    const timerEl = h('span');
    const timer = createTimer(timerEl);
    const stepEl = h('span');
    const hintEl = h('span');
    const msgEl = h('span', { class: 'msg' });
    const panelEl = h('div');
    const board = h('div', { class: 'jp-board' });

    const levelChips = LEVELS.map((lv) =>
      h('button', { class: 'chip', onclick: () => newGame(lv) }, lv.label)
    );
    const showChip = h('button', { class: 'chip', onclick: toggleShow }, '顯示可跳位置');

    function toggleShow() {
      showMoves = !showMoves;
      Store.write(SHOW_KEY, showMoves);
      render();
    }

    function buildBoard() {
      const n = puzzle.n;
      board.style.setProperty('--n', String(n));
      board.replaceChildren();
      cellEls = [];
      for (let i = 0; i < n * n; i++) {
        const cell = h('div', { class: 'jp-cell' });
        cell.dataset.i = String(i);
        cell.textContent = i === 0 ? '開始' : i === n * n - 1 ? '終點' : puzzle.cells[i] > 0 ? String(puzzle.cells[i]) : '';
        cellEls.push(cell);
        board.append(cell);
      }
      // 走過的路線畫在格子上面（座標用格子當單位，每格的中心是 +0.5）
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'jp-path');
      svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
      line = document.createElementNS(NS, 'polyline');
      svg.append(line);
      board.append(svg);
    }

    function persist() {
      if (!puzzle || done) {
        Store.remove(SAVE_KEY);
        return;
      }
      Store.write(SAVE_KEY, { level: level.key, puzzle, path, hints, elapsed: timer.elapsed() });
    }

    function setGame(data) {
      puzzle = data.puzzle;
      path = data.path;
      hints = data.hints;
      hintCell = -1;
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

    function newGame(lv) {
      level = lv;
      setGame({ puzzle: makePuzzle(level), path: [0], hints: 0, elapsed: 0 });
    }

    function resume() {
      const data = Store.read(SAVE_KEY, null);
      if (!isValidSave(data)) return false;
      level = LEVELS.find((lv) => lv.key === data.level) || LEVELS[0];
      setGame({ puzzle: data.puzzle, path: data.path, hints: data.hints || 0, elapsed: data.elapsed || 0 });
      return true;
    }

    // 點到不能跳的格子：搖一下，並說明為什麼
    function reject(i) {
      const { n, cells } = puzzle;
      const cur = path[path.length - 1];
      const d = cur === 0 ? 1 : cells[cur];
      const inLine = (Math.floor(i / n) === Math.floor(cur / n) && Math.abs((i % n) - (cur % n)) === d) ||
        (i % n === cur % n && Math.abs(Math.floor(i / n) - Math.floor(cur / n)) === d);
      if (cur === 0) msgEl.textContent = '從「開始」只能先走到右邊或下面的一格';
      else if (inLine && cells[i] === 0) msgEl.textContent = '那一格是空格，不能落腳';
      else msgEl.textContent = `這格的數字是 ${d}：只能往上下左右直接跳 ${d} 格`;
      const el = cellEls[i];
      el.classList.remove('shake');
      void el.offsetWidth; // 重新觸發動畫
      el.classList.add('shake');
    }

    function tap(i) {
      if (done || !puzzle) return;
      const cur = path[path.length - 1];
      if (i === cur) return;
      if (!jumpsFrom(puzzle.n, puzzle.cells, cur).includes(i)) {
        reject(i);
        return;
      }
      path.push(i);
      hintCell = -1;
      msgEl.textContent = '';
      render();
      persist();
    }

    function undo() {
      if (done || path.length <= 1) return;
      path.pop();
      hintCell = -1;
      msgEl.textContent = '';
      render();
      persist();
    }

    function restart() {
      if (done || path.length <= 1) return;
      path = [0];
      hintCell = -1;
      msgEl.textContent = '';
      render();
      persist();
    }

    // 提示：現在的位置還到得了終點，就亮出下一步（一條最短路線）；已經走進死路，就亮出該退回去的那一格
    function hint() {
      if (done || !puzzle) return;
      const { n, cells } = puzzle;
      const toEnd = distToEnd(n, cells);
      const cur = path[path.length - 1];
      if (toEnd[cur] >= 0) {
        hintCell = jumpsFrom(n, cells, cur).find((j) => toEnd[j] === toEnd[cur] - 1);
        msgEl.textContent = '亮起的格子是下一步';
      } else {
        let k = path.length - 1;
        while (k > 0 && toEnd[path[k]] < 0) k--;
        hintCell = path[k];
        msgEl.textContent = `走進死路了，要退回亮起的格子（按「復原」${path.length - 1 - k} 次）`;
      }
      hints++;
      render();
      persist();
    }

    function render() {
      const { n, cells } = puzzle;
      const last = n * n - 1;
      const cur = path[path.length - 1];
      const legal = new Set(done ? [] : jumpsFrom(n, cells, cur));
      const seen = new Set(path);
      cellEls.forEach((el, i) => {
        el.className = 'jp-cell' +
          (i === 0 ? ' start' : '') +
          (i === last ? ' end' : '') +
          (i !== 0 && i !== last && cells[i] === 0 ? ' hole' : '') +
          (seen.has(i) ? ' seen' : '') +
          (i === cur ? ' here' : '') +
          (showMoves && legal.has(i) ? ' can' : '') +
          (i === hintCell ? ' hint' : '');
      });
      line.setAttribute('points', path.map((i) => `${(i % n) + 0.5},${Math.floor(i / n) + 0.5}`).join(' '));
      showChip.classList.toggle('active', showMoves);
      stepEl.textContent = `已跳 ${path.length - 1} 次`;
      hintEl.textContent = `提示 ${hints} 次`;
      if (cur === last && !done) finish();
    }

    function finish() {
      done = true;
      timer.stop();
      msgEl.textContent = '到達終點！';
      const timeMs = timer.elapsed();
      panelEl.replaceChildren(completionPanel({
        game: GAME,
        levelKey: level.key,
        levelLabel: level.label,
        timeMs,
        hints,
        summary: `到達終點！跳了 ${path.length - 1} 次（最短是 ${puzzle.len} 次），用時 ${formatTime(timeMs)}，提示 ${hints} 次，分數 ${scoreOf(timeMs, hints)}（越低越好）`,
        actions: nextActions(LEVELS, level, newGame),
      }));
      persist();
    }

    root.replaceChildren(
      h('div', { class: 'toolbar' },
        h('div', { class: 'chips' }, ...levelChips),
        h('div', { class: 'chips' },
          h('button', { onclick: hint }, '提示'),
          h('button', { onclick: undo }, '復原'),
          h('button', { onclick: restart }, '重來'),
          h('button', { onclick: () => newGame(level) }, '新局'),
          h('button', { onclick: () => openLeaderboard(GAME, TITLE, LEVELS) }, '排行榜'),
        ),
      ),
      h('div', { class: 'status' }, timerEl, stepEl, hintEl, msgEl),
      h('p', { class: 'rules' }, '從左上的「開始」跳到右下的「終點」。每個格子裡的數字，是從這一格往上、下、左、右直接跳幾格（不能斜跳）；落腳的格子一定要有數字，空格不能踩。「開始」只能先走到右邊或下面的一格。同一格可以經過很多次。走進死路就按「復原」退回去；從終點倒著想會比較快。'),
      panelEl,
      h('div', { class: 'chips jp-opts' }, showChip),
      board,
    );

    board.addEventListener('click', (e) => {
      const el = e.target.closest('.jp-cell');
      if (el) tap(Number(el.dataset.i));
    });

    if (!resume()) newGame(LEVELS[0]);
    const autosave = setInterval(persist, 5000);

    return function destroy() {
      clearInterval(autosave);
      timer.stop();
      if (puzzle) persist();
    };
  }

  window.Jump = { mount, makePuzzle, analyse, jumpsFrom, distToEnd, LEVELS };
})();
