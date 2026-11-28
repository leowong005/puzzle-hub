// 分房的解題器與出題器：只做運算、不碰畫面，所以網頁（rooms.js）和背景執行緒（rooms-worker.js）都能載入
// 出題時先隨機切出房間、再放數字，用解題器確認只有一種分法；高難度的題目還會一格一格挪動數字往上爬（見 makePuzzle）
(function () {
  const areaOf = (r) => (r[2] - r[0] + 1) * (r[3] - r[1] + 1);

  // ---- 解題器 ----

  // 每個數字可能的房間：長寬相乘等於格數、包含這個數字、而且不包含別的數字
  function buildCandidates(n, clues) {
    const val = new Int16Array(n * n);
    clues.forEach(([i, v]) => { val[i] = v; });
    return clues.map(([i, v]) => {
      const r = Math.floor(i / n);
      const c = i % n;
      const list = [];
      for (let hh = 1; hh <= v; hh++) {
        if (v % hh) continue;
        const ww = v / hh;
        for (let r0 = Math.max(0, r - hh + 1); r0 <= Math.min(r, n - hh); r0++) {
          for (let c0 = Math.max(0, c - ww + 1); c0 <= Math.min(c, n - ww); c0++) {
            const cells = [];
            let ok = true;
            for (let rr = r0; rr < r0 + hh && ok; rr++) {
              for (let cc = c0; cc < c0 + ww; cc++) {
                const j = rr * n + cc;
                if (j !== i && val[j]) {
                  ok = false;
                  break;
                }
                cells.push(j);
              }
            }
            if (ok) list.push({ cells, rect: [r0, c0, r0 + hh - 1, c0 + ww - 1] });
          }
        }
      }
      return list;
    });
  }

  // clues：[[格子編號, 房間格數], ...]。數出分法有幾種（最多數到 limit 種），
  // 回傳 { count, solutions }，每種分法是每個數字對應的房間 [r0, c0, r1, c1]（含頭尾），順序和 clues 一樣
  function countSolutions(n, clues, limit = 2, cands = buildCandidates(n, clues)) {
    const result = { count: 0, solutions: [] };
    const total = clues.reduce((sum, [, v]) => sum + v, 0);
    if (total !== n * n) return result;

    const covered = new Uint8Array(n * n);
    const placed = new Array(clues.length).fill(false);
    const choice = new Array(clues.length).fill(null);
    const free = (cand) => {
      for (const j of cand.cells) if (covered[j]) return false;
      return true;
    };

    // 每次挑「還能放的房間最少」的數字先放；房間不重疊、格數加起來剛好等於全部格子，所以放完就一定蓋滿
    function rec(left) {
      if (result.count >= limit) return;
      if (left === 0) {
        result.count++;
        result.solutions.push(choice.map((cand) => cand.rect));
        return;
      }
      let best = -1;
      let bestList = null;
      for (let q = 0; q < clues.length; q++) {
        if (placed[q]) continue;
        const list = cands[q].filter(free);
        if (!list.length) return;
        if (best < 0 || list.length < bestList.length) {
          best = q;
          bestList = list;
          if (list.length === 1) break;
        }
      }
      placed[best] = true;
      for (const cand of bestList) {
        for (const j of cand.cells) covered[j] = 1;
        choice[best] = cand;
        rec(left - 1);
        for (const j of cand.cells) covered[j] = 0;
        if (result.count >= limit) break;
      }
      choice[best] = null;
      placed[best] = false;
    }

    rec(clues.length);
    return result;
  }

  // ---- 難度 ----

  // 模擬人的推理，看一題最少要用到哪些技巧才解得完，換成一個分數（越高越難）：
  //   A 某個數字只剩一種房間可放就放下去；B 某一格只剩一種房間蓋得到就放下去；
  //   C 假設某個房間放下去會推出矛盾，就排除這個房間（只往前看一步）。
  // 只靠 A：-1；靠 A、B：用到 B 的次數；還要用 C：20 + 被排除的房間數，排除一輪之後還得再排除一輪的話，每多一輪再加 40；
  // C 也卡住（要更深的推理）：null
  function difficultyScore(n, clues, base = buildCandidates(n, clues)) {
    const N = n * n;
    const cands = base.map((list) => list.map((c) => ({ cells: c.cells, banned: false })));
    const alive = (c, covered) => {
      if (c.banned) return false;
      for (const j of c.cells) if (covered[j]) return false;
      return true;
    };

    // 在 covered/placed 上一直推到不能再推：矛盾回傳 false；counts 記下 A、B 各放了幾間
    function propagate(covered, placed, useB, counts) {
      for (;;) {
        const forced = [];
        for (let q = 0; q < clues.length; q++) {
          if (placed[q]) continue;
          let only = null;
          let count = 0;
          for (const c of cands[q]) {
            if (alive(c, covered)) {
              count++;
              only = c;
            }
          }
          if (count === 0) return false;
          if (count === 1) forced.push([q, only, 'A']);
        }
        if (!forced.length && useB) {
          const cover = new Int16Array(N);
          const who = new Array(N);
          for (let q = 0; q < clues.length; q++) {
            if (placed[q]) continue;
            for (const c of cands[q]) {
              if (!alive(c, covered)) continue;
              for (const j of c.cells) {
                cover[j]++;
                who[j] = [q, c];
              }
            }
          }
          for (let j = 0; j < N; j++) {
            if (covered[j]) continue;
            if (cover[j] === 0) return false;
            if (cover[j] === 1) forced.push([who[j][0], who[j][1], 'B']);
          }
        }
        let progressed = false;
        for (const [q, c, kind] of forced) {
          if (placed[q]) continue;
          if (!alive(c, covered)) return false;
          for (const j of c.cells) covered[j] = 1;
          placed[q] = true;
          progressed = true;
          if (counts) counts[kind]++;
        }
        if (!progressed) return true;
      }
    }

    const solved = (placed) => placed.every(Boolean);
    const fresh = () => [new Uint8Array(N), new Array(clues.length).fill(false)];

    let [covered, placed] = fresh();
    propagate(covered, placed, false);
    if (solved(placed)) return -1;

    [covered, placed] = fresh();
    const counts = { A: 0, B: 0 };
    propagate(covered, placed, true, counts);
    if (solved(placed)) return counts.B;

    let eliminated = 0;
    let rounds = 0;
    for (;;) {
      let round = 0;
      for (let q = 0; q < clues.length; q++) {
        if (placed[q]) continue;
        for (const c of cands[q]) {
          if (!alive(c, covered)) continue;
          const trialCovered = covered.slice();
          const trialPlaced = placed.slice();
          for (const j of c.cells) trialCovered[j] = 1;
          trialPlaced[q] = true;
          if (!propagate(trialCovered, trialPlaced, true)) {
            c.banned = true;
            round++;
          }
        }
      }
      if (!round) return null;
      eliminated += round;
      rounds++;
      propagate(covered, placed, true, counts);
      if (solved(placed)) return 20 + eliminated + 40 * (rounds - 1);
    }
  }

  // ---- 出題 ----

  // 隨機把 n×n 切成長方形房間：每次從最前面還空著的格子（一定是新房間的左上角）開始，隨機挑一個放得下的長寬
  function randomRooms(n, maxArea) {
    const owner = new Int16Array(n * n).fill(-1);
    const rooms = [];
    for (let i = 0; i < n * n; i++) {
      if (owner[i] >= 0) continue;
      const r = Math.floor(i / n);
      const c = i % n;
      const options = [];
      let w = n - c;
      for (let hh = 1; r + hh <= n; hh++) {
        let run = 0;
        while (run < w && owner[(r + hh - 1) * n + c + run] < 0) run++;
        w = run;
        if (w === 0) break;
        for (let ww = 1; ww <= w; ww++) if (ww * hh <= maxArea) options.push([ww, hh]);
      }
      // 一格的小房間太容易，除非沒有別的選擇，否則少用；其餘長寬隨機
      const bigger = options.filter(([ww, hh]) => ww * hh > 1);
      const pool = bigger.length ? bigger : options;
      const [ww, hh] = pool[Math.floor(Math.random() * pool.length)];
      for (let rr = r; rr < r + hh; rr++) for (let cc = c; cc < c + ww; cc++) owner[rr * n + cc] = rooms.length;
      rooms.push([r, c, r + hh - 1, c + ww - 1]);
    }
    return rooms;
  }

  // 出一題：{ n, clues: [[格子編號, 格數], ...], solution: [[r0, c0, r1, c1], ...]（和 clues 同順序）, score（推理難度）}，只有一種分法。
  // 房間的切法固定時，數字放在房間的哪一格會大大影響難度，所以高難度的題目先隨便放一組合格的，再一格一格挪動數字（挪完仍然只有一種分法、難度沒變低才算數）往上爬，爬到分數夠高為止（climbMs 是每次最多爬幾毫秒，爬不夠就換一組房間重來）
  function makePuzzle(level) {
    const n = level.size;
    const tries = level.climbMs ? 3 : 12;
    // 數字夠難、只有一種分法、推得出來，才回傳 { score, solution }
    function assess(clues) {
      const cands = buildCandidates(n, clues);
      if (cands.reduce((sum, list) => sum + list.length, 0) / clues.length < level.minAvg) return null; // 太容易
      const res = countSolutions(n, clues, 2, cands);
      if (res.count !== 1) return null;
      const score = difficultyScore(n, clues, cands);
      return score === null ? null : { score, solution: res.solutions[0] };
    }
    for (;;) {
      const rooms = randomRooms(n, level.maxArea);
      const movable = rooms.map((room, q) => q).filter((q) => areaOf(rooms[q]) > 1);
      for (let attempt = 0; attempt < tries; attempt++) {
        let clues = rooms.map(([r0, c0, r1, c1]) => {
          const r = r0 + Math.floor(Math.random() * (r1 - r0 + 1));
          const c = c0 + Math.floor(Math.random() * (c1 - c0 + 1));
          return [r * n + c, (r1 - r0 + 1) * (c1 - c0 + 1)];
        });
        let cur = assess(clues);
        if (!cur) continue;
        const until = Date.now() + (level.climbMs || 0);
        while (cur.score < level.minScore && Date.now() < until) {
          const q = movable[Math.floor(Math.random() * movable.length)];
          const [r0, c0, r1, c1] = rooms[q];
          const cell = (r0 + Math.floor(Math.random() * (r1 - r0 + 1))) * n + c0 + Math.floor(Math.random() * (c1 - c0 + 1));
          if (cell === clues[q][0]) continue;
          const moved = clues.slice();
          moved[q] = [cell, clues[q][1]];
          const next = assess(moved);
          if (next && next.score >= cur.score && next.score <= level.maxScore) {
            clues = moved;
            cur = next;
          }
        }
        if (cur.score >= level.minScore && cur.score <= level.maxScore) {
          return { n, clues, solution: cur.solution, score: cur.score };
        }
      }
    }
  }

  self.RoomsCore = { buildCandidates, countSolutions, difficultyScore, randomRooms, makePuzzle, areaOf };
})();
