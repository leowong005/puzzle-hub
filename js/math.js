// 數學謎題：每次一題（高斯求和、等差數列、奇數和、握手、無窮等比級數、三個兒子的年齡……），數字是隨機的。
// 想出答案填進去，答對後用圖一步一步看「為什麼」；卡住可以按提示（每次加 30 秒），答錯一次加 10 秒。
// 這個檔案放題目的共用框架和最早的幾種題型；後來加的題型在 math-more.js，用 MathPuzzles.register 掛進來
(function () {
  const { createTimer, h, scoreOf, completionPanel, nextActions, openLeaderboard } = window.Common;
  const Store = window.Store;

  const GAME = 'math';
  const SAVE_KEY = `save:${GAME}`;
  const TITLE = '數學謎題';
  const WRONG_PENALTY = 10;

  const LEVELS = [
    { key: 'easy', label: '簡單' },
    { key: 'medium', label: '中等' },
    { key: 'hard', label: '困難' },
    { key: 'expert', label: '專家' },
  ];

  // 每個難度會從哪些題型出題
  const POOLS = [
    ['gauss', 'odd', 'handshake', 'geo'],
    ['gauss', 'odd', 'handshake', 'geo', 'ages'],
    ['gauss', 'arith', 'geo', 'ages'],
    ['arith', 'geo', 'ages'],
  ];

  const rand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const isInt = (...xs) => xs.every((x) => Number.isInteger(x));
  const frac = (a, b) => `<span class="mt-frac"><span>${a}</span><span>${b}</span></span>`;
  const fr = (a, b) => (b === 1 ? String(a) : frac(a, b)); // 分母是 1 就寫成整數

  // ---- 畫圖 ----

  // rows × cols 的圓點；cls(r, c) 回傳這一點的樣式（沒有就不畫）
  function dotsSVG(rows, cols, cls, label) {
    const S = 24;
    let body = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = cls(r, c);
        if (k) body += `<circle class="${k}" cx="${c * S + S / 2}" cy="${r * S + S / 2}" r="${S * 0.4}"/>`;
      }
    }
    return `<svg class="mt-fig" style="max-width:${Math.max(cols * 34, 120)}px" viewBox="0 0 ${cols * S} ${rows * S}" role="img" aria-label="${label}">${body}</svg>`;
  }

  // 無窮等比級數 1/k + 1/k² + …：把正方形切成 k 條，取第一條（藍色），最後一條再橫向切成 k 份，如此重複。
  // 每一層有 k-1 塊一樣大的區塊，只有第一塊是要加的
  function geoSVG(k, depth) {
    const W = 300;
    let x = 0;
    let y = 0;
    let w = W;
    let hh = W;
    let vertical = true;
    let body = '';
    for (let d = 0; d < depth; d++) {
      for (let i = 0; i < k; i++) {
        const rw = vertical ? w / k : w;
        const rh = vertical ? hh : hh / k;
        const rx = vertical ? x + i * rw : x;
        const ry = vertical ? y : y + i * rh;
        if (i === k - 1) {
          x = rx;
          y = ry;
          w = rw;
          hh = rh;
        } else {
          const cls = i === 0 ? 'g-main' : i % 2 ? 'g-o1' : 'g-o2';
          body += `<rect class="${cls}" x="${rx.toFixed(2)}" y="${ry.toFixed(2)}" width="${rw.toFixed(2)}" height="${rh.toFixed(2)}"/>`;
        }
      }
      vertical = !vertical;
    }
    body += `<rect class="g-rest" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${hh.toFixed(2)}"/>`;
    return `<svg class="mt-fig mt-geo" viewBox="-1 -1 ${W + 2} ${W + 2}" role="img" aria-label="切成 ${k} 份的正方形">${body}</svg>`;
  }

  // 高斯求和與握手共用的圖：m 行的三角形（第 r 行 r 個點），再轉 180° 疊上去拼成 m × (m+1) 的長方形
  function triangleFrames(m, noun) {
    const tri = dotsSVG(m, m, (r, c) => (c <= r ? 'd-black' : ''), `${m} 行的三角形圓點`);
    const rect = dotsSVG(m, m + 1, (r, c) => (c <= r ? 'd-black' : 'd-grey'), `拼成 ${m} 乘 ${m + 1} 的長方形`);
    return [
      { html: tri, text: `${noun}畫成圓點：第 1 行 1 個、第 2 行 2 個……第 ${m} 行 ${m} 個。可是這張圖還看不出總數。` },
      { html: rect, text: `把同樣的圓點圖旋轉 180°（灰色）疊上去，剛好拼成 ${m} 行、每行 ${m + 1} 個的長方形。` },
    ];
  }

  // ---- 題型 ----
  // 每種題型：make(level) 隨機出數字（params）、valid(params) 檢查存檔、build(params) 做出題目：
  // { name, lines（題目，HTML）, input（答案格式）, unit（答案後面的單位）, check(values), answer（HTML）, hints, frames() }
  // input 有四種：'int'（一個整數）、'frac'（分子、分母）、'triple'（三個整數）、
  //   'choice'（選項按鈕，要多給 options（HTML 陣列）和 multi；check 收到被選中的選項編號，由小到大）、
  //   'sim'（自己有操作介面：多給 sim(api)，回傳一個 DOM；做到了就呼叫 api.solved({ penalty, note, qualifies })）

  const TYPES = {
    gauss: {
      make: (lv) => ({ n: lv === 0 ? rand(8, 12) : lv === 1 ? rand(15, 60) : rand(100, 500) }),
      valid: (p) => isInt(p.n) && p.n >= 3 && p.n <= 100000,
      build({ n }) {
        const total = (n * (n + 1)) / 2;
        // 數字大的時候圖用小一點的例子
        const m = n <= 12 ? n : 6;
        return {
          name: '高斯求和',
          lines: [`從 1 加到 ${n}：1 + 2 + 3 + … + ${n}，總和是多少？`, '不用一個一個加，有個很漂亮的方法。'],
          input: 'int',
          check: ([v]) => v === total,
          answer: String(total),
          hints: [
            `把 1 到 ${n} 畫成圓點：第 1 行 1 個、第 2 行 2 個……最後一行 ${n} 個，排成一個三角形。`,
            '把同樣的三角形旋轉 180°，疊在旁邊，會拼成什麼形狀？',
            `會拼成 ${n} 行、每行 ${n + 1} 個圓點的長方形。圓點總數是 ${n} × ${n + 1}，答案只有它的一半。`,
          ],
          frames: () => [
            ...triangleFrames(m, n <= 12 ? `把 1 到 ${n} ` : `（用 1 到 ${m} 當例子，數字再大做法也一樣）把 1 到 ${m} `),
            { html: '', text: `長方形共有 ${n} × ${n + 1} = ${n * (n + 1)} 個圓點，黑色只佔一半，所以 1 + 2 + … + ${n} = ${n * (n + 1)} ÷ 2 = <b>${total}</b>。` },
          ],
        };
      },
    },

    arith: {
      make: (lv) => (lv >= 3
        ? { first: rand(3, 60), step: rand(2, 12), count: rand(31, 80) }
        : { first: rand(1, 20), step: rand(2, 9), count: rand(9, 30) }),
      valid: (p) => isInt(p.first, p.step, p.count) && p.first >= 1 && p.step >= 1 && p.count >= 7 && p.count <= 1000,
      build({ first, step, count }) {
        const last = first + step * (count - 1);
        const pair = first + last;
        const total = (count * pair) / 2;
        const terms = [first, first + step, first + 2 * step];
        return {
          name: '等差數列',
          lines: [`把這串數字全部加起來（共 ${count} 項）：`, `<b>${terms.join(' + ')} + … + ${last}</b>`, `每一項都比前一項多 ${step}。`],
          input: 'int',
          check: ([v]) => v === total,
          answer: String(total),
          hints: [
            `把整串數字倒過來寫在下面，上下兩個數相加，看看會發生什麼事？`,
            `每一對上下相加都是 ${first} + ${last} = ${pair}，一共有 ${count} 對。`,
            `兩排合起來是 ${count} × ${pair}，所求的和只有它的一半。`,
          ],
          frames: () => {
            const cell = (v) => `<td>${v}</td>`;
            // 只列最前面三項和最後兩項，中間用 … 代替
            const row = (label, xs) => `<tr><th>${label}</th>${xs.slice(0, 3).map(cell).join('')}<td>…</td>${xs.slice(3).map(cell).join('')}</tr>`;
            const fwd = [first, first + step, first + 2 * step, last - step, last];
            const back = [last, last - step, last - 2 * step, first + step, first];
            const table = `<table class="mt-table"><tbody>${row('順著寫', fwd)}${row('倒著寫', back)}${row('上下相加', fwd.map(() => pair))}</tbody></table>`;
            return [
              { html: table, text: `順著寫一排、倒著寫一排，上下相加每一對都是 ${pair}：因為上排每往右多 ${step}，下排就少 ${step}，剛好抵消。` },
              { html: '', text: `一共 ${count} 對，兩排合起來是 ${count} × ${pair} = ${count * pair}，而我們只要其中一排，所以答案是 ${count * pair} ÷ 2 = <b>${total}</b>。` },
            ];
          },
        };
      },
    },

    odd: {
      make: (lv) => ({ n: lv === 0 ? rand(4, 8) : lv === 1 ? rand(9, 15) : rand(16, 40) }),
      valid: (p) => isInt(p.n) && p.n >= 3 && p.n <= 1000,
      build({ n }) {
        const m = n <= 10 ? n : 6;
        const list = n <= 6 ? Array.from({ length: n }, (_, i) => 2 * i + 1).join(' + ') : `1 + 3 + 5 + 7 + … + ${2 * n - 1}`;
        return {
          name: '奇數的和',
          lines: [`前 ${n} 個奇數的總和是多少？`, `<b>${list}</b>`],
          input: 'int',
          check: ([v]) => v === n * n,
          answer: String(n * n),
          hints: [
            '把每個奇數想成一圈 L 形的圓點，試著用圓點拼拼看。',
            '1 個點是一個小正方形；再加 3 個點圍在外面，變成 2 × 2；再加 5 個點呢？',
            `每多加一個奇數，正方形的邊就多 1。加了 ${n} 個奇數，就是 ${n} × ${n} 的正方形。`,
          ],
          frames: () => [
            {
              html: dotsSVG(m, m, (r, c) => (Math.max(r, c) % 2 ? 'd-b' : 'd-a'), `${m} 層 L 形拼成的正方形`),
              text: `${n <= 10 ? '' : `（用前 ${m} 個奇數當例子）`}第 1 個奇數 1 是 1 個點；第 2 個奇數 3 是圍在外面的 L 形，有 3 個點；第 3 個奇數 5 又圍上一圈 5 個點……每個奇數剛好是一層 L 形。`,
            },
            { html: '', text: `一層一層疊上去，每次正方形的邊長多 1。前 ${n} 個奇數拼成邊長 ${n} 的正方形，所以總和是 ${n} × ${n} = <b>${n * n}</b>。` },
          ],
        };
      },
    },

    handshake: {
      make: (lv) => ({ n: lv === 0 ? rand(5, 10) : lv === 1 ? rand(11, 30) : rand(31, 99) }),
      valid: (p) => isInt(p.n) && p.n >= 4 && p.n <= 10000,
      build({ n }) {
        const total = (n * (n - 1)) / 2;
        const m = n - 1 <= 12 ? n - 1 : 6;
        return {
          name: '握手',
          lines: [`${n} 個人聚會，每兩個人之間都要握一次手（同樣兩個人只握一次）。`, '總共會握幾次手？'],
          input: 'int',
          unit: '次',
          check: ([v]) => v === total,
          answer: String(total),
          hints: [
            '先想一個人：第 1 個人要和其他幾個人握手？接著第 2 個人，還沒握過的有幾個？',
            `第 1 個人握 ${n - 1} 次，第 2 個人再握 ${n - 2} 次，……最後一個人 0 次。`,
            `這就是 1 + 2 + … + ${n - 1}，和高斯求和同一招：湊成長方形再取一半。`,
          ],
          frames: () => [
            ...triangleFrames(m, n - 1 <= 12 ? '把每個人新握的手數' : `（用 ${m + 1} 個人當例子）把每個人新握的手數`),
            { html: '', text: `長方形有 ${n - 1} × ${n} = ${n * (n - 1)} 個點，握手次數只佔一半：${n * (n - 1)} ÷ 2 = <b>${total}</b>。（也可以想成每人握 ${n - 1} 次，每次握手被算了兩遍。）` },
          ],
        };
      },
    },

    geo: {
      make: (lv) => {
        if (lv === 0) return { k: pick([2, 3]), m: 1 };
        if (lv === 1) return { k: pick([4, 5]), m: 1 };
        if (lv === 2) return pick([{ k: rand(6, 10), m: 1 }, { k: rand(3, 5), m: 2 }]);
        return { k: rand(3, 7), m: rand(2, 3) };
      },
      valid: (p) => isInt(p.k, p.m) && p.k >= 2 && p.k <= 20 && p.m >= 1 && p.m <= 4,
      build({ k, m }) {
        const den = k ** (m - 1) * (k - 1); // 答案是 1/den
        const terms = [0, 1, 2, 3].map((i) => frac(1, k ** (m + i)));
        const depth = k === 2 ? 7 : k === 3 ? 5 : k <= 5 ? 4 : 3;
        return {
          name: '無窮級數',
          lines: [`這串分數一直加下去，總和是多少？`, `<b>${terms.join(' + ')} + …</b>`, `每一項都是前一項的 ${frac(1, k)}，永遠加不完，但總和是個固定的數。`],
          input: 'frac',
          check: ([p, q]) => p > 0 && q > 0 && p * den === q,
          answer: fr(1, den),
          hints: [
            `試著畫圖：拿一個面積 1 的正方形，平分成 ${k} 份，取第一份（${frac(1, k)}）。`,
            `把剩下的最後一份再平分成 ${k} 份，再取第一份……每一層都有 ${k - 1} 塊一樣大的區塊，只有一塊是我們要加的。`,
            `${k - 1} 種區塊的總面積一樣，合起來是整個正方形（面積 1），所以每一種是 ${fr(1, k - 1)}。${m > 1 ? `最後別忘了：你的第一項是 ${frac(1, k ** m)}，比 ${frac(1, k)} 開頭的那串小了 ${k ** (m - 1)} 倍。` : ''}`,
          ],
          frames: () => {
            const fig = geoSVG(k, depth);
            const frames = [
              { html: fig, text: `把面積 1 的正方形切成 ${k} 條，取第一條（藍色，面積 ${frac(1, k)}）；剩下的最後一條再切成 ${k} 份，再取第一份（${frac(1, k * k)}）……一直做下去，藍色部分的面積就是 ${frac(1, k)} + ${frac(1, k * k)} + ${frac(1, k ** 3)} + …。` },
              { html: fig, text: `每一層都有 ${k - 1} 塊一樣大的區塊，只有一塊是藍色，所以${k > 2 ? ` ${k - 1} 種顏色` : '藍色'}的總面積都一樣，設為 S。${k > 2 ? `${k - 1} 種顏色` : '它'}合起來剛好鋪滿整個正方形：${k - 1} × S = 1，所以 S = ${fr(1, k - 1)}。` },
            ];
            if (m > 1) {
              frames.push({ html: '', text: `題目的第一項是 ${frac(1, k ** m)}，整串數列是 ${frac(1, k)} 開頭那串的 ${frac(1, k ** (m - 1))}。所以答案是 ${fr(1, k - 1)} × ${frac(1, k ** (m - 1))} = <b>${frac(1, den)}</b>。` });
            }
            return frames;
          },
        };
      },
    },

    ages: {
      make: (lv) => ({ P: pick(AGES[Math.max(lv, 1) - 1]) }),
      valid: (p) => isInt(p.P) && agesInfo(p.P).resolved.length === 1,
      build({ P }) {
        const info = agesInfo(P);
        const [sumKey, group] = info.resolved[0];
        const answer = group.find((t) => t[1] < t[2]);
        const show = (t) => `(${t.join('，')})`;
        return {
          name: '三個兒子',
          lines: [
            '兩位數學家在飛機上遇到。甲問乙：「你有三個兒子對吧？他們現在幾歲？」',
            `乙說：「三個人年齡的乘積是 <b>${P}</b>，年齡的總和剛好是今天的日期。」`,
            '甲想了想說：「這樣還不夠推出來。」乙接著說：「對了，我最大的兒子養了一隻狗。」甲立刻說：「啊，我知道了！」',
            '三個兒子各幾歲？（年齡都是正整數，雙胞胎年齡相同）',
          ],
          input: 'triple',
          check: (v) => v.slice().sort((a, b) => a - b).join() === answer.join(),
          answer: answer.join('、'),
          hints: [
            `先列出所有「三個正整數相乘等於 ${P}」的組合（例如 1、1、${P}）。`,
            '把每一組的年齡加起來。甲知道日期（也就是和）卻說「還不夠」，代表那個和不只出現在一組。',
            '找出和相同的幾組。再想想：「最大的兒子」這句話告訴你年齡裡有什麼？（最大的只能有一個，不能並列）',
          ],
          frames: () => {
            const rows = info.list.slice().sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]) || a[0] - b[0]);
            const ambSums = new Set(info.amb.map(([s]) => s));
            const table = (mode) => {
              const body = rows.map((t) => {
                const s = t[0] + t[1] + t[2];
                let cls = '';
                let note = '';
                if (mode >= 1) cls = ambSums.has(s) ? 'amb' : 'dim';
                if (mode === 2 && ambSums.has(s)) {
                  if (s === sumKey) {
                    if (t === answer) { cls = 'pick'; note = '✔ 答案'; } else { cls = 'out'; note = '最大的有兩個，沒有「最大的兒子」'; }
                  } else {
                    cls = 'out';
                    note = '加上這句話還是無法只剩一組';
                  }
                }
                return `<tr class="${cls}"><td>${t.join(' × ')}</td><td>${s}</td><td>${note}</td></tr>`;
              }).join('');
              return `<table class="mt-table mt-ages"><thead><tr><th>年齡</th><th>和</th><th></th></tr></thead><tbody>${body}</tbody></table>`;
            };
            const sums = [...ambSums].sort((a, b) => a - b).join('、');
            return [
              { html: table(0), text: `列出所有乘積是 ${P} 的三個年齡，並算出各組的和。` },
              { html: table(1), text: `甲知道和卻說「還不夠」，表示這個和不只出現在一組。有重複的和只有 <b>${sums}</b>。` },
              { html: table(2), text: `「最大的兒子」表示最大的年齡只有一個。和為 ${sumKey} 的幾組裡，${group.filter((t) => t[1] === t[2]).map(show).join('、')} 最大的有兩個並列，不行；只剩 ${show(answer)}。${info.amb.length > 1 ? '其他重複的和就算加上這句話，還是分不出來，' : ''}所以答案是 <b>${answer.join('、')} 歲</b>。` },
            ];
          },
        };
      },
    },
  };

  // 三個兒子的謎題：乘積 P 的所有「三個年齡」組合，依和分組。
  // 題目的邏輯是：和不只出現在一組（甲才會說不夠），而且加上「最大的只有一個」之後剛好只剩一組（甲才說知道了）。
  // 這樣的和如果整題只有一個，答案才是唯一的
  function agesInfo(P) {
    const list = [];
    for (let a = 1; a * a * a <= P; a++) {
      if (P % a) continue;
      for (let b = a; a * b * b <= P; b++) if ((P / a) % b === 0) list.push([a, b, P / a / b]);
    }
    const bySum = new Map();
    list.forEach((t) => {
      const s = t[0] + t[1] + t[2];
      if (!bySum.has(s)) bySum.set(s, []);
      bySum.get(s).push(t);
    });
    const amb = [...bySum.entries()].filter(([, g]) => g.length > 1);
    const resolved = amb.filter(([, g]) => g.filter((t) => t[1] < t[2]).length === 1);
    return { list, amb, resolved };
  }

  // 符合上面條件的乘積（用 agesInfo 一個一個查過）：中等、困難、專家各用哪幾個
  const AGES = [[36, 72], [225, 288, 576, 648], [720, 784, 800, 972, 1008, 1200]];

  const build = (puzzle) => TYPES[puzzle.type].build(puzzle.params);

  function makeProblem(level, avoid) {
    const pool = POOLS[LEVELS.indexOf(level)];
    const types = pool.length > 1 ? pool.filter((t) => t !== avoid) : pool;
    const type = pick(types);
    return { type, params: TYPES[type].make(LEVELS.indexOf(level)) };
  }

  function isValidSave(data) {
    const p = data && data.puzzle;
    if (!p || !Object.prototype.hasOwnProperty.call(TYPES, p.type) || !p.params || !TYPES[p.type].valid(p.params)) return false;
    return LEVELS.some((lv) => lv.key === data.level);
  }

  // ---- 畫面 ----

  // 解法：一張一張圖加說明，用「上一步／下一步」看
  function framesView(frames) {
    let i = 0;
    const figEl = h('div', { class: 'mt-figure' });
    const textEl = h('p', { class: 'mt-text' });
    const stepEl = h('span', { class: 'mt-step' });
    const prev = h('button', { onclick: () => go(i - 1) }, '上一步');
    const next = h('button', { class: 'primary', onclick: () => go(i + 1) }, '下一步');
    function go(k) {
      i = Math.min(frames.length - 1, Math.max(0, k));
      figEl.innerHTML = frames[i].html || '';
      figEl.hidden = !frames[i].html;
      textEl.innerHTML = frames[i].text;
      stepEl.textContent = `${i + 1} / ${frames.length}`;
      prev.disabled = i === 0;
      next.disabled = i === frames.length - 1;
    }
    go(0);
    return h('div', { class: 'panel mt-explain' },
      h('h3', {}, '為什麼？'),
      figEl,
      textEl,
      h('div', { class: 'mt-nav' }, prev, stepEl, next),
    );
  }

  function mount(root) {
    let level = LEVELS[0];
    let puzzle = null; // { type, params }
    let spec = null; // build(puzzle) 的結果
    let hints = 0;
    let wrong = 0;
    let done = false;
    let inputs = [];
    let chosen = new Set(); // 選項題目前選的選項編號

    const timerEl = h('span');
    const timer = createTimer(timerEl);
    const hintEl = h('span');
    const wrongEl = h('span');
    const msgEl = h('span', { class: 'msg' });
    const questionEl = h('div', { class: 'panel mt-question' });
    const formEl = h('form', { class: 'mt-form' });
    const hintsEl = h('ol', { class: 'mt-hints' });
    const explainEl = h('div');
    const panelEl = h('div');

    const levelChips = LEVELS.map((lv) =>
      h('button', { class: 'chip', onclick: () => newGame(lv) }, lv.label)
    );

    function say(text, bad) {
      msgEl.textContent = text;
      msgEl.classList.toggle('bad', Boolean(bad));
    }

    function buildForm() {
      const input = () => {
        const el = h('input', { class: 'mt-input', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', 'aria-label': '答案' });
        el.addEventListener('input', () => { if (!done) say(''); });
        return el;
      };
      let nodes;
      formEl.classList.toggle('sim', spec.input === 'sim');
      chosen = new Set();
      if (spec.input === 'sim') {
        // 自己的操作介面，做到了會呼叫 api.solved；只留「看答案」
        inputs = [];
        formEl.replaceChildren(
          spec.sim({ solved: (info) => { if (!done) finish(info || {}); } }),
          h('button', { type: 'button', onclick: giveUp }, '看答案'),
        );
        return;
      }
      if (spec.input === 'choice') {
        inputs = spec.options.map((html, i) => {
          const b = h('button', { type: 'button', class: 'mt-opt', 'aria-pressed': 'false' });
          b.innerHTML = html;
          b.addEventListener('click', () => {
            if (done) return;
            if (chosen.has(i)) chosen.delete(i);
            else {
              if (!spec.multi) chosen.clear();
              chosen.add(i);
            }
            inputs.forEach((el, k) => {
              el.classList.toggle('on', chosen.has(k));
              el.setAttribute('aria-pressed', chosen.has(k) ? 'true' : 'false');
            });
            say('');
          });
          return b;
        });
        nodes = [h('div', { class: 'mt-opts' }, ...inputs)];
      } else if (spec.input === 'frac') {
        inputs = [input(), input()];
        inputs[0].setAttribute('aria-label', '分子');
        inputs[0].placeholder = '分子';
        inputs[1].setAttribute('aria-label', '分母');
        inputs[1].placeholder = '分母';
        nodes = [h('span', { class: 'mt-fracin' }, inputs[0], inputs[1])];
      } else if (spec.input === 'triple') {
        inputs = [input(), input(), input()];
        if (spec.labels) {
          // 每格各有名字：「鎖 [ ] 每人鑰匙 [ ] 總共 [ ]」
          inputs.forEach((el, i) => el.setAttribute('aria-label', spec.labels[i]));
          nodes = inputs.map((el, i) => h('span', { class: 'mt-named' }, h('span', { class: 'mt-label' }, spec.labels[i]), el));
        } else {
          inputs.forEach((el, i) => el.setAttribute('aria-label', `第 ${i + 1} 個年齡`));
          nodes = [h('span', { class: 'mt-label' }, '三個年齡'), ...inputs, h('span', { class: 'mt-unit' }, '歲')];
        }
      } else {
        inputs = [input()];
        nodes = [h('span', { class: 'mt-label' }, '答案'), inputs[0], ...(spec.unit ? [h('span', { class: 'mt-unit' }, spec.unit)] : [])];
      }
      formEl.replaceChildren(
        ...nodes,
        h('button', { class: 'primary', type: 'submit' }, '送出'),
        h('button', { type: 'button', onclick: giveUp }, '看答案'),
      );
    }

    function renderHints() {
      hintsEl.replaceChildren(...spec.hints.slice(0, hints).map((t) => {
        const li = h('li', {});
        li.innerHTML = t;
        return li;
      }));
      hintEl.textContent = `提示 ${hints} 次`;
      wrongEl.textContent = spec.input === 'sim' ? '' : `答錯 ${wrong} 次`;
    }

    function setGame(data) {
      puzzle = data.puzzle;
      spec = build(puzzle);
      hints = data.hints;
      wrong = data.wrong;
      done = false;
      say('');
      panelEl.replaceChildren();
      explainEl.replaceChildren();
      levelChips.forEach((chip, i) => chip.classList.toggle('active', LEVELS[i] === level));
      questionEl.replaceChildren(
        h('span', { class: 'mt-tag' }, spec.name),
        ...spec.lines.map((t) => {
          const p = h('p', {});
          p.innerHTML = t;
          return p;
        }),
      );
      buildForm();
      renderHints();
      timer.restore(data.elapsed);
      timer.start();
      persist();
    }

    function persist() {
      if (!puzzle || done) {
        Store.remove(SAVE_KEY);
        return;
      }
      Store.write(SAVE_KEY, { level: level.key, puzzle, hints, wrong, elapsed: timer.elapsed() });
    }

    function newGame(lv) {
      level = lv;
      setGame({ puzzle: makeProblem(level, puzzle && puzzle.type), hints: 0, wrong: 0, elapsed: 0 });
    }

    function resume() {
      const data = Store.read(SAVE_KEY, null);
      if (!isValidSave(data)) return false;
      level = LEVELS.find((lv) => lv.key === data.level);
      setGame({ puzzle: data.puzzle, hints: data.hints || 0, wrong: data.wrong || 0, elapsed: data.elapsed || 0 });
      return true;
    }

    function hint() {
      if (done) return;
      if (hints >= spec.hints.length) {
        say('沒有更多提示了');
        return;
      }
      hints++;
      say('');
      renderHints();
      persist();
    }

    function lockForm() {
      inputs.forEach((el) => { el.disabled = true; });
      formEl.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    }

    function showExplain() {
      const view = framesView(spec.frames());
      explainEl.replaceChildren(view);
      // 先看到解法；成績面板在它下面，往下捲就有
      setTimeout(() => view.scrollIntoView({ block: 'start', behavior: 'smooth' }), 150);
    }

    function submit(e) {
      e.preventDefault();
      if (done) return;
      let values;
      if (spec.input === 'choice') {
        values = [...chosen].sort((a, b) => a - b);
        if (!values.length) {
          say(spec.multi ? '請選出答案（可以多選）' : '請先選一個答案', true);
          return;
        }
      } else {
        const raw = inputs.map((el) => el.value.trim());
        // 分母空白當作 1，其他欄位都要填
        if (spec.input === 'frac' && raw[1] === '') raw[1] = '1';
        if (raw.some((s) => !/^\d+$/.test(s))) {
          say('請把答案填成整數', true);
          return;
        }
        values = raw.map(Number);
      }
      if (spec.check(values)) {
        finish();
      } else {
        wrong++;
        say('不對，再想想看', true);
        renderHints();
        persist();
      }
    }

    // info 是操作型題目（sim）過關時回報的：penalty（額外加的分數）、note（寫進成績的說明）、qualifies（false 就不建議升級）
    function finish(info = {}) {
      done = true;
      timer.stop();
      lockForm();
      say(spec.input === 'sim' ? '完成了！' : '答對了！');
      const timeMs = timer.elapsed();
      const score = scoreOf(timeMs, hints) + wrong * WRONG_PENALTY + (info.penalty || 0);
      const mmss = window.Common.formatTime(timeMs);
      const wrongText = spec.input === 'sim' ? '' : `，答錯 ${wrong} 次`;
      showExplain();
      panelEl.replaceChildren(completionPanel({
        game: GAME,
        levelKey: level.key,
        levelLabel: level.label,
        timeMs,
        hints,
        score,
        summary: `${spec.input === 'sim' ? '完成了' : '答對了'}！用時 ${mmss}，提示 ${hints} 次${wrongText}${info.note ? `，${info.note}` : ''}，分數 ${score}（越低越好）`,
        actions: nextActions(LEVELS, level, newGame),
        qualifies: hints === 0 && wrong <= 1 && info.qualifies !== false,
        autoUpgrade: false, // 答對後要留時間看解法，不自動跳走
      }));
      persist();
    }

    function giveUp() {
      if (done) return;
      done = true;
      timer.stop();
      lockForm();
      say('');
      showExplain();
      const result = h('p', { class: 'result' });
      result.innerHTML = `答案是 ${spec.answer}${spec.unit || ''}${spec.input === 'triple' && !spec.labels ? ' 歲' : ''}`;
      panelEl.replaceChildren(h('div', { class: 'panel' },
        result,
        h('p', { class: 'rules' }, '看了答案就不計成績。'),
        h('div', { class: 'panel-actions' }, h('button', { class: 'primary', onclick: () => newGame(level) }, '下一題')),
      ));
      persist();
    }

    formEl.addEventListener('submit', submit);

    root.replaceChildren(
      h('div', { class: 'toolbar' },
        h('div', { class: 'chips' }, ...levelChips),
        h('div', { class: 'chips' },
          h('button', { onclick: hint }, '提示'),
          h('button', { onclick: () => newGame(level) }, '換一題'),
          h('button', { onclick: () => openLeaderboard(GAME, TITLE, LEVELS) }, '排行榜'),
        ),
      ),
      h('div', { class: 'status' }, timerEl, hintEl, wrongEl, msgEl),
      h('p', { class: 'rules' }, '每次一題：用想的、畫的把答案算出來，不用計算機。有些題要動手操作。答對之後會用圖一步一步說明為什麼。卡住可以按「提示」（每次加 30 秒），答錯一次加 10 秒，分數越低越好。'),
      questionEl,
      formEl,
      hintsEl,
      explainEl,
      panelEl,
    );

    if (!resume()) newGame(LEVELS[0]);
    const autosave = setInterval(persist, 5000);

    return function destroy() {
      clearInterval(autosave);
      timer.stop();
      if (puzzle) persist();
    };
  }

  // 後來加的題型（math-more.js）用 register 掛進來：levels 是會出現這個題型的難度編號（0 簡單 … 3 專家）
  function register(name, def, levels) {
    TYPES[name] = def;
    levels.forEach((lv) => POOLS[lv].push(name));
  }

  window.MathPuzzles = {
    mount, TYPES, LEVELS, POOLS, AGES, agesInfo, makeProblem, build, register,
    helpers: { rand, pick, isInt, frac, fr, dotsSVG, framesView },
  };
})();
