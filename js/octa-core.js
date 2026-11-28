// 數圈（Octacube）核心：盤面幾何、解題（數解）與出題。
// 不碰 DOM，也不依賴 Common，所以 Web Worker 和 Node 測試都能直接載入。
//
// 內井：6×6 去掉四個角的 24 格十字。分成 6 個「面」（內面、上、下、左、右各 2×2，外面是 4 個角格 A B C D），
//       每面 1–4 各一次；另有 6 個「環」（內環、外環、上環、下環、左環、右環）各 8 格，每環 1–4 各兩次。
// 進階：8×8 盤，內井放在正中央；除了內井的規則，16 條橫列與直行、四個角區（a b c d）與井邊區（e）
//       也都要 1–4 各出現兩次。
(function () {
  // ---- 內井的幾何（座標是內井自己的 6×6，[列, 行]）----
  const inWell = (r, c) =>
    r >= 0 && r < 6 && c >= 0 && c < 6 && ((r >= 2 && r <= 3) || (c >= 2 && c <= 3) || (r >= 1 && r <= 4 && c >= 1 && c <= 4));

  // 面：0 內面、1 上面、2 下面、3 左面、4 右面、5 外面（A B C D 四個角格）
  function faceOf(r, c) {
    if ((r === 1 || r === 4) && (c === 1 || c === 4)) return 5;
    if (r >= 2 && r <= 3 && c >= 2 && c <= 3) return 0;
    if (r <= 1) return 1;
    if (r >= 4) return 2;
    if (c <= 1) return 3;
    return 4;
  }
  const FACE_NAMES = ['內面', '上面', '下面', '左面', '右面', '外面'];

  const RING_DEFS = [
    ['內環', [[1, 2], [1, 3], [2, 1], [3, 1], [2, 4], [3, 4], [4, 2], [4, 3]]],
    ['外環', [[0, 2], [0, 3], [5, 2], [5, 3], [2, 0], [3, 0], [2, 5], [3, 5]]],
    ['上環', [[2, 0], [2, 1], [2, 2], [2, 3], [2, 4], [2, 5], [1, 1], [1, 4]]],
    ['下環', [[3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [3, 5], [4, 1], [4, 4]]],
    ['左環', [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [1, 1], [4, 1]]],
    ['右環', [[0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [1, 4], [4, 4]]],
  ];

  // ---- 8×8 盤的區 ----
  const E_CELLS = new Set(['1,2', '1,5', '2,1', '2,6', '5,1', '5,6', '6,2', '6,5']);
  // 四個角區：a 右上、b 右下、c 左下、d 左上
  function cornerOf(r, c) {
    if (r < 4) return c < 4 ? 'd' : 'a';
    return c < 4 ? 'c' : 'b';
  }

  const layouts = {};

  // mode：'well' 只有內井（6×6）；'full' 是 8×8 進階盤
  function layout(mode) {
    if (layouts[mode]) return layouts[mode];
    const full = mode === 'full';
    const size = full ? 8 : 6;
    const off = full ? 1 : 0;
    const total = size * size;
    const idx = (r, c) => r * size + c;
    const wellIdx = (r, c) => idx(r + off, c + off);

    const active = new Uint8Array(total);
    const region = new Array(total).fill('');
    const face = new Int8Array(total).fill(-1);
    const block = new Array(total).fill('');
    const groups = [];
    const addGroup = (kind, name, cells, cap) => groups.push({ kind, name, cells, cap });

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const wr = r - off;
        const wc = c - off;
        const i = idx(r, c);
        if (inWell(wr, wc)) {
          active[i] = 1;
          region[i] = 'w';
          face[i] = faceOf(wr, wc);
          block[i] = `w${face[i]}`;
        } else if (full) {
          active[i] = 1;
          region[i] = E_CELLS.has(`${r},${c}`) ? 'e' : cornerOf(r, c);
          block[i] = region[i];
        }
      }
    }

    if (full) {
      for (let r = 0; r < 8; r++) addGroup('row', `第 ${r + 1} 列`, Array.from({ length: 8 }, (_, c) => idx(r, c)), 2);
      for (let c = 0; c < 8; c++) addGroup('col', `第 ${c + 1} 行`, Array.from({ length: 8 }, (_, r) => idx(r, c)), 2);
      for (const name of ['a', 'b', 'c', 'd', 'e']) {
        const cells = [];
        for (let i = 0; i < total; i++) if (region[i] === name) cells.push(i);
        addGroup('region', `${name} 區`, cells, 2);
      }
    }
    for (let f = 0; f < 6; f++) {
      const cells = [];
      for (let i = 0; i < total; i++) if (face[i] === f) cells.push(i);
      addGroup('face', FACE_NAMES[f], cells, 1);
    }
    for (const [name, list] of RING_DEFS) addGroup('ring', name, list.map(([r, c]) => wellIdx(r, c)), 2);

    const cells = [];
    for (let i = 0; i < total; i++) if (active[i]) cells.push(i);
    const cellGroups = Array.from({ length: total }, () => []);
    groups.forEach((g, gi) => g.cells.forEach((i) => cellGroups[i].push(gi)));

    return (layouts[mode] = { mode, size, total, active, region, face, block, groups, cells, cellGroups });
  }

  // ---- 解題 ----
  const BIT = [0, 2, 4, 8, 16]; // 數字 d 對應的位元
  const POP = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4]; // 候選遮罩的個數（索引是 mask >> 1）

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 數解的數量，數到 limit 就停止；random 為 true 時分支順序隨機（用來產生完整解）。
  // 回傳 { count, first, aborted }，first 是找到的第一組解；搜尋超過 budget 個節點就放棄（aborted），
  // 產生完整解時靠「放棄、重來」避開隨機分支卡進死胡同。
  // 每個節點都算出所有空格的候選，並檢查「某個組還需要某數字 k 次，卻只剩不到 k 個空格放得下」就剪枝。
  function solve(L, start, limit, random, budget = Infinity) {
    const { groups, cells, cellGroups } = L;
    const G = groups.length;
    const val = Int8Array.from(start);
    const cnt = new Uint8Array(G * 5);
    const cap = groups.map((g) => g.cap);

    let left = 0;
    for (const i of cells) {
      const v = val[i];
      if (!v) { left++; continue; }
      for (const g of cellGroups[i]) if (++cnt[g * 5 + v] > cap[g]) return { count: 0, first: null, aborted: false };
    }

    const masks = new Uint8Array(L.total);
    let found = 0;
    let first = null;
    let nodes = 0;
    let aborted = false;

    function dfs(remaining) {
      if (++nodes > budget) { aborted = true; return true; }
      if (remaining === 0) {
        found++;
        if (!first) first = val.slice();
        return found >= limit;
      }
      let best = -1;
      let bestN = 9;
      for (const i of cells) {
        if (val[i]) continue;
        let mask = 0;
        const gs = cellGroups[i];
        for (let d = 1; d <= 4; d++) {
          let ok = true;
          for (let k = 0; k < gs.length; k++) {
            const g = gs[k];
            if (cnt[g * 5 + d] >= cap[g]) { ok = false; break; }
          }
          if (ok) mask |= BIT[d];
        }
        if (!mask) return false;
        masks[i] = mask;
        const n = POP[mask >> 1];
        if (n < bestN) { bestN = n; best = i; }
      }
      // 組內的需求檢查
      for (let g = 0; g < G; g++) {
        const gc = groups[g].cells;
        let a1 = 0, a2 = 0, a3 = 0, a4 = 0;
        for (let k = 0; k < gc.length; k++) {
          const i = gc[k];
          if (val[i]) continue;
          const m = masks[i];
          if (m & 2) a1++;
          if (m & 4) a2++;
          if (m & 8) a3++;
          if (m & 16) a4++;
        }
        const c = cap[g];
        if (a1 < c - cnt[g * 5 + 1] || a2 < c - cnt[g * 5 + 2] || a3 < c - cnt[g * 5 + 3] || a4 < c - cnt[g * 5 + 4]) return false;
      }

      const mask = masks[best];
      const options = [];
      for (let d = 1; d <= 4; d++) if (mask & BIT[d]) options.push(d);
      if (random) shuffle(options);
      const gs = cellGroups[best];
      for (const d of options) {
        val[best] = d;
        for (const g of gs) cnt[g * 5 + d]++;
        const stop = dfs(remaining - 1);
        for (const g of gs) cnt[g * 5 + d]--;
        val[best] = 0;
        if (stop) return true;
      }
      return false;
    }

    dfs(left);
    return { count: found, first, aborted };
  }

  const countSolutions = (L, grid, limit) => solve(L, grid, limit, false).count;

  function randomSolution(L) {
    for (;;) {
      const r = solve(L, new Int8Array(L.total), 1, true, 400);
      if (!r.aborted) return r.first;
    }
  }

  // 只用最基本的兩種推理（格子只剩一個候選；某個組裡某數字只剩剛好夠放的格子）解題，
  // 回傳還剩幾格沒填出來。0 代表不用猜就能解開，用來區分簡單與困難的題目。
  function logicLeft(L, start) {
    const { groups, cells, cellGroups } = L;
    const val = Int8Array.from(start);
    const cnt = new Uint8Array(groups.length * 5);
    for (const i of cells) if (val[i]) for (const g of cellGroups[i]) cnt[g * 5 + val[i]]++;
    const masks = new Uint8Array(L.total);
    const place = (i, d) => { val[i] = d; for (const g of cellGroups[i]) cnt[g * 5 + d]++; };

    for (;;) {
      let changed = false;
      let open = 0;
      for (const i of cells) {
        if (val[i]) continue;
        let mask = 0;
        for (let d = 1; d <= 4; d++) {
          if (cellGroups[i].every((g) => cnt[g * 5 + d] < groups[g].cap)) mask |= BIT[d];
        }
        masks[i] = mask;
        if (!mask) return open + 1; // 矛盾（不應該發生在有解的題目上）
        open++;
      }
      if (!open) return 0;
      for (const i of cells) {
        if (!val[i] && POP[masks[i] >> 1] === 1) {
          place(i, masks[i] === 2 ? 1 : masks[i] === 4 ? 2 : masks[i] === 8 ? 3 : 4);
          changed = true;
        }
      }
      if (changed) continue;
      for (let g = 0; g < groups.length && !changed; g++) {
        for (let d = 1; d <= 4 && !changed; d++) {
          const need = groups[g].cap - cnt[g * 5 + d];
          if (need <= 0) continue;
          const spots = groups[g].cells.filter((i) => !val[i] && masks[i] & BIT[d]);
          if (spots.length === need) {
            for (const i of spots) place(i, d);
            changed = true;
          }
        }
      }
      if (!changed) return open;
    }
  }

  // ---- 出題 ----
  // 先產生完整解，再依隨機順序挖空；挖掉後解不再唯一就放回去，所以得到的題目都是「再挖就不唯一」的精簡題。
  // keep：目標提示數（挖到這個數量就停）；logic：true 時題目必須不用猜就能解開（失敗就重做）。
  function makePuzzle(mode, keep, logic) {
    const L = layout(mode);
    for (let attempt = 0; attempt < 60; attempt++) {
      const solution = randomSolution(L);
      const puzzle = Int8Array.from(solution);
      let givens = L.cells.length;
      for (const i of shuffle(L.cells.slice())) {
        if (givens <= keep) break;
        const backup = puzzle[i];
        puzzle[i] = 0;
        if (countSolutions(L, puzzle, 2) === 1) givens--;
        else puzzle[i] = backup;
      }
      if (logic && logicLeft(L, puzzle) > 0 && attempt < 59) continue;
      return { mode, puzzle: Array.from(puzzle), solution: Array.from(solution) };
    }
  }

  // 依目前盤面算出每個空格還可能填的數字（位元遮罩，數字 n 在第 n 位），給「填入候選」用
  function candidates(L, values) {
    const cnt = new Uint8Array(L.groups.length * 5);
    for (const i of L.cells) if (values[i]) for (const g of L.cellGroups[i]) cnt[g * 5 + values[i]]++;
    const out = new Array(L.total).fill(0);
    for (const i of L.cells) {
      if (values[i]) continue;
      for (let d = 1; d <= 4; d++) {
        if (L.cellGroups[i].every((g) => cnt[g * 5 + d] < L.groups[g].cap)) out[i] |= BIT[d];
      }
    }
    return out;
  }

  // 檢查完整盤面是否符合所有規則（測試與驗證用）
  function isSolved(L, values) {
    return L.groups.every((g) => {
      const counts = [0, 0, 0, 0, 0];
      for (const i of g.cells) counts[values[i]]++;
      return counts[0] === 0 && [1, 2, 3, 4].every((d) => counts[d] === g.cap);
    });
  }

  self.OctaCore = { layout, countSolutions, randomSolution, logicLeft, candidates, makePuzzle, isSolved, FACE_NAMES };
})();
