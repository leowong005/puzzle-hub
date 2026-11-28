// 池塘的解題器與出題器：只做運算、不碰畫面，所以網頁（pond.js）和背景執行緒（pond-worker.js）都能載入
// 出題時先長出一個隨機池塘，再放最少的岩石讓答案唯一（用解題器確認）
(function () {
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const SOLVE_NODE_LIMIT = 60000; // 一次解題最多搜幾個狀態，超過就放棄（約 0.2 秒）
  const ATTEMPT_MS = 300; // 出一題的一次嘗試最多花幾毫秒

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // ---- 解題器 ----

  const popcount = (m) => {
    let c = 0;
    for (; m; m &= m - 1) c++;
    return c;
  };

  // 這一列的池塘格子（用位元表示）分成幾段連續的區間：[[起, 迄], ...]
  function runsOf(mask, n) {
    const runs = [];
    for (let c = 0; c < n; c++) {
      if (!((mask >> c) & 1)) continue;
      let e = c;
      while (e + 1 < n && (mask >> (e + 1)) & 1) e++;
      runs.push([c, e]);
      c = e;
    }
    return runs;
  }

  // 數出符合條件的答案：每列、每行的格數正確，岩石上不能有水，所有水格連成一片。
  // 一列一列往下排：排完一列就檢查行數還補得起來嗎、上面的水有沒有被隔開。最多數到 limit 個，
  // 回傳 { count, solutions（每個是長度 n*n 的 true/false）, exceeded（搜尋太久放棄）}
  function countSolutions(n, rows, cols, rocks, limit = 2, nodeLimit = SOLVE_NODE_LIMIT) {
    const result = { count: 0, solutions: [], exceeded: false };
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    if (sum(rows) !== sum(cols) || sum(rows) === 0) return result;

    const full = (1 << n) - 1;
    const runCache = [];
    for (let m = 0; m <= full; m++) runCache[m] = runsOf(m, n);
    const choices = rows.map((k, r) => {
      let rock = 0;
      for (let c = 0; c < n; c++) if (rocks[r * n + c]) rock |= 1 << c;
      const list = [];
      for (let m = 0; m <= full; m++) if (popcount(m) === k && !(m & rock)) list.push(m);
      return list;
    });
    const rowsAfter = rows.map((_, r) => sum(rows.slice(r + 1)));
    // room[r][c]：第 r 列以下（不含）第 c 行還有幾格不是岩石，也就是最多還能再塗幾格
    const room = rows.map((_, r) => Array.from({ length: n }, (__, c) => {
      let free = 0;
      for (let rr = r + 1; rr < n; rr++) if (!rocks[rr * n + c]) free++;
      return free;
    }));

    const colRem = cols.slice();
    const chosen = new Array(n).fill(0);
    const dead = new Set(); // 已經確定「從這個狀態往下排不出答案」的狀態，遇到就不用再搜
    let nodes = 0;

    // 並查集用的暫存空間（在遞迴呼叫之前就用完，所以可以共用）
    const size = n + 2;
    const parent = new Int8Array(size);
    const ids = new Int8Array(size);
    const find = (x) => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };

    function record() {
      result.count++;
      result.solutions.push(Array.from({ length: n * n }, (_, i) => Boolean((chosen[Math.floor(i / n)] >> (i % n)) & 1)));
    }

    // prev：上一列每格屬於哪一塊水（-1 表示不是水），k：上面目前有幾塊水
    function rec(r, prev, k) {
      if (result.exceeded || ++nodes > nodeLimit) {
        result.exceeded = true;
        return;
      }
      const key = `${r}|${prev.join(',')}|${colRem.join(',')}`;
      if (dead.has(key)) return;
      const before = result.count;

      // 這一列一定要塗的行（剩下的格子不夠了）、一定不能塗的行（這行已經塗滿了）
      let must = 0;
      let ban = 0;
      let possible = true;
      for (let c = 0; c < n; c++) {
        if (colRem[c] === 0) ban |= 1 << c;
        else if (colRem[c] > room[r][c] + 1) possible = false;
        else if (colRem[c] > room[r][c]) must |= 1 << c;
      }

      if (possible) {
        // 上面每一塊水各佔哪幾行（位元）：這一列一定要在每一塊水的正下方都有水，否則那塊水就被隔開了。
        // 先用位元運算擋掉大部分選項，剩下的才做並查集
        const above = new Array(k).fill(0);
        for (let c = 0; c < n; c++) if (prev[c] >= 0) above[prev[c]] |= 1 << c;

        for (const mask of choices[r]) {
          if (result.count >= limit) return;
          if ((mask & must) !== must || (mask & ban)) continue;

          let cut = false;
          for (let j = 0; j < k; j++) {
            if (!(above[j] & mask)) {
              cut = true;
              break;
            }
          }
          if (cut) {
            // 有一塊水再也接不到後面的格子：只有它是唯一的一塊、而且後面都不再有水，才算解
            if (mask === 0 && k === 1 && rowsAfter[r] === 0) {
              let clean = true;
              for (let c = 0; c < n; c++) if (colRem[c] !== 0) clean = false;
              if (clean) {
                chosen[r] = 0;
                record();
              }
            }
            continue;
          }

          // 這一列的每一段水接到上面的哪幾塊水，就把它們併成同一塊
          const runs = runCache[mask];
          const total = k + runs.length;
          for (let i = 0; i < total; i++) parent[i] = i;
          for (let i = 0; i < runs.length; i++) {
            for (let c = runs[i][0]; c <= runs[i][1]; c++) {
              if (prev[c] >= 0) parent[find(k + i)] = find(prev[c]);
            }
          }

          for (let i = 0; i < total; i++) ids[i] = -1;
          let count = 0;
          const next = new Array(n).fill(-1);
          for (let i = 0; i < runs.length; i++) {
            const root = find(k + i);
            if (ids[root] < 0) ids[root] = count++;
            for (let c = runs[i][0]; c <= runs[i][1]; c++) next[c] = ids[root];
          }

          chosen[r] = mask;
          for (let c = 0; c < n; c++) if ((mask >> c) & 1) colRem[c]--;
          if (r === n - 1) {
            if (count === 1) record();
          } else {
            rec(r + 1, next, count);
          }
          for (let c = 0; c < n; c++) if ((mask >> c) & 1) colRem[c]++;
          chosen[r] = 0;
        }
      }
      if (result.count === before && !result.exceeded) dead.add(key);
    }

    rec(0, new Array(n).fill(-1), 0);
    result.nodes = nodes;
    return result;
  }

  // ---- 出題 ----

  // 從一格開始隨機長大，偏好只接在一格旁邊的格子，池塘會彎彎曲曲、帶分岔，不會是一團
  function growPond(n, fill) {
    const target = Math.round(n * n * fill);
    const cells = new Array(n * n).fill(false);
    cells[Math.floor(Math.random() * n * n)] = true;
    let count = 1;
    const neighbours = (r, c) => DIRS.filter(([dr, dc]) => {
      const nr = r + dr;
      const nc = c + dc;
      return nr >= 0 && nr < n && nc >= 0 && nc < n && cells[nr * n + nc];
    }).length;

    while (count < target) {
      const candidates = [];
      let total = 0;
      for (let i = 0; i < n * n; i++) {
        if (cells[i]) continue;
        const nb = neighbours(Math.floor(i / n), i % n);
        if (!nb) continue;
        const weight = 1 / (nb * nb);
        candidates.push([i, weight]);
        total += weight;
      }
      let pick = Math.random() * total;
      for (const [i, weight] of candidates) {
        pick -= weight;
        if (pick <= 0 || i === candidates[candidates.length - 1][0]) {
          cells[i] = true;
          break;
        }
      }
      count++;
    }
    return cells;
  }

  function lineCounts(n, cells) {
    const rows = new Array(n).fill(0);
    const cols = new Array(n).fill(0);
    cells.forEach((on, i) => {
      if (on) {
        rows[Math.floor(i / n)]++;
        cols[i % n]++;
      }
    });
    return { rows, cols };
  }

  // 出一題：{ n, rows, cols, rocks（岩石的格子編號）, solution（長度 n*n 的 true/false）}，答案保證唯一
  // level 的 seed 是一開始先隨機放幾成的岩石（大盤面一塊岩石都沒有時答案太多，解題器搜不完），之後再拿掉用不到的；nodes 是每次解題的搜尋上限
  function makePuzzle(level) {
    const n = level.size;
    const nodeLimit = level.nodes || SOLVE_NODE_LIMIT;
    for (let attempt = 0; ; attempt++) {
      // 少數池塘特別難解，花太久就換一個重來（多數只要幾十毫秒）；重來越多次，容許的時間越長
      const giveUpAt = Date.now() + ATTEMPT_MS * (attempt + 1);
      const pond = growPond(n, level.fill);
      const { rows, cols } = lineCounts(n, pond);
      if (rows.includes(0) || cols.includes(0)) continue;

      // 每次求解最多找幾個不同於池塘的答案，在每個答案「有水、真正池塘沒有水」的地方各放一塊岩石把它排除掉，直到只剩一個答案
      const rocks = new Array(n * n).fill(false);
      const dry = pond.map((on, i) => (on ? -1 : i)).filter((i) => i >= 0);
      shuffle(dry).slice(0, Math.round(dry.length * (level.seed || 0))).forEach((i) => {
        rocks[i] = true;
      });
      let unique = false;
      while (!unique && Date.now() < giveUpAt) {
        const res = countSolutions(n, rows, cols, rocks, 6, nodeLimit);
        if (!res.exceeded && res.count === 1) {
          unique = true;
          break;
        }
        const others = res.exceeded ? [] : shuffle(res.solutions.filter((sol) => sol.some((on, i) => on !== pond[i]))).slice(0, 3);
        let added = false;
        for (const other of others) {
          const spots = other.map((on, i) => (on && !pond[i] && !rocks[i] ? i : -1)).filter((i) => i >= 0);
          if (spots.length) {
            rocks[spots[Math.floor(Math.random() * spots.length)]] = true;
            added = true;
          }
        }
        if (!added) {
          // 搜太久時，隨便多放一塊岩石（岩石越多搜得越快）
          const spots = pond.map((on, i) => (!on && !rocks[i] ? i : -1)).filter((i) => i >= 0);
          if (!spots.length) break;
          rocks[spots[Math.floor(Math.random() * spots.length)]] = true;
        }
      }
      if (!unique) continue;

      // 拿掉用不到的岩石，只留下必要的；簡單的題目再補回一些，線索多一點比較好解
      for (const i of shuffle(rocks.map((on, idx) => (on ? idx : -1)).filter((idx) => idx >= 0))) {
        if (Date.now() > giveUpAt) break;
        rocks[i] = false;
        const res = countSolutions(n, rows, cols, rocks, 2, nodeLimit);
        if (res.exceeded || res.count !== 1) rocks[i] = true;
      }
      const spare = shuffle(pond.map((on, i) => (!on && !rocks[i] ? i : -1)).filter((i) => i >= 0));
      const free = pond.filter((on) => !on).length;
      const target = Math.round(free * level.extra);
      const placed = rocks.filter(Boolean).length;
      spare.slice(0, Math.max(0, target - placed)).forEach((i) => {
        rocks[i] = true;
      });

      return { n, rows, cols, rocks: rocks.map((on, i) => (on ? i : -1)).filter((i) => i >= 0), solution: pond };
    }
  }

  // ---- 檢查 ----

  // state 每格：0 空白、1 水、2 標記「不是水」。回傳每列／每行的數量與狀態、水是否連成一片、是否完成
  function evaluate(puzzle, state) {
    const { n, rows, cols } = puzzle;
    const water = state.map((s) => s === 1);
    const counts = lineCounts(n, water);
    const status = (have, want) => (have > want ? 'bad' : have === want ? 'ok' : '');
    const rowStatus = counts.rows.map((v, i) => status(v, rows[i]));
    const colStatus = counts.cols.map((v, i) => status(v, cols[i]));

    // 水格分成幾塊
    const seen = new Array(n * n).fill(false);
    let pieces = 0;
    for (let start = 0; start < n * n; start++) {
      if (!water[start] || seen[start]) continue;
      pieces++;
      const stack = [start];
      seen[start] = true;
      while (stack.length) {
        const p = stack.pop();
        const r = Math.floor(p / n);
        const c = p % n;
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
          const q = nr * n + nc;
          if (water[q] && !seen[q]) {
            seen[q] = true;
            stack.push(q);
          }
        }
      }
    }

    const countsOk = rowStatus.every((s) => s === 'ok') && colStatus.every((s) => s === 'ok');
    return { rowStatus, colStatus, pieces, countsOk, complete: countsOk && pieces === 1 };
  }

  self.PondCore = { countSolutions, growPond, makePuzzle, evaluate };
})();
