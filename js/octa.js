// 數圈（Octacube）：中央十字的「內井」有 6 個面（1–4 各一次）與 6 個環（1–4 各兩次）；
// 進階盤再加上 8×8 的每列、每行、四個角區與井邊區（1–4 各兩次）。規則與解題在 octa-core.js。
(function () {
  const { createTimer, h, completionPanel, nextActions, openLeaderboard } = window.Common;
  const Store = window.Store;
  const Core = window.OctaCore;

  const GAME = 'octa';
  const SAVE_KEY = `save:${GAME}`;
  const TITLE = '數圈';

  // keep 是提示數的目標（挖到這個數字就停，挖不動就是精簡題）；logic 表示題目不用猜就能解開
  const LEVELS = [
    { key: 'well', label: '基礎', mode: 'well', keep: 0, logic: true }, // 只有內井 24 格
    { key: 'easy', label: '簡單', mode: 'full', keep: 30, logic: true },
    { key: 'medium', label: '中等', mode: 'full', keep: 22, logic: true },
    { key: 'hard', label: '困難', mode: 'full', keep: 17, logic: false },
    { key: 'expert', label: '專家', mode: 'full', keep: 0, logic: false }, // 精簡到約 12 格提示
  ];

  // 每格的外觀：區的底色、粗線（和不同區或盤外相鄰的邊）；淡細線由 CSS 預設畫在右邊與下邊
  function baseClasses(L) {
    const { size, active, region, face, block } = L;
    const has = (r, c) => r >= 0 && r < size && c >= 0 && c < size && active[r * size + c];
    return Array.from({ length: L.total }, (_, i) => {
      if (!active[i]) return 'cell void';
      const r = Math.floor(i / size);
      const c = i % size;
      const sameBlock = (rr, cc) => has(rr, cc) && block[rr * size + cc] === block[i];
      const cls = ['cell', `rg-${region[i]}`];
      if (face[i] === 5) cls.push('out');
      if (!sameBlock(r, c + 1)) cls.push('tR');
      if (!sameBlock(r + 1, c)) cls.push('tB');
      if (!has(r - 1, c)) cls.push('tT');
      if (!has(r, c - 1)) cls.push('tL');
      return cls.join(' ');
    });
  }

  function isValidSave(data) {
    if (!data) return false;
    const lv = LEVELS.find((l) => l.key === data.level);
    if (!lv) return false;
    const L = Core.layout(lv.mode);
    const okArr = (a, allowZero) =>
      Array.isArray(a) && a.length === L.total &&
      a.every((v, i) => (L.active[i] ? Number.isInteger(v) && v >= (allowZero ? 0 : 1) && v <= 4 : v === 0));
    return okArr(data.puzzle, true) && okArr(data.values, true) && okArr(data.solution, false) && Core.isSolved(L, data.solution);
  }

  function mount(root) {
    let level = LEVELS[0];
    let L = Core.layout(level.mode);
    let base = baseClasses(L);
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
    const infoEl = h('p', { class: 'octa-info' });

    const boardEl = h('div', { class: 'board octa' });
    let cells = [];

    function buildBoard() {
      boardEl.style.setProperty('--size', String(L.size));
      boardEl.classList.toggle('well', level.mode === 'well');
      cells = [];
      for (let i = 0; i < L.total; i++) {
        const cell = h('div', { class: base[i] });
        if (L.active[i]) cell.addEventListener('click', () => select(i));
        cells.push(cell);
      }
      boardEl.replaceChildren(...cells);
    }

    const levelChips = LEVELS.map((lv) =>
      h('button', { class: 'chip', onclick: () => newGame(lv) }, lv.label)
    );

    const pad = h('div', { class: 'pad octa-pad' });
    for (let n = 1; n <= 4; n++) pad.append(h('button', { onclick: () => input(n) }, String(n)));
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
      L = Core.layout(level.mode);
      base = baseClasses(L);
      buildBoard();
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
      const { puzzle, solution } = Core.makePuzzle(level.mode, level.keep, level.logic);
      const total = Core.layout(level.mode).total;
      setGame({
        puzzle,
        solution,
        values: puzzle.slice(),
        notes: new Array(total).fill(0),
        hints: 0,
        hinted: [],
        elapsed: 0,
      });
    }

    function resume() {
      const data = Store.read(SAVE_KEY, null);
      if (!isValidSave(data)) return false;
      level = LEVELS.find((lv) => lv.key === data.level);
      const total = Core.layout(level.mode).total;
      setGame({
        puzzle: data.puzzle,
        solution: data.solution,
        values: data.values,
        notes: Array.isArray(data.notes) && data.notes.length === total ? data.notes : new Array(total).fill(0),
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

    // 填入數字：清掉這格的筆記；某個組裡這個數字已經填滿（面 1 次、環與區 2 次）時，把同組其他格的這個筆記移除
    function setValue(i, n) {
      game.values[i] = n;
      game.notes[i] = 0;
      for (const gi of L.cellGroups[i]) {
        const g = L.groups[gi];
        if (g.cells.filter((c) => game.values[c] === n).length < g.cap) continue;
        for (const c of g.cells) game.notes[c] &= ~(1 << n);
      }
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
      game.notes = Core.candidates(L, game.values);
      render();
      persist();
    }

    // 提示：填入一格正確答案。優先用選取的格子，否則隨機挑一個還沒填對的格子
    function hint() {
      if (done) return;
      const candidates = [];
      for (const i of L.cells) {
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

    // 方向鍵：往該方向走到下一個有格子的位置（內井的角落是空的，會跳過）
    function move(dr, dc) {
      if (selected < 0) { select(L.cells[0]); return; }
      let r = Math.floor(selected / L.size) + dr;
      let c = (selected % L.size) + dc;
      while (r >= 0 && r < L.size && c >= 0 && c < L.size) {
        if (L.active[r * L.size + c]) { select(r * L.size + c); return; }
        r += dr;
        c += dc;
      }
    }

    function onKey(e) {
      if (!game || e.target instanceof HTMLInputElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if (/^[1-4]$/.test(e.key)) input(Number(e.key));
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') input(0);
      else if (e.key === 'n' || e.key === 'N') toggleNotes();
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1, 0); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(1, 0); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); move(0, -1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); move(0, 1); }
    }

    // 筆記以 2×2 小格顯示，數字 1–4 各佔固定位置
    function notesGrid(mask) {
      const el = h('div', { class: 'notes' });
      for (let n = 1; n <= 4; n++) {
        el.append(h('span', {}, mask & (1 << n) ? String(n) : ''));
      }
      return el;
    }

    function render() {
      if (!game) return;
      const sel = selected;
      const selVal = sel >= 0 ? game.values[sel] : 0;
      // 選取格所在的組：面、列、行、區用藍色提示，環用橘色提示
      const plain = new Set();
      const ring = new Set();
      if (sel >= 0) {
        for (const gi of L.cellGroups[sel]) {
          const g = L.groups[gi];
          for (const c of g.cells) (g.kind === 'ring' ? ring : plain).add(c);
        }
      }

      for (const i of L.cells) {
        const v = game.values[i];
        const extra = [];
        if (game.puzzle[i]) extra.push('given');
        if (hinted.has(i) && v === game.solution[i]) extra.push('hint');
        if (sel >= 0) {
          if (i === sel) extra.push('sel');
          else {
            if (plain.has(i)) extra.push('related');
            if (ring.has(i)) extra.push('ringrel');
          }
          if (selVal && v === selVal) extra.push('same');
        }
        if (showErrors && v && v !== game.solution[i]) extra.push('wrong');
        cells[i].className = [base[i], ...extra].join(' ');
        if (v) {
          cells[i].textContent = String(v);
        } else if (game.notes[i]) {
          cells[i].replaceChildren(notesGrid(game.notes[i]));
        } else {
          cells[i].textContent = '';
        }
      }

      infoEl.textContent = sel >= 0
        ? `這一格要遵守：${L.cellGroups[sel].map((gi) => L.groups[gi].name).join('、')}`
        : '點一格，會標出它所屬的列、行、區、面（藍）與環（橘）。';
      hintEl.textContent = `提示 ${hints} 次`;

      const finished = L.cells.every((i) => game.values[i] === game.solution[i]);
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
      h('p', { class: 'rules' }, '把 1、2、3、4 填進格子。中央十字的「內井」：每個面（粗線框出的 2×2，加上淡藍色的四個角格）1–4 各出現一次，每個環（共 8 格）1–4 各出現兩次。8×8 的盤面還要：每一列、每一行、四個角區（a b c d）與灰色的井邊區都是 1–4 各出現兩次。每題只有一組解。'),
      h('details', { class: 'rules octa-help' },
        h('summary', {}, '內井的「面」與「環」是哪幾格？'),
        h('p', {}, '面（6 個，各 4 格）：內面是正中央的 2×2；上面、下面、左面、右面是十字四個臂各自的 2×2；外面是淡藍色的四個角格。'),
        h('p', {}, '環（6 個，各 8 格）：內環是正中央 2×2 外圍一圈的 12 格，去掉四個角格後剩下的 8 格；外環是十字四個臂最外側的 8 格；上環是內井從上數第 3 列的 6 格，再加上上方的兩個淡藍角格；下環是從下數第 3 列的 6 格加下方兩個淡藍角格；左環、右環是從左、右數來第 3 行的 6 格，各加左邊、右邊的兩個淡藍角格。'),
        h('p', {}, '小訣竅：某個環出現兩個一樣的數字，這個環裡其他格就不能再用這個數字；面和環一起看，常常能推出不得不填的數字。'),
      ),
      panelEl,
      boardEl,
      infoEl,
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

  window.Octa = { mount };
})();
