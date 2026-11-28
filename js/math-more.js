// 數學謎題：後來加的題型。靠 MathPuzzles.register 掛進 math.js 的題庫
// （鐘錶指針、來回跑的狗、分數之和、抽屜原理、數字填空、秤重、鎖鏈、過橋、騎士擺放、倒水、幾個小問答）。
// 每個題型的格式見 math.js：make / valid / build，build 回傳 { name, lines, input, check, answer, hints, frames }
(function () {
  const M = window.MathPuzzles;
  const { rand, pick, isInt, frac, fr, dotsSVG } = M.helpers;
  const { h } = window.Common;

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const reduce = (p, q) => {
    const g = gcd(p, q);
    return [p / g, q / g];
  };
  // 分數答案：p/q 和 P/Q 相等（不一定要約到最簡）
  const sameFrac = (p, q, P, Q) => p > 0 && q > 0 && p * Q === q * P;
  const eq = (html) => `<div class="mt-eq">${html}</div>`;
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

  // ---- 鐘錶指針 ----

  // 每一種：H 點多的時候，這一刻是 H 點 P/Q 分鐘（分針每分鐘轉 6°，時針每分鐘轉 0.5°，都從 12 順時針算起）
  const CLOCK = {
    overlap: { hours: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], at: (H) => reduce(60 * H, 11) },
    sym: { hours: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], at: (H) => reduce(60 * (12 - H), 13) },
    line: { hours: [1, 2, 3, 4, 7, 8, 9, 10, 11], at: (H) => reduce(H <= 4 ? 60 * H + 360 : 60 * H - 360, 11) },
  };

  function clockSVG(hourDeg, minDeg, axis) {
    const xy = (deg, r) => [100 + r * Math.sin((deg * Math.PI) / 180), 100 - r * Math.cos((deg * Math.PI) / 180)];
    const f = (v) => v.toFixed(1);
    let body = '<circle class="cl-face" cx="100" cy="100" r="94"/>';
    if (axis) body += '<line class="cl-axis" x1="100" y1="8" x2="100" y2="192"/>';
    for (let i = 0; i < 12; i++) {
      const [x1, y1] = xy(i * 30, 85);
      const [x2, y2] = xy(i * 30, 91);
      const [tx, ty] = xy(i * 30, 73);
      body += `<line class="cl-tick" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"/>`;
      body += `<text class="cl-num" x="${f(tx)}" y="${f(ty)}" dy=".35em" text-anchor="middle">${i === 0 ? 12 : i}</text>`;
    }
    const [hx, hy] = xy(hourDeg, 48);
    const [mx, my] = xy(minDeg, 74);
    body += `<line class="cl-hour" x1="100" y1="100" x2="${f(hx)}" y2="${f(hy)}"/>`;
    body += `<line class="cl-min" x1="100" y1="100" x2="${f(mx)}" y2="${f(my)}"/>`;
    body += '<circle class="cl-hub" cx="100" cy="100" r="4"/>';
    return `<svg class="mt-fig mt-clock" viewBox="0 0 200 200" role="img" aria-label="時鐘">${body}</svg>`;
  }

  const CLOCK_TYPE = {
    make(lv) {
      const kind = lv === 1 ? 'overlap' : lv === 2 ? pick(['sym', 'line']) : pick(['overlap', 'sym', 'line']);
      return { kind, H: pick(CLOCK[kind].hours) };
    },
    valid: (p) => has(CLOCK, p.kind) && CLOCK[p.kind].hours.includes(p.H),
    build({ kind, H }) {
      const [P, Q] = CLOCK[kind].at(H);
      const t = P / Q;
      const sec = (t - Math.floor(t)) * 60;
      const desc = {
        overlap: '時針和分針剛好重疊在一起',
        sym: '時針和分針左右對稱：一根在「6」的左邊、一根在右邊，兩根針和 6 的夾角一樣大',
        line: '時針和分針剛好成一直線，指向相反的兩邊（夾角 180°）',
      }[kind];
      const rule = {
        overlap: '重疊的時候，兩根針從 12 轉過的角度一樣',
        sym: '左右對稱的時候，從 12 順時針算的兩個角度加起來是 360°',
        line: '成一直線的時候，兩個角度剛好差 180°',
      }[kind];
      const hourPart = `${30 * H} + 0.5t`;
      const steps = {
        overlap: [`6t = ${hourPart}`, `5.5t = ${30 * H}`, `t = ${30 * H} ÷ 5.5`],
        sym: [`6t + (${hourPart}) = 360`, `6.5t = ${360 - 30 * H}`, `t = ${360 - 30 * H} ÷ 6.5`],
        line: H <= 4
          ? [`6t − (${hourPart}) = 180`, `5.5t = ${30 * H + 180}`, `t = ${30 * H + 180} ÷ 5.5`]
          : [`(${hourPart}) − 6t = 180`, `5.5t = ${30 * H - 180}`, `t = ${30 * H - 180} ÷ 5.5`],
      }[kind];
      return {
        name: '鐘錶指針',
        lines: [
          `${H} 點多的時候，你瞥了一眼牆上的鐘：${desc}。`,
          `這一刻是 ${H} 點幾分？指針是平順地轉動，不是一格一格跳。`,
          `答案寫成分數，單位是分鐘（例如 2 又 ${frac(1, 2)} 分鐘寫成 ${frac(5, 2)}）。`,
        ],
        input: 'frac',
        unit: '分鐘',
        check: ([p, q]) => sameFrac(p, q, P, Q),
        answer: fr(P, Q),
        hints: [
          '先弄清楚兩根針的速度：分針 60 分鐘轉 360°（每分鐘 6°）；時針 12 小時轉 360°（每分鐘 0.5°）。',
          `${rule}。`,
          `設現在是 ${H} 點 t 分：分針轉了 6t°，時針轉了 ${30 * H} + 0.5t°（${H} 點整時針已經在 ${30 * H}°）。列出方程式解 t。`,
        ],
        frames: () => [
          {
            html: clockSVG(30 * H, 0, kind === 'sym'),
            text: `${H} 點整：時針在 ${30 * H}°（每小時 30°），分針在 0°。設再過 t 分鐘，分針轉了 6t°，時針又多轉 0.5t°，變成 ${hourPart}°。`,
          },
          {
            html: eq(steps.join('<br>')),
            text: `${rule}，所以列出上面的方程式，解出 t = ${fr(P, Q)} 分鐘。`,
          },
          {
            html: clockSVG(30 * H + 0.5 * t, 6 * t, kind === 'sym'),
            text: `t = ${fr(P, Q)} ≈ ${t.toFixed(2)} 分鐘，也就是 ${H} 點 ${Math.floor(t)} 分 ${sec.toFixed(1)} 秒。答案：<b>${fr(P, Q)}</b> 分鐘。`,
          },
        ],
      };
    },
  };

  // ---- 來回跑的狗 ----

  const dogOK = (p) => isInt(p.D, p.a, p.b, p.v)
    && p.a >= 2 && p.b >= 2 && p.v > Math.max(p.a, p.b) && p.D >= 2 && p.D <= 400
    && (p.v * p.D) % (p.a + p.b) === 0 && (p.v * p.D) / (p.a + p.b) <= 999;

  const DOG = {
    make(lv) {
      for (;;) {
        const a = rand(3, 8);
        const b = rand(9, 20);
        const v = rand(b + 2, 36);
        const den = lv === 0 ? 1 : lv === 1 ? 2 : pick([3, 4, 5]);
        const num = lv === 0 ? rand(1, 3) : rand(1, 4 * den);
        const p = { D: ((a + b) * num) / den, a, b, v };
        if (dogOK(p)) return p;
      }
    },
    valid: dogOK,
    build({ D, a, b, v }) {
      const s = a + b;
      const total = (v * D) / s;
      const [tp, tq] = reduce(D, s);
      return {
        name: '來回跑的狗',
        lines: [
          `甲、乙兩地相距 ${D} 公里。男主人從甲地、女主人從乙地同時出發，走向對方：男主人每小時走 ${a} 公里，女主人騎車，每小時 ${b} 公里。`,
          `小狗和男主人一起出發，每小時跑 ${v} 公里。牠一碰到女主人就掉頭跑回男主人，碰到男主人又掉頭跑向女主人，一直來回，直到兩個人碰面。`,
          '小狗總共跑了幾公里？',
        ],
        input: 'int',
        unit: '公里',
        check: ([x]) => x === total,
        answer: String(total),
        hints: [
          '一趟一趟算的話，趟數是無限多（越來越短），很難算。換個想法：小狗總共「跑了多久」？',
          `兩個人面對面走，每小時會靠近 ${a} + ${b} = ${s} 公里。多久之後碰面？`,
          `${D} ÷ ${s} 小時之後碰面，小狗從頭到尾都在跑，距離 = 速度 × 時間。`,
        ],
        frames: () => {
          let gap = D;
          const rows = [];
          for (let i = 0; i < 4; i++) {
            const t1 = gap / (v + b);
            rows.push([`第 ${2 * i + 1} 趟（跑向女主人）`, v * t1]);
            gap -= s * t1;
            const t2 = gap / (v + a);
            rows.push([`第 ${2 * i + 2} 趟（跑回男主人）`, v * t2]);
            gap -= s * t2;
          }
          const body = rows.map(([label, d]) => `<tr><td>${label}</td><td>${d.toFixed(2)} 公里</td></tr>`).join('');
          const table = `<table class="mt-table"><tbody>${body}<tr><td>……</td><td>……</td></tr></tbody></table>`;
          return [
            { html: table, text: '一趟一趟算：每一趟都比上一趟短，可是永遠有下一趟，加不完。' },
            {
              html: '',
              text: `換個想法：兩個人每小時一起靠近 ${a} + ${b} = ${s} 公里，所以 ${D} ÷ ${s} = ${fr(tp, tq)} 小時之後碰面。小狗在這段時間裡一直在跑，跑了 ${v} × ${fr(tp, tq)} = <b>${total}</b> 公里。`,
            },
          ];
        },
      };
    },
  };

  // ---- 分數之和（裂項相消）----
  // 1/(s(s+d)) + 1/((s+d)(s+2d)) + … 一共 n 項，和是 n / (s(s+nd))

  const TELE = {
    make(lv) {
      if (lv === 0) return { s: 1, d: 1, n: rand(4, 8) };
      if (lv === 1) return pick([{ s: 1, d: 1, n: pick([49, 99, 199, 999]) }, { s: 1, d: 1, n: rand(9, 30) }]);
      if (lv === 2) return pick([{ s: rand(1, 4), d: 1, n: rand(20, 120) }, { s: 1, d: 2, n: rand(10, 60) }]);
      return { s: rand(1, 9), d: pick([1, 2, 3]), n: rand(30, 300) };
    },
    valid: (p) => isInt(p.s, p.d, p.n) && p.s >= 1 && p.s <= 20 && p.d >= 1 && p.d <= 4 && p.n >= 3 && p.n <= 100000,
    build({ s, d, n }) {
      const [P, Q] = reduce(n, s * (s + n * d));
      const term = (i) => frac(1, `${s + i * d}×${s + i * d + d}`);
      const shown = n <= 5
        ? Array.from({ length: n }, (_, i) => term(i)).join(' + ')
        : `${term(0)} + ${term(1)} + ${term(2)} + … + ${term(n - 1)}`;
      const factor = d === 1 ? '' : `${frac(1, d)} × `;
      const open = d === 1 ? '' : `${frac(1, d)} × [`;
      const close = d === 1 ? '' : ']';
      const piece = (i) => `(${fr(1, s + i * d)} − ${fr(1, s + (i + 1) * d)})`;
      return {
        name: '分數之和',
        lines: ['把這串分數加起來，總和是多少？', `<b>${shown}</b>`, `一共 ${n} 項。答案寫成最簡分數。不用計算機，也不用一項一項通分。`],
        input: 'frac',
        check: ([p, q]) => sameFrac(p, q, P, Q),
        answer: fr(P, Q),
        hints: [
          `試試把第一項拆成兩個分數相減：${frac(1, `${s}×${s + d}`)} = ${d === 1 ? '' : `${frac(1, d)} × `}(${fr(1, s)} − ${fr(1, s + d)})。`,
          '每一項都能這樣拆。把全部拆開、寫出來，看看會不會有些分數互相消掉。',
          '只有最前面的一個和最後面的一個消不掉，其他都兩兩抵消。',
        ],
        frames: () => [
          {
            html: eq(`${frac(1, 'a×(a+' + d + ')')} = ${d === 1 ? '' : `${frac(1, d)} × `}(${frac(1, 'a')} − ${frac(1, 'a+' + d)})`),
            text: `每一項都能拆成兩個分數相減${d === 1 ? '' : `（再乘 ${frac(1, d)}）`}。例如第一項：${frac(1, `${s}×${s + d}`)} = ${factor}(${fr(1, s)} − ${fr(1, s + d)})。`,
          },
          {
            html: eq(`${open}${piece(0)} + ${piece(1)} + … + ${piece(n - 1)}${close}`),
            text: `全部拆開：每一個括號裡的「減數」，剛好是下一個括號裡的「被減數」，所以中間全部抵消。`,
          },
          {
            html: eq(`${open}${fr(1, s)} − ${fr(1, s + n * d)}${close}`),
            text: `只剩第一個的 ${fr(1, s)} 和最後一個的 ${fr(1, s + n * d)}。${fr(1, s)} − ${fr(1, s + n * d)} = ${fr(n * d, s * (s + n * d))}${d === 1 ? '' : `，再乘 ${frac(1, d)} 得 ${fr(n, s * (s + n * d))}`}，約分後答案是 <b>${fr(P, Q)}</b>。`,
          },
        ],
      };
    },
  };

  // ---- 抽屜原理 ----

  const PIGEON_KINDS = ['socks', 'month', 'suit', 'hair', 'most'];

  const PIGEON = {
    make(lv) {
      if (lv === 0) return { kind: 'socks', k: rand(2, 5), m: 2 };
      if (lv === 1) {
        return pick([
          { kind: 'socks', k: rand(3, 6), m: rand(2, 3) },
          { kind: 'month', m: rand(2, 3) },
          { kind: 'suit', m: rand(2, 3) },
        ]);
      }
      if (lv === 2) {
        return pick([
          { kind: 'month', m: rand(3, 5) },
          { kind: 'suit', m: rand(3, 5) },
          { kind: 'hair', N: pick([100, 1000, 5000, 20000]) },
          { kind: 'most', k: rand(3, 8), m: rand(2, 4) },
        ]);
      }
      return pick([
        { kind: 'hair', N: pick([100000, 150000, 200000]) },
        { kind: 'most', k: rand(5, 10), m: rand(3, 5) },
        { kind: 'socks', k: rand(6, 10), m: rand(3, 5) },
      ]);
    },
    valid(p) {
      if (!PIGEON_KINDS.includes(p.kind)) return false;
      if (p.kind === 'hair') return isInt(p.N) && p.N >= 10 && p.N <= 1000000;
      if (p.kind === 'month' || p.kind === 'suit') return isInt(p.m) && p.m >= 2 && p.m <= 6;
      return isInt(p.k, p.m) && p.k >= 2 && p.k <= 10 && p.m >= 2 && p.m <= 5;
    },
    build(p) {
      const { kind } = p;
      const boxes = kind === 'month' ? 12 : kind === 'suit' ? 4 : p.k;
      const m = p.m;
      const total = kind === 'hair' ? p.N + 2 : kind === 'most' ? boxes * (m - 1) : boxes * (m - 1) + 1;
      const noun = { socks: '顏色', month: '月份', suit: '花色', most: '顏色' }[kind];
      const lines = {
        socks: [`抽屜裡有 ${p.k} 種顏色的襪子，每種顏色都有很多隻。在黑暗中看不見顏色，隨手摸出襪子。`, `至少要摸出幾隻，才能保證一定有 ${m} 隻是同一種顏色？`],
        month: [`一個班級至少要有幾個人，才能保證一定有 ${m} 個人是同一個月出生的？`, '（一年 12 個月，不管哪一年）'],
        suit: [`一副撲克牌（不含鬼牌）有 ♠ ♥ ♦ ♣ 四種花色，每種 13 張。把牌蓋起來，一張一張抽。`, `至少要抽幾張，才能保證一定有 ${m} 張花色相同？`],
        hair: [`一個人的頭髮最多有 ${p.N} 根（也可能一根都沒有，也就是 0 到 ${p.N} 根都有可能）。`, '至少要有幾個人，才能保證其中一定有兩個人頭髮根數一樣多？'],
        most: [`襪子有 ${p.k} 種顏色，每種顏色都有很多隻。你隨手摸出一些襪子。`, `最多可以摸出幾隻，還是「沒有任何一種顏色湊到 ${m} 隻」？（再多摸一隻，就一定會有）`],
      }[kind];
      return {
        name: '抽屜原理',
        lines,
        input: 'int',
        unit: kind === 'month' || kind === 'hair' ? '個人' : kind === 'suit' ? '張' : '隻',
        check: ([x]) => x === total,
        answer: String(total),
        hints: kind === 'hair'
          ? [
            '不用去數頭髮。想一想：頭髮的根數一共有幾種可能？（別忘了 0 根）',
            `共有 ${p.N + 1} 種可能。把每一種可能當成一個「抽屜」，人就是要放進抽屜的東西。`,
            `運氣最差的情況：前 ${p.N + 1} 個人剛好各佔一個抽屜（根數都不一樣）。再多一個人呢？`,
          ]
          : [
            '想像運氣最差的情況：怎麼摸／抽，才能拖到最後一刻才湊到？',
            `運氣最差的時候，${boxes} 種${noun}每一種都剛好有 ${m - 1} 個，還沒有湊到 ${m} 個。這時總共有幾個？`,
            kind === 'most' ? `就是 ${boxes} × ${m - 1}。` : `${boxes} × ${m - 1} 個之後，再多一個，不管它是哪一種${noun}，都會湊到 ${m} 個。`,
          ],
        frames: () => {
          if (kind === 'hair') {
            return [
              { html: '', text: `頭髮的根數有 0、1、2、……、${p.N}，一共 ${p.N + 1} 種可能，當成 ${p.N + 1} 個抽屜。` },
              { html: '', text: `運氣最差：前 ${p.N + 1} 個人剛好各佔一個抽屜（頭髮根數兩兩不同）。第 ${p.N + 2} 個人不管有幾根頭髮，都會和前面某個人一樣。所以至少要 <b>${p.N + 2}</b> 個人。（柏林有三百多萬人，頭髮最多二十萬根左右，所以一定有兩個人頭髮一樣多。）` },
            ];
          }
          const rows = kind === 'most' ? m - 1 : m;
          const fig = dotsSVG(rows, boxes, (r, c) => (r < m - 1 ? 'd-a' : kind !== 'most' && c === 0 ? 'd-b' : ''), `${boxes} 個抽屜，每個放 ${m - 1} 個`);
          const worst = { html: fig, text: `把每一種${noun}當成一個抽屜（共 ${boxes} 個）。最差的情況：每個抽屜剛好放了 ${m - 1} 個，還沒有任何一個抽屜湊到 ${m} 個，總共 ${boxes} × ${m - 1} = ${boxes * (m - 1)} 個。` };
          if (kind === 'most') return [worst, { html: '', text: `所以最多可以摸 ${boxes} × ${m - 1} = <b>${total}</b> 隻，再多摸一隻就一定有某種顏色湊到 ${m} 隻了。` }];
          return [worst, { html: fig, text: `再多一個（淡色的點），不管放進哪個抽屜，那個抽屜都會變成 ${m} 個。所以至少要 ${boxes * (m - 1)} + 1 = <b>${total}</b>。` }];
        },
      };
    },
  };

  // ---- 數字填空 ----
  // 表格每一列的中間數字，是由左右兩個兩位數的十位數、個位數算出來的兩個數「接在一起」

  const tn = (v) => Math.floor(v / 10);
  const un = (v) => v % 10;
  const DRULES = {
    straight: {
      fn: (L, R) => [tn(L) + tn(R), un(L) + un(R)],
      hint: '試試「十位數和十位數」、「個位數和個位數」各自做運算。',
      explain: (L, R) => `十位加十位：${tn(L)} + ${tn(R)} = ${tn(L) + tn(R)}；個位加個位：${un(L)} + ${un(R)} = ${un(L) + un(R)}`,
    },
    cross: {
      fn: (L, R) => [tn(L) + un(R), un(L) + tn(R)],
      hint: '試試把左邊的十位數和右邊的個位數配成一對，左邊的個位數和右邊的十位數配成另一對。',
      explain: (L, R) => `左十位加右個位：${tn(L)} + ${un(R)} = ${tn(L) + un(R)}；左個位加右十位：${un(L)} + ${tn(R)} = ${un(L) + tn(R)}`,
    },
    product: {
      fn: (L, R) => [tn(L) * tn(R), un(L) * un(R)],
      hint: '試試把「十位數和十位數」、「個位數和個位數」各自相乘。',
      explain: (L, R) => `十位乘十位：${tn(L)} × ${tn(R)} = ${tn(L) * tn(R)}；個位乘個位：${un(L)} × ${un(R)} = ${un(L) * un(R)}`,
    },
  };
  const digitsMid = (rule, L, R) => Number(DRULES[rule].fn(L, R).join(''));

  // 三列範例要能唯一決定第四列：別的規則如果也符合前三列，算出來的第四列必須一樣
  function digitsOK(p) {
    if (!p || !has(DRULES, p.rule) || !Array.isArray(p.rows) || p.rows.length !== 4) return false;
    const goodRow = (r) => Array.isArray(r) && r.length === 2 && r.every((v) => isInt(v) && v >= 11 && v <= 99 && v % 10 !== 0);
    if (!p.rows.every(goodRow)) return false;
    const last = p.rows[3];
    const ans = digitsMid(p.rule, last[0], last[1]);
    return Object.keys(DRULES).every((k) => k === p.rule
      || !p.rows.slice(0, 3).every(([L, R]) => digitsMid(k, L, R) === digitsMid(p.rule, L, R))
      || digitsMid(k, last[0], last[1]) === ans);
  }

  const digitsTable = (rows, mids) => `<table class="mt-table mt-grid"><tbody>${rows.map(([L, R], i) => `<tr><td>${L}</td><td>${mids[i]}</td><td>${R}</td></tr>`).join('')}</tbody></table>`;

  const DIGITS = {
    make(lv) {
      const rule = lv === 0 ? 'straight' : lv === 1 ? 'cross' : lv === 2 ? pick(['cross', 'product']) : 'product';
      const two = () => 10 * rand(1, 9) + rand(1, 9);
      for (;;) {
        const p = { rule, rows: [0, 1, 2, 3].map(() => [two(), two()]) };
        if (digitsOK(p)) return p;
      }
    },
    valid: digitsOK,
    build({ rule, rows }) {
      const mids = rows.map(([L, R]) => digitsMid(rule, L, R));
      const ans = mids[3];
      const R0 = DRULES[rule];
      return {
        name: '數字填空',
        lines: ['下面的表格，每一列都藏著同一個規則：中間的數字，是由左、右兩個數算出來的。', digitsTable(rows, [mids[0], mids[1], mids[2], '？']), '最後一列中間的「？」是多少？'],
        input: 'int',
        check: ([x]) => x === ans,
        answer: String(ans),
        hints: [
          '先只看第一列：把左右兩個數都拆成十位數和個位數。',
          '中間的數字其實是兩個小數字「接在一起」寫出來的，例如 126 是 12 和 6，或 1 和 26。想想會是哪兩個數。',
          R0.hint,
        ],
        frames: () => {
          const [L, R] = rows[0];
          const [L3, R3] = rows[3];
          const [x, y] = R0.fn(L3, R3);
          return [
            { html: digitsTable(rows, [mids[0], mids[1], mids[2], '？']), text: '先拿第一列研究：左邊的數和右邊的數，怎麼變成中間那個數？' },
            { html: eq(`${L} 和 ${R}<br>${R0.explain(L, R)}<br>接在一起 → <b>${mids[0]}</b>`), text: `第一列的規則找到了。用第二、三列檢查一下：${R0.explain(rows[1][0], rows[1][1])}，接起來是 ${mids[1]}，沒錯；第三列也是。` },
            { html: digitsTable(rows, mids), text: `最後一列：${L3} 和 ${R3}。${R0.explain(L3, R3)}。把 ${x} 和 ${y} 接在一起，答案是 <b>${ans}</b>。` },
          ];
        },
      };
    },
  };

  // ---- 秤重 ----

  const WEIGH = {
    make(lv) {
      if (lv <= 1) {
        const n = lv === 0 ? rand(5, 8) : rand(8, 12);
        const w = pick(lv === 0 ? [10, 20] : [10, 20, 50, 100]);
        return { kind: 'tray', n, w, d: pick(lv === 0 ? [1, 2] : [1, 2, 5]), k: rand(1, n) };
      }
      const n = lv === 2 ? 4 : pick([5, 5, 6]);
      const S = [];
      while (!S.length) for (let i = 0; i < n; i++) if (Math.random() < 0.5) S.push(i);
      return { kind: 'balls', n, S };
    },
    valid(p) {
      if (p.kind === 'tray') return isInt(p.n, p.w, p.d, p.k) && p.n >= 4 && p.n <= 20 && p.w >= 1 && p.d >= 1 && p.k >= 1 && p.k <= p.n;
      if (p.kind === 'balls') {
        return isInt(p.n) && p.n >= 3 && p.n <= 6 && Array.isArray(p.S) && p.S.length > 0
          && p.S.every((i, j) => isInt(i) && i >= 0 && i < p.n && (j === 0 || i > p.S[j - 1]));
      }
      return false;
    },
    build(p) {
      if (p.kind === 'tray') {
        const { n, w, d, k } = p;
        const T = (n * (n + 1)) / 2;
        const X = w * T + k * d;
        return {
          name: '秤重',
          lines: [
            `倉庫裡有 ${n} 個托盤，每個托盤都放著很多巧克力片，每片本來重 ${w} 克。但有一個托盤的巧克力片「每片多了 ${d} 克」（${w + d} 克）。`,
            `你從第 1 個托盤取 1 片、第 2 個托盤取 2 片、……、第 ${n} 個托盤取 ${n} 片，全部放上電子秤，只秤一次，讀數是 <b>${X} 克</b>。`,
            '超重的是第幾個托盤？',
          ],
          input: 'int',
          unit: '號',
          check: ([x]) => x === k,
          answer: String(k),
          hints: [
            '如果沒有任何托盤超重，這一堆巧克力片應該重多少克？（先算一共取了幾片）',
            `一共取了 1 + 2 + … + ${n} = ${T} 片。每片 ${w} 克，應該是 ${T * w} 克。`,
            '多出來的重量，是超重托盤取出的那幾片，每片多的克數加起來。想想它是幾片？',
          ],
          frames: () => [
            {
              html: dotsSVG(n, n, (r, c) => (c <= r ? (r === k - 1 ? 'd-b' : 'd-black') : ''), `${n} 行的三角形`),
              text: `每一行代表一個托盤取出的片數：第 i 個托盤取 i 片，共 1 + 2 + … + ${n} = ${T} 片。如果都沒超重，應該重 ${T} × ${w} = ${T * w} 克。`,
            },
            {
              html: '',
              text: `實際是 ${X} 克，多了 ${X} − ${T * w} = ${k * d} 克。超重托盤取出的每一片多 ${d} 克，所以多出來的克數 = 取出的片數 × ${d}，片數是 ${k * d} ÷ ${d} = ${k}。第 ${k} 個托盤取了 ${k} 片，所以超重的是第 <b>${k}</b> 個托盤。`,
            },
          ],
        };
      }
      const { n, S } = p;
      const base = 10 * (2 ** n - 1);
      const E = S.reduce((s, i) => s + 2 ** i, 0);
      const R = base + E;
      return {
        name: '秤重',
        lines: [
          `倉庫裡有 ${n} 箱鋼珠，每顆本來重 10 克。但有一箱或好幾箱的鋼珠每顆多了 1 克（11 克）。`,
          `你從第 1 箱取 1 顆、第 2 箱取 2 顆、第 3 箱取 4 顆、第 4 箱取 8 顆……（每一箱取的顆數是前一箱的 2 倍），一共 ${2 ** n - 1} 顆，放上電子秤只秤一次，讀數是 <b>${R} 克</b>。`,
          '哪些箱子的鋼珠超重？（可以多選）',
        ],
        input: 'choice',
        multi: true,
        options: Array.from({ length: n }, (_, i) => `第 ${i + 1} 箱<br><small>取 ${2 ** i} 顆</small>`),
        check: (sel) => sel.join() === S.join(),
        answer: S.map((i) => `第 ${i + 1} 箱`).join('、'),
        hints: [
          `如果全部正常，這 ${2 ** n - 1} 顆應該重 ${base} 克。實際多了多少克？那就是超重的鋼珠有幾顆。`,
          `多出來的 ${E} 顆超重鋼珠，是從哪幾箱取出的？每一箱取的顆數是 1、2、4、8……`,
          `試著把 ${E} 拆成 1、2、4、8、16……裡不重複的幾個數相加（每個數最多用一次）。這種拆法只有一種。`,
        ],
        frames: () => {
          const rows = Array.from({ length: n }, (_, i) => `<tr class="${S.includes(i) ? 'pick' : 'dim'}"><td>第 ${i + 1} 箱</td><td>${2 ** i}</td><td>${S.includes(i) ? '超重' : ''}</td></tr>`).join('');
          const table = `<table class="mt-table mt-ages"><thead><tr><th>箱子</th><th>取幾顆</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
          return [
            { html: '', text: `全部正常的話應該是 ${2 ** n - 1} × 10 = ${base} 克。實際 ${R} 克，多了 <b>${E}</b> 克。每顆超重的鋼珠多 1 克，所以被取出的超重鋼珠剛好有 ${E} 顆。` },
            { html: table, text: `每一箱取的顆數是 1、2、4、8……（2 的次方）。${E} = ${S.map((i) => 2 ** i).reverse().join(' + ')}，而任何數字拆成「不重複的 2 的次方」只有一種拆法，所以超重的就是第 ${S.map((i) => i + 1).join('、')} 箱，不會搞混。` },
          ];
        },
      };
    },
  };

  // ---- 鎖鏈 ----
  // m 段鎖鏈，每段 m−1 個環。每開一個環要 c 元，或直接買一條新的要 P 元

  function chainSVG(m, r, mode) {
    const gap = 16;
    const rw = 24;
    const rowH = 26;
    let body = '';
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < r; j++) {
        const open = mode === 'each' ? j === 0 : mode === 'one' ? i === 0 : false;
        body += `<rect class="${open ? 'ch-open' : 'ch-ring'}" x="${2 + j * gap}" y="${4 + i * rowH}" width="${rw}" height="14" rx="7"/>`;
      }
    }
    const width = (r - 1) * gap + rw + 4;
    return `<svg class="mt-fig mt-chain" style="max-width:${Math.max(width * 2.4, 180)}px" viewBox="0 0 ${width} ${m * rowH + 4}" role="img" aria-label="${m} 段鎖鏈">${body}</svg>`;
  }

  const CHAIN = {
    make(lv) {
      const m = lv === 1 ? rand(4, 6) : rand(5, 7);
      const c = pick([10, 20, 25, 30, 40, 50]);
      const lo = (m - 1) * c;
      const hi = m * c;
      const P = Math.random() < 0.6 ? 5 * rand(lo / 5 + 1, hi / 5 - 1) : lo - 5 * rand(1, 3);
      return { m, c, P };
    },
    valid: (p) => isInt(p.m, p.c, p.P) && p.m >= 4 && p.m <= 7 && p.c >= 5 && p.c <= 100 && p.P >= 1 && p.P <= 2000 && p.P !== (p.m - 1) * p.c,
    build({ m, c, P }) {
      const r = m - 1;
      const total = Math.min(P, r * c);
      return {
        name: '鎖鏈',
        lines: [
          `農夫有 ${m} 段鎖鏈，每段 ${r} 個環。他想把它們全部接成一條 ${m * r} 個環、頭尾相接的封閉鎖鏈。`,
          `把鎖鏈上的一個環鋸開、再焊起來，要花 ${c} 元。農夫也可以直接到店裡買一條 ${m * r} 個環的新鎖鏈，要 ${P} 元。`,
          '農夫最少要花多少錢？',
        ],
        input: 'int',
        unit: '元',
        check: ([x]) => x === total,
        answer: String(total),
        hints: [
          `最直接的做法：每一段都開一個環，去接下一段。要開幾個環？跟買新的比比看。`,
          '還有更省的辦法：想想看，有沒有可能把某一段「整段都拆開」，把拆開的環當成接頭？',
          `一段有 ${r} 個環，全部拆開就有 ${r} 個接頭；剩下 ${m - 1} 段首尾相接成一圈，正好要 ${m - 1} 個接頭。`,
        ],
        frames: () => [
          { html: chainSVG(m, r, 'plain'), text: `${m} 段鎖鏈，每段 ${r} 個環。直接買新的要 ${P} 元。` },
          { html: chainSVG(m, r, 'each'), text: `每一段各開一個環（藍色）去接下一段，一共要開 ${m} 個環，花 ${m} × ${c} = ${m * c} 元。` },
          { html: chainSVG(m, r, 'one'), text: `更聰明：把第一段的 ${r} 個環全部開成接頭（藍色），去連接另外 ${m - 1} 段，連成一圈剛好需要 ${m - 1} 個接頭。只開了 ${r} 個環，花 ${r} × ${c} = ${r * c} 元。` },
          { html: '', text: `三種做法：買新的 ${P} 元、每段開一個環 ${m * c} 元、整段拆開 ${r * c} 元。最便宜的是 <b>${total}</b> 元。` },
        ],
      };
    },
  };

  // ---- 過橋 ----

  // t 由小到大。回傳最省時間的安排：steps（誰過橋、方向、花幾分鐘）和 total
  function bridgePlan(t) {
    const steps = [];
    const go = (who, dir) => steps.push({ who: who.slice(), dir, cost: Math.max(...who.map((i) => t[i])) });
    let rem = t.map((_, i) => i);
    while (rem.length > 3) {
      const a = rem[0];
      const b = rem[1];
      const y = rem[rem.length - 2];
      const z = rem[rem.length - 1];
      if (t[a] + 2 * t[b] + t[z] <= 2 * t[a] + t[y] + t[z]) {
        go([a, b], '→'); go([a], '←'); go([y, z], '→'); go([b], '←');
      } else {
        go([a, z], '→'); go([a], '←'); go([a, y], '→'); go([a], '←');
      }
      rem = rem.slice(0, -2);
    }
    if (rem.length === 3) {
      go([rem[0], rem[2]], '→'); go([rem[0]], '←'); go([rem[0], rem[1]], '→');
    } else {
      go(rem, '→');
    }
    return { steps, total: steps.reduce((s, x) => s + x.cost, 0) };
  }

  // 最快的人一直當護送：一個一個帶過去、自己再走回來
  const bridgeNaive = (t) => t.slice(1).reduce((s, v) => s + v, 0) + (t.length - 2) * t[0];

  const NAMES = ['A', 'B', 'C', 'D', 'E'];

  const BRIDGE = {
    make(lv) {
      for (;;) {
        const t = lv === 1 || (lv === 2 && Math.random() < 0.5)
          ? [rand(1, 3), rand(4, 8), rand(9, 16), rand(17, 30)]
          : [rand(1, 4), rand(5, 9), rand(10, 18), rand(19, 30), rand(31, 50)];
        if (bridgePlan(t).total < bridgeNaive(t)) return { t };
      }
    },
    valid: (p) => Array.isArray(p.t) && (p.t.length === 4 || p.t.length === 5)
      && p.t.every((v, i) => isInt(v) && v >= 1 && v <= 99 && (i === 0 || v > p.t[i - 1])),
    build({ t }) {
      const n = t.length;
      const plan = bridgePlan(t);
      const naive = bridgeNaive(t);
      const who = (idx) => idx.map((i) => NAMES[i]).join('、');
      return {
        name: '過橋',
        lines: [
          `夜裡，${n} 個人要走過一座搖晃的吊橋。橋一次最多只能走 2 個人，而且一定要拿手電筒（只有 1 支），所以每次有人過橋之後，都要有人把手電筒送回來。兩個人一起走時，速度由比較慢的人決定。`,
          `每個人單獨過橋需要：${t.map((v, i) => `<b>${NAMES[i]}</b> ${v} 分鐘`).join('、')}。`,
          '全部的人都過橋，最少要花幾分鐘？',
        ],
        input: 'int',
        unit: '分鐘',
        check: ([x]) => x === plan.total,
        answer: String(plan.total),
        hints: [
          '每次過橋之後，都要有人把手電筒帶回來。帶回來的人當然最好走得快。',
          `讓最快的 ${NAMES[0]} 一個一個護送大家，需要 ${naive} 分鐘，但不是最省的。最慢的兩個人如果「一起過橋」，慢的時間只算一次。`,
          `想辦法讓最慢的兩個人一起過橋，手電筒再由對岸走得快的人送回來。有兩種安排（最快的兩人當搬運工，或最快的人來回兩次），兩種都算算看，取比較少的。`,
        ],
        frames: () => {
          let sum = 0;
          const rows = plan.steps.map((s, i) => {
            sum += s.cost;
            return `<tr><td>${i + 1}</td><td>${who(s.who)}</td><td>${s.dir === '→' ? '過橋 →' : '← 送手電筒回來'}</td><td>${s.cost}</td><td>${sum}</td></tr>`;
          }).join('');
          const table = `<table class="mt-table"><thead><tr><th>步</th><th>誰走</th><th></th><th>花</th><th>累計</th></tr></thead><tbody>${rows}</tbody></table>`;
          return [
            { html: '', text: `最直覺的做法：讓最快的 ${NAMES[0]} 一直當護送，帶一個人過去、自己走回來，再帶下一個。總共要 ${naive} 分鐘。` },
            { html: '', text: '省時間的關鍵：最慢的兩個人「一起」過橋，慢的時間只算一次；而手電筒由對岸原本就走得快的人送回來，這樣慢的人就不必來回走。' },
            { html: table, text: `照這樣安排，全部過橋一共 <b>${plan.total}</b> 分鐘${plan.total < naive ? `，比一直護送的 ${naive} 分鐘少 ${naive - plan.total} 分鐘` : ''}。` },
          ];
        },
      };
    },
  };

  // ---- 騎士擺放 ----
  // m × n 棋盤最多放幾匹馬，互相吃不到？（只出能用 4×2 區塊證明上限的尺寸）

  const knightsOK = (p) => isInt(p.m, p.n) && p.m >= 4 && p.n >= 4 && p.m <= 12 && p.n <= 12
    && ((p.m % 4 === 0 && p.n % 2 === 0) || (p.m % 2 === 0 && p.n % 4 === 0));

  function boardSVG(m, n, withKnights) {
    const S = 30;
    let body = '';
    for (let r = 0; r < m; r++) {
      for (let c = 0; c < n; c++) {
        const light = (r + c) % 2 === 0;
        body += `<rect class="${light ? 'kn-l' : 'kn-d'}" x="${c * S}" y="${r * S}" width="${S}" height="${S}"/>`;
        if (withKnights && light) body += `<text class="kn-n" x="${c * S + S / 2}" y="${r * S + S / 2}" dy=".36em" text-anchor="middle">♞</text>`;
      }
    }
    return `<svg class="mt-fig mt-board" style="max-width:${Math.max(n * 36, 140)}px" viewBox="0 0 ${n * S} ${m * S}" role="img" aria-label="${m} 乘 ${n} 的棋盤">${body}</svg>`;
  }

  // 4×2 的小區塊：同樣數字的兩格，馬跳一步就能互相吃到
  function blockSVG() {
    const S = 44;
    const nums = [[1, 2, 3, 4], [3, 4, 1, 2]];
    let body = '';
    nums.forEach((row, r) => row.forEach((v, c) => {
      body += `<rect class="${(r + c) % 2 === 0 ? 'kn-l' : 'kn-d'}" x="${c * S}" y="${r * S}" width="${S}" height="${S}"/>`;
      body += `<text class="kn-num" x="${c * S + S / 2}" y="${r * S + S / 2}" dy=".36em" text-anchor="middle">${v}</text>`;
    }));
    return `<svg class="mt-fig mt-board" style="max-width:240px" viewBox="0 0 ${4 * S} ${2 * S}" role="img" aria-label="4 乘 2 的區塊，標上 1 到 4">${body}</svg>`;
  }

  const KNIGHTS = {
    make: (lv) => {
      const [m, n] = lv === 1
        ? pick([[4, 4], [4, 6], [6, 4], [4, 8], [8, 4]])
        : pick([[8, 8], [6, 8], [8, 6], [8, 10], [10, 8], [4, 12], [12, 4], [12, 8]]);
      return { m, n };
    },
    valid: knightsOK,
    build({ m, n }) {
      const total = (m * n) / 2;
      const wide = n % 4 === 0 && m % 2 === 0; // 4 格寬、2 格高的區塊排得下；否則橫過來用（2 格寬、4 格高）
      return {
        name: '騎士擺放',
        lines: [
          `西洋棋的「馬」走「日」字：先直走（或橫走）2 格，再轉彎走 1 格，可以吃掉落點上的棋子。`,
          `在 ${m} × ${n} 的棋盤上（每格最多放 1 匹馬），要讓<b>任何一匹馬都吃不到另一匹</b>，最多可以放幾匹？`,
        ],
        input: 'int',
        unit: '匹',
        check: ([x]) => x === total,
        answer: String(total),
        hints: [
          '先在小棋盤上試試，例如 4 × 4 最多放幾匹？再看看有沒有規律。',
          '馬走一步，會從深色格跳到淺色格，或從淺色格跳到深色格。這代表什麼？',
          '放得到某個數目，還要證明不能更多：試著把棋盤切成很多相同的小塊，每一小塊最多只能放幾匹？',
        ],
        frames: () => [
          { html: boardSVG(m, n, true), text: `把馬全部放在淺色格：馬走一步一定換顏色，所以淺色格上的馬永遠吃不到彼此。淺色格有 ${m} × ${n} ÷ 2 = ${total} 格，所以至少放得下 ${total} 匹。` },
          { html: blockSVG(), text: '接著證明不能更多。看一個 4 × 2 的小區塊，把格子標上數字：相同數字的兩格，馬跳一步就能吃到對方（例如兩個 1）。所以每個數字最多放 1 匹，這個區塊最多 4 匹。' },
          { html: '', text: `${m} × ${n} 的棋盤剛好可以切成 ${(m * n) / 8} 個 ${wide ? '4 × 2' : '2 × 4'} 的區塊，每塊最多 4 匹，所以最多 ${(m * n) / 8} × 4 = <b>${total}</b> 匹。放得下 ${total}，又不能更多，答案就是 ${total}。` },
        ],
      };
    },
  };

  // ---- 倒水 ----

  const JUG_UNIT = '公升';

  // 兩個壺（容量 a < b），最少幾步讓其中一個壺剛好有 t？每一步：裝滿、倒空、或倒進另一個壺。回傳 { n, path } 或 null
  function jugSolve(a, b, t) {
    const seen = new Map([[0, null]]);
    const queue = [[0, 0]];
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      if (x === t || y === t) {
        const path = [];
        let key = x * 100 + y;
        while (seen.get(key)) {
          const [prev, label] = seen.get(key);
          path.push({ label, x: Math.floor(key / 100), y: key % 100 });
          key = prev;
        }
        path.reverse();
        return { n: path.length, path };
      }
      const ab = Math.min(x, b - y);
      const ba = Math.min(y, a - x);
      const next = [
        [a, y, `裝滿 ${a} ${JUG_UNIT}壺`],
        [x, b, `裝滿 ${b} ${JUG_UNIT}壺`],
        [0, y, `倒空 ${a} ${JUG_UNIT}壺`],
        [x, 0, `倒空 ${b} ${JUG_UNIT}壺`],
        [x - ab, y + ab, `把 ${a} ${JUG_UNIT}壺的水倒進 ${b} ${JUG_UNIT}壺`],
        [x + ba, y - ba, `把 ${b} ${JUG_UNIT}壺的水倒進 ${a} ${JUG_UNIT}壺`],
      ];
      for (const [nx, ny, label] of next) {
        const key = nx * 100 + ny;
        if (seen.has(key)) continue;
        seen.set(key, [x * 100 + y, label]);
        queue.push([nx, ny]);
      }
    }
    return null;
  }

  // 所有可出的題目（容量 2 到 19）依最少步數分好，第一次出題時才算
  let jugPool = null;
  const JUG_RANGE = [
    { maxB: 8, lo: 3, hi: 6 },
    { maxB: 11, lo: 6, hi: 9 },
    { maxB: 13, lo: 9, hi: 13 },
    { maxB: 19, lo: 13, hi: 22 },
  ];
  function jugsFor(lv) {
    if (!jugPool) {
      jugPool = [];
      for (let b = 3; b <= 19; b++) {
        for (let a = 2; a < b; a++) {
          for (let t = 1; t < b; t++) {
            if (t === a || t % gcd(a, b) !== 0) continue;
            const sol = jugSolve(a, b, t);
            if (sol && sol.n >= 3) jugPool.push({ a, b, t, n: sol.n });
          }
        }
      }
    }
    const { maxB, lo, hi } = JUG_RANGE[lv];
    return jugPool.filter((q) => q.b <= maxB && q.n >= lo && q.n <= hi);
  }

  function jugSVG(a, b, x, y, t) {
    const U = Math.max(9, Math.min(22, Math.floor(190 / b)));
    const W = 74;
    const H = b * U + 62;
    const base = H - 34;
    const jug = (cap, amt, left, label) => {
      let s = `<rect class="jug-water${amt === t ? ' goal' : ''}" x="${left}" y="${base - amt * U}" width="${W}" height="${amt * U}"/>`;
      for (let k = 1; k < cap; k++) s += `<line class="jug-tick" x1="${left}" x2="${left + 7}" y1="${base - k * U}" y2="${base - k * U}"/>`;
      s += `<path class="jug-body" d="M${left} ${base - cap * U} V${base} H${left + W} V${base - cap * U}"/>`;
      s += `<text class="jug-amt" x="${left + W / 2}" y="${base - Math.max(amt * U / 2, 12) + 6}" text-anchor="middle">${amt}</text>`;
      s += `<text class="jug-cap" x="${left + W / 2}" y="${base + 16}" text-anchor="middle">${label}</text>`;
      s += `<text class="jug-cap" x="${left + W / 2}" y="${base + 30}" text-anchor="middle">最多 ${cap} ${JUG_UNIT}</text>`;
      return s;
    };
    return `<svg class="mt-fig mt-jugfig" viewBox="0 0 260 ${H}" role="img" aria-label="兩個水壺，現在有 ${x} 和 ${y} ${JUG_UNIT}">${jug(a, x, 30, '小壺')}${jug(b, y, 156, '大壺')}</svg>`;
  }

  function jugsSim({ a, b, t, n: best }, api) {
    let x = 0;
    let y = 0;
    let moves = 0;
    let finished = false;
    const fig = h('div', { class: 'mt-figure' });
    const info = h('div', { class: 'mt-jug-info' });
    const note = h('div', { class: 'mt-jug-note' });
    function refresh() {
      fig.innerHTML = jugSVG(a, b, x, y, t);
      info.textContent = `目標：任何一個壺剛好有 ${t} ${JUG_UNIT}　步數：${moves}`;
      if (!finished && (x === t || y === t)) {
        finished = true;
        note.textContent = '';
        api.solved({ penalty: Math.max(0, moves - best) * 3, note: `用了 ${moves} 步（最少 ${best} 步）`, qualifies: moves <= best + 2 });
      }
    }
    const act = (fn) => () => {
      if (finished) return;
      const [px, py] = [x, y];
      fn();
      if (px === x && py === y) {
        note.textContent = '這一步沒有任何變化';
        return;
      }
      note.textContent = '';
      moves++;
      refresh();
    };
    const btn = (label, fn) => h('button', { type: 'button', class: 'mt-simbtn', onclick: act(fn) }, label);
    const pourAB = () => { const q = Math.min(x, b - y); x -= q; y += q; };
    const pourBA = () => { const q = Math.min(y, a - x); y -= q; x += q; };
    const controls = h('div', { class: 'mt-jug-ctl' },
      h('div', {}, h('div', { class: 'mt-jug-lab' }, `小壺（${a}）`), btn('裝滿', () => { x = a; }), btn('倒空', () => { x = 0; })),
      h('div', {}, h('div', { class: 'mt-jug-lab' }, '互相倒'), btn('小壺 → 大壺', pourAB), btn('大壺 → 小壺', pourBA)),
      h('div', {}, h('div', { class: 'mt-jug-lab' }, `大壺（${b}）`), btn('裝滿', () => { y = b; }), btn('倒空', () => { y = 0; })),
    );
    const reset = h('button', { type: 'button', class: 'mt-simbtn', onclick: () => { if (finished) return; x = 0; y = 0; moves = 0; note.textContent = ''; refresh(); } }, '重來');
    refresh();
    return h('div', { class: 'mt-jugs' }, fig, info, controls, h('div', { class: 'mt-jug-row' }, reset, note));
  }

  const JUGS = {
    make(lv) {
      const { a, b, t } = pick(jugsFor(lv));
      return { a, b, t };
    },
    valid(p) {
      if (!isInt(p.a, p.b, p.t) || p.a < 2 || p.a >= p.b || p.b > 19 || p.t < 1 || p.t >= p.b || p.t === p.a || p.t % gcd(p.a, p.b) !== 0) return false;
      const sol = jugSolve(p.a, p.b, p.t);
      return Boolean(sol) && sol.n >= 3;
    },
    build({ a, b, t }) {
      const sol = jugSolve(a, b, t);
      return {
        name: '倒水',
        lines: [
          `有兩個沒有刻度的水壺，一個剛好裝 ${a} ${JUG_UNIT}，一個剛好裝 ${b} ${JUG_UNIT}。水龍頭的水要多少有多少，水也可以倒掉。`,
          '每一步可以：把一個壺裝滿、把一個壺倒空，或把一個壺的水倒進另一個壺（倒到對方滿，或自己空為止）。',
          `想辦法讓其中一個壺裡剛好有 <b>${t} ${JUG_UNIT}</b>。步數越少越好。`,
        ],
        input: 'sim',
        sim: (api) => jugsSim({ a, b, t, n: sol.n }, api),
        answer: `最少 ${sol.n} 步（見解說）`,
        hints: [
          '沒有刻度，只能靠「裝滿」和「倒到滿／倒到空」來量出水量。想想每次倒完，剩下的水量是多少。',
          `試試反覆做同一件事：把一個壺裝滿，倒進另一個壺，倒滿了就把那個壺倒空，再繼續。看看水量會依序出現哪些數字。`,
          `最省的做法，前 ${Math.min(3, sol.n)} 步是：${sol.path.slice(0, 3).map((s) => s.label).join('；')}。`,
        ],
        frames: () => [
          { html: jugSVG(a, b, 0, 0, t), text: `起點：兩個壺都是空的。目標是讓其中一個壺剛好有 ${t} ${JUG_UNIT}。最少要 ${sol.n} 步。` },
          ...sol.path.map((s, i) => ({ html: jugSVG(a, b, s.x, s.y, t), text: `第 ${i + 1} 步：${s.label}。現在小壺有 ${s.x}、大壺有 ${s.y} ${JUG_UNIT}。${i === sol.n - 1 ? `<b>剛好有 ${t} ${JUG_UNIT}！</b>` : ''}` })),
        ],
      };
    },
  };

  // ---- 幾個小問答（選一個答案，答錯可以再選）----

  const QUIZ_ITEMS = {
    wine: {
      name: '酒與水',
      lines: [
        '桌上有兩個一樣大的高腳杯：一杯裝酒，另一杯裝同樣多的水。',
        '先從酒杯舀一些酒倒進水杯，攪拌均勻；再從水杯舀同樣多的混合液倒回酒杯，兩杯又都和一開始一樣滿了。（假設都沒有灑出來，酒和水可以完全混合。）',
        '現在哪一邊比較多？',
      ],
      options: ['水杯裡的酒，比酒杯裡的水多', '酒杯裡的水，比水杯裡的酒多', '一樣多'],
      answer: 2,
      hints: ['兩個杯子最後都和一開始一樣滿。', '酒杯少了多少酒？這些空出來的地方，是被什麼補上的？'],
      frames: [
        '兩個杯子最後都和一開始一樣滿。酒杯裡只有酒和水，所以酒杯少了多少酒，空出來的地方就被同樣多的水補上。',
        '而酒杯少掉的酒，只可能跑到水杯裡（酒一滴也沒有灑掉）。所以：<b>水杯裡的酒 = 酒杯少掉的酒 = 酒杯多出的水</b>，一樣多。',
        '用數字驗證：每杯 100 毫升，第一次倒 10 毫升酒到水杯（水杯變成 100 水 + 10 酒）。再倒回 10 毫升混合液，裡面有酒約 0.91、水約 9.09 毫升。酒杯裡的水是 9.09；水杯裡的酒是 10 − 0.91 = 9.09，一樣多。',
      ],
    },
    lake: {
      name: '沉到湖底的石頭',
      lines: [
        '你在湖中央划著一艘小船，船上載著好幾塊很重的大石頭。你把石頭一塊一塊丟進湖裡，它們很快沉到湖底。',
        '石頭全部沉到湖底之後，這座湖的水位和丟之前比起來，會怎麼變？',
      ],
      options: ['升高', '不變', '降低'],
      answer: 2,
      hints: ['比較兩種情況：石頭在船上、石頭在湖底，各自「擠開」了多少水？', '漂在水上的東西，擠開的水和它自己一樣重。'],
      frames: [
        '石頭在船上的時候，船和石頭一起漂在水上，擠開的水重量，等於石頭的重量。例如石頭重 10 公斤，就擠開 10 公升的水。',
        '石頭沉到湖底之後，它擠開的水，只有「石頭自己的體積」那麼多。石頭比水重（密度是水的 2 到 3 倍），體積只有 3 到 5 公升左右。',
        '擠開的水變少了（10 公升 → 3 到 5 公升），所以水位<b>降低</b>。',
      ],
    },
    fruit: {
      name: '蘋果與柳丁',
      lines: [
        '有三個箱子：一個只裝蘋果、一個只裝柳丁、一個蘋果和柳丁混著裝。箱子外面貼著三張標籤：「蘋果」、「柳丁」、「蘋果＋柳丁」。',
        '可是標籤全部貼錯了，沒有任何一個是對的。你看不到箱子裡面，只能從<b>一個</b>箱子裡拿出<b>一個</b>水果來看，然後就要說出三個箱子各裝了什麼。',
        '你應該從哪個箱子拿水果？',
      ],
      options: ['貼著「蘋果」的箱子', '貼著「柳丁」的箱子', '貼著「蘋果＋柳丁」的箱子'],
      answer: 2,
      hints: ['標籤全部是錯的，這代表每個箱子「不可能」是什麼？', '哪一個箱子，你光憑標籤，就能知道裡面一定是「純的」？'],
      frames: [
        '標籤全錯，所以貼著「蘋果＋柳丁」的箱子，裡面一定不是混合的，只可能是純蘋果或純柳丁。從這個箱子拿，拿到什麼就知道它是什麼。',
        '如果拿出蘋果：這個箱子是蘋果。貼「柳丁」的箱子不可能是柳丁，也不可能是蘋果（已經用掉），只能是混合；剩下貼「蘋果」的就是柳丁。拿出柳丁的話，道理一樣。',
        '如果改從貼著「蘋果」的箱子拿：它不可能是純蘋果，只可能是純柳丁或混合。拿到蘋果，就知道它是混合；可是拿到柳丁，卻分不出它是純柳丁還是混合，沒辦法保證一次就分清楚。所以要從<b>貼「蘋果＋柳丁」的箱子</b>拿。',
      ],
    },
    horses: {
      name: '誰的馬最慢',
      lines: [
        '國王留下遺囑：兩個兒子騎馬比賽，從皇宮出發、跑到市中心再回來，<b>馬最慢</b>的人，才能繼承全部財產。',
        '兩個兒子都慢慢騎、誰也不肯先到，比賽永遠結束不了。一位智者只對他們說了一句話，他們立刻跳上馬，飛快地衝向市中心。',
        '智者說了什麼？',
      ],
      options: ['「兩個人換一下，各騎對方的馬。」', '「兩個人改騎同一匹馬。」', '「你們改成用跑的，不要騎馬。」', '「比賽改成誰最快誰贏。」'],
      answer: 0,
      hints: ['規定看的是「馬」，不是「人」。', '如果你騎的是別人的馬，你希望那匹馬快還是慢？'],
      frames: [
        '規定是「馬最慢的人」繼承財產，看的是馬，不是人。',
        '換了馬之後，你騎的是對方的馬。你要贏，就要讓「對方的馬」最慢，也就是自己騎的這匹馬要用最快的速度衝到終點，於是兩個人都拼命催馬往前跑。這道題用<b>交換馬匹</b>，就把「比慢」變成了「比快」。',
      ],
    },
  };

  // rot：選項轉幾格，正確答案才不會永遠排在同一個位置
  const QUIZ = {
    make: () => {
      const id = pick(Object.keys(QUIZ_ITEMS));
      return { id, rot: rand(0, QUIZ_ITEMS[id].options.length - 1) };
    },
    valid: (p) => has(QUIZ_ITEMS, p.id) && isInt(p.rot) && p.rot >= 0 && p.rot < QUIZ_ITEMS[p.id].options.length,
    build({ id, rot }) {
      const it = QUIZ_ITEMS[id];
      const n = it.options.length;
      const options = it.options.map((_, k) => it.options[(k + rot) % n]);
      const answer = (it.answer - rot + n) % n;
      return {
        name: it.name,
        lines: it.lines,
        input: 'choice',
        multi: false,
        options,
        check: ([i]) => i === answer,
        answer: options[answer],
        hints: it.hints,
        frames: () => it.frames.map((text) => ({ html: '', text })),
      };
    },
  };

  // ---- 圓桌晚會 ----
  // e 位外向者、i 位內向者圍圓桌，每個人的兩個鄰居不能都是外向者。
  // 外向者最多兩個連坐一組，每組之間至少要隔兩位內向者，所以可行 ⇔ i ≥ 2 × ⌈e/2⌉

  const circleOK = (i, e) => i >= 2 * Math.ceil(e / 2);

  const CIRCLE = {
    make() {
      if (Math.random() < 0.5) {
        const n = rand(11, 40);
        return { i: n, e: n };
      }
      const e = rand(8, 30);
      return { e, i: 2 * Math.ceil(e / 2) + pick([-2, -1, 0, 1, 2]) };
    },
    valid: (p) => isInt(p.i, p.e) && p.i >= 2 && p.e >= 2 && p.i + p.e <= 200,
    build({ i, e }) {
      const ok = circleOK(i, e);
      const groups = Math.ceil(e / 2);
      // 可行時畫出一種坐法：每組外向者後面接兩位內向者，多的內向者放在最後
      let seats = '';
      if (ok) {
        for (let g = 0; g < groups; g++) seats += (g === groups - 1 && e % 2 ? '外' : '外外') + '內內';
        seats += '內'.repeat(i - 2 * groups);
      }
      const shown = seats.length > 30 ? `${seats.slice(0, 30)}……` : seats;
      return {
        name: '圓桌晚會',
        lines: [
          `兩個俱樂部的人一起吃晚餐，圍著一張大圓桌坐：外向俱樂部 ${e} 人、內向俱樂部 ${i} 人，共 ${e + i} 個座位。`,
          '規定：不管是內向者還是外向者，每個人的左右兩邊，<b>不能同時都是外向者</b>（免得中間的人被兩邊的外向者吵得受不了）。',
          '有辦法排出符合規定的座位嗎？',
        ],
        input: 'choice',
        multi: false,
        options: ['有辦法', '不可能'],
        check: ([k]) => (k === 0) === ok,
        answer: ok ? '有辦法' : '不可能',
        hints: [
          '先想外向者怎麼坐：三個外向者連坐，中間那個人就違規了。所以外向者最多幾個連坐在一起？',
          `外向者最多 2 人一組，${e} 位外向者至少要分成 ${groups} 組。`,
          '每兩組外向者中間，要隔幾位內向者？只隔 1 位行不行？',
        ],
        frames: () => [
          { html: '', text: `外向者不能 3 個連坐，所以最多 2 人一組。${e} 位外向者，至少要分成 ${groups} 組（每組 2 人，奇數的話最後一組 1 人）。` },
          { html: '', text: `兩組外向者中間如果只隔 1 位內向者，這位內向者兩邊都是外向者，違規；所以每兩組中間至少要隔 2 位內向者。圓桌一共有 ${groups} 個空隙，至少需要 2 × ${groups} = ${2 * groups} 位內向者。` },
          ok
            ? { html: '', text: `現在有 ${i} 位內向者，${i} ≥ ${2 * groups}，夠用。坐法例如（外＝外向、內＝內向，圍成一圈）：<b>${shown}</b>。答案：<b>有辦法</b>。` }
            : { html: '', text: `現在只有 ${i} 位內向者，${i} < ${2 * groups}，不夠把每一組外向者隔開，所以不可能。答案：<b>不可能</b>。（如果兩個俱樂部人數是偶數，兩兩一組輪流坐就行了。）` },
        ],
      };
    },
  };

  M.register('clock', CLOCK_TYPE, [1, 2, 3]);
  M.register('dog', DOG, [0, 1, 2]);
  M.register('tele', TELE, [1, 2, 3]);
  M.register('pigeon', PIGEON, [0, 1, 2, 3]);
  M.register('digits', DIGITS, [0, 1, 2, 3]);
  M.register('weigh', WEIGH, [0, 1, 2, 3]);
  M.register('chain', CHAIN, [1, 2]);
  M.register('bridge', BRIDGE, [1, 2, 3]);
  M.register('knights', KNIGHTS, [1, 2]);
  M.register('jugs', JUGS, [0, 1, 2, 3]);
  M.register('quiz', QUIZ, [0, 1]);
  M.register('circle', CIRCLE, [1]);

  M.more = { CLOCK, QUIZ_ITEMS, DRULES, digitsMid, bridgePlan, bridgeNaive, jugSolve, jugsFor, circleOK, knightsOK };
})();
