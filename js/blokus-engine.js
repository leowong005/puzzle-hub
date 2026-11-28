// Blokus 規則引擎：方塊、合法性檢查、下法產生、電腦玩家與計分。
// 不依賴網頁，瀏覽器（window.BlokusEngine）和連線對戰的伺服器（require）共用同一份。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BlokusEngine = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const POOL_LIMIT = 60; // 困難電腦每步最多細算幾個候選
  const MONOMINO = 0; // 單格方塊的編號（最後一步放它有額外加分）

  // 兩種棋盤：二人 14×14、四人 20×20。starts 是每位玩家起點的 [列, 欄]
  const BOARDS = {
    duo: { size: 14, players: 2, starts: [[4, 4], [9, 9]] },
    quad: { size: 20, players: 4, starts: [[0, 0], [0, 19], [19, 19], [19, 0]] },
  };

  // 21 種方塊（1～5 格的所有形狀），X 是有方塊的格子
  const SHAPES = [
    ['X'],
    ['XX'],
    ['XXX'], ['XX', 'X.'],
    ['XXXX'], ['XXX', 'X..'], ['XXX', '.X.'], ['XX', 'XX'], ['XX.', '.XX'],
    ['XXXXX'], ['XXXX', 'X...'], ['XX..', '.XXX'], ['XX', 'XX', 'X.'], ['XXX', '.X.', '.X.'],
    ['X.X', 'XXX'], ['X..', 'X..', 'XXX'], ['X..', 'XX.', '.XX'], ['.X.', 'XXX', '.X.'],
    ['XXXX', '.X..'], ['XX.', '.X.', '.XX'], ['.XX', 'XX.', '.X.'],
  ];

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // 把格子平移到左上角貼齊 (0,0)，並排序
  function normalize(cells) {
    const r0 = Math.min(...cells.map((c) => c[0]));
    const c0 = Math.min(...cells.map((c) => c[1]));
    return cells.map(([r, c]) => [r - r0, c - c0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }

  const rotateCells = (cells) => normalize(cells.map(([r, c]) => [c, -r])); // 順時針轉 90°
  const flipCells = (cells) => normalize(cells.map(([r, c]) => [r, -c])); // 左右翻轉

  // 轉動加翻轉共 8 種擺法，去掉對稱重複的
  function orientations(cells) {
    const seen = new Map();
    let cur = cells;
    for (let f = 0; f < 2; f++) {
      for (let k = 0; k < 4; k++) {
        seen.set(JSON.stringify(cur), cur);
        cur = rotateCells(cur);
      }
      cur = flipCells(cur);
    }
    return [...seen.values()];
  }

  const PIECES = SHAPES.map((rows) => {
    const cells = normalize(rows.flatMap((row, r) =>
      [...row].flatMap((ch, c) => (ch === 'X' ? [[r, c]] : []))
    ));
    return { cells, size: cells.length, orients: orientations(cells) };
  });

  const TOTAL_SQUARES = PIECES.reduce((sum, p) => sum + p.size, 0);

  // 方塊 id 的某個擺法（cells）是第幾種擺法；網路上傳的是編號，不是座標
  function orientIndex(id, cells) {
    const key = JSON.stringify(cells);
    return PIECES[id].orients.findIndex((o) => JSON.stringify(o) === key);
  }

  // 由網路上收到的資料組出一步棋；資料不合格式就回傳 null（合法性另外用 check 判斷）
  function buildMove(id, oi, r0, c0) {
    if (![id, oi, r0, c0].every(Number.isInteger)) return null;
    const piece = PIECES[id];
    if (!piece || !piece.orients[oi] || Math.abs(r0) > 40 || Math.abs(c0) > 40) return null;
    return { id, cells: piece.orients[oi], size: piece.size, r0, c0 };
  }

  // 局面：board 每格是 0（空）或玩家編號 + 1
  function newState(board) {
    const n = board.size;
    return {
      n,
      players: board.players,
      board: new Array(n * n).fill(0),
      used: Array.from({ length: board.players }, () => new Array(PIECES.length).fill(false)),
      started: new Array(board.players).fill(false), // 是否已放過第一塊
      out: new Array(board.players).fill(false), // 已無處可放，之後都跳過
      last: new Array(board.players).fill(-1), // 最後放下的方塊編號
      starts: board.starts.map(([r, c]) => [r * n + c]), // 每位玩家的起點（格子編號）
      turn: 0,
    };
  }

  function clone(st) {
    return {
      ...st,
      board: st.board.slice(),
      used: st.used.map((u) => u.slice()),
      started: st.started.slice(),
      out: st.out.slice(),
      last: st.last.slice(),
    };
  }

  function remaining(st, p) {
    return PIECES.reduce((sum, piece, id) => sum + (st.used[p][id] ? 0 : piece.size), 0);
  }

  // 結算分數（越低越好）：剩餘格數；全部放完 −15，而且最後一塊是單格再多 −5
  function finalScore(st, p) {
    const left = remaining(st, p);
    if (left > 0) return left;
    return st.last[p] === MONOMINO ? -20 : -15;
  }

  // 檢查玩家 p 把方塊（相對座標 cells）放在左上角 (r0, c0) 是否合法。
  // 回傳 0 表示合法，其餘是不合法的原因：1 出界或蓋到別的方塊、2 與自己邊對邊、3 沒有角對角相接、4 沒蓋住起點
  function check(st, p, cells, r0, c0) {
    const { n, board } = st;
    const id = p + 1;
    const first = !st.started[p];
    const starts = st.starts[p];
    let edge = false;
    let corner = false;
    let start = false;
    for (const [dr, dc] of cells) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || c < 0 || r >= n || c >= n || board[r * n + c]) return 1;
      if (first) {
        if (starts.includes(r * n + c)) start = true;
        continue;
      }
      if ((r > 0 && board[(r - 1) * n + c] === id) || (r < n - 1 && board[(r + 1) * n + c] === id) ||
          (c > 0 && board[r * n + c - 1] === id) || (c < n - 1 && board[r * n + c + 1] === id)) edge = true;
      if ((r > 0 && c > 0 && board[(r - 1) * n + c - 1] === id) || (r > 0 && c < n - 1 && board[(r - 1) * n + c + 1] === id) ||
          (r < n - 1 && c > 0 && board[(r + 1) * n + c - 1] === id) || (r < n - 1 && c < n - 1 && board[(r + 1) * n + c + 1] === id)) corner = true;
    }
    if (first) return start ? 0 : 4;
    if (edge) return 2;
    return corner ? 0 : 3;
  }

  // 玩家 p 可以「接角」的空格：與自己的方塊角對角相接、但不與自己的方塊邊對邊。第一步則是起點
  function anchors(st, p) {
    const { n, board } = st;
    if (!st.started[p]) return st.starts[p].filter((i) => !board[i]);
    const id = p + 1;
    const own = (r, c) => r >= 0 && c >= 0 && r < n && c < n && board[r * n + c] === id;
    const list = [];
    for (let i = 0; i < n * n; i++) {
      if (board[i]) continue;
      const r = Math.floor(i / n);
      const c = i % n;
      if (own(r - 1, c) || own(r + 1, c) || own(r, c - 1) || own(r, c + 1)) continue;
      if (own(r - 1, c - 1) || own(r - 1, c + 1) || own(r + 1, c - 1) || own(r + 1, c + 1)) list.push(i);
    }
    return list;
  }

  // 玩家 p 所有合法的下法 { id, cells, size, r0, c0 }；limit 用來只想知道「有沒有」時提早結束
  function genMoves(st, p, limit = Infinity) {
    const { n } = st;
    const moves = [];
    const spots = anchors(st, p);
    if (!spots.length) return moves;
    const seen = new Set();
    for (let id = 0; id < PIECES.length; id++) {
      if (st.used[p][id]) continue;
      const { orients, size } = PIECES[id];
      for (let oi = 0; oi < orients.length; oi++) {
        const cells = orients[oi];
        for (const spot of spots) {
          const ar = Math.floor(spot / n);
          const ac = spot % n;
          for (const [dr, dc] of cells) {
            const r0 = ar - dr;
            const c0 = ac - dc;
            const key = ((id * 8 + oi) * (n + 8) + r0 + 4) * (n + 8) + c0 + 4;
            if (seen.has(key)) continue;
            seen.add(key);
            if (check(st, p, cells, r0, c0) !== 0) continue;
            moves.push({ id, cells, size, r0, c0 });
            if (moves.length >= limit) return moves;
          }
        }
      }
    }
    return moves;
  }

  function applyMove(st, p, move) {
    for (const [dr, dc] of move.cells) st.board[(move.r0 + dr) * st.n + move.c0 + dc] = p + 1;
    st.used[p][move.id] = true;
    st.started[p] = true;
    st.last[p] = move.id;
  }

  // 輪到下一位還有地方可放的玩家；沒地方放的標記為 out。回傳 { over: 全場結束, skipped: 被跳過的玩家 }
  function nextTurn(st) {
    const skipped = [];
    for (let i = 1; i <= st.players; i++) {
      const p = (st.turn + i) % st.players;
      if (st.out[p]) continue;
      if (!genMoves(st, p, 1).length) {
        st.out[p] = true;
        skipped.push(p);
        continue;
      }
      st.turn = p;
      return { over: false, skipped };
    }
    return { over: true, skipped };
  }

  // 假裝下了這一步（不動原本的局面），用來評估
  function simulate(st, p, move) {
    const board = st.board.slice();
    for (const [dr, dc] of move.cells) board[(move.r0 + dr) * st.n + move.c0 + dc] = p + 1;
    return { ...st, board, started: st.started.map((v, q) => v || q === p) };
  }

  // 簡單：隨便挑一種還能放的方塊，再隨便挑一個位置
  function pickEasy(moves) {
    const ids = [...new Set(moves.map((m) => m.id))];
    const id = ids[Math.floor(Math.random() * ids.length)];
    const pool = moves.filter((m) => m.id === id);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // 困難：優先放大塊，並偏好「讓自己多出可接角的空格」「佔掉對手的接角空格」，開局往中央發展
  function pickStrong(st, p, moves, noise) {
    const maxSize = Math.max(...moves.map((m) => m.size));
    let pool = moves.filter((m) => m.size >= maxSize - 1);
    if (pool.length > POOL_LIMIT) pool = shuffle(pool.slice()).slice(0, POOL_LIMIT);

    const rivals = [];
    for (let q = 0; q < st.players; q++) if (q !== p && !st.out[q]) rivals.push(q);
    const mineBefore = anchors(st, p).length;
    const rivalsBefore = rivals.map((q) => anchors(st, q).length);
    const placed = st.used[p].filter(Boolean).length;
    const mid = (st.n - 1) / 2;

    let best = null;
    let bestScore = -Infinity;
    for (const m of pool) {
      const after = simulate(st, p, m);
      let score = m.size * 3 + (anchors(after, p).length - mineBefore) * 1.5;
      rivals.forEach((q, i) => {
        score += (rivalsBefore[i] - anchors(after, q).length) * 1.2;
      });
      if (placed < 6) {
        const cr = m.r0 + m.cells.reduce((s, c) => s + c[0], 0) / m.size;
        const cc = m.c0 + m.cells.reduce((s, c) => s + c[1], 0) / m.size;
        score -= Math.hypot(cr - mid, cc - mid) * 0.5;
      }
      score += Math.random() * noise;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  // kind：'easy' 簡單電腦、'strong' 困難電腦、'hint' 給玩家的提示（和困難一樣但不加隨機）
  function pickMove(st, p, kind, moves = genMoves(st, p)) {
    if (!moves.length) return null;
    if (kind === 'easy') return pickEasy(moves);
    return pickStrong(st, p, moves, kind === 'hint' ? 0 : 1.5);
  }

  return {
    BOARDS, PIECES, TOTAL_SQUARES, newState, clone, check, anchors, genMoves, applyMove, nextTurn,
    pickMove, remaining, finalScore, rotateCells, flipCells, orientIndex, buildMove,
  };
});
