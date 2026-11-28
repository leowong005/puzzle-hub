// 數學謎題：真話假話的邏輯題（誰說真話、誰是小偷、島上的居民）和數字謎題
// （胡說八道的計算機、十字格規律、冪的個位數、排列整除、0 和 1 的倍數、歐元歐分、一真一假的數字、重複寫兩遍的數字）。
// 靠 MathPuzzles.register 掛進 math.js 的題庫。每個題型的格式見 math.js
(function () {
  const M = window.MathPuzzles;
  const { rand, pick, isInt } = M.helpers;

  const PEOPLE = ['甲', '乙', '丙', '丁', '戊', '己'];
  const eq = (html) => `<div class="mt-eq">${html}</div>`;
  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const shuffle = (list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const sameSet = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const mark = (ok) => (ok ? '<b class="mk-ok">✔</b>' : '<b class="mk-no">✘</b>');
  const digitSum = (x) => String(x).split('').reduce((s, c) => s + Number(c), 0);
  const factorial = (n) => (n <= 1 ? 1 : n * factorial(n - 1));

  // ---- 說話的人：「我們當中有幾個人在說謊」----

  function liarsSolve(n, c, about) {
    const sols = [];
    for (let L = 0; L <= n; L++) {
      const truth = c.map((v) => (about === 'liars' ? v === L : v === n - L));
      if (truth.filter(Boolean).length === n - L) sols.push({ L, truth });
    }
    return sols;
  }
  const liarsOK = (p) => isInt(p.n) && p.n >= 3 && p.n <= 6 && Array.isArray(p.c) && p.c.length === p.n && p.c.every((v) => isInt(v) && v >= 1 && v <= p.n)
    && (p.about === 'liars' || p.about === 'truth') && (() => { const s = liarsSolve(p.n, p.c, p.about); return s.length === 1 && s[0].truth.some(Boolean); })();

  const LIARS = {
    make(lv) {
      const n = lv === 1 ? rand(3, 4) : lv === 2 ? rand(4, 5) : rand(5, 6);
      for (let i = 0; i < 4000; i++) {
        const c = lv === 1 ? shuffle(Array.from({ length: n }, (_, k) => k + 1)) : Array.from({ length: n }, () => rand(1, n));
        const about = lv === 3 && Math.random() < 0.5 ? 'truth' : 'liars';
        const sols = liarsSolve(n, c, about);
        if (sols.length === 1 && sols[0].truth.some(Boolean)) return { n, c, about };
      }
      return { n: 4, c: [1, 2, 3, 4], about: 'liars' };
    },
    valid: liarsOK,
    build({ n, c, about }) {
      const sol = liarsSolve(n, c, about)[0];
      const who = sol.truth.map((t, i) => (t ? i : -1)).filter((i) => i >= 0);
      const names = PEOPLE.slice(0, n);
      const word = about === 'liars' ? '在說謊' : '說真話';
      const sayings = c.map((v, i) => `${names[i]}：「我們當中有 ${v} 個人${word}。」`);
      return {
        name: '找出說謊者',
        lines: [
          `${n} 個奇怪的人聚在一起，每個人說了一句話：`,
          ...sayings,
          '每個人要麼只說真話，要麼只說假話，沒有模稜兩可。誰說的是真話？（可能不只一個人，請把說真話的都選出來）',
        ],
        input: 'choice',
        multi: true,
        options: names,
        check: (v) => sameSet(v, who),
        answer: who.map((i) => names[i]).join('、'),
        hints: [
          `如果說謊的人有 L 個，那麼說真話的人就有 ${n} − L 個。先猜一個 L，看看會發生什麼事。`,
          about === 'liars'
            ? '誰說的話剛好符合「說謊的人有 L 個」，誰就是在說真話；其他人說的就是假話。'
            : `誰說的話剛好符合「說真話的有 ${n} − L 個」，誰就是在說真話；其他人說的就是假話。`,
          `把 L 從 0 試到 ${n}：只有一個 L，「說中的人數」剛好等於「說真話的人數 ${n} − L」，不會自相矛盾。`,
        ],
        frames: () => {
          const rows = [];
          for (let L = 0; L <= n; L++) {
            const truth = c.map((v) => (about === 'liars' ? v === L : v === n - L));
            const t = truth.filter(Boolean).length;
            const good = t === n - L;
            const hit = truth.map((x, i) => (x ? names[i] : '')).filter(Boolean).join('、') || '沒有人';
            rows.push(`<tr class="${good ? 'pick' : 'out'}"><td>${L}</td><td>${n - L}</td><td>${hit}（${t} 人）</td><td>${good ? '✔ 沒有矛盾' : '矛盾'}</td></tr>`);
          }
          return [
            { html: `<table class="mt-table mt-ages"><thead><tr><th>說謊</th><th>說真話</th><th>說的話對得上的人</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table>`, text: `逐一假設說謊的人有 0 到 ${n} 個（第 1 欄）。如果真的是 L 個說謊，那說真話的有 ${n} − L 個（第 2 欄）；而「說的話符合這個數字」的人（第 3 欄）就是說真話的人，他們的人數必須剛好等於第 2 欄的數字。` },
            { html: '', text: `只有「說謊者 ${sol.L} 個」不會矛盾，所以說真話的是 <b>${who.map((i) => names[i]).join('、')}</b>。（其他人說的數字都不符合，是在說謊。）` },
          ];
        },
      };
    },
  };

  // ---- 誰是小偷 ----

  function thiefTruth(st, thief) {
    const truth = [];
    st.forEach((s, i) => {
      let v;
      if (s.t === 'self') v = thief !== i;
      else if (s.t === 'is') v = thief === s.x;
      else if (s.t === 'not') v = thief !== s.x;
      else if (s.t === 'lie') v = !truth[s.x];
      else v = truth[s.x];
      truth.push(v);
    });
    return truth;
  }
  const thiefSols = (st, k) => st.map((_, th) => th).filter((th) => thiefTruth(st, th).filter(Boolean).length === k);
  const thiefText = (s, i) => {
    switch (s.t) {
      case 'self': return '我沒有偷畫。';
      case 'is': return `畫是${PEOPLE[s.x]}偷的。`;
      case 'not': return `畫不是${PEOPLE[s.x]}偷的。`;
      case 'lie': return `${PEOPLE[s.x]}在說謊！`;
      default: return `${PEOPLE[s.x]}說的是真話。`;
    }
  };
  const thiefStOK = (st) => Array.isArray(st) && st.every((s, i) => s && ['self', 'is', 'not', 'lie', 'true'].includes(s.t)
    && (s.t === 'self' || (isInt(s.x) && s.x >= 0 && s.x < st.length && (s.t === 'is' || s.t === 'not' ? s.x !== i : s.t === 'lie' || s.t === 'true' ? s.x < i : true))));
  const thiefOK = (p) => isInt(p.k) && p.k >= 1 && Array.isArray(p.st) && p.st.length >= 4 && p.st.length <= 5 && thiefStOK(p.st) && thiefSols(p.st, p.k).length === 1;

  const THIEF = {
    make(lv) {
      const n = lv === 2 ? 4 : 5;
      for (let it = 0; it < 30000; it++) {
        const k = lv === 2 ? 1 : pick([1, 2]);
        const st = [];
        for (let i = 0; i < n; i++) {
          const kinds = i === 0 ? ['self', 'is', 'not'] : ['self', 'is', 'not', 'lie', 'lie', 'true'];
          const t = pick(kinds);
          if (t === 'self') st.push({ t });
          else if (t === 'lie' || t === 'true') st.push({ t, x: rand(0, i - 1) });
          else {
            let x = rand(0, n - 1);
            while (x === i) x = rand(0, n - 1);
            st.push({ t, x });
          }
        }
        if (st.filter((s) => s.t === 'lie' || s.t === 'true').length < 2) continue;
        if (thiefSols(st, k).length === 1) return { k, st };
      }
      return { k: 1, st: [{ t: 'self' }, { t: 'lie', x: 0 }, { t: 'lie', x: 1 }, { t: 'is', x: 1 }] };
    },
    valid: thiefOK,
    build({ k, st }) {
      const n = st.length;
      const names = PEOPLE.slice(0, n);
      const th = thiefSols(st, k)[0];
      const rows = st.map((_, cand) => {
        const truth = thiefTruth(st, cand);
        const t = truth.filter(Boolean).length;
        const good = cand === th;
        return `<tr class="${good ? 'pick' : 'out'}"><td>${names[cand]}</td>${truth.map((v) => `<td>${mark(v)}</td>`).join('')}<td>${t} 人${good ? ' ✔' : ''}</td></tr>`;
      });
      return {
        name: '誰是小偷？',
        lines: [
          `博物館裡有一幅珍貴的畫被偷了。從監視錄影帶可以隱約看見有一個人，顯然這個小偷是獨自作案。`,
          `員警抓住了 ${n} 個嫌疑犯進行訊問，只有 ${k} 個人說了真話，另外 ${n - k} 個人都說了謊話。供詞如下：`,
          ...st.map((s, i) => `${names[i]}：${thiefText(s, i)}`),
          '請問是誰偷走了那幅畫？',
        ],
        input: 'choice',
        multi: false,
        options: names,
        check: ([v]) => v === th,
        answer: names[th],
        hints: [
          `每個人的話不是真就是假，而且剛好有 ${k} 個人說真話。可以一個一個「假設他是小偷」，看看每個人的話是真是假。`,
          `假設某個人是小偷後，先判斷「我沒有偷」「畫是誰偷的」這類話的真假；再往下判斷「誰在說謊」「誰說的是真話」這類話（要看前面那個人的話是真是假）。`,
          `數一數說真話的人數，只有一個人當小偷的時候，說真話的人數剛好是 ${k}。`,
        ],
        frames: () => [
          { html: `<table class="mt-table mt-ages"><thead><tr><th>小偷</th>${names.map((nm) => `<th>${nm}</th>`).join('')}<th>真話數</th></tr></thead><tbody>${rows.join('')}</tbody></table>`, text: `把每個人當成小偷試一次（第 1 欄）。後面每一欄是那個人說的話：真話（✔）還是假話（✘）；最後一欄是說真話的人數。` },
          { html: '', text: `只有假設小偷是 <b>${names[th]}</b> 的時候，說真話的人剛好是 ${k} 人，其他情形的人數都不對。所以 ${names[th]} 偷了畫。` },
        ],
      };
    },
  };

  // ---- 島上的居民（誠實人只說真話，騙子只說假話）----

  function islandTruth(s, honest, n) {
    const knaves = honest.filter((h) => !h).length;
    switch (s.t) {
      case 'knave': return !honest[s.x];
      case 'knight': return honest[s.x];
      case 'same': return honest[s.x] === honest[s.y];
      case 'diff': return honest[s.x] !== honest[s.y];
      case 'atleast': return knaves >= s.k;
      case 'exactly': return knaves === s.k;
      default: return knaves === n;
    }
  }
  function islandSolve(n, st) {
    const res = [];
    for (let mask = 0; mask < 1 << n; mask++) {
      const honest = Array.from({ length: n }, (_, i) => Boolean(mask & (1 << i)));
      if (st.every((s, i) => islandTruth(s, honest, n) === honest[i])) res.push(honest);
    }
    return res;
  }
  const who = (x, i) => (x === i ? '我' : PEOPLE[x]);
  function islandText(s, i) {
    switch (s.t) {
      case 'knave': return `${who(s.x, i)}是騙子。`;
      case 'knight': return `${who(s.x, i)}是誠實的人。`;
      case 'same': return `${who(s.x, i)}和${who(s.y, i)}是同一類的人。`;
      case 'diff': return `${who(s.x, i)}和${who(s.y, i)}不是同一類的人。`;
      case 'atleast': return `我們之中至少有 ${s.k} 個騙子。`;
      case 'exactly': return `我們之中恰好有 ${s.k} 個騙子。`;
      default: return '我們全都是騙子。';
    }
  }
  const islandOK = (p) => Array.isArray(p.st) && p.st.length >= 3 && p.st.length <= 4
    && p.st.every((s) => s && ['knave', 'knight', 'same', 'diff', 'atleast', 'exactly', 'all'].includes(s.t)
      && (s.x === undefined || (isInt(s.x) && s.x >= 0 && s.x < p.st.length)) && (s.y === undefined || (isInt(s.y) && s.y >= 0 && s.y < p.st.length)))
    && (() => { const sol = islandSolve(p.st.length, p.st); return sol.length === 1 && sol[0].some(Boolean); })();

  const ISLAND = {
    make(lv) {
      const n = lv === 2 ? 3 : 4;
      for (let it = 0; it < 30000; it++) {
        const st = [];
        for (let i = 0; i < n; i++) {
          const t = pick(['knave', 'knight', 'same', 'diff', 'atleast', 'exactly', 'all', 'knave', 'same']);
          if (t === 'knave' || t === 'knight') st.push({ t, x: rand(0, n - 1) });
          else if (t === 'same' || t === 'diff') {
            const x = rand(0, n - 1);
            let y = rand(0, n - 1);
            while (y === x) y = rand(0, n - 1);
            st.push({ t, x, y });
          } else if (t === 'atleast' || t === 'exactly') st.push({ t, k: rand(1, n - 1) });
          else st.push({ t });
        }
        const sol = islandSolve(n, st);
        if (sol.length === 1 && sol[0].some(Boolean) && sol[0].some((h) => !h)) return { st };
      }
      return { st: [{ t: 'knave', x: 1 }, { t: 'same', x: 0, y: 2 }, { t: 'atleast', k: 2 }] };
    },
    valid: islandOK,
    build({ st }) {
      const n = st.length;
      const names = PEOPLE.slice(0, n);
      const sol = islandSolve(n, st)[0];
      const honest = sol.map((h, i) => (h ? i : -1)).filter((i) => i >= 0);
      const rows = [];
      for (let mask = (1 << n) - 1; mask >= 0; mask--) {
        const hon = Array.from({ length: n }, (_, i) => Boolean(mask & (1 << i)));
        const marks = st.map((s, i) => islandTruth(s, hon, n) === hon[i]);
        const good = marks.every(Boolean);
        rows.push(`<tr class="${good ? 'pick' : 'out'}"><td class="nw">${hon.map((h) => (h ? '誠' : '騙')).join(' ')}</td>${marks.map((m) => `<td>${mark(m)}</td>`).join('')}</tr>`);
      }
      return {
        name: '島上的居民',
        lines: [
          `一座島上的居民不是「誠實人」（只說真話）就是「騙子」（只說假話）。你遇到 ${n} 個居民，他們各說了一句話：`,
          ...st.map((s, i) => `${names[i]}：「${islandText(s, i)}」`),
          '誰是誠實人？（可能不只一個，請把誠實的人都選出來）',
        ],
        input: 'choice',
        multi: true,
        options: names,
        check: (v) => sameSet(v, honest),
        answer: honest.map((i) => names[i]).join('、'),
        hints: [
          `每個人不是誠實人就是騙子，一共只有 ${1 << n} 種可能。可以一種一種假設，檢查每個人說的話有沒有矛盾。`,
          '誠實人說的話一定是真的；騙子說的話一定是假的。如果某個人的身分和他說的話對不上，這種假設就不成立。',
          `把 ${1 << n} 種假設都檢查一遍，只有一種沒有任何矛盾。（也可以先從「我們之中……」這類話找線索）`,
        ],
        frames: () => [
          { html: `<table class="mt-table mt-ages mt-chk"><thead><tr><th class="nw">身分<br>${names.join(' ')}</th>${names.map((nm) => `<th>${nm}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`, text: '第 1 欄是假設每個人的身分：誠＝誠實人，騙＝騙子（依甲乙丙丁的順序）。後面每一欄是那個人說的話：✔ 表示他的身分和他說的話對得上（誠實人說真話、騙子說假話）。只要有一個 ✘，這個假設就不成立。' },
          { html: '', text: `只有「${sol.map((h, i) => `${names[i]}${h ? '誠實' : '騙子'}`).join('、')}」所有人都對得上，所以誠實的人是 <b>${honest.map((i) => names[i]).join('、')}</b>。` },
        ],
      };
    },
  };

  // ---- 胡說八道的計算機 ----

  const CPART = {
    D: { name: '兩個數的差（大的減小的）', f: (a, b) => Math.abs(a - b) },
    S: { name: '兩個數的和', f: (a, b) => a + b },
    S1: { name: '兩個數的和再減 1', f: (a, b) => a + b - 1 },
    P: { name: '兩個數的積', f: (a, b) => a * b },
    DS: { name: '兩個數「每一個數字」加起來的總和', f: (a, b) => digitSum(a) + digitSum(b) },
  };
  const CKEYS = Object.keys(CPART);
  const cOut = (rule, a, b) => Number(`${CPART[rule[0]].f(a, b)}${CPART[rule[1]].f(a, b)}`);
  const CRULES = CKEYS.flatMap((x) => CKEYS.filter((y) => y !== x).map((y) => [x, y]));
  // 除了 rule 以外，還有哪些規則也對得上所有例子
  const calcRivals = (rule, ex) => CRULES.filter((r) => r.join() !== rule.join() && ex.every(([a, b]) => cOut(r, a, b) === cOut(rule, a, b)));
  const calcOK = (p) => Array.isArray(p.rule) && p.rule.length === 2 && p.rule.every((k) => CKEYS.includes(k)) && p.rule[0] !== p.rule[1]
    && Array.isArray(p.ex) && p.ex.length >= 4 && p.ex.length <= 5 && p.ex.every((e) => Array.isArray(e) && isInt(e[0], e[1]) && e[0] !== e[1] && e[0] >= 1 && e[1] >= 1)
    && Array.isArray(p.q) && isInt(p.q[0], p.q[1]) && p.q[0] !== p.q[1] && p.q[0] >= 1 && p.q[1] >= 1
    && calcRivals(p.rule, p.ex).every((r) => cOut(r, p.q[0], p.q[1]) === cOut(p.rule, p.q[0], p.q[1]));

  const CALC = {
    make(lv) {
      const pool = lv === 1 ? ['D', 'S', 'P'] : lv === 2 ? ['D', 'S', 'S1', 'P'] : CKEYS;
      const hi = lv === 1 ? 12 : lv === 2 ? 25 : 40;
      for (let it = 0; it < 2000; it++) {
        const rule = [pick(pool), pick(pool)];
        if (rule[0] === rule[1] || (lv === 3 && !rule.includes('DS') && Math.random() < 0.7)) continue;
        const pairs = [];
        while (pairs.length < 5) {
          const a = rand(2, hi);
          const b = rand(2, hi);
          if (a !== b && !pairs.some(([x, y]) => x === a && y === b)) pairs.push([a, b]);
        }
        const ex = pairs.slice(0, 4);
        const q = pairs[4];
        if (calcOK({ rule, ex, q })) return { rule, ex, q };
      }
      return { rule: ['D', 'S1'], ex: [[8, 3], [9, 1], [18, 7], [12, 4]], q: [6, 2] };
    },
    valid: calcOK,
    build({ rule, ex, q }) {
      const ans = cOut(rule, q[0], q[1]);
      const rows = ex.map(([a, b]) => {
        const l = String(CPART[rule[0]].f(a, b));
        const r = String(CPART[rule[1]].f(a, b));
        return `<tr><td>${a} + ${b}</td><td>${l}${r}</td><td>${l}</td><td>${r}</td></tr>`;
      });
      const ql = CPART[rule[0]].f(q[0], q[1]);
      const qr = CPART[rule[1]].f(q[0], q[1]);
      return {
        name: '胡說八道的計算機',
        lines: [
          '這部計算機算加法的方式很奇怪：輸入兩個數字相加，會給出下面這些答案：',
          eq(ex.map(([a, b]) => `${a} + ${b} = ${cOut(rule, a, b)}`).join('<br>')),
          `其實這背後有一套規則。按照同樣的規則，${q[0]} + ${q[1]} 會等於多少？`,
        ],
        input: 'int',
        check: ([v]) => v === ans,
        answer: String(ans),
        hints: [
          '每一行的答案都可以「切成兩段」：兩個數字拼在一起。前一段和後一段各自有各自的規則。',
          `前一段的規則：${CPART[rule[0]].name}。試試看，對得上嗎？`,
          `後一段的規則：${CPART[rule[1]].name}。（最後把兩段拼起來寫成一個數字。）`,
        ],
        frames: () => [
          { html: `<table class="mt-table"><thead><tr><th>算式</th><th>答案</th><th>前一段</th><th>後一段</th></tr></thead><tbody>${rows.join('')}</tbody></table>`, text: '把每個答案切成兩段來看。' },
          { html: eq(`前一段 = ${CPART[rule[0]].name}<br>後一段 = ${CPART[rule[1]].name}`), text: '每一行都符合這兩條規則。' },
          { html: eq(`${q[0]} + ${q[1]}：前一段 = ${ql}，後一段 = ${qr}，拼起來是 <b>${ans}</b>`), text: `照規則算 ${q[0]} + ${q[1]}，兩段拼起來就是 ${ans}。` },
        ],
      };
    },
  };

  // ---- 十字格找規律 ----

  // 外圍 8 格（列, 行）和中間 4 個深色格；每個深色格有兩個緊鄰的外圍格、兩個斜角的外圍格
  const GR_OUT = [[0, 1], [0, 2], [1, 0], [1, 3], [2, 0], [2, 3], [3, 1], [3, 2]];
  const GR_GRAY = [[1, 1], [1, 2], [2, 1], [2, 2]];
  const GR_NEI = [
    { orth: [0, 2], diag: [4, 1] },
    { orth: [1, 3], diag: [0, 5] },
    { orth: [4, 6], diag: [2, 7] },
    { orth: [5, 7], diag: [3, 6] },
  ];
  const GR_RULES = {
    r1: { f: (dg, og) => dg[0] * dg[1] - (og[0] + og[1]), s: (dg, og) => `${dg[0]} × ${dg[1]} − (${og[0]} + ${og[1]})`, name: '斜角兩個數字相乘，減去緊鄰兩個數字的和' },
    r2: { f: (dg, og) => dg[0] * dg[1] + (og[0] + og[1]), s: (dg, og) => `${dg[0]} × ${dg[1]} + (${og[0]} + ${og[1]})`, name: '斜角兩個數字相乘，加上緊鄰兩個數字的和' },
    r3: { f: (dg, og) => dg[0] + dg[1] + og[0] * og[1], s: (dg, og) => `(${dg[0]} + ${dg[1]}) + ${og[0]} × ${og[1]}`, name: '斜角兩個數字相加，加上緊鄰兩個數字的積' },
    r4: { f: (dg, og) => og[0] * og[1] - (dg[0] + dg[1]), s: (dg, og) => `${og[0]} × ${og[1]} − (${dg[0]} + ${dg[1]})`, name: '緊鄰兩個數字相乘，減去斜角兩個數字的和' },
  };
  const grayVals = (outer, rule) => GR_NEI.map((nb) => GR_RULES[rule].f(nb.diag.map((i) => outer[i]), nb.orth.map((i) => outer[i])));
  const gridOK = (p) => Array.isArray(p.outer) && p.outer.length === 8 && p.outer.every((v) => isInt(v) && v >= 1 && v <= 9)
    && Object.prototype.hasOwnProperty.call(GR_RULES, p.rule) && isInt(p.hide) && p.hide >= 0 && p.hide < 4
    && grayVals(p.outer, p.rule).every((v) => v >= 1 && v <= 99)
    && Object.keys(GR_RULES).every((r) => {
      const g = grayVals(p.outer, r);
      const mine = grayVals(p.outer, p.rule);
      return g.every((v, i) => i === p.hide || v === mine[i]) ? g[p.hide] === mine[p.hide] : true;
    });

  function gridHTML(outer, gray, hide, mk) {
    let html = '<div class="gr-board">';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const oi = GR_OUT.findIndex(([rr, cc]) => rr === r && cc === c);
        const gi = GR_GRAY.findIndex(([rr, cc]) => rr === r && cc === c);
        if (oi >= 0) {
          const cls = mk ? (mk.diag.includes(oi) ? ' gr-d' : mk.orth.includes(oi) ? ' gr-o' : '') : '';
          html += `<span class="gr-c${cls}">${outer[oi]}</span>`;
        } else if (gi >= 0) {
          const q = gi === hide && !(mk && mk.reveal);
          html += `<span class="gr-c gr-g${gi === hide ? ' gr-q' : ''}">${q ? '?' : gray[gi]}</span>`;
        } else html += '<span class="gr-e"></span>';
      }
    }
    return `${html}</div>`;
  }

  const GRID = {
    make(lv) {
      const rules = lv === 0 ? ['r1'] : lv === 1 ? ['r1', 'r2'] : ['r1', 'r2', 'r3', 'r4'];
      for (let it = 0; it < 5000; it++) {
        const p = { outer: Array.from({ length: 8 }, () => rand(1, lv === 2 ? 6 : 9)), rule: pick(rules), hide: rand(0, 3) };
        if (gridOK(p)) return p;
      }
      return { outer: [3, 9, 2, 6, 1, 7, 5, 4], rule: 'r1', hide: 1 };
    },
    valid: gridOK,
    build({ outer, rule, hide }) {
      const gray = grayVals(outer, rule);
      const nb = GR_NEI[hide];
      const dg = nb.diag.map((i) => outer[i]);
      const og = nb.orth.map((i) => outer[i]);
      return {
        name: '找出規律',
        lines: [
          '下面的格子裡有很多數字，其中一格是問號。每個深色格子裡的數字，都是由它周圍四個白色格子的數字算出來的，而且四個深色格子用的是同一個規律。',
          gridHTML(outer, gray, hide, null),
          '請找出規律，在問號的位置填上正確的數字。',
        ],
        input: 'int',
        check: ([v]) => v === gray[hide],
        answer: String(gray[hide]),
        hints: [
          '先看一個沒有問號的深色格子，它周圍有 4 個白色格子：兩個在斜角、兩個緊鄰（上下或左右）。深色格子的數字是怎麼從這 4 個數字算出來的？',
          '「斜角兩個」和「緊鄰兩個」各自要加起來還是乘起來？再把兩個結果加或減。',
          `規律是：${GR_RULES[rule].name}。`,
        ],
        frames: () => {
          const o = (hide + 1) % 4; // 拿另一個有數字的深色格子來驗證規律
          const nb2 = GR_NEI[o];
          const dg2 = nb2.diag.map((i) => outer[i]);
          const og2 = nb2.orth.map((i) => outer[i]);
          return [
            { html: gridHTML(outer, gray, hide, nb2), text: `先拿一個有數字的深色格子來驗證：斜角（藍框）是 ${dg2.join('、')}，緊鄰（綠框）是 ${og2.join('、')}，深色格子是 ${gray[o]}。<b>${GR_RULES[rule].name}</b>：${GR_RULES[rule].s(dg2, og2)} = ${gray[o]}。其他有數字的深色格子也都符合。` },
            { html: gridHTML(outer, gray, hide, { ...nb, reveal: true }), text: `問號這一格：斜角（藍框）是 ${dg.join('、')}，緊鄰（綠框）是 ${og.join('、')}。照規律算：${GR_RULES[rule].s(dg, og)} = <b>${gray[hide]}</b>。` },
          ];
        },
      };
    },
  };

  // ---- 冪的雜耍：最後一位數字 ----

  const powMod10 = (b, e) => {
    let r = 1;
    let base = b % 10;
    let x = e;
    while (x > 0) {
      if (x & 1) r = (r * base) % 10;
      base = (base * base) % 10;
      x >>= 1;
    }
    return r;
  };
  const cycle10 = (d) => {
    const seq = [];
    let v = d % 10;
    do { seq.push(v); v = (v * d) % 10; } while (seq[0] !== v && seq.length < 8);
    return seq;
  };
  const lastOK = (p) => Array.isArray(p.bases) && p.bases.length >= 3 && p.bases.length <= 5 && p.bases.every((b) => isInt(b) && b >= 2 && b <= 9999) && isInt(p.e) && p.e >= 2 && p.e <= 5000;

  const LASTDIGIT = {
    make(lv) {
      const cnt = lv === 1 ? 3 : lv === 2 ? 4 : 5;
      const set = new Set();
      while (set.size < cnt) set.add(lv === 1 ? rand(11, 99) : rand(12, 999));
      return { bases: [...set], e: lv === 1 ? pick([2, 3, 4, 5, 6]) : lv === 2 ? rand(7, 25) : rand(100, 2025) };
    },
    valid: lastOK,
    build({ bases, e }) {
      const sum = bases.reduce((s, b) => s + powMod10(b, e), 0);
      const ans = sum % 10;
      const sup = `<sup>${e}</sup>`;
      return {
        name: '冪的雜耍',
        lines: [
          `${bases.map((b) => `${b}${sup}`).join(' + ')} 所得到的數，最後一位數字是什麼？`,
          '（不要用計算機或電腦，這個數字太大了，其實不用算出整個數。）',
        ],
        input: 'int',
        check: ([v]) => v === ans,
        answer: String(ans),
        hints: [
          '一個數的 n 次方，最後一位數字只和「原本那個數的最後一位數字」有關。（例如 111⁶ 的最後一位只看 1⁶）',
          '所以每一項只要看底數的個位數：先算「個位數的 n 次方」的最後一位。',
          e > 6 ? '次方很大的時候，看個位數的次方有沒有「循環」：例如 2 的次方最後一位是 2、4、8、6、2、4、8、6……每 4 個一輪。' : '把五項（或幾項）最後一位數字加起來，再看這個和的最後一位。',
        ],
        frames: () => {
          const rows = bases.map((b) => {
            const d = b % 10;
            const cyc = cycle10(d);
            return `<tr><td>${b}</td><td>${d}</td><td>${cyc.join('、')}${cyc.length > 1 ? '、…' : ''}</td><td>${powMod10(b, e)}</td></tr>`;
          });
          const ones = bases.map((b) => powMod10(b, e));
          return [
            { html: `<table class="mt-table"><thead><tr><th>底數</th><th>個位數</th><th>個位數的次方，最後一位</th><th>${e} 次方最後一位</th></tr></thead><tbody>${rows.join('')}</tbody></table>`, text: `只看個位數：它的次方的最後一位會一直循環。${e > 6 ? `次方是 ${e}，用「${e} 除以循環長度的餘數」找出是循環中的第幾個。` : ''}` },
            { html: eq(`${ones.join(' + ')} = ${sum}　⇒　最後一位是 <b>${ans}</b>`), text: `把各項最後一位加起來是 ${sum}，所以整個和的最後一位數字是 ${ans}。` },
          ];
        },
      };
    },
  };

  // ---- 排列後被整除 ----

  const pandigCount = (N, d) => {
    const S = (N * (N + 1)) / 2;
    const f = factorial(N);
    const g = factorial(N - 1);
    switch (d) {
      case 5: return g;
      case 2: return Math.floor(N / 2) * g;
      case 3: return S % 3 === 0 ? f : 0;
      case 9: return S % 9 === 0 ? f : 0;
      case 6: return S % 3 === 0 ? Math.floor(N / 2) * g : 0;
      case 45: return S % 9 === 0 ? g : 0;
      case 10: return 0;
      default: return -1;
    }
  };
  const pandigOK = (p) => isInt(p.N, p.d) && p.N >= 5 && p.N <= 9 && pandigCount(p.N, p.d) >= 0;

  const PANDIG = {
    make(lv) {
      if (lv === 2) return { N: rand(5, 8), d: pick([5, 2, 3]) };
      return { N: pick([6, 8, 9, 9]), d: pick([45, 9, 6, 10, 45]) };
    },
    valid: pandigOK,
    build({ N, d }) {
      const ans = pandigCount(N, d);
      const S = (N * (N + 1)) / 2;
      const digits = Array.from({ length: N }, (_, i) => i + 1).join('、');
      const slots = Array.from({ length: N - 1 }, (_, i) => N - 1 - i);
      const lastRule = d === 5 ? `個位數必須是 5（因為沒有 0）` : d === 2 ? `個位數必須是偶數：${Array.from({ length: Math.floor(N / 2) }, (_, i) => 2 * (i + 1)).join('、')}（共 ${Math.floor(N / 2)} 種）` : '';
      const frames = () => {
        const out = [];
        if (d === 10) {
          out.push({ html: '', text: '被 10 整除，個位數必須是 0。可是數字只用 1 到 ' + N + '，沒有 0。' });
          out.push({ html: eq('答案 = <b>0</b>'), text: '所以一個都沒有。' });
          return out;
        }
        if (d === 5) {
          out.push({ html: '', text: '被 5 整除，個位數必須是 0 或 5。數字只用 1 到 ' + N + '，沒有 0，所以個位數一定是 5。' });
        } else if (d === 2) {
          out.push({ html: '', text: `被 2 整除，個位數必須是偶數：${Array.from({ length: Math.floor(N / 2) }, (_, i) => 2 * (i + 1)).join('、')}，共 ${Math.floor(N / 2)} 種選法。` });
        } else {
          out.push({ html: eq(`1 + 2 + … + ${N} = ${S}`), text: `被 ${d % 3 === 0 && d !== 6 && d !== 45 ? d : d === 6 ? '3' : '9'} 整除，要看各位數字的總和。1 到 ${N} 全部用一次，總和一定是 ${S}。` });
          const test = d === 3 || d === 6 ? 3 : 9;
          out.push({ html: '', text: `${S} ${S % test === 0 ? '' : '不'}能被 ${test} 整除。${S % test === 0 ? '所以每一種排法的數字總和都能被 ' + test + ' 整除，不管怎麼排都可以。' : '所以不管怎麼排，都不能被 ' + test + ' 整除。'}${d === 6 ? '（還要再看是不是偶數）' : d === 45 ? '（還要再看個位數是不是 5）' : ''}` });
        }
        const lastFixed = d === 5 || d === 45;
        const mult = d === 2 || d === 6 ? Math.floor(N / 2) : 1;
        if (ans === 0) out.push({ html: eq('答案 = <b>0</b>'), text: '條件不成立，所以符合的數一個都沒有。' });
        else if (d === 3 || d === 9) out.push({ html: eq(`${N}! = ${slots.length ? [N, ...slots].join(' × ') : 1} = <b>${fmt(ans)}</b>`), text: `每一種排法都符合，一共有 ${N} 個數字排成一列：${N} × ${N - 1} × … × 1 = ${fmt(ans)} 種。` });
        else out.push({ html: eq(`${lastFixed ? '1' : mult} × ${slots.join(' × ')} = <b>${fmt(ans)}</b>`), text: `${lastFixed ? '個位數固定是 5（1 種選法）' : `個位數有 ${mult} 種選法`}，其餘 ${N - 1} 個位置用剩下的 ${N - 1} 個數字任意排列：${slots.join(' × ')} 種。所以共 ${fmt(ans)} 個。` });
        return out;
      };
      return {
        name: '能被整除的排列',
        lines: [
          `把數字 ${digits} 各用一次，排成一個 ${N} 位數。這樣的 ${N} 位數一共有 ${fmt(factorial(N))} 個，其中有多少個能被 ${d} 整除？`,
          '（不用把它們一個一個列出來，找出整除的規則。）',
        ],
        input: 'int',
        unit: '個',
        check: ([v]) => v === ans,
        answer: String(ans),
        hints: [
          `想想「被 ${d} 整除」要看什麼：被 2、5、10 整除看個位數；被 3、9 整除看各位數字的總和；被 6 是同時被 2 和 3 整除；被 45 是同時被 5 和 9 整除。`,
          `1 到 ${N} 每個數字都用一次，各位數字的總和一定是 ${S}。這個總和能不能被 3 或 9 整除？${lastRule ? `（${lastRule}）` : ''}`,
          `用乘法原理：先決定有限制的位置（通常是個位數），其餘位置的數字隨便排，一共有 ${slots.join(' × ')} 種。`,
        ],
        frames,
      };
    },
  };

  // ---- 由 0 和 1 組成的倍數 ----

  // 最小的、只由 0 和 1 組成的 n 的倍數（照餘數做廣度優先搜尋，位數一樣時 0 排在 1 前面，所以找到的就是最小的）
  function zeroOne(n) {
    const start = 1 % n;
    const prev = new Array(n).fill(-1);
    const digit = new Array(n).fill(-1);
    const queue = [start];
    prev[start] = start;
    digit[start] = 1;
    for (let qi = 0; qi < queue.length; qi++) {
      const r = queue[qi];
      if (r === 0) break;
      for (const d of [0, 1]) {
        const nr = (r * 10 + d) % n;
        if (prev[nr] === -1) {
          prev[nr] = r;
          digit[nr] = d;
          queue.push(nr);
        }
      }
    }
    let s = '';
    for (let r = 0; ; r = prev[r]) {
      s = String(digit[r]) + s;
      if (r === start) break;
    }
    return s;
  }
  const ZO_LIST = { 1: [], 2: [], 3: [] };
  for (let n = 3; n <= 90; n++) {
    if (n === 10 || n === 100) continue;
    const s = zeroOne(n);
    if (s.length > 12) continue;
    if (n <= 12 && s.length <= 6) ZO_LIST[1].push(n);
    else if (n <= 30 && s.length <= 10) ZO_LIST[2].push(n);
    else if (n > 12 && s.length >= 6) ZO_LIST[3].push(n);
  }
  const zoOK = (p) => isInt(p.n) && p.n >= 3 && p.n <= 99 && p.n !== 10 && zeroOne(p.n).length <= 12;

  const ZEROONE = {
    make: (lv) => ({ n: pick(ZO_LIST[lv]) }),
    valid: zoOK,
    build({ n }) {
      const s = zeroOne(n);
      const ans = Number(s);
      return {
        name: '由 0 和 1 組成的倍數',
        lines: [
          `${n} 有很多倍數，例如 ${n}、${2 * n}、${3 * n}……。其中有一些倍數，「只由數字 0 和 1 組成」（例如 1001、1100、11100）。`,
          `請找出 ${n} 最小的、只由數字 0 和 1 組成的倍數。`,
        ],
        input: 'int',
        check: ([v]) => v === ans,
        answer: s,
        hints: [
          '只由 0 和 1 組成的數照大小排：1、10、11、100、101、110、111、1000……。一個一個檢查它們是不是倍數。',
          `不用把整個數除一遍：只要看「除以 ${n} 的餘數」。多加一位，餘數就是（原來的餘數 × 10 + 0 或 1）再除以 ${n} 的餘數。`,
          `餘數只有 ${n} 種可能，所以一定會找到餘數為 0 的數。找到的第一個就是最小的。`,
        ],
        frames: () => {
          const list = [];
          for (let k = 1; ; k++) {
            const v = k.toString(2);
            const r = Number(BigInt(v) % BigInt(n));
            list.push([v, r]);
            if (v === s) break;
            if (k > 5000) break;
          }
          const shown = list.length <= 14 ? list : [...list.slice(0, 10), null, ...list.slice(-2)];
          const rows = shown.map((it) => (it ? `<tr class="${it[1] === 0 ? 'pick' : ''}"><td>${it[0]}</td><td>${it[1]}</td></tr>` : '<tr><td>⋮</td><td>⋮</td></tr>'));
          return [
            { html: `<table class="mt-table mt-ages"><thead><tr><th>只有 0 和 1 的數</th><th>除以 ${n} 的餘數</th></tr></thead><tbody>${rows.join('')}</tbody></table>`, text: `照大小一個一個試（共試了 ${list.length} 個），第一個餘數是 0 的就是答案。` },
            { html: eq(`${s} = ${n} × ${fmt(ans / n)}`), text: `最小的由 0 和 1 組成的 ${n} 的倍數是 <b>${s}</b>。` },
            { html: '', text: `為什麼一定找得到？取 ${n + 1} 個數 1、11、111、……（全是 1），除以 ${n} 的餘數只有 ${n} 種，必有兩個餘數相同（抽屜原理）；兩數相減會得到「一串 1 後面跟一串 0」，而且能被 ${n} 整除。` },
          ];
        },
      };
    },
  };

  // ---- 混淆歐元和歐分 ----

  // 中獎金額 x 歐元 y 歐分；出納員弄反成 y 歐元 x 歐分；送出 g 歐分後，剩下的是中獎金額的 k 倍：(100−k)·y = (100k−1)·x + g
  const EURO_LIST = [];
  for (const k of [2, 3]) {
    for (let g = 2; g <= 40; g++) {
      const sols = [];
      for (let x = 1; x <= 99; x++) {
        for (let y = 1; y <= 99; y++) if ((100 - k) * y === (100 * k - 1) * x + g) sols.push([x, y]);
      }
      if (sols.length === 1) EURO_LIST.push({ k, g, x: sols[0][0], y: sols[0][1] });
    }
  }
  const euroOK = (p) => isInt(p.k, p.g) && EURO_LIST.some((r) => r.k === p.k && r.g === p.g);

  const EURO = {
    make(lv) {
      const pool = EURO_LIST.filter((r) => (lv === 2 ? r.k === 2 : r.k === 3 || r.x >= 20));
      const { k, g } = pick(pool.length ? pool : EURO_LIST);
      return { k, g };
    },
    valid: euroOK,
    build({ k, g }) {
      const { x, y } = EURO_LIST.find((r) => r.k === k && r.g === g);
      const cents = 100 * x + y;
      const mult = k === 2 ? '兩倍' : '三倍';
      return {
        name: '混淆歐元和歐分',
        lines: [
          `瑪莉亞喜歡買彩票，這次她終於中獎了。她去投注站領取獎金時，旁邊站著一位較年長的男士。他想要買一份報紙，但他看了看錢包，發現還差 ${g} 歐分。中獎的瑪莉亞非常慷慨大方，從她的獎金拿出了 ${g} 歐分送給這位男士。`,
          `回到家後，瑪莉亞數了數錢，嚇了一大跳。她記得很清楚，她去領獎金的時候錢包是空的，現在錢包裡的錢卻是中獎金額的${mult}。她仔細數了數，然後想起自己給了那位男士 ${g} 歐分。她很快明白發生了什麼事：出納員把「歐分的數額」給成了「歐元」，把「歐元的數額」給成了「歐分」！（1 歐元 = 100 歐分）`,
          '請問瑪莉亞的彩票原本中了多少獎金？（請用「歐分」作答，例如 12.34 歐元就填 1234）',
        ],
        input: 'int',
        unit: '歐分',
        check: ([v]) => v === cents,
        answer: String(cents),
        hints: [
          '設中獎金額是 x 歐元 y 歐分（y 在 0 到 99 之間），換算成歐分是 100x + y。',
          `出納員弄反了，實際給的是 y 歐元 x 歐分，也就是 100y + x 歐分。送人 ${g} 歐分以後，剩下的是中獎金額的${mult}：100y + x − ${g} = ${k} × (100x + y)。`,
          `整理成 ${100 - k}y = ${100 * k - 1}x + ${g}。x、y 都是整數，y 不超過 99，找出能整除的 y。`,
        ],
        frames: () => [
          { html: eq(`100y + x − ${g} = ${k} × (100x + y)<br>${100 - k}y = ${100 * k - 1}x + ${g}`), text: `先把題目寫成式子：（弄反後的錢）− ${g} 歐分 = ${mult}的中獎金額。` },
          { html: eq(`x = (${100 - k}y − ${g}) ÷ ${100 * k - 1}`), text: `從 y = 1 試到 99，只有一個 y 能讓上式除得盡。` },
          { html: eq(`y = ${y}，x = (${100 - k} × ${y} − ${g}) ÷ ${100 * k - 1} = ${x}`), text: `x = ${x}、y = ${y}：中獎金額是 ${x} 歐元 ${y} 歐分，也就是 <b>${cents}</b> 歐分。（驗算：弄反後 ${y} 歐元 ${x} 歐分 = ${100 * y + x} 歐分，扣 ${g} 後是 ${100 * y + x - g}，正好是 ${cents} 的 ${k} 倍。）` },
        ],
      };
    },
  };

  // ---- 一真一假的數字 ----

  const TNK = {
    div: { mk: (v) => ({ text: `這個數可以被 ${v} 整除`, f: (n) => n % v === 0 }), cands: () => [3, 4, 5, 7, 9, 11, 12, 13, 17, 19, 37] },
    last: { mk: (v) => ({ text: `它的最後一位數字是 ${v}`, f: (n) => n % 10 === v }), cands: () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
    prod: { mk: (v) => ({ text: `它的所有數字的乘積是 ${v}`, f: (n) => String(n).split('').reduce((s, c) => s * Number(c), 1) === v }), cands: (T) => [String(T).split('').reduce((s, c) => s * Number(c), 1), 0, 6, 8, 12, 18, 24, 36, 48, 54, 72] },
    sum: { mk: (v) => ({ text: `這個數各位數字的和大於 ${v}`, f: (n) => digitSum(n) > v }), cands: () => [6, 9, 10, 12, 14, 16, 18, 21] },
    same: { mk: () => ({ text: '它由三個相同的數字組成', f: (n) => String(n)[0] === String(n)[1] && String(n)[1] === String(n)[2] }), cands: () => [0] },
    mid: { mk: () => ({ text: '它的百位數字比十位、個位兩個數字中的一個大，又比另一個小', f: (n) => { const [a, b, c] = String(n).split('').map(Number); return Math.min(b, c) < a && a < Math.max(b, c); } }), cands: () => [0] },
    gt: { mk: (v) => ({ text: `這個數大於 ${v}`, f: (n) => n > v }), cands: () => [150, 250, 350, 450, 550, 650, 750, 850] },
    even: { mk: () => ({ text: '它是偶數', f: (n) => n % 2 === 0 }), cands: () => [0] },
    pal: { mk: () => ({ text: '它從左讀到右和從右讀到左一樣', f: (n) => String(n) === String(n).split('').reverse().join('') }), cands: () => [0] },
    sq: { mk: () => ({ text: '它是完全平方數', f: (n) => Number.isInteger(Math.sqrt(n)) }), cands: () => [0] },
    diff: { mk: () => ({ text: '它的三個數字都不一樣', f: (n) => new Set(String(n).split('')).size === 3 }), cands: () => [0] },
  };
  const tnPred = (d) => TNK[d.k].mk(d.v);
  const tnScore = (preds, n) => preds.filter(([a, b]) => tnPred(a).f(n) !== tnPred(b).f(n)).length;
  const tnOK = (p) => Array.isArray(p.preds) && p.preds.length === 4 && p.preds.every((pr) => Array.isArray(pr) && pr.length === 2 && pr.every((d) => d && Object.prototype.hasOwnProperty.call(TNK, d.k) && isInt(d.v)))
    && Array.isArray(p.decoys) && p.decoys.length === 3 && p.decoys.every((v) => isInt(v) && v >= 100 && v <= 999)
    && (() => {
      const sols = [];
      for (let n = 100; n <= 999; n++) if (tnScore(p.preds, n) === 4) sols.push(n);
      return sols.length >= 1 && sols.length <= 3 && p.decoys.every((v) => !sols.includes(v)) && new Set(p.decoys).size === 3;
    })();

  const TRUTHNUM = {
    make() {
      const kinds = Object.keys(TNK);
      for (let it = 0; it < 4000; it++) {
        const T = rand(100, 999);
        const used = new Set();
        const preds = [];
        for (let i = 0; i < 4 && preds.length === i; i++) {
          for (let tries = 0; tries < 40 && preds.length === i; tries++) {
            const make = () => {
              const k = pick(kinds);
              return { k, v: pick(TNK[k].cands(T)) };
            };
            const a = make();
            const b = make();
            if (a.k === b.k) continue;
            const key = `${a.k}${a.v}|${b.k}${b.v}`;
            if (used.has(key)) continue;
            if (tnPred(a).f(T) === tnPred(b).f(T)) continue; // 一真一假
            used.add(key);
            preds.push(Math.random() < 0.5 ? [a, b] : [b, a]);
          }
        }
        if (preds.length < 4) continue;
        const sols = [];
        const near = [];
        const near2 = [];
        for (let n = 100; n <= 999; n++) {
          const sc = tnScore(preds, n);
          if (sc === 4) sols.push(n);
          else if (sc === 3) near.push(n);
          else if (sc === 2) near2.push(n);
        }
        if (sols.length < 1 || sols.length > 3) continue;
        const decoyPool = shuffle(near).concat(shuffle(near2));
        if (decoyPool.length < 3) continue;
        return { preds, decoys: decoyPool.slice(0, 3).sort((a, b) => a - b) };
      }
      return { preds: [[{ k: 'same', v: 0 }, { k: 'last', v: 0 }], [{ k: 'div', v: 37 }, { k: 'gt', v: 850 }], [{ k: 'div', v: 11 }, { k: 'sum', v: 10 }], [{ k: 'sum', v: 20 }, { k: 'mid', v: 0 }]], decoys: [111, 222, 333] };
    },
    valid: tnOK,
    build({ preds, decoys }) {
      const sols = [];
      for (let n = 100; n <= 999; n++) if (tnScore(preds, n) === 4) sols.push(n);
      const opts = sols.concat(decoys).sort((a, b) => a - b);
      const right = opts.map((v, i) => (sols.includes(v) ? i : -1)).filter((i) => i >= 0);
      const names = ['甲', '乙', '丙', '丁'];
      const sayings = preds.flatMap((pr, i) => pr.map((d, j) => `${names[i]}${j + 1}：${tnPred(d).text}`));
      const rows = opts.map((n) => {
        const cells = preds.map((pr) => {
          const t = pr.map((d) => tnPred(d).f(n));
          const good = t[0] !== t[1];
          return `<td class="nw">${t.map((x) => (x ? '真' : '假')).join(' ')} ${mark(good)}</td>`;
        });
        return `<tr class="${sols.includes(n) ? 'pick' : 'out'}"><td>${n}</td>${cells.join('')}</tr>`;
      });
      return {
        name: '一真一假的數字',
        lines: [
          '甲、乙、丙、丁四個人共同想了一個三位數，並將它寫在一張字條上。每個人分別說了兩句跟這個數字有關的話：',
          ...sayings,
          '為了讓這道謎題更難一些，他們特別說明：每個人說的兩句話之中，一句是真的，一句是假的。',
          '請問他們可能在字條上寫了什麼數字？（可能不只一個，請把所有可能的都選出來）',
        ],
        input: 'choice',
        multi: true,
        options: opts.map(String),
        check: (v) => sameSet(v, right),
        answer: sols.join('、'),
        hints: [
          '每個人的兩句話「一真一假」，所以每個人的兩句話不可能同時是真，也不可能同時是假。',
          '先找出互相矛盾（不能同時為真）的句子，可以先排除一些情形；再從每個人的兩句話之中，假設其中一句為真，另一句就為假，看能不能找到符合的數字。',
          '選項裡的數字，一個一個檢查：每個人的兩句話都要一真一假，才算符合。',
        ],
        frames: () => [
          { html: `<table class="mt-table mt-ages mt-chk"><thead><tr><th>數字</th>${names.map((nm) => `<th>${nm}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`, text: '把每個選項代進去檢查。每個人欄位裡的兩個字，依序是他第 1 句、第 2 句的真假；兩句必須一真一假（✔），只要有一個人不是，就不是答案。' },
          { html: '', text: `四個人都是「一真一假」的只有 <b>${sols.join('、')}</b>。` },
        ],
      };
    },
  };

  // ---- 數字魔法：重複寫幾遍的數字 ----

  const repunit = (d, m) => {
    let r = 0;
    for (let j = 0; j < m; j++) r += 10 ** (d * j);
    return r;
  };
  const divisorsOf = (n) => {
    const res = [];
    for (let i = 2; i * i <= n; i++) {
      if (n % i === 0) { res.push(i); if (i * i !== n) res.push(n / i); }
    }
    return res.sort((a, b) => a - b);
  };
  const factorize = (n) => {
    const f = [];
    let x = n;
    for (let p = 2; p * p <= x; p++) while (x % p === 0) { f.push(p); x /= p; }
    if (x > 1) f.push(x);
    return f;
  };
  const REP_LIST = { 1: [], 2: [] };
  for (let d = 1; d <= 3; d++) {
    for (let m = 2; m <= 6; m++) {
      const R = repunit(d, m);
      if (R > 2e9) continue;
      const props = divisorsOf(R).filter((x) => x < R && x <= 99999);
      if (props.length < 3) continue;
      (R < 1e7 && m <= 4 ? REP_LIST[1] : REP_LIST[2]).push([d, m]);
    }
  }
  const repOK = (p) => isInt(p.d, p.m) && p.d >= 1 && p.d <= 3 && p.m >= 2 && p.m <= 6 && Array.isArray(p.opts) && p.opts.length === 6
    && new Set(p.opts).size === 6 && p.opts.every((v) => isInt(v) && v >= 2 && v <= 99999)
    && (() => { const R = repunit(p.d, p.m); const t = p.opts.filter((v) => R % v === 0).length; return t >= 2 && t <= 4 && repunit(p.d, p.m) <= 2e9; })();

  const REPEAT = {
    make(lv) {
      const [d, m] = pick(REP_LIST[lv] && REP_LIST[lv].length ? REP_LIST[lv] : REP_LIST[1]);
      const R = repunit(d, m);
      const props = divisorsOf(R).filter((x) => x < R && x <= 99999);
      for (let it = 0; it < 200; it++) {
        const t = Math.min(props.length, rand(2, 4));
        const truths = shuffle(props).slice(0, t);
        const fakes = new Set();
        const base = truths.map((x) => x + pick([-2, -1, 1, 2, 4, 6, 10])).concat([rand(11, 99), rand(11, 199), rand(100, 999)]);
        for (const v of shuffle(base)) if (v >= 2 && R % v !== 0 && !truths.includes(v)) fakes.add(v);
        if (fakes.size < 6 - t) continue;
        const opts = truths.concat([...fakes].slice(0, 6 - t)).sort((a, b) => a - b);
        if (new Set(opts).size === 6) return { d, m, opts };
      }
      return { d: 2, m: 4, opts: [73, 83, 101, 137, 13837, 7373] };
    },
    valid: repOK,
    build({ d, m, opts }) {
      const R = repunit(d, m);
      const right = opts.map((v, i) => (R % v === 0 ? i : -1)).filter((i) => i >= 0);
      const ex = d === 1 ? 7 : d === 2 ? 17 : 123;
      const exFull = Number(String(ex).repeat(m));
      const parts = Array.from({ length: m }, (_, j) => ex * 10 ** (d * j)).reverse();
      const fac = factorize(R);
      const facText = fac.length === 1 ? `${R} 是質數` : `${fmt(R)} = ${fac.join(' × ')}`;
      return {
        name: '數字魔法',
        lines: [
          `魔術師請一位觀眾想出任意一個 ${d} 位數，不要告訴他，然後把這個數字重複寫 ${m} 遍，這樣就得到一個 ${d * m} 位數（例如想的是 ${ex}，就寫成 ${exFull}）。`,
          '他說：「不管觀眾想的是什麼數字，我都能告訴你，這個大數一定可以被下面某些數整除。」',
          '下面哪些數字，一定可以整除這個大數？（可能不只一個，請把一定可以的都選出來）',
        ],
        input: 'choice',
        multi: true,
        options: opts.map(String),
        check: (v) => sameSet(v, right),
        answer: right.map((i) => opts[i]).join('、'),
        hints: [
          `把重複寫的數拆開：${ex} 重複 ${m} 遍 = ${parts.map(fmt).join(' + ')}，每一項都是 ${ex} 乘上 1 後面跟著幾個 0。`,
          `提出共同的因數：重複寫 ${m} 遍的數 = （想的那個 ${d} 位數）× ${fmt(R)}。`,
          `所以不管想的是什麼，只要是 ${fmt(R)} 的因數，就一定能整除。把 ${fmt(R)} 做質因數分解，再看每個選項。`,
        ],
        frames: () => [
          { html: eq(`${fmt(exFull)} = ${ex} × ${fmt(R)}`), text: `想的數字 a 重複寫 ${m} 遍，= a × ${fmt(R)}（以 ${ex} 為例）。所以這個大數一定是 ${fmt(R)} 的倍數。` },
          { html: eq(facText), text: `把 ${fmt(R)} 質因數分解。${fmt(R)} 的因數（以及它們的乘積）一定整除這個大數；不是 ${fmt(R)} 的因數的數，只有碰巧的時候才能整除，不是「一定」。` },
          { html: `<table class="mt-table mt-ages"><thead><tr><th>選項</th><th>${fmt(R)} 的因數嗎？</th></tr></thead><tbody>${opts.map((v) => `<tr class="${R % v === 0 ? 'pick' : 'out'}"><td>${v}</td><td>${R % v === 0 ? `✔ ${fmt(R)} ÷ ${v} = ${fmt(R / v)}` : '✘ 除不盡'}</td></tr>`).join('')}</tbody></table>`, text: `一定可以整除的是 <b>${right.map((i) => opts[i]).join('、')}</b>。` },
        ],
      };
    },
  };

  M.register('liars', LIARS, [1, 2, 3]);
  M.register('thief', THIEF, [2, 3]);
  M.register('island', ISLAND, [2, 3]);
  M.register('calcrule', CALC, [1, 2, 3]);
  M.register('gridrule', GRID, [0, 1, 2]);
  M.register('lastdigit', LASTDIGIT, [1, 2, 3]);
  M.register('pandig', PANDIG, [2, 3]);
  M.register('zeroone', ZEROONE, [1, 2, 3]);
  M.register('euro', EURO, [2, 3]);
  M.register('truthnum', TRUTHNUM, [3]);
  M.register('repeat', REPEAT, [1, 2]);

  M.logic = { liarsSolve, thiefSols, thiefTruth, islandSolve, islandTruth, CRULES, cOut, calcRivals, GR_RULES, GR_NEI, grayVals, powMod10, pandigCount, zeroOne, ZO_LIST, EURO_LIST, tnScore, tnPred, TNK, repunit, divisorsOf, REP_LIST };
})();
