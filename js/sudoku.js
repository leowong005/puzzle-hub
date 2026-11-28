// 數獨：產生只有一組解的題目，並提供填數、提示、存檔與排行榜
(function () {
  const { shuffle, createTimer, h, completionPanel, nextActions, openLeaderboard } = window.Common;
  const Store = window.Store;

  const GAME = 'sudoku';
  const SAVE_KEY = `save:${GAME}`;
  const TITLE = '數獨';

  const LEVELS = [
    { key: 'easy', label: '簡單', remove: 36 },
    { key: 'medium', label: '中等', remove: 46 },
    { key: 'hard', label: '困難', remove: 54 },
    { key: 'expert', label: '專家', remove: 58 }, // 約剩 25 格，生成約需 1 秒
  ];

  // 每格的邊框樣式：每 3 格加粗一條線，對應 3×3 宮
  const BASE = Array.from({ length: 81 }, (_, i) => {
    const row = Math.floor(i / 9);
    const col = i % 9;
    return 'cell' + (col % 3 === 2 && col < 8 ? ' cR' : '') + (row % 3 === 2 && row < 8 ? ' cB' : '');
  });

  // 每格的「同行、同列、同宮」其他格子，填入數字時用來清除筆記
  const PEERS = Array.from({ length: 81 }, (_, i) => {
    const row = Math.floor(i / 9);
    const col = i % 9;
    const set = new Set();
    for (let k = 0; k < 9; k++) {
      set.add(row * 9 + k);
      set.add(k * 9 + col);
    }
    for (let r = row - (row % 3); r < row - (row % 3) + 3; r++) {
      for (let c = col - (col % 3); c < col - (col % 3) + 3; c++) set.add(r * 9 + c);
    }
    set.delete(i);
    return [...set];
  });

  function canPlace(grid, index, value) {
    const row = Math.floor(index / 9);
    const col = index % 9;
    for (let k = 0; k < 9; k++) {
      if (grid[row * 9 + k] === value) return false;
      if (grid[k * 9 + col] === value) return false;
    }
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (grid[(boxRow + r) * 9 + boxCol + c] === value) return false;
      }
    }
    return true;
  }

  // 數解的數量，數到 limit 就停止，用來確認題目只有一組解。
  // 每次挑候選數最少的空格來填，剪枝效果好，挖空時也不會太慢。
  function countSolutions(grid, limit) {
    let best = -1;
    let bestCandidates = null;
    for (let i = 0; i < 81; i++) {
      if (grid[i]) continue;
      const candidates = [];
      for (let v = 1; v <= 9; v++) {
        if (canPlace(grid, i, v)) candidates.push(v);
      }
      if (best === -1 || candidates.length < bestCandidates.length) {
        best = i;
        bestCandidates = candidates;
        if (candidates.length <= 1) break;
      }
    }
    if (best === -1) return 1;

    let count = 0;
    for (const v of bestCandidates) {
      if (count >= limit) break;
      grid[best] = v;
      count += countSolutions(grid, limit - count);
      grid[best] = 0;
    }
    return count;
  }

  function fillGrid(grid) {
    const index = grid.indexOf(0);
    if (index === -1) return true;
    for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
      if (canPlace(grid, index, v)) {
        grid[index] = v;
        if (fillGrid(grid)) return true;
        grid[index] = 0;
      }
    }
    return false;
  }

  // 先產生完整解，再隨機挖空；挖掉後若解不再唯一就放回去
  function makePuzzle(level) {
    const solution = new Array(81).fill(0);
    fillGrid(solution);

    const puzzle = solution.slice();
    let removed = 0;
    for (const i of shuffle([...Array(81).keys()])) {
      if (removed >= level.remove) break;
      const backup = puzzle[i];
      puzzle[i] = 0;
      if (countSolutions(puzzle.slice(), 2) === 1) removed++;
      else puzzle[i] = backup;
    }
    return { puzzle, solution };
  }

  function isValidSave(data) {
    const is81 = (a) => Array.isArray(a) && a.length === 81;
    return Boolean(data) && is81(data.puzzle) && is81(data.solution) && is81(data.values);
  }

  function mount(root) {
    let level = LEVELS[0];
    let game = null; // { puzzle, solution, values, notes }；notes 每格一個位元遮罩，第 n 位代表數字 n
    let selected = -1;
    let done = false;
    let showErrors = false;
    let notesMode = false;
    let hints = 0;
    let hinted = new Set();
    let history = []; // 每次填數、筆記、提示之前的 { values, notes } 快照，供復原使用

    const timerEl = h('span');
    const timer = createTimer(timerEl);
    const hintEl = h('span');
    const msgEl = h('span', { class: 'msg' });
    const panelEl = h('div');

    const boardEl = h('div', { class: 'board sudoku' });
    const cells = [];
    for (let i = 0; i < 81; i++) {
      const cell = h('div', { class: BASE[i], onclick: () => select(i) });
      cells.push(cell);
      boardEl.append(cell);
    }

    const levelChips = LEVELS.map((lv) =>
      h('button', { class: 'chip', onclick: () => newGame(lv) }, lv.label)
    );

    const pad = h('div', { class: 'pad' });
    for (let n = 1; n <= 9; n++) {
      pad.append(h('button', { onclick: () => input(n) }, String(n)));
    }
    pad.append(h('button', { onclick: () => input(0) }, '⌫'));

    const notesBtn = h('button', { class: 'chip', onclick: () => toggleNotes() }, '筆記');

    function toggleNotes() {
      notesMode = !notesMode;
      notesBtn.classList.toggle('active', notesMode);
      pad.classList.toggle('notes-mode', notesMode);
    }

    function persist() {
      if (!game || done) {
        Store.remove(SAVE_KEY);
        return;
      }
      Store.write(SAVE_KEY, {
        level: level.key,
        puzzle: game.puzzle,
        solution: game.solution,
        values: game.values,
        notes: game.notes,
        hints,
        hinted: [...hinted],
        elapsed: timer.elapsed(),
      });
    }

    function setGame(data) {
      game = { puzzle: data.puzzle, solution: data.solution, values: data.values, notes: data.notes };
      hints = data.hints;
      hinted = new Set(data.hinted);
      history = [];
      selected = -1;
      done = false;
      showErrors = false;
      msgEl.textContent = '';
      panelEl.replaceChildren();
      levelChips.forEach((chip, i) => chip.classList.toggle('active', LEVELS[i] === level));
      timer.restore(data.elapsed);
      timer.start();
      render();
      persist();
    }

    function newGame(lv) {
      level = lv;
      const { puzzle, solution } = makePuzzle(level);
      setGame({
        puzzle,
        solution,
        values: puzzle.slice(),
        notes: new Array(81).fill(0),
        hints: 0,
        hinted: [],
        elapsed: 0,
      });
    }

    function resume() {
      const data = Store.read(SAVE_KEY, null);
      if (!isValidSave(data)) return false;
      level = LEVELS.find((lv) => lv.key === data.level) || LEVELS[0];
      setGame({
        puzzle: data.puzzle,
        solution: data.solution,
        values: data.values,
        notes: Array.isArray(data.notes) && data.notes.length === 81 ? data.notes : new Array(81).fill(0),
        hints: data.hints || 0,
        hinted: data.hinted || [],
        elapsed: data.elapsed || 0,
      });
      return true;
    }

    function select(i) {
      if (done) return;
      selected = i;
      render();
    }

    function remember() {
      history.push({ values: game.values.slice(), notes: game.notes.slice() });
      if (history.length > 200) history.shift();
    }

    function undo() {
      if (done || !history.length) return;
      const snapshot = history.pop();
      game.values = snapshot.values;
      game.notes = snapshot.notes;
      showErrors = false;
      render();
      persist();
    }

    // 填入數字：清掉這格的筆記，並把同行、同列、同宮其他格的同一個數字筆記移除
    function setValue(i, n) {
      game.values[i] = n;
      game.notes[i] = 0;
      for (const p of PEERS[i]) game.notes[p] &= ~(1 << n);
    }

    function input(n) {
      if (done || selected < 0 || game.puzzle[selected]) return;
      const i = selected;
      if (n === 0) {
        // 清除：有數字就清數字，沒有就清筆記
        if (!game.values[i] && !game.notes[i]) return;
        remember();
        if (game.values[i]) game.values[i] = 0;
        else game.notes[i] = 0;
      } else if (notesMode) {
        if (game.values[i]) return;
        remember();
        game.notes[i] ^= 1 << n;
      } else {
        if (game.values[i] === n) return;
        remember();
        setValue(i, n);
      }
      showErrors = false;
      render();
      persist();
    }

    // 依目前盤面，幫每個空格填入所有還可能的候選數字
    function fillCandidates() {
      if (done) return;
      remember();
      for (let i = 0; i < 81; i++) {
        if (game.values[i]) continue;
        let mask = 0;
        for (let n = 1; n <= 9; n++) {
          if (canPlace(game.values, i, n)) mask |= 1 << n;
        }
        game.notes[i] = mask;
      }
      render();
      persist();
    }

    // 提示：填入一格正確答案。優先用選取的格子，否則隨機挑一個還沒填對的格子
    function hint() {
      if (done) return;
      const candidates = [];
      for (let i = 0; i < 81; i++) {
        if (!game.puzzle[i] && game.values[i] !== game.solution[i]) candidates.push(i);
      }
      if (!candidates.length) return;
      const i = candidates.includes(selected)
        ? selected
        : candidates[Math.floor(Math.random() * candidates.length)];
      remember();
      setValue(i, game.solution[i]);
      hinted.add(i);
      hints++;
      render();
      persist();
    }

    function move(dr, dc) {
      const base = Math.max(selected, 0);
      const r = Math.min(8, Math.max(0, Math.floor(base / 9) + dr));
      const c = Math.min(8, Math.max(0, (base % 9) + dc));
      select(r * 9 + c);
    }

    function onKey(e) {
      if (!game || e.target instanceof HTMLInputElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if (/^[1-9]$/.test(e.key)) input(Number(e.key));
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') input(0);
      else if (e.key === 'n' || e.key === 'N') toggleNotes();
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1, 0); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(1, 0); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); move(0, -1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); move(0, 1); }
    }

    // 筆記以 3×3 小格顯示，數字 1–9 各佔固定位置
    function notesGrid(mask) {
      const el = h('div', { class: 'notes' });
      for (let n = 1; n <= 9; n++) {
        el.append(h('span', {}, mask & (1 << n) ? String(n) : ''));
      }
      return el;
    }

    function render() {
      if (!game) return;
      const sel = selected;
      const selRow = Math.floor(sel / 9);
      const selCol = sel % 9;
      const selVal = sel >= 0 ? game.values[sel] : 0;

      for (let i = 0; i < 81; i++) {
        const row = Math.floor(i / 9);
        const col = i % 9;
        const v = game.values[i];
        const extra = [];
        if (game.puzzle[i]) extra.push('given');
        if (hinted.has(i) && v === game.solution[i]) extra.push('hint');
        if (sel >= 0) {
          if (i === sel) extra.push('sel');
          else if (
            row === selRow ||
            col === selCol ||
            (Math.floor(row / 3) === Math.floor(selRow / 3) && Math.floor(col / 3) === Math.floor(selCol / 3))
          ) extra.push('related');
          if (selVal && v === selVal) extra.push('same');
        }
        if (showErrors && v && v !== game.solution[i]) extra.push('wrong');
        cells[i].className = [BASE[i], ...extra].join(' ');
        if (v) {
          cells[i].textContent = String(v);
        } else if (game.notes[i]) {
          cells[i].replaceChildren(notesGrid(game.notes[i]));
        } else {
          cells[i].textContent = '';
        }
      }

      hintEl.textContent = `提示 ${hints} 次`;

      const finished = game.values.every((v, i) => v === game.solution[i]);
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
          notesBtn,
          h('button', { onclick: fillCandidates }, '填入候選'),
          h('button', { onclick: () => { showErrors = true; render(); } }, '檢查'),
          h('button', { onclick: () => newGame(level) }, '新局'),
          h('button', { onclick: () => openLeaderboard(GAME, TITLE, LEVELS) }, '排行榜'),
        ),
      ),
      h('div', { class: 'status' }, timerEl, hintEl, msgEl),
      h('p', { class: 'rules' }, '點格子後用數字鍵或下方按鈕填入。每行、每列、每個粗線框的 3×3 宮都要有 1–9。開啟「筆記」（鍵盤 N）後，按數字會在格子裡標記候選數字，再按一次取消；「填入候選」會依目前盤面幫所有空格標好候選。'),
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
      if (game) persist();
      document.removeEventListener('keydown', onKey);
    };
  }

  window.Sudoku = { mount, makePuzzle, countSolutions };
})();
