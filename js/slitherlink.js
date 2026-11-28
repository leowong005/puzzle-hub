// 數迴（Slitherlink）：隨機產生一個封閉迴路，玩家依數字提示還原線條，並提供提示、存檔與排行榜
(function () {
  const { shuffle, createTimer, h, completionPanel, nextActions, openLeaderboard } = window.Common;
  const Store = window.Store;

  const GAME = 'slitherlink';
  const SAVE_KEY = `save:${GAME}`;
  const TITLE = '數迴';

  const LEVELS = [
    { key: 'easy', label: '簡單', size: 5, clueRate: 0.7 },
    { key: 'medium', label: '中等', size: 7, clueRate: 0.5 },
    { key: 'hard', label: '困難', size: 9, clueRate: 0.35 },
    { key: 'expert', label: '專家', size: 12, clueRate: 0.3 },
  ];

  const UNIT = 40; // 每格在 SVG 裡的邊長
  const PAD = 16;
  const NS = 'http://www.w3.org/2000/svg';
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // 邊的編號：水平邊 hId(r,c) 是格子 (r,c) 的上邊；垂直邊 vId(r,c) 是格子 (r,c) 的左邊
  function hId(n, r, c) { return r * n + c; }
  function vId(n, r, c) { return n * (n + 1) + r * (n + 1) + c; }
  function vtx(n, r, c) { return r * (n + 1) + c; }
  function edgeCount(n) { return 2 * n * (n + 1); }

  function endpoints(n, id) {
    const hCount = n * (n + 1);
    if (id < hCount) {
      const r = Math.floor(id / n);
      const c = id % n;
      return [vtx(n, r, c), vtx(n, r, c + 1)];
    }
    const k = id - hCount;
    const r = Math.floor(k / (n + 1));
    const c = k % (n + 1);
    return [vtx(n, r, c), vtx(n, r + 1, c)];
  }

  function cellEdges(n, r, c) {
    return [hId(n, r, c), hId(n, r + 1, c), vId(n, r, c), vId(n, r, c + 1)];
  }

  function inside(n, grid, r, c) {
    return r >= 0 && r < n && c >= 0 && c < n && grid[r * n + c];
  }

  // 區域的外框要是一條簡單封閉線：沒有對角相接（會讓線在角落交叉），也沒有洞
  function isValidRegion(n, grid) {
    for (let r = 1; r < n; r++) {
      for (let c = 1; c < n; c++) {
        const a = inside(n, grid, r - 1, c - 1);
        const b = inside(n, grid, r - 1, c);
        const d = inside(n, grid, r, c - 1);
        const e = inside(n, grid, r, c);
        if ((a && e && !b && !d) || (b && d && !a && !e)) return false;
      }
    }

    // 從區域外側出發走訪所有非區域的格子，若有走不到的就代表有洞
    const size = n + 2;
    const seen = new Array(size * size).fill(false);
    const queue = [0];
    seen[0] = true;
    while (queue.length) {
      const p = queue.pop();
      const r = Math.floor(p / size) - 1;
      const c = (p % size) - 1;
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < -1 || nr > n || nc < -1 || nc > n) continue;
        const idx = (nr + 1) * size + (nc + 1);
        if (seen[idx] || inside(n, grid, nr, nc)) continue;
        seen[idx] = true;
        queue.push(idx);
      }
    }

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!grid[r * n + c] && !seen[(r + 1) * size + c + 1]) return false;
      }
    }
    return true;
  }

  // 從一格開始隨機長大，每次只加入不會破壞「簡單封閉線」的格子
  function growRegion(n) {
    for (;;) {
      const grid = new Array(n * n).fill(false);
      const target = Math.floor(n * n * (0.35 + Math.random() * 0.2));
      grid[Math.floor(Math.random() * n * n)] = true;
      let count = 1;

      while (count < target) {
        const candidates = [];
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (grid[r * n + c]) continue;
            if (DIRS.some(([dr, dc]) => inside(n, grid, r + dr, c + dc))) candidates.push(r * n + c);
          }
        }
        let grown = false;
        for (const idx of shuffle(candidates)) {
          grid[idx] = true;
          if (isValidRegion(n, grid)) {
            grown = true;
            break;
          }
          grid[idx] = false;
        }
        if (!grown) break;
        count++;
      }

      if (count >= n * n * 0.3) return grid;
    }
  }

  function makePuzzle(level) {
    const n = level.size;
    const region = growRegion(n);

    // 區域內外相鄰的邊就是迴路
    const loop = new Array(edgeCount(n)).fill(false);
    for (let r = 0; r <= n; r++) {
      for (let c = 0; c < n; c++) {
        loop[hId(n, r, c)] = inside(n, region, r - 1, c) !== inside(n, region, r, c);
      }
    }
    for (let r = 0; r < n; r++) {
      for (let c = 0; c <= n; c++) {
        loop[vId(n, r, c)] = inside(n, region, r, c - 1) !== inside(n, region, r, c);
      }
    }

    const clues = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const count = cellEdges(n, r, c).filter((id) => loop[id]).length;
        clues.push(Math.random() < level.clueRate ? count : null);
      }
    }
    return { n, clues, loop };
  }

  // 檢查線條：每個提示的線數、每個交點最多兩條線、線條是否為單一封閉迴路
  function evaluate(n, clues, state) {
    const vCount = (n + 1) * (n + 1);
    const deg = new Array(vCount).fill(0);
    const adj = Array.from({ length: vCount }, () => []);
    for (let id = 0; id < state.length; id++) {
      if (state[id] !== 1) continue;
      const [a, b] = endpoints(n, id);
      deg[a]++;
      deg[b]++;
      adj[a].push(b);
      adj[b].push(a);
    }

    const vertexBad = new Set();
    deg.forEach((d, v) => {
      if (d > 2) vertexBad.add(v);
    });

    let clueOk = true;
    const clueStatus = clues.map((clue, i) => {
      if (clue === null) return '';
      const r = Math.floor(i / n);
      const c = i % n;
      const count = cellEdges(n, r, c).filter((id) => state[id] === 1).length;
      if (count !== clue) clueOk = false;
      if (count > clue) return 'bad';
      return count === clue ? 'ok' : '';
    });

    const touched = [];
    deg.forEach((d, v) => {
      if (d > 0) touched.push(v);
    });
    const degreeOk = touched.every((v) => deg[v] === 2);

    let connected = false;
    if (touched.length && degreeOk) {
      const seen = new Set([touched[0]]);
      const stack = [touched[0]];
      while (stack.length) {
        const v = stack.pop();
        for (const w of adj[v]) {
          if (!seen.has(w)) {
            seen.add(w);
            stack.push(w);
          }
        }
      }
      connected = seen.size === touched.length;
    }

    return {
      clueStatus,
      vertexBad,
      complete: touched.length > 0 && degreeOk && connected && clueOk,
    };
  }

  // 點擊判定的範圍：離格線多近（SVG 單位）才算點到那條線
  const TAP_RADIUS = 14;
  const HISTORY_LIMIT = 200;

  // 位置 (x,y) 最近的交點，回傳 [列, 欄]
  function nearestVertex(n, x, y) {
    const clamp = (v) => Math.min(n, Math.max(0, v));
    return [clamp(Math.round((y - PAD) / UNIT)), clamp(Math.round((x - PAD) / UNIT))];
  }

  // 兩個相鄰交點之間的邊
  function edgeBetween(n, r1, c1, r2, c2) {
    if (r1 === r2) return hId(n, r1, Math.min(c1, c2));
    return vId(n, Math.min(r1, r2), c1);
  }

  // 位置 (x,y) 在 TAP_RADIUS 內最近的邊，沒有就回傳 -1
  function nearestEdge(n, x, y) {
    let best = -1;
    let bestDist = TAP_RADIUS;
    for (let id = 0; id < edgeCount(n); id++) {
      const [a, b] = endpoints(n, id);
      const ax = PAD + (a % (n + 1)) * UNIT;
      const ay = PAD + Math.floor(a / (n + 1)) * UNIT;
      const bx = PAD + (b % (n + 1)) * UNIT;
      const by = PAD + Math.floor(b / (n + 1)) * UNIT;
      // 點到線段的距離
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (UNIT * UNIT)));
      const dist = Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)));
      if (dist < bestDist) {
        bestDist = dist;
        best = id;
      }
    }
    return best;
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs || {})) el.setAttribute(key, value);
    return el;
  }

  function isValidSave(data) {
    return Boolean(data) && data.puzzle && Array.isArray(data.puzzle.clues) &&
      Array.isArray(data.puzzle.loop) && Array.isArray(data.state) &&
      data.state.length === data.puzzle.loop.length;
  }

  function mount(root) {
    let level = LEVELS[0];
    let puzzle = null; // { n, clues, loop }
    let state = null; // 每條邊：0 空白、1 線、2 叉
    let done = false;
    let hints = 0;
    let hinted = new Set();
    let history = []; // 每次畫線、點擊、提示之前的 state 快照，供復原使用
    let stroke = null; // 進行中的拖曳：{ pointerId, cur: [列, 欄], mode, moved, tapEdge, before }
    let clueEls = [];
    let edgeEls = [];
    let dotEls = [];

    const timerEl = h('span');
    const timer = createTimer(timerEl);
    const hintEl = h('span');
    const msgEl = h('span', { class: 'msg' });
    const panelEl = h('div');
    const svg = svgEl('svg', { class: 'sl-board' });

    const levelChips = LEVELS.map((lv) =>
      h('button', { class: 'chip', onclick: () => newGame(lv) }, lv.label)
    );

    function pt(n, v) {
      const r = Math.floor(v / (n + 1));
      const c = v % (n + 1);
      return [PAD + c * UNIT, PAD + r * UNIT];
    }

    function buildBoard() {
      const n = puzzle.n;
      const size = n * UNIT + PAD * 2;
      svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
      svg.replaceChildren();

      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          svg.append(svgEl('rect', {
            class: 'grid',
            x: PAD + c * UNIT,
            y: PAD + r * UNIT,
            width: UNIT,
            height: UNIT,
          }));
        }
      }

      clueEls = puzzle.clues.map((clue, i) => {
        const r = Math.floor(i / n);
        const c = i % n;
        const t = svgEl('text', {
          class: 'clue',
          x: PAD + c * UNIT + UNIT / 2,
          y: PAD + r * UNIT + UNIT / 2,
        });
        t.textContent = clue === null ? '' : String(clue);
        svg.append(t);
        return t;
      });

      edgeEls = [];
      for (let id = 0; id < edgeCount(n); id++) {
        const [a, b] = endpoints(n, id);
        const [x1, y1] = pt(n, a);
        const [x2, y2] = pt(n, b);
        const mark = svgEl('text', { class: 'mark', x: (x1 + x2) / 2, y: (y1 + y2) / 2 });
        mark.textContent = '×';
        const g = svgEl('g', { class: 'edge s0' });
        g.append(svgEl('line', { class: 'vis', x1, y1, x2, y2 }), mark);
        svg.append(g);
        edgeEls[id] = g;
      }

      dotEls = [];
      for (let v = 0; v < (n + 1) * (n + 1); v++) {
        const [x, y] = pt(n, v);
        const dot = svgEl('circle', { class: 'dot', cx: x, cy: y, r: 3 });
        svg.append(dot);
        dotEls[v] = dot;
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
      state = data.state;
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

    function newGame(lv) {
      level = lv;
      const p = makePuzzle(level);
      setGame({ puzzle: p, state: new Array(edgeCount(p.n)).fill(0), hints: 0, hinted: [], elapsed: 0 });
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

    // 指標位置換算成 SVG 座標（手指、Apple Pencil、滑鼠都走這條路）
    function toSvgPoint(e) {
      const rect = svg.getBoundingClientRect();
      const box = svg.viewBox.baseVal;
      return [
        ((e.clientX - rect.left) * box.width) / rect.width,
        ((e.clientY - rect.top) * box.height) / rect.height,
      ];
    }

    // 拖曳經過的邊：第一條邊若已是線就進入擦除模式，否則進入畫線模式
    function applyStroke(id) {
      if (stroke.mode === null) stroke.mode = state[id] === 1 ? 'erase' : 'draw';
      if (stroke.mode === 'draw') state[id] = 1;
      else if (state[id] === 1) state[id] = 0;
    }

    function onPointerDown(e) {
      if (done || !puzzle || stroke) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      const [x, y] = toSvgPoint(e);
      stroke = {
        pointerId: e.pointerId,
        cur: nearestVertex(puzzle.n, x, y),
        mode: null,
        moved: false,
        tapEdge: nearestEdge(puzzle.n, x, y),
        before: state.slice(),
      };
      try {
        svg.setPointerCapture(e.pointerId);
      } catch (err) {
        // 沒有對應的指標（例如程式模擬的事件）時略過，拖曳仍可運作
      }
    }

    // 拖曳時沿著交點走：指標最近的交點改變，就把中間經過的邊畫上（或擦掉）
    function onPointerMove(e) {
      if (!stroke || e.pointerId !== stroke.pointerId || done) return;
      const n = puzzle.n;
      const [x, y] = toSvgPoint(e);
      const [tr, tc] = nearestVertex(n, x, y);
      let [r, c] = stroke.cur;
      while ((r !== tr || c !== tc) && !done) {
        let nr = r;
        let nc = c;
        if (Math.abs(tr - r) >= Math.abs(tc - c)) nr += Math.sign(tr - r);
        else nc += Math.sign(tc - c);
        applyStroke(edgeBetween(n, r, c, nr, nc));
        r = nr;
        c = nc;
        stroke.moved = true;
        render();
      }
      stroke.cur = [r, c];
    }

    // 放開：有拖曳就結算這一筆；沒有拖曳就當成「點一下」，依序切換 空白 → 線 → 叉
    function onPointerUp(e) {
      if (!stroke || e.pointerId !== stroke.pointerId) return;
      const s = stroke;
      stroke = null;
      if (!s.moved && e.type === 'pointerup' && s.tapEdge >= 0 && !done) {
        state[s.tapEdge] = (state[s.tapEdge] + 1) % 3;
        render();
      }
      commit(s.before);
    }

    function clearLines() {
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

    // 提示：補上一條應該是線、但還沒畫出來的邊。只要某條線不在解答裡，也會順便清除，
    // 清掉的數量會顯示在狀態列。解答不唯一，所以提示以產生時的迴路為準。
    function hint() {
      if (done) return;
      const missing = [];
      const wrong = [];
      state.forEach((s, id) => {
        if (puzzle.loop[id] && s !== 1) missing.push(id);
        if (!puzzle.loop[id] && s === 1) wrong.push(id);
      });
      if (!missing.length && !wrong.length) return;

      const before = state.slice();
      for (const id of wrong) state[id] = 0;
      if (missing.length) {
        const id = missing[Math.floor(Math.random() * missing.length)];
        state[id] = 1;
        hinted.add(id);
      }
      hints++;
      render();
      commit(before);
      if (!done && wrong.length) msgEl.textContent = `已清除 ${wrong.length} 條與解答不符的線`;
    }

    function render() {
      const result = evaluate(puzzle.n, puzzle.clues, state);
      edgeEls.forEach((g, id) => {
        g.setAttribute('class', `edge s${state[id]}${hinted.has(id) ? ' hint' : ''}`);
      });
      clueEls.forEach((t, i) => t.setAttribute('class', `clue ${result.clueStatus[i]}`));
      dotEls.forEach((d, v) => d.setAttribute('class', result.vertexBad.has(v) ? 'dot bad' : 'dot'));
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
    }

    root.replaceChildren(
      h('div', { class: 'toolbar' },
        h('div', { class: 'chips' }, ...levelChips),
        h('div', { class: 'chips' },
          h('button', { onclick: hint }, '提示'),
          h('button', { onclick: undo }, '復原'),
          h('button', { onclick: clearLines }, '清除線'),
          h('button', { onclick: () => newGame(level) }, '新局'),
          h('button', { onclick: () => openLeaderboard(GAME, TITLE, LEVELS) }, '排行榜'),
        ),
      ),
      h('div', { class: 'status' }, timerEl, hintEl, msgEl),
      h('p', { class: 'rules' }, '用手指、Apple Pencil 或滑鼠沿著點與點拖曳畫線；從已畫的線開始拖曳則是擦除。點一下格線會依序切換：空白 → 線 → 叉 → 空白。畫出的線要形成一個封閉迴路，且每個數字旁的線數必須等於數字。紅色表示有錯。'),
      panelEl,
      svg,
    );

    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('pointerup', onPointerUp);
    svg.addEventListener('pointercancel', onPointerUp);

    if (!resume()) newGame(LEVELS[0]);
    const autosave = setInterval(persist, 5000);

    return function destroy() {
      clearInterval(autosave);
      timer.stop();
      if (puzzle) persist();
    };
  }

  window.Slitherlink = { mount, makePuzzle, evaluate, growRegion };
})();
