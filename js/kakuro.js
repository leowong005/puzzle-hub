// 數織（Kakuro）：隨機產生題目，玩家依橫豎總和與不重複規則填數，並提供提示、存檔與排行榜
(function () {
  const { shuffle, createTimer, h, completionPanel, nextActions, openLeaderboard } = window.Common;
  const Store = window.Store;

  const GAME = 'kakuro';
  const SAVE_KEY = `save:${GAME}`;
  const TITLE = '數織';

  const LEVELS = [
    { key: 'easy', label: '簡單', size: 6 },
    { key: 'medium', label: '中等', size: 8 },
    { key: 'hard', label: '困難', size: 10 },
    { key: 'expert', label: '專家', size: 12 },
  ];

  // 隨機決定白格位置，並把橫或豎只剩 1 格的白格改成黑格（每段至少 2 格）
  function randomLayout(size) {
    const white = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) row.push(r > 0 && c > 0 && Math.random() < 0.72);
      white.push(row);
    }

    // 一段最多 9 格（1–9 不重複），太長的就在中間隨機打斷一格
    function splitLongRuns(cellAt, setCell) {
      let split = false;
      for (let line = 0; line < size; line++) {
        let start = -1;
        for (let k = 0; k <= size; k++) {
          if (k < size && cellAt(line, k)) {
            if (start < 0) start = k;
            continue;
          }
          if (start >= 0 && k - start > 9) {
            setCell(line, start + 1 + Math.floor(Math.random() * (k - start - 2)));
            split = true;
          }
          start = -1;
        }
      }
      return split;
    }

    let changed = true;
    while (changed) {
      changed = splitLongRuns(
        (r, c) => white[r][c],
        (r, c) => { white[r][c] = false; },
      );
      changed = splitLongRuns(
        (c, r) => white[r][c],
        (c, r) => { white[r][c] = false; },
      ) || changed;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!white[r][c]) continue;
          let across = 1;
          for (let k = c - 1; k >= 0 && white[r][k]; k--) across++;
          for (let k = c + 1; k < size && white[r][k]; k++) across++;
          let down = 1;
          for (let k = r - 1; k >= 0 && white[k][c]; k--) down++;
          for (let k = r + 1; k < size && white[k][c]; k++) down++;
          if (across < 2 || down < 2) {
            white[r][c] = false;
            changed = true;
          }
        }
      }
    }
    return white;
  }

  // 回溯填數：同一段橫列或直列內數字都不能重複
  function fillDigits(white, size) {
    const cells = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (white[r][c]) cells.push([r, c]);
      }
    }
    const val = Array.from({ length: size }, () => Array(size).fill(0));
    let budget = 20000;

    function ok(r, c, v) {
      for (let k = c - 1; k >= 0 && white[r][k]; k--) if (val[r][k] === v) return false;
      for (let k = c + 1; k < size && white[r][k]; k++) if (val[r][k] === v) return false;
      for (let k = r - 1; k >= 0 && white[k][c]; k--) if (val[k][c] === v) return false;
      for (let k = r + 1; k < size && white[k][c]; k++) if (val[k][c] === v) return false;
      return true;
    }

    function place(p) {
      if (p === cells.length) return true;
      if (--budget < 0) return false;
      const [r, c] = cells[p];
      for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
        if (ok(r, c, v)) {
          val[r][c] = v;
          if (place(p + 1)) return true;
          val[r][c] = 0;
        }
      }
      return false;
    }

    return place(0) ? val : null;
  }

  // 把版面與數字轉成題目：每個黑格記錄右邊（橫）與下方（豎）的總和提示，並保留解答
  function buildPuzzle(white, val, size) {
    const cells = [];
    const solution = new Array(size * size).fill(0);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        cells.push({ black: !white[r][c], right: 0, down: 0 });
        if (white[r][c]) solution[r * size + c] = val[r][c];
      }
    }

    const runs = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (white[r][c]) continue;
        const cell = cells[r * size + c];

        if (c + 1 < size && white[r][c + 1]) {
          const idx = [];
          for (let k = c + 1; k < size && white[r][k]; k++) idx.push(r * size + k);
          const sum = idx.reduce((s, i) => s + solution[i], 0);
          cell.right = sum;
          runs.push({ idx, sum });
        }

        if (r + 1 < size && white[r + 1][c]) {
          const idx = [];
          for (let k = r + 1; k < size && white[k][c]; k++) idx.push(k * size + c);
          const sum = idx.reduce((s, i) => s + solution[i], 0);
          cell.down = sum;
          runs.push({ idx, sum });
        }
      }
    }

    const cellRuns = Array.from({ length: size * size }, () => []);
    runs.forEach((run, ri) => run.idx.forEach((i) => cellRuns[i].push(ri)));

    return { size, cells, runs, cellRuns, solution };
  }

  // COMBOS[長度][總和] = 所有「不重複數字組合」，每個組合用 9 位元遮罩表示（第 d-1 位代表數字 d）
  const COMBOS = (() => {
    const table = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
    for (let mask = 1; mask < 512; mask++) {
      let count = 0;
      let sum = 0;
      for (let d = 1; d <= 9; d++) {
        if (mask & (1 << (d - 1))) {
          count++;
          sum += d;
        }
      }
      table[count][sum].push(mask);
    }
    return table;
  })();

  function popcount(m) {
    let c = 0;
    for (; m; m &= m - 1) c++;
    return c;
  }

  // 單一位元遮罩對應的數字
  function digitOf(m) {
    return 32 - Math.clz32(m);
  }

  // 解題器：用「每段可用的數字組合」做約束傳播，再挑候選最少的格子分支。
  // givens 是已經固定的數字（沒有就是 0）。最多找 limit 組解並回傳。
  // budget 是最多允許的搜尋節點數；超過就放棄並回傳 null（用來避開特別難證明唯一的版面）
  function solve(model, givens, limit, budget = Infinity) {
    const { size, cells, runs } = model;
    const total = size * size;
    const solutions = [];
    let nodes = 0;
    let aborted = false;

    function propagate(cand) {
      let changed = true;
      while (changed) {
        changed = false;
        for (const run of runs) {
          let used = 0;
          let fixedSum = 0;
          let free = 0;
          for (const i of run.idx) {
            const m = cand[i];
            if (m === 0) return false;
            if ((m & (m - 1)) === 0) {
              if (used & m) return false; // 同一段出現重複數字
              used |= m;
              fixedSum += digitOf(m);
            } else {
              free++;
            }
          }

          const remain = run.sum - fixedSum;
          if (free === 0) {
            if (remain !== 0) return false;
            continue;
          }
          if (remain < 0 || remain > 45) return false;

          // 剩下的空格只能用「與已確定數字不衝突」的組合裡出現的數字
          let allowed = 0;
          for (const combo of COMBOS[free][remain]) {
            if ((combo & used) === 0) allowed |= combo;
          }
          for (const i of run.idx) {
            const m = cand[i];
            if ((m & (m - 1)) === 0) continue;
            const next = m & allowed & ~used;
            if (next === 0) return false;
            if (next !== m) {
              cand[i] = next;
              changed = true;
            }
          }
        }
      }
      return true;
    }

    function search(cand) {
      if (aborted) return;
      if (++nodes > budget) {
        aborted = true;
        return;
      }
      if (!propagate(cand)) return;

      let best = -1;
      let bestCount = 10;
      for (let i = 0; i < total; i++) {
        const m = cand[i];
        if (m && (m & (m - 1)) !== 0) {
          const c = popcount(m);
          if (c < bestCount) {
            best = i;
            bestCount = c;
          }
        }
      }

      if (best === -1) {
        solutions.push(Array.from(cand, (m) => (m ? digitOf(m) : 0)));
        return;
      }
      for (let d = 1; d <= 9 && solutions.length < limit && !aborted; d++) {
        const bit = 1 << (d - 1);
        if (!(cand[best] & bit)) continue;
        const next = cand.slice();
        next[best] = bit;
        search(next);
      }
    }

    const start = new Int16Array(total);
    for (let i = 0; i < total; i++) {
      if (cells[i].black) continue;
      start[i] = givens[i] ? 1 << (givens[i] - 1) : 511;
    }
    search(start);
    return aborted ? null : solutions;
  }

  const SOLVE_BUDGET = 3000;

  // 若題目還有別組解，就把「兩組解不同的格子」其中一格直接給出正確數字，重複到只剩一組解。
  // 需要給的數字超過 maxGivens 就放棄（回傳 null），由呼叫端換一個版面重來。
  function addGivens(model, maxGivens) {
    const givens = new Array(model.size * model.size).fill(0);
    for (;;) {
      const found = solve(model, givens, 2, SOLVE_BUDGET);
      if (!found) return null;
      const alt = found.find((s) => s.some((d, i) => d !== model.solution[i]));
      if (!alt) return givens;
      if (givens.filter(Boolean).length >= maxGivens) return null;

      const diff = [];
      alt.forEach((d, i) => {
        if (d !== model.solution[i]) diff.push(i);
      });
      const i = diff[Math.floor(Math.random() * diff.length)];
      givens[i] = model.solution[i];
    }
  }

  // 後來給的數字可能讓先前給的變成多餘：逐一試著拿掉，拿掉後仍然唯一就不要了
  function trimGivens(model, givens) {
    for (const i of shuffle(givens.map((g, idx) => (g ? idx : -1)).filter((idx) => idx >= 0))) {
      const digit = givens[i];
      givens[i] = 0;
      const found = solve(model, givens, 2, SOLVE_BUDGET);
      if (!found || found.length > 1) givens[i] = digit;
    }
    return givens;
  }

  // 產生保證只有一組解的題目：必要時會預先給幾個數字
  function generate(size) {
    for (;;) {
      const white = randomLayout(size);
      const whiteCount = white.flat().filter(Boolean).length;
      if (whiteCount < size * size * 0.3) continue;
      const val = fillDigits(white, size);
      if (!val) continue;
      const model = buildPuzzle(white, val, size);
      const givens = addGivens(model, Math.ceil(whiteCount * 0.3));
      if (givens) {
        model.givens = trimGivens(model, givens);
        return model;
      }
    }
  }

  // 找出違規的白格：段內重複、已填數字超過總和、或整段填滿後總和不對
  function findConflicts(model, values) {
    const bad = new Set();
    for (const run of model.runs) {
      const filled = run.idx.map((i) => values[i]).filter(Boolean);
      const sum = filled.reduce((s, v) => s + v, 0);
      const duplicated = new Set(filled).size !== filled.length;
      const complete = filled.length === run.idx.length;
      if (duplicated || sum > run.sum || (complete && sum !== run.sum)) {
        for (const i of run.idx) if (values[i]) bad.add(i);
      }
    }
    return bad;
  }

  function isValidSave(data) {
    // 舊版存檔沒有 givens（題目不保證唯一解），直接略過，改開新局
    return Boolean(data) && data.model && Array.isArray(data.model.cells) &&
      Array.isArray(data.model.solution) && Array.isArray(data.model.givens) &&
      Array.isArray(data.values);
  }

  function mount(root) {
    let level = LEVELS[0];
    let model = null;
    let values = null;
    let selected = -1;
    let done = false;
    let hints = 0;
    let hinted = new Set();
    let history = []; // 每次填數、提示之前的數字快照，供復原使用
    let cellEls = [];

    const timerEl = h('span');
    const timer = createTimer(timerEl);
    const hintEl = h('span');
    const msgEl = h('span', { class: 'msg' });
    const panelEl = h('div');
    const boardEl = h('div', { class: 'board kakuro' });

    const levelChips = LEVELS.map((lv) =>
      h('button', { class: 'chip', onclick: () => newGame(lv) }, lv.label)
    );

    const pad = h('div', { class: 'pad' });
    for (let n = 1; n <= 9; n++) {
      pad.append(h('button', { onclick: () => input(n) }, String(n)));
    }
    pad.append(h('button', { onclick: () => input(0) }, '⌫'));

    function buildBoard() {
      boardEl.replaceChildren();
      boardEl.style.gridTemplateColumns = `repeat(${model.size}, 1fr)`;
      cellEls = model.cells.map((cell, i) => {
        const el = h('div', { class: 'cell', onclick: () => select(i) });
        if (cell.black) {
          el.className = 'cell black';
          if (cell.right) el.append(h('span', { class: 'clue-r' }, String(cell.right)));
          if (cell.down) el.append(h('span', { class: 'clue-d' }, String(cell.down)));
        } else {
          el.classList.add('white');
        }
        boardEl.append(el);
        return el;
      });
    }

    function persist() {
      if (!model || done) {
        Store.remove(SAVE_KEY);
        return;
      }
      Store.write(SAVE_KEY, {
        level: level.key,
        model,
        values,
        hints,
        hinted: [...hinted],
        elapsed: timer.elapsed(),
      });
    }

    function setGame(data) {
      model = data.model;
      values = data.values;
      hints = data.hints;
      hinted = new Set(data.hinted);
      history = [];
      selected = -1;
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
      const m = generate(level.size);
      setGame({ model: m, values: m.givens.slice(), hints: 0, hinted: [], elapsed: 0 });
    }

    function resume() {
      const data = Store.read(SAVE_KEY, null);
      if (!isValidSave(data)) return false;
      level = LEVELS.find((lv) => lv.key === data.level) || LEVELS[0];
      setGame({
        model: data.model,
        values: data.values,
        hints: data.hints || 0,
        hinted: data.hinted || [],
        elapsed: data.elapsed || 0,
      });
      return true;
    }

    function select(i) {
      if (done || model.cells[i].black) return;
      selected = i;
      render();
    }

    function remember() {
      history.push(values.slice());
      if (history.length > 200) history.shift();
    }

    function undo() {
      if (done || !history.length) return;
      values = history.pop();
      msgEl.textContent = '';
      render();
      persist();
    }

    function input(n) {
      if (done || selected < 0 || model.givens[selected] || values[selected] === n) return;
      remember();
      values[selected] = n;
      render();
      persist();
    }

    // 提示：填入一格正確答案。題目只有一組解，所以直接用解答即可。
    // 優先用選取的格子，否則隨機挑一個還沒填對的格子
    function hint() {
      if (done) return;
      const sol = model.solution;
      const wrong = [];
      model.cells.forEach((cell, i) => {
        if (!cell.black && values[i] !== sol[i]) wrong.push(i);
      });
      if (!wrong.length) return;

      remember();
      const target = wrong.includes(selected)
        ? selected
        : wrong[Math.floor(Math.random() * wrong.length)];
      values[target] = sol[target];
      hinted.add(target);
      hints++;
      render();
      persist();
    }

    function move(dr, dc) {
      const size = model.size;
      const base = Math.max(selected, 0);
      let r = Math.floor(base / size) + dr;
      let c = (base % size) + dc;
      while (r >= 0 && r < size && c >= 0 && c < size) {
        if (!model.cells[r * size + c].black) {
          select(r * size + c);
          return;
        }
        r += dr;
        c += dc;
      }
    }

    function onKey(e) {
      if (!model || e.target instanceof HTMLInputElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if (/^[1-9]$/.test(e.key)) input(Number(e.key));
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') input(0);
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1, 0); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(1, 0); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); move(0, -1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); move(0, 1); }
    }

    function render() {
      if (!model) return;
      const bad = findConflicts(model, values);
      const related = new Set();
      if (selected >= 0) {
        for (const ri of model.cellRuns[selected]) {
          model.runs[ri].idx.forEach((i) => related.add(i));
        }
      }

      model.cells.forEach((cell, i) => {
        if (cell.black) return;
        const extra = [];
        if (model.givens[i]) extra.push('given');
        if (i === selected) extra.push('sel');
        else if (related.has(i)) extra.push('related');
        if (hinted.has(i) && values[i] === model.solution[i]) extra.push('hint');
        if (bad.has(i)) extra.push('bad');
        cellEls[i].className = ['cell', 'white', ...extra].join(' ');
        cellEls[i].textContent = values[i] ? String(values[i]) : '';
      });

      hintEl.textContent = `提示 ${hints} 次`;

      const finished = model.cells.every((cell, i) => cell.black || values[i]) && bad.size === 0;
      if (finished && !done) finish();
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
          h('button', { onclick: () => newGame(level) }, '新局'),
          h('button', { onclick: () => openLeaderboard(GAME, TITLE, LEVELS) }, '排行榜'),
        ),
      ),
      h('div', { class: 'status' }, timerEl, hintEl, msgEl),
      h('p', { class: 'rules' }, '白格填入 1–9。黑格內的數字是提示：右上為橫向總和，左下為直向總和。同一段內數字不可重複，紅色表示有衝突。每題只有一組解；粗體的數字是題目已經給的，不能更改。'),
      panelEl,
      boardEl,
      pad,
    );

    document.addEventListener('keydown', onKey);
    if (!resume()) newGame(LEVELS[0]);
    const autosave = setInterval(persist, 5000);

    return function destroy() {
      clearInterval(autosave);
      timer.stop();
      if (model) persist();
      document.removeEventListener('keydown', onKey);
    };
  }

  window.Kakuro = { mount, randomLayout, fillDigits, buildPuzzle, findConflicts, generate, solve };
})();
