// Blokus 畫面：對電腦、同機輪流、連線對戰三種玩法，提供提示（對電腦）、復原、存檔與排行榜（對電腦）。
// 規則與電腦玩家在 blokus-engine.js，連線在 blokus-online.js，房間由 server/server.js 管理。
(function () {
  const { formatTime, createTimer, h, completionPanel, openLeaderboard } = window.Common;
  const E = window.BlokusEngine;
  const {
    BOARDS, PIECES, TOTAL_SQUARES, newState, clone, check, genMoves, applyMove, nextTurn, pickMove,
    remaining, finalScore, rotateCells, flipCells, orientIndex,
  } = E;
  const Store = window.Store;
  const Online = window.BlokusOnline;

  const GAME = 'blokus';
  const SAVE_KEYS = { ai: `save:${GAME}`, hotseat: `save:${GAME}-hotseat` };
  const TITLE = 'Blokus';

  const COLORS = ['藍', '黃', '紅', '綠'];
  const HINT_PENALTY = 3; // 每次提示加 3 格，分數越低越好

  const MODES = [
    { key: 'ai', label: '對電腦' },
    { key: 'hotseat', label: '同機輪流' },
    { key: 'online', label: '連線對戰' },
  ];

  const LEVELS = [
    { key: 'duo-easy', label: '二人・簡單', board: 'duo', ai: 'easy' },
    { key: 'duo-hard', label: '二人・困難', board: 'duo', ai: 'strong' },
    { key: 'quad-easy', label: '四人・簡單', board: 'quad', ai: 'easy' },
    { key: 'quad-hard', label: '四人・困難', board: 'quad', ai: 'strong' },
  ];

  // 同機輪流：真人依序坐前幾個座位，剩下的座位由簡單的電腦補上
  const HOTSEAT = [
    { key: 'hot-2', label: '二人', board: 'duo', humans: 2 },
    { key: 'hot-3', label: '三人', board: 'quad', humans: 3 },
    { key: 'hot-4', label: '四人', board: 'quad', humans: 4 },
  ];

  const ONLINE_BOARDS = [
    { key: 'duo', label: '二人 14×14' },
    { key: 'quad', label: '四人 20×20' },
  ];

  const REASONS = {
    1: '方塊不能超出棋盤，也不能蓋到別的方塊',
    2: '不能和自己的方塊「邊對邊」相接',
    3: '必須和自己的方塊「角對角」相接',
    4: '第一塊要蓋住自己的起點（虛線格）',
  };

  // 這一局的設定：{ kind, key, board, humans: 本機操作的座位, ai: 電腦強度 }
  function configFor(kind, key) {
    if (kind === 'ai') {
      const lv = LEVELS.find((l) => l.key === key) || LEVELS[0];
      return { kind, key: lv.key, board: lv.board, humans: [0], ai: lv.ai };
    }
    const opt = HOTSEAT.find((o) => o.key === key) || HOTSEAT[0];
    return { kind, key: opt.key, board: opt.board, humans: Array.from({ length: opt.humans }, (_, i) => i), ai: 'easy' };
  }

  const U = 20; // 每格在 SVG 裡的邊長
  const NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs || {})) el.setAttribute(key, value);
    return el;
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // 方塊的縮圖（放在下方的方塊列），owner 決定顏色
  function miniPiece(cells, owner) {
    const rows = Math.max(...cells.map((c) => c[0])) + 1;
    const cols = Math.max(...cells.map((c) => c[1])) + 1;
    const filled = new Set(cells.map(([r, c]) => r * cols + c));
    const grid = h('span', {
      class: `bk-mini p${owner + 1}`,
      style: `grid-template-columns: repeat(${cols}, var(--u)); grid-template-rows: repeat(${rows}, var(--u));`,
    });
    for (let i = 0; i < rows * cols; i++) grid.append(h('span', { class: filled.has(i) ? 'on' : '' }));
    return grid;
  }

  function isValidSave(data, kind) {
    const options = kind === 'ai' ? LEVELS : HOTSEAT;
    const opt = data && options.find((o) => o.key === data.level);
    const s = data && data.st;
    if (!opt || !s) return false;
    const board = BOARDS[opt.board];
    const perPlayer = (a) => Array.isArray(a) && a.length === s.players;
    return s.n === board.size && s.players === board.players &&
      Array.isArray(s.board) && s.board.length === s.n * s.n &&
      perPlayer(s.used) && s.used.every((u) => Array.isArray(u) && u.length === PIECES.length) &&
      perPlayer(s.started) && perPlayer(s.out) && perPlayer(s.last) && perPlayer(s.starts) &&
      Number.isInteger(s.turn) && s.turn >= 0 && s.turn < s.players;
  }

  function mount(root) {
    const urlRoom = (new URLSearchParams(location.search).get('room') || '').toUpperCase().slice(0, 4);

    let mode = 'ai';
    let game = null; // 目前這一局的設定（等待室時為 null）
    let st = null;
    let done = false;
    let hints = 0;
    let snapshots = []; // 每次真人下棋之前的局面，供復原使用（連線對戰沒有）
    let lastMove = null; // 最近一步的格子編號，用小白點標出來
    let sel = null; // 選中的方塊 { id, cells }（cells 是目前的擺法）
    let pos = null; // 預覽方塊左上角 [列, 欄]
    let drag = null; // 進行中的指標操作：{ pointerId, tap, cell }
    let note = ''; // 狀態列補充說明（例如誰被跳過）
    let aiTimer = null;
    let lastViewer = 0; // 方塊列顯示誰的方塊（輪到電腦時維持上一位真人）
    let cellEls = [];
    let startEls = [];

    // 連線對戰
    let net = null;
    let netStatus = 'connecting';
    let netAttempt = 0;
    let netNote = ''; // 伺服器回報的錯誤（建立、加入房間失敗等）
    let room = null; // 伺服器回報的房間資訊
    let pending = false; // 已把下法送給伺服器，等它回覆
    let leaveArmed = false; // 對戰中按「離開房間」要按兩次
    const form = { name: Store.read('player-name', '玩家'), board: 'duo', aiKind: 'easy', code: urlRoom };

    const timerEl = h('span');
    const timer = createTimer(timerEl);
    const hintEl = h('span');
    const msgEl = h('span', { class: 'msg' });
    const scoresEl = h('div', { class: 'bk-scores' });
    const panelEl = h('div');
    const tipEl = h('p', { class: 'notice bk-tip' });
    const trayEl = h('div', { class: 'bk-tray' });
    const svg = svgEl('svg', { class: 'bk-board' });
    const lastG = svgEl('g');
    const ghostG = svgEl('g');
    const onlineView = h('div', { class: 'bk-online' });

    const modeChips = MODES.map((m) => h('button', { class: 'chip', onclick: () => switchMode(m.key) }, m.label));
    const optionChips = h('div', { class: 'chips' });
    const hintBtn = h('button', { onclick: () => hint() }, '提示');
    const undoBtn = h('button', { onclick: () => undo() }, '復原');
    const newBtn = h('button', { onclick: () => newGame(configFor(game ? game.kind : mode, game ? game.key : '')) }, '新局');
    const boardBtn = h('button', { onclick: () => openLeaderboard(GAME, TITLE, LEVELS) }, '排行榜');
    const leaveBtn = h('button', { onclick: () => onLeaveClick() }, '離開房間');

    const rotateBtn = h('button', { onclick: () => rotateSel() }, '↻ 旋轉');
    const flipBtn = h('button', { onclick: () => flipSel() }, '⇋ 翻轉');
    const nudgeBtns = [['←', 0, -1], ['↑', -1, 0], ['↓', 1, 0], ['→', 0, 1]].map(([label, dr, dc]) =>
      h('button', { 'aria-label': `往${label}移一格`, onclick: () => nudge(dr, dc) }, label)
    );
    const placeBtn = h('button', { class: 'primary', onclick: () => place() }, '放置');

    const gameView = h('div', { class: 'hidden' },
      h('div', { class: 'status' }, timerEl, hintEl, msgEl),
      panelEl,
      scoresEl,
      svg,
      tipEl,
      h('div', { class: 'bk-controls' }, rotateBtn, flipBtn, ...nudgeBtns, placeBtn),
      trayEl,
      h('p', { class: 'rules bk-rules' }, `每位玩家一種顏色，輪流放方塊。第一塊要蓋住自己的起點（虛線格）；之後每一塊都要和自己已放的方塊「角對角」相接，但不能「邊對邊」相接（碰到別人的方塊不受限制）。挑一塊方塊，在棋盤上點選或拖曳決定位置（綠色可放、紅色不行），按「放置」或再點一下方塊確認。無處可放時自動跳過，大家都放不下就結束，剩餘格數越少越好（共 ${TOTAL_SQUARES} 格；全部放完 −15，最後放單格再 −5）。「同機輪流」是大家共用一台裝置，輪到誰就顯示誰的方塊，三人時第四色由電腦補位。快捷鍵：R 旋轉、F 翻轉、方向鍵移動、Enter 放置、Z 復原。`),
    );

    // ---- 玩家與狀態 ----

    const isHuman = (p) => game.humans.includes(p);
    const viewer = () => (isHuman(st.turn) ? st.turn : lastViewer);
    const myTurn = () => Boolean(game) && !done && !pending && isHuman(st.turn) && !st.out[st.turn];

    function label(p) {
      if (game.kind === 'ai') return p === 0 ? '你' : `${COLORS[p]}方`;
      if (game.kind === 'hotseat') return `${isHuman(p) ? `玩家${p + 1}` : '電腦'}（${COLORS[p]}）`;
      if (p === game.humans[0]) return `你（${COLORS[p]}）`;
      const seat = room && room.seats[p];
      return `${seat && seat.name ? seat.name : '玩家'}（${COLORS[p]}）`;
    }

    // ---- 模式與棋局 ----

    function showView(view) {
      gameView.classList.toggle('hidden', view !== 'game');
      onlineView.classList.toggle('hidden', view !== 'online');
    }

    function renderToolbar() {
      modeChips.forEach((chip, i) => chip.classList.toggle('active', MODES[i].key === mode));
      const options = mode === 'ai' ? LEVELS : mode === 'hotseat' ? HOTSEAT : [];
      optionChips.replaceChildren(...options.map((o) =>
        h('button', {
          class: `chip${game && game.key === o.key ? ' active' : ''}`,
          onclick: () => newGame(configFor(mode, o.key)),
        }, o.label)
      ));
      hintBtn.classList.toggle('hidden', mode !== 'ai');
      boardBtn.classList.toggle('hidden', mode !== 'ai');
      undoBtn.classList.toggle('hidden', mode === 'online');
      newBtn.classList.toggle('hidden', mode === 'online');
      leaveBtn.classList.toggle('hidden', !(mode === 'online' && game));
      leaveBtn.textContent = leaveArmed ? '再按一次離開' : '離開房間';
    }

    function switchMode(next) {
      if (next === mode) return;
      stopPlaying();
      mode = next;
      if (next === 'online') enterOnline();
      else if (!resume(next)) newGame(configFor(next, ''));
      renderToolbar();
    }

    // 離開目前的玩法：存檔、停止計時與電腦、中斷連線。
    // 連線對戰進行中只是斷線，座位會保留，之後回來可以接續；在等待室或已結束時則正式離開房間
    function stopPlaying() {
      clearTimeout(aiTimer);
      timer.stop();
      persist();
      if (net) {
        if (!game || done) net.leave();
        net.close();
        net = null;
      }
      game = null;
      st = null;
      room = null;
      pending = false;
      done = false;
      leaveArmed = false;
    }

    function persist() {
      if (!game || !st || game.kind === 'online') return;
      if (done) Store.remove(SAVE_KEYS[game.kind]);
      else Store.write(SAVE_KEYS[game.kind], { level: game.key, st, hints, elapsed: timer.elapsed() });
    }

    function buildBoard() {
      const n = st.n;
      svg.setAttribute('viewBox', `0 0 ${n * U} ${n * U}`);
      svg.replaceChildren();
      cellEls = [];
      for (let i = 0; i < n * n; i++) {
        const cell = svgEl('rect', {
          class: 'c',
          x: (i % n) * U,
          y: Math.floor(i / n) * U,
          width: U,
          height: U,
        });
        cellEls.push(cell);
        svg.append(cell);
      }
      startEls = st.starts.map(([i], p) => {
        const mark = svgEl('rect', {
          class: `start p${p + 1}`,
          x: (i % n) * U + 2,
          y: Math.floor(i / n) * U + 2,
          width: U - 4,
          height: U - 4,
        });
        svg.append(mark);
        return mark;
      });
      svg.append(lastG, ghostG, svgEl('rect', { class: 'frame', x: 0, y: 0, width: n * U, height: n * U }));
    }

    // 開始（或接續）一局本機棋局
    function setGame(data) {
      clearTimeout(aiTimer);
      game = data.game;
      st = data.st;
      hints = data.hints;
      snapshots = [];
      lastMove = null;
      sel = null;
      pos = null;
      drag = null;
      note = '';
      done = false;
      pending = false;
      lastViewer = isHuman(st.turn) ? st.turn : game.humans[0];
      panelEl.replaceChildren();
      showView('game');
      buildBoard();
      timer.restore(data.elapsed);
      timer.start();
      render();
      persist();
      if (!isHuman(st.turn)) scheduleAi();
    }

    function newGame(cfg) {
      if (net) {
        net.close();
        net = null;
      }
      room = null;
      setGame({ game: cfg, st: newState(BOARDS[cfg.board]), hints: 0, elapsed: 0 });
      mode = cfg.kind;
      renderToolbar();
    }

    function resume(kind) {
      const data = Store.read(SAVE_KEYS[kind], null);
      if (!isValidSave(data, kind)) return false;
      setGame({ game: configFor(kind, data.level), st: data.st, hints: data.hints || 0, elapsed: data.elapsed || 0 });
      return true;
    }

    // ---- 預覽方塊 ----

    // 讓預覽方塊的中心落在 (r, c)，並限制在棋盤內
    function placeGhost(r, c) {
      const rows = Math.max(...sel.cells.map((x) => x[0])) + 1;
      const cols = Math.max(...sel.cells.map((x) => x[1])) + 1;
      pos = [
        clamp(r - Math.floor((rows - 1) / 2), 0, st.n - rows),
        clamp(c - Math.floor((cols - 1) / 2), 0, st.n - cols),
      ];
    }

    function ghostCenter() {
      const rows = Math.max(...sel.cells.map((x) => x[0])) + 1;
      const cols = Math.max(...sel.cells.map((x) => x[1])) + 1;
      return [pos[0] + Math.floor((rows - 1) / 2), pos[1] + Math.floor((cols - 1) / 2)];
    }

    function select(id) {
      if (!myTurn()) return;
      const center = pos ? ghostCenter() : null;
      sel = { id, cells: PIECES[id].cells };
      if (center) {
        placeGhost(...center);
      } else {
        const mid = Math.floor(st.n / 2);
        const start = st.started[st.turn] ? null : st.starts[st.turn][0];
        placeGhost(start === null ? mid : Math.floor(start / st.n), start === null ? mid : start % st.n);
      }
      renderTray();
      renderGhost();
    }

    function transformSel(fn) {
      if (!sel || !myTurn()) return;
      const center = pos ? ghostCenter() : null;
      sel.cells = fn(sel.cells);
      if (center) placeGhost(...center);
      renderTray();
      renderGhost();
    }

    const rotateSel = () => transformSel(rotateCells);
    const flipSel = () => transformSel(flipCells);

    function nudge(dr, dc) {
      if (!sel || !pos || !myTurn()) return;
      const [r, c] = ghostCenter();
      placeGhost(r + dr, c + dc);
      renderGhost();
    }

    function deselect() {
      sel = null;
      pos = null;
      renderTray();
      renderGhost();
    }

    // ---- 下棋 ----

    function play(p, move) {
      applyMove(st, p, move);
      lastMove = move.cells.map(([dr, dc]) => (move.r0 + dr) * st.n + move.c0 + dc);
    }

    function place() {
      if (!myTurn() || !sel || !pos) return;
      const p = st.turn;
      const code = check(st, p, sel.cells, pos[0], pos[1]);
      if (code) {
        tipEl.textContent = REASONS[code];
        return;
      }
      const move = { id: sel.id, cells: sel.cells, size: PIECES[sel.id].size, r0: pos[0], c0: pos[1] };
      if (game.kind === 'online') {
        const sent = net.send({ t: 'move', id: move.id, oi: orientIndex(move.id, move.cells), r0: move.r0, c0: move.c0 });
        if (!sent) {
          tipEl.textContent = '目前沒有連上伺服器，請稍候再試';
          return;
        }
        pending = true;
        sel = null;
        pos = null;
        note = '';
        render();
        return;
      }
      snapshots.push(clone(st));
      play(p, move);
      sel = null;
      pos = null;
      note = '';
      afterMove();
    }

    // 本機棋局的一步走完：換下一位還有地方可放的玩家
    function afterMove() {
      const { over, skipped } = nextTurn(st);
      if (skipped.length) note = `${skipped.map(label).join('、')}無處可放，跳過`;
      if (isHuman(st.turn)) lastViewer = st.turn;
      persist();
      if (over) {
        finish();
        return;
      }
      render();
      if (!isHuman(st.turn)) scheduleAi();
    }

    function scheduleAi() {
      clearTimeout(aiTimer);
      aiTimer = setTimeout(aiMove, game.humans.every((p) => st.out[p]) ? 150 : 450);
    }

    function aiMove() {
      const p = st.turn;
      const move = pickMove(st, p, game.ai);
      if (move) play(p, move);
      afterMove();
    }

    function undo() {
      if (!game || game.kind === 'online' || !myTurn() || !snapshots.length) return;
      st = snapshots.pop();
      lastViewer = st.turn;
      sel = null;
      pos = null;
      lastMove = null;
      note = '';
      render();
      persist();
    }

    // 提示（對電腦）：把電腦覺得最好的下法放到預覽位置，玩家仍可調整後再放置
    function hint() {
      if (!game || game.kind !== 'ai' || !myTurn()) return;
      const move = pickMove(st, 0, 'hint');
      if (!move) return;
      sel = { id: move.id, cells: move.cells };
      pos = [move.r0, move.c0];
      hints++;
      render();
      persist();
    }

    // ---- 結算 ----

    function results() {
      const scores = st.out.map((_, p) => finalScore(st, p));
      const best = Math.min(...scores);
      const winners = scores.map((s, p) => (s === best ? p : -1)).filter((p) => p >= 0);
      return { scores, winners };
    }

    // 多位玩家的結果表：依分數由低到高排名
    function resultPanel(verdict, extra) {
      const { scores } = results();
      const order = scores.map((_, p) => p).sort((a, b) => scores[a] - scores[b]);
      return h('div', { class: 'panel' },
        h('p', { class: 'result' }, verdict),
        h('table', { class: 'scores' },
          h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, '玩家'), h('th', {}, '剩餘格'), h('th', {}, '分數'))),
          h('tbody', {}, ...order.map((p, i) => h('tr', {},
            h('td', {}, String(i + 1)),
            h('td', {}, h('i', { class: `bk-dot p${p + 1}` }), label(p)),
            h('td', {}, String(remaining(st, p))),
            h('td', {}, String(scores[p])),
          ))),
        ),
        extra || '',
      );
    }

    function finish() {
      done = true;
      timer.stop();
      clearTimeout(aiTimer);
      sel = null;
      pos = null;
      const { scores, winners } = results();
      let verdict;
      if (game.kind === 'ai') {
        const rank = 1 + scores.filter((s, p) => p !== 0 && s < scores[0]).length;
        const tied = scores.some((s, p) => p !== 0 && s === scores[0]);
        if (rank === 1) verdict = tied ? '平手！' : '你贏了！';
        else verdict = st.players === 2 ? '這局電腦贏了' : `你得到第 ${rank} 名`;
      } else {
        verdict = winners.length === 1 ? `${label(winners[0])}獲勝！` : `平手：${winners.map(label).join('、')}`;
      }
      note = verdict;
      render();
      persist();

      if (game.kind === 'ai') {
        const detail = scores.map((s, p) => `${label(p)} ${s}`).join('、');
        const score = scores[0] + hints * HINT_PENALTY;
        const timeMs = timer.elapsed();
        const level = LEVELS.find((lv) => lv.key === game.key);
        const harder = level.ai === 'easy' ? LEVELS.find((lv) => lv.board === level.board && lv.ai === 'strong') : null; // 同樣的棋盤換困難的電腦
        panelEl.replaceChildren(completionPanel({
          game: GAME,
          levelKey: level.key,
          levelLabel: level.label,
          timeMs,
          hints,
          score,
          summary: `${verdict} 最後剩餘格數：${detail}。用時 ${formatTime(timeMs)}，提示 ${hints} 次，成績 ${score}（越低越好）`,
          // 要贏、而且沒用提示，才會建議（或自動）升級
          qualifies: verdict === '你贏了！' && hints === 0,
          actions: [
            { label: '再來一局', onclick: () => newGame(configFor('ai', level.key)) },
            ...(harder ? [{ label: `升級：${harder.label}`, upgrade: true, to: harder.label, onclick: () => newGame(configFor('ai', harder.key)) }] : []),
          ],
        }));
      } else if (game.kind === 'hotseat') {
        panelEl.replaceChildren(resultPanel(verdict,
          h('button', { class: 'primary', onclick: () => newGame(configFor('hotseat', game.key)) }, '再來一局')));
      } else {
        const extra = room.host === room.you
          ? h('button', { class: 'primary', onclick: () => net && net.send({ t: 'again' }) }, '再來一局（回到等待室）')
          : h('p', { class: 'notice' }, '等房主按「再來一局」');
        panelEl.replaceChildren(resultPanel(verdict, extra));
      }
    }

    // ---- 連線對戰 ----

    function enterOnline() {
      game = null;
      st = null;
      room = null;
      pending = false;
      done = false;
      netStatus = 'connecting';
      netAttempt = 0;
      netNote = '';
      timer.reset();
      showView('online');
      if (Online.available()) {
        net = Online.connect({
          onMessage: onNetMessage,
          onStatus: (status, attempt) => {
            netStatus = status;
            netAttempt = attempt;
            if (game) renderStatus();
            else renderOnline();
          },
        });
      }
      renderOnline();
    }

    function onNetMessage(msg) {
      if (mode !== 'online') return;
      if (msg.t === 'room') onRoom(msg);
      else if (msg.t === 'state') onNetState(msg);
      else if (msg.t === 'error') onNetError(msg);
      else if (msg.t === 'left') {
        resetRoom(msg.reason === 'kicked' ? '你已被房主移出房間' : '');
      }
    }

    // 回到「還沒進房間」的畫面
    function resetRoom(message) {
      game = null;
      st = null;
      room = null;
      pending = false;
      done = false;
      leaveArmed = false;
      sel = null;
      pos = null;
      netNote = message || '';
      timer.reset();
      showView('online');
      renderOnline();
      renderToolbar();
    }

    function onRoom(msg) {
      room = msg;
      form.code = msg.code;
      if (msg.status === 'lobby' && game) {
        // 房主按了「再來一局」：回到等待室
        game = null;
        st = null;
        done = false;
        pending = false;
        sel = null;
        pos = null;
        timer.reset();
        showView('online');
      }
      netNote = '';
      if (game) {
        renderScores();
        renderStatus();
      } else {
        renderOnline();
      }
      renderToolbar();
    }

    function onNetState(msg) {
      if (!room) return;
      const first = !game;
      st = msg.st;
      pending = false;
      lastMove = msg.last;
      if (first) {
        game = { kind: 'online', key: room.board, board: room.board, humans: [room.you], ai: room.aiKind };
        sel = null;
        pos = null;
        drag = null;
        done = false;
        hints = 0;
        snapshots = [];
        lastViewer = room.you;
        panelEl.replaceChildren();
        buildBoard();
        showView('game');
      }
      note = msg.skipped.length ? `${msg.skipped.map(label).join('、')}無處可放，跳過` : '';
      timer.restore(msg.elapsed);
      if (!msg.over) timer.start();
      if (msg.over && !done) {
        finish();
      } else {
        render();
      }
      renderToolbar();
    }

    function onNetError(msg) {
      pending = false;
      if (game) {
        note = msg.msg;
        render();
      } else {
        netNote = msg.msg;
        renderOnline();
      }
    }

    function onLeaveClick() {
      if (game && !done && !leaveArmed) {
        // 對戰中離開，座位會由電腦接手，所以要再按一次確認
        leaveArmed = true;
        renderToolbar();
        setTimeout(() => {
          leaveArmed = false;
          renderToolbar();
        }, 3000);
        return;
      }
      leaveRoom();
    }

    function leaveRoom() {
      if (net) net.leave();
      resetRoom('');
    }

    function shareLink() {
      return `${location.origin}${location.pathname}?room=${room.code}`;
    }

    function connectionText() {
      if (!Online.available()) return '';
      if (netStatus === 'open') return '';
      if (netAttempt >= 2) return '連不上伺服器，持續重試中…（請確認已用 npm start 啟動伺服器，並且是從它的網址開啟這個頁面）';
      return '連線中…';
    }

    function renderOnline() {
      if (mode !== 'online' || game) return;
      if (!Online.available()) {
        onlineView.replaceChildren(h('div', { class: 'panel' },
          h('p', {}, '連線對戰需要透過伺服器開啟這個頁面，不能直接打開檔案。'),
          h('p', { class: 'notice' }, '在專案資料夾執行 npm install 和 npm start，再用顯示的網址開啟（同一個 Wi‑Fi 的 iPad 或手機也可以連）。'),
        ));
        return;
      }
      onlineView.replaceChildren(room ? lobbyPanel() : joinPanel());
    }

    function setForm(key, value) {
      form[key] = value;
      renderOnline();
    }

    function chipGroup(options, current, onPick) {
      return h('div', { class: 'chips' }, ...options.map((o) =>
        h('button', { class: `chip${o.key === current ? ' active' : ''}`, onclick: () => onPick(o.key) }, o.label)
      ));
    }

    function saveName() {
      form.name = form.name.trim().slice(0, 12) || '玩家';
      Store.write('player-name', form.name);
    }

    // 還沒進房間：建立房間或輸入代碼加入
    function joinPanel() {
      const nameInput = h('input', { class: 'name-input', type: 'text', maxlength: '12', value: form.name, 'aria-label': '暱稱' });
      nameInput.addEventListener('input', () => { form.name = nameInput.value; });
      const codeInput = h('input', {
        class: 'name-input bk-code-input',
        type: 'text',
        maxlength: '4',
        value: form.code,
        placeholder: '代碼',
        autocapitalize: 'characters',
        'aria-label': '房間代碼',
      });
      codeInput.addEventListener('input', () => {
        codeInput.value = codeInput.value.toUpperCase();
        form.code = codeInput.value;
      });
      const connecting = connectionText();
      return h('div', { class: 'panel' },
        connecting ? h('p', { class: 'notice' }, connecting) : '',
        netNote ? h('p', { class: 'bk-error' }, netNote) : '',
        h('div', { class: 'save-row' }, h('label', {}, '暱稱 ', nameInput)),
        h('h3', {}, '建立房間'),
        h('div', { class: 'bk-form' },
          h('span', {}, '棋盤'),
          chipGroup(ONLINE_BOARDS, form.board, (key) => setForm('board', key)),
        ),
        h('div', { class: 'bk-form' },
          h('span', {}, '空位的電腦'),
          chipGroup([{ key: 'easy', label: '簡單' }, { key: 'strong', label: '困難' }], form.aiKind, (key) => setForm('aiKind', key)),
        ),
        h('button', {
          class: 'primary',
          onclick: () => {
            saveName();
            netNote = '';
            net.send({ t: 'create', name: form.name, board: form.board, aiKind: form.aiKind });
          },
        }, '建立房間'),
        h('h3', {}, '加入房間'),
        h('div', { class: 'save-row' },
          codeInput,
          h('button', {
            class: 'primary',
            onclick: () => {
              saveName();
              netNote = '';
              net.send({ t: 'join', name: form.name, code: form.code });
            },
          }, '加入'),
        ),
      );
    }

    // 等待室：顯示代碼、座位，房主可以開始遊戲
    function lobbyPanel() {
      if (room.status !== 'lobby') return h('div', { class: 'panel' }, h('p', { class: 'notice' }, '進入對戰中…'));
      const humans = room.seats.filter((s) => s.kind === 'human').length;
      const isHost = room.host === room.you;
      const board = BOARDS[room.board];
      const seatRows = room.seats.map((seat, i) => {
        let text = '等待加入…（開始時由電腦補位）';
        if (seat.kind === 'human') {
          text = `${seat.name}${i === room.host ? '（房主）' : ''}${i === room.you ? '（你）' : ''}${seat.online ? '' : ' 離線中'}`;
        } else if (seat.kind === 'ai') {
          text = '電腦';
        }
        return h('li', { class: 'bk-seat' },
          h('i', { class: `bk-dot p${i + 1}` }),
          h('span', { class: seat.kind === 'empty' ? 'muted' : '' }, `${COLORS[i]}　${text}`),
          isHost && seat.kind === 'human' && i !== room.you
            ? h('button', { onclick: () => net.send({ t: 'kick', seat: i }) }, '移出')
            : '',
        );
      });
      const startBtn = h('button', { class: 'primary', onclick: () => net.send({ t: 'start' }) },
        humans < 2 ? '至少要有 2 位真人才能開始' : '開始遊戲');
      startBtn.disabled = humans < 2;
      return h('div', { class: 'panel' },
        netStatus !== 'open' ? h('p', { class: 'notice' }, connectionText() || '連線中…') : '',
        netNote ? h('p', { class: 'bk-error' }, netNote) : '',
        h('p', { class: 'notice' }, '房間代碼'),
        h('p', { class: 'bk-room-code' }, room.code),
        h('p', { class: 'notice' }, `把代碼告訴朋友，或傳這個連結給他：${shareLink()}`),
        h('p', { class: 'notice' }, `${board.size}×${board.size} 棋盤，${board.players} 個座位；沒人坐的座位由電腦（${room.aiKind === 'strong' ? '困難' : '簡單'}）補上。`),
        h('ul', { class: 'bk-seats' }, ...seatRows),
        isHost ? startBtn : h('p', { class: 'notice' }, '等房主開始遊戲…'),
        h('button', { onclick: leaveRoom }, '離開房間'),
      );
    }

    // ---- 顯示 ----

    function renderBoard() {
      st.board.forEach((v, i) => {
        cellEls[i].setAttribute('class', v ? `c p${v}` : 'c');
      });
      startEls.forEach((el, p) => {
        el.setAttribute('class', st.started[p] ? 'start off' : `start p${p + 1}`);
      });
      lastG.replaceChildren(...(lastMove || []).map((i) => svgEl('circle', {
        class: 'last',
        cx: (i % st.n) * U + U / 2,
        cy: Math.floor(i / st.n) * U + U / 2,
        r: 3,
      })));
    }

    function renderGhost() {
      ghostG.replaceChildren();
      let code = 0;
      const active = Boolean(sel && pos && myTurn());
      if (active) {
        code = check(st, st.turn, sel.cells, pos[0], pos[1]);
        for (const [dr, dc] of sel.cells) {
          ghostG.append(svgEl('rect', {
            class: `ghost ${code ? 'bad' : 'ok'}`,
            x: (pos[1] + dc) * U,
            y: (pos[0] + dr) * U,
            width: U,
            height: U,
          }));
        }
      }
      [rotateBtn, flipBtn, ...nudgeBtns].forEach((btn) => { btn.disabled = !sel || !myTurn(); });
      placeBtn.disabled = !active || code !== 0;
      if (!myTurn()) tipEl.textContent = '';
      else if (!sel) tipEl.textContent = '先從下方挑一塊方塊';
      else if (!pos) tipEl.textContent = '在棋盤上點一下，決定方塊的位置';
      else tipEl.textContent = code ? REASONS[code] : '可以放這裡：按「放置」，或再點一下方塊';
    }

    function renderScores() {
      scoresEl.replaceChildren(...st.out.map((out, p) =>
        h('span', { class: `bk-score${st.turn === p && !done ? ' turn' : ''}${out ? ' out' : ''}` },
          h('i', { class: `bk-dot p${p + 1}` }),
          `${label(p)} ${remaining(st, p)}`,
        )
      ));
    }

    function statusText() {
      if (done) return '';
      if (game.kind === 'online' && netStatus !== 'open') return '連線中斷，重新連線中…';
      if (pending) return '送出中…';
      const p = st.turn;
      if (myTurn()) return game.kind === 'hotseat' ? `輪到 ${label(p)}` : '輪到你了';
      if (game.humans.every((q) => st.out[q])) {
        return game.kind === 'hotseat' ? '所有玩家都無處可放，電腦繼續中…' : '你已無處可放，其他玩家繼續中…';
      }
      const seat = game.kind === 'online' && room ? room.seats[p] : null;
      if (seat && seat.kind === 'human') return seat.online ? `等待 ${label(p)}…` : `${label(p)}掉線中，稍後由電腦代打`;
      return `${label(p)}思考中…`;
    }

    function renderStatus() {
      msgEl.textContent = [statusText(), note].filter(Boolean).join('　');
      if (game.kind === 'ai') hintEl.textContent = `提示 ${hints} 次`;
      else hintEl.textContent = game.kind === 'online' && room ? `房間 ${room.code}` : '';
    }

    function renderTray() {
      const owner = viewer();
      const left = PIECES.map((_, id) => id)
        .filter((id) => !st.used[owner][id])
        .sort((a, b) => PIECES[b].size - PIECES[a].size);
      trayEl.replaceChildren(...left.map((id) => {
        const chosen = sel && sel.id === id;
        return h('button', {
          class: `bk-piece${chosen ? ' sel' : ''}`,
          'aria-label': `${PIECES[id].size} 格方塊`,
          onclick: () => select(id),
        }, miniPiece(chosen ? sel.cells : PIECES[id].cells, owner));
      }));
      if (!left.length) trayEl.append(h('p', { class: 'empty' }, '方塊都放完了！'));
    }

    function render() {
      renderBoard();
      renderGhost();
      renderScores();
      renderStatus();
      renderTray();
    }

    // ---- 手指、Apple Pencil、滑鼠 ----

    function cellAt(e) {
      const rect = svg.getBoundingClientRect();
      const n = st.n;
      return [
        clamp(Math.floor(((e.clientY - rect.top) / rect.height) * n), 0, n - 1),
        clamp(Math.floor(((e.clientX - rect.left) / rect.width) * n), 0, n - 1),
      ];
    }

    function ghostCovers(r, c) {
      return sel.cells.some(([dr, dc]) => pos[0] + dr === r && pos[1] + dc === c);
    }

    // 按下：點在已經合法的預覽方塊上就視為「確認」；否則把預覽移到手指（滑鼠）所在的位置
    function onPointerDown(e) {
      if (!sel || !myTurn() || drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      const [r, c] = cellAt(e);
      const mouse = e.pointerType === 'mouse';
      const legal = () => check(st, st.turn, sel.cells, pos[0], pos[1]) === 0;
      const onValidGhost = Boolean(pos) && ghostCovers(r, c) && legal();
      if (mouse || !onValidGhost) placeGhost(r, c);
      drag = {
        pointerId: e.pointerId,
        tap: mouse ? legal() : onValidGhost,
        cell: r * st.n + c,
      };
      try {
        svg.setPointerCapture(e.pointerId);
      } catch (err) {
        // 沒有對應的指標（例如程式模擬的事件）時略過
      }
      renderGhost();
    }

    // 移動：拖曳時預覽方塊跟著走；滑鼠不按著也會跟著游標預覽
    function onPointerMove(e) {
      if (!sel || !myTurn()) return;
      if (drag ? e.pointerId !== drag.pointerId : e.pointerType !== 'mouse') return;
      const [r, c] = cellAt(e);
      if (drag && r * st.n + c !== drag.cell) drag.tap = false;
      placeGhost(r, c);
      renderGhost();
    }

    function onPointerUp(e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const tap = drag.tap && e.type === 'pointerup';
      drag = null;
      if (tap) place();
    }

    function onKey(e) {
      if (!game || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const onButton = e.target instanceof HTMLButtonElement;
      const arrows = { arrowleft: [0, -1], arrowright: [0, 1], arrowup: [-1, 0], arrowdown: [1, 0] };
      if (key === 'r') rotateSel();
      else if (key === 'f') flipSel();
      else if (key === 'z') undo();
      else if (key === 'escape') deselect();
      else if (key === 'enter' && !onButton) place();
      else if (arrows[key] && sel && pos && myTurn()) nudge(...arrows[key]);
      else return;
      e.preventDefault();
    }

    root.replaceChildren(
      h('div', { class: 'toolbar' }, h('div', { class: 'chips' }, ...modeChips)),
      h('div', { class: 'toolbar' },
        optionChips,
        h('div', { class: 'chips' }, hintBtn, undoBtn, newBtn, boardBtn, leaveBtn),
      ),
      onlineView,
      gameView,
    );

    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('pointerup', onPointerUp);
    svg.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('keydown', onKey);

    // 網址帶房間代碼、或這個分頁還記得自己在某個房間，就直接進連線對戰
    if (urlRoom || Online.hasSession()) {
      mode = 'online';
      enterOnline();
    } else if (!resume('ai')) {
      newGame(configFor('ai', ''));
    }
    renderToolbar();
    const autosave = setInterval(persist, 5000);

    return function destroy() {
      clearInterval(autosave);
      document.removeEventListener('keydown', onKey);
      stopPlaying();
    };
  }

  window.Blokus = { mount };
})();
