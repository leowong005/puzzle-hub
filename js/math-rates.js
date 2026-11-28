// 數學謎題：動態題（渡輪、河中的帽子、電扶梯、過橋、巴士）、機率與組合（寄宿家庭、輪盤、彩票、生日、鎖與鑰匙、玻璃杯）、
// 儲物櫃、握手、圓柱螺旋線、半圓半徑。靠 MathPuzzles.register 掛進 math.js 的題庫。
// 每個題型的格式見 math.js：make / valid / build，build 回傳 { name, lines, input, check, answer, hints, frames }
(function () {
  const M = window.MathPuzzles;
  const { rand, pick, isInt, fr } = M.helpers;

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const reduce = (p, q) => {
    const g = gcd(p, q);
    return [p / g, q / g];
  };
  const lcm = (a, b) => (a / gcd(a, b)) * b;
  const sameFrac = (p, q, P, Q) => p > 0 && q > 0 && p * Q === q * P;
  const eq = (html) => `<div class="mt-eq">${html}</div>`;
  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const binom = (n, k) => {
    if (k < 0 || k > n) return 0;
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return Math.round(r);
  };
  const fig = (w, h, body, label) => `<svg class="mt-fig" style="max-width:${w}px" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
  const f1 = (x) => x.toFixed(1);

  // ---- 兩艘渡輪 ----

  // 三角波：走了 d 這麼遠的來回路線（單程 W）現在在哪裡
  const tri = (d, W) => {
    const m = d % (2 * W);
    return m <= W ? m : 2 * W - m;
  };

  function ferryGraph(a, b) {
    const W = 3 * a - b;
    const v1 = a; // 慢的（左岸出發）一個單位時間走 a，快的走 W - a
    const v2 = W - a;
    const X = (t) => 28 + (t / 3.2) * 272;
    const Y = (p) => 176 - (p / W) * 150;
    const line = (cls, pos) => {
      const pts = [];
      for (let i = 0; i <= 320; i++) {
        const t = i / 100;
        pts.push(`${f1(X(t))},${f1(Y(pos(t)))}`);
      }
      return `<polyline class="${cls}" points="${pts.join(' ')}"/>`;
    };
    const left = (t) => tri(v1 * t, W);
    const right = (t) => W - tri(v2 * t, W);
    let body = `<line class="gx-axis" x1="28" y1="26" x2="28" y2="176"/><line class="gx-axis" x1="28" y1="176" x2="304" y2="176"/>`;
    body += `<line class="gx-axis gx-dash" x1="28" y1="26" x2="304" y2="26"/>`;
    body += line('gx-a', left) + line('gx-b', right);
    body += `<circle class="gx-dot" cx="${f1(X(1))}" cy="${f1(Y(left(1)))}" r="4.5"/><circle class="gx-dot" cx="${f1(X(3))}" cy="${f1(Y(left(3)))}" r="4.5"/>`;
    body += `<text class="gx-t" x="${f1(X(1))}" y="${f1(Y(left(1)) + 18)}" text-anchor="middle">第 1 次</text>`;
    body += `<text class="gx-t" x="${f1(X(3)) - 4}" y="${f1(Y(left(3)) - 8)}" text-anchor="end">第 2 次</text>`;
    body += `<text class="gx-m" x="24" y="180" text-anchor="end">左岸</text><text class="gx-m" x="24" y="30" text-anchor="end">右岸</text>`;
    body += `<text class="gx-m" x="304" y="194" text-anchor="end">時間 →</text>`;
    return fig(320, 200, body, '兩艘渡輪位置隨時間變化的折線圖');
  }

  const FERRY = {
    make(lv) {
      const a = rand(3, 8) * 100;
      const b = lv === 1 ? rand(1, a / 100 - 1) * 100 : rand(2, a / 50 - 1) * 50;
      return { a, b, stop: pick([3, 5, 8, 10]) };
    },
    valid: (p) => isInt(p.a, p.b, p.stop) && p.a >= 300 && p.a <= 2000 && p.b >= 50 && p.b < p.a && p.a % 50 === 0 && p.b % 50 === 0 && p.stop > 0,
    build({ a, b, stop }) {
      const W = 3 * a - b;
      return {
        name: '神祕的渡輪',
        lines: [
          `兩艘渡輪從一條河的左右兩岸同時出發，各自開向對岸。左岸出發的渡輪比右岸出發的慢，兩艘渡輪在距離左岸 ${a} 公尺的地方相遇了。`,
          `然後，兩艘渡輪各自到達對岸，停留 ${stop} 分鐘供人上下船。在回程的路上，兩艘渡輪在距離右岸 ${b} 公尺的地方再次相遇。`,
          '這條河有多寬？',
        ],
        input: 'int',
        unit: '公尺',
        check: ([v]) => v === W,
        answer: String(W),
        hints: [
          '停靠的時間不會影響相遇的位置，可以先當作沒有停。',
          '第一次相遇時，兩艘船合起來走了剛好 1 個河寬。第二次相遇時，兩艘船合起來走了幾個河寬？（各自走到對岸，再折返相遇）',
          `第二次相遇時合起來走了 3 個河寬，所以每艘船走的路也是第一次的 3 倍：慢的那艘走了 3 × ${a} = ${3 * a} 公尺。它已經到過右岸，又折回 ${b} 公尺。`,
        ],
        frames: () => [
          { html: ferryGraph(a, b), text: '把兩艘渡輪走的路畫成「時間—位置」的圖（停靠時間不計）。藍線是從左岸出發的（慢），橘線是從右岸出發的（快），兩條線相交就是相遇。' },
          { html: '', text: `第一次相遇：兩艘船合起來走了 1 個河寬，慢的走了 ${a} 公尺。第二次相遇：合起來走了 3 個河寬。兩艘船的速度不變，所以每艘船走的路都是第一次的 3 倍，慢的走了 3 × ${a} = ${3 * a} 公尺。` },
          { html: '', text: `慢船走了 ${3 * a} 公尺：先走完整條河（河寬），再往回 ${b} 公尺。所以河寬 = ${3 * a} − ${b} = <b>${W}</b> 公尺。` },
        ],
      };
    },
  };

  // ---- 河中的帽子 ----

  const HAT_OK = (d, t) => (30 * d) % t === 0;
  const HAT = {
    make(lv) {
      for (;;) {
        const d = lv === 1 ? 1 : rand(1, 3);
        const t = pick([5, 6, 10, 15, 30]);
        if (HAT_OK(d, t)) return { d, t };
      }
    },
    valid: (p) => isInt(p.d, p.t) && p.d >= 1 && p.d <= 5 && p.t >= 1 && p.t <= 60 && HAT_OK(p.d, p.t),
    build({ d, t }) {
      const flow = (30 * d) / t;
      return {
        name: '划船時帽子掉了',
        lines: [
          `兩個男人在河裡划著一艘小船，他們已經費力地逆流而上 ${d} 公里。這時，其中一人的帽子突然掉進河裡，被水流沖走了。`,
          `這兩個男人又繼續逆流划了 ${t} 分鐘才掉頭，順流而下去追趕那頂早已不見蹤影的帽子。他們順流時划槳的力氣與頻率，和逆流時相同。`,
          `掉頭後又過了 ${t} 分鐘，他們追上並撈到了帽子。神奇的是，撈到帽子的地方，正好就是他們開始划船的地方。`,
          '這條河的流速是每小時多少公里？（水流和船的速度對靜止的水來說都是勻速的）',
        ],
        input: 'int',
        unit: '公里／小時',
        check: ([v]) => v === flow,
        answer: String(flow),
        hints: [
          '換個角度：想像你站在水裡，跟著水一起漂。對你來說，水是不動的，帽子掉下去以後也不動。',
          `船離開帽子 ${t} 分鐘，掉頭後用同樣的力氣追回來，也要花 ${t} 分鐘。所以從帽子掉下去到撈起來，共經過幾分鐘？`,
          `這段時間裡，帽子被水沖了多遠？（從掉下去的地方，一直漂到他們出發的地方）`,
        ],
        frames: () => [
          { html: '', text: `站在水裡看（水流不動）：帽子掉下去後就停在原地。船離開帽子 ${t} 分鐘，掉頭後用同樣的力氣追回來，也需要 ${t} 分鐘。所以從帽子掉下去到撈起來，一共過了 ${2 * t} 分鐘。` },
          { html: '', text: `這 ${2 * t} 分鐘裡，帽子被水沖了 ${d} 公里（從掉落的地方漂到出發的地方），所以水流速度就是 ${d} 公里 ÷ ${2 * t} 分鐘。` },
          { html: eq(`${d} 公里 ÷ ${2 * t} 分鐘 = ${d} 公里 ÷ ${fr(2 * t, 60)} 小時 = <b>${flow}</b> 公里／小時`), text: '把分鐘換成小時，就得到答案。' },
        ],
      };
    },
  };

  // ---- 趕上渡輪（平均速度）----

  // 原本平均時速 A，前半路程平均時速 v1（A/2 < v1 < A），後半要多快：v2 = A·v1 / (2·v1 − A)
  const RUSH_LIST = [];
  for (let A = 40; A <= 150; A += 10) {
    for (let v1 = A / 2 + 5; v1 < A; v1 += 5) {
      if (Number.isInteger(v1) && (A * v1) % (2 * v1 - A) === 0) RUSH_LIST.push([A, v1, (A * v1) / (2 * v1 - A)]);
    }
  }
  const rushOK = (p) => isInt(p.A, p.v1) && RUSH_LIST.some(([A, v1]) => A === p.A && v1 === p.v1);

  const RUSH = {
    make(lv) {
      const pool = RUSH_LIST.filter(([A, , v2]) => (lv === 1 ? v2 <= 2 * A : lv === 2 ? v2 <= 3 * A : v2 > 2 * A));
      const [A, v1] = pick(pool.length ? pool : RUSH_LIST);
      return { A, v1 };
    },
    valid: rushOK,
    build({ A, v1 }) {
      const v2 = (A * v1) / (2 * v1 - A);
      const H = lcm(A, v1); // 半程當作 H 公里（只是舉例）
      const planned = (2 * H) / A;
      const first = H / v1;
      const left = planned - first;
      return {
        name: '能趕上渡輪嗎？',
        lines: [
          `某個司機想帶家人去北海的島上度假，幾個月前就訂好了渡輪的船票。出發那天，如果他以平均 ${A} 公里的時速行駛，正好可以趕到渡輪碼頭。`,
          `但人算不如天算，由於道路施工加上塞車，前半的路程他只能以平均 ${v1} 公里的時速行駛。`,
          '在後半的路程，他的平均時速必須開到多快，才能準時搭上渡輪呢？',
          '（我們不知道司機從哪裡出發，不過這對解題來說非必要條件。）',
        ],
        input: 'int',
        unit: '公里／小時',
        check: ([v]) => v === v2,
        answer: String(v2),
        hints: [
          '路程多長不重要，可以自己假設一個數字（取容易算的）。注意：前半、後半的「路程」一樣長，不是「時間」一樣長。',
          `照原計畫的話，全程需要的時間是 全程 ÷ ${A}。前半路程用 ${v1} 公里的時速開，花掉了多少時間？`,
          '用總時間扣掉前半花的時間，就是後半能用的時間。後半的路程除以這個時間，就是需要的時速。',
        ],
        frames: () => [
          { html: '', text: `假設半程是 ${H} 公里（全程 ${2 * H} 公里，答案和這個數字無關）。照原計畫，全程要 ${2 * H} ÷ ${A} = ${planned} 小時。` },
          { html: '', text: `前半程 ${H} 公里，用時速 ${v1} 開，花了 ${H} ÷ ${v1} = ${first} 小時。總時間還剩 ${planned} − ${first} = ${left} 小時。` },
          { html: eq(`${H} 公里 ÷ ${left} 小時 = <b>${v2}</b> 公里／小時`), text: `後半程也是 ${H} 公里，要在 ${left} 小時裡開完，時速必須是 ${v2}。（很多人會答 ${2 * A - v1}，那是「把少掉的速度補回來」，但是少的是「時間」，不是速度。）` },
        ],
      };
    },
  };

  // ---- 起風了（順風逆風）----

  const WIND_PAIRS = [];
  for (let t1 = 10; t1 <= 80; t1 += 5) {
    for (let t2 = t1 + 5; t2 <= 90; t2 += 5) WIND_PAIRS.push([t1, t2]);
  }
  const windOK = (p) => isInt(p.D, p.t1, p.t2) && p.D >= 5 && p.D <= 60 && p.t1 >= 5 && p.t2 > p.t1 && p.t2 <= 120;

  const WIND = {
    make(lv) {
      const pairs = WIND_PAIRS.filter(([t1, t2]) => ((2 * t1 * t2) % (t1 + t2) === 0) === (lv === 2));
      const [t1, t2] = pick(pairs);
      return { D: pick([10, 12, 15, 18, 20, 24, 30]), t1, t2 };
    },
    valid: windOK,
    build({ D, t1, t2 }) {
      const [p, q] = reduce(2 * t1 * t2, t1 + t2);
      const mid = (t1 + t2) / 2;
      return {
        name: '起風了',
        lines: [
          `有位女士每天會騎自行車進行訓練，通常向東騎 ${D} 公里後即返回。有一天，路上吹起了勻速的強烈西風。那天她去程正好花了 ${t1} 分鐘；在回程的路上，狂風吹著她的臉，這段路她花了 ${t2} 分鐘。`,
          `請問無風的時候，這位女士騎完 ${D} 公里需要幾分鐘？`,
          '（她騎車時始終維持相同的力氣和速度；順風的助力和逆風的阻力一樣大。答案是分數：分子、分母各填一格；整數的話分母可以留白。）',
        ],
        input: 'frac',
        unit: '分鐘',
        check: ([x, y]) => sameFrac(x, y, p, q),
        answer: fr(p, q),
        hints: [
          `有人會直接取兩個時間的中間值 ${mid} 分鐘，但這是錯的：速度和時間不是正比，「中間值」要用在速度上。`,
          `先算去程和回程的速度：${D} 公里 ÷ ${t1} 分鐘、${D} 公里 ÷ ${t2} 分鐘。`,
          '順風快多少、逆風就慢多少，所以無風的速度是這兩個速度的中間值（平均）。再用「路程 ÷ 速度」算時間。',
        ],
        frames: () => [
          { html: eq(`去程速度 = ${fr(D, t1)} 公里／分鐘<br>回程速度 = ${fr(D, t2)} 公里／分鐘`), text: '先把去程和回程的速度算出來。' },
          { html: eq(`無風速度 = (${fr(D, t1)} + ${fr(D, t2)}) ÷ 2 = ${fr(D * (t1 + t2), 2 * t1 * t2)} 公里／分鐘`), text: '順風加快的量和逆風減慢的量相同，所以無風的速度就是兩個速度的平均。' },
          { html: eq(`${D} ÷ ${fr(D * (t1 + t2), 2 * t1 * t2)} = <b>${fr(p, q)}</b> 分鐘`), text: `無風時騎完 ${D} 公里需要 ${fr(p, q)} 分鐘${q === 1 ? '' : `（約 ${(p / q).toFixed(2)} 分鐘）`}，和直接平均（${mid} 分鐘）不一樣。` },
        ],
      };
    },
  };

  // ---- 電扶梯 ----

  // (n1, n2)：往上跑 n1 級到頂、往下跑 n2 級到底；電扶梯總級數 2·n1·n2/(n1+n2) 要是整數
  const ESC_PAIRS = [];
  for (let n1 = 12; n1 <= 90; n1 += 2) {
    for (let n2 = n1 + 6; n2 <= 140; n2 += 2) {
      if ((2 * n1 * n2) % (n1 + n2) === 0 && n1 + n2 > 20) ESC_PAIRS.push([n1, n2]);
    }
  }
  const escOK = (p) => (p.kind === 'stopped'
    ? isInt(p.n1, p.n2) && ESC_PAIRS.some(([a, b]) => a === p.n1 && b === p.n2)
    : p.kind === 'seen' && isInt(p.w, p.m) && p.m >= 4 && p.w > p.m && p.w <= 80);

  const ESC = {
    make(lv) {
      if (lv === 1 || (lv === 2 && Math.random() < 0.5)) {
        const [n1, n2] = pick(ESC_PAIRS.filter(([a, b]) => b <= 110 && (lv === 1 ? a <= 70 : true)));
        return { kind: 'stopped', n1, n2 };
      }
      const m = rand(6, 30);
      return { kind: 'seen', m, w: m + rand(4, 30) };
    },
    valid: escOK,
    build(p) {
      if (p.kind === 'stopped') {
        const { n1, n2 } = p;
        const N = (2 * n1 * n2) / (n1 + n2);
        const [sp, sq] = reduce(n2 - n1, n2 + n1);
        return {
          name: '電扶梯有幾級？',
          lines: [
            `有一座向上運行的電扶梯，你從下往上跑，跑了 ${n1} 級台階後抵達另一樓。然後你轉過身，從另一座同樣向上運行的電扶梯開始向下跑，跑過 ${n2} 級台階後抵達了下一樓。不管你是上樓還是下樓，你奔跑的速度都是一樣的。`,
            '當電扶梯停住的時候，你從下往上走，需要走多少級台階才能抵達上一層樓？',
          ],
          input: 'int',
          unit: '級',
          check: ([v]) => v === N,
          answer: String(N),
          hints: [
            '上樓時，電扶梯幫你往上送；下樓時，電扶梯把你往上帶，抵消了一部分。每跑一級台階的時間，電扶梯往上送 s 級（s 不一定是整數）。',
            `上樓：總級數 = ${n1} + ${n1}·s。下樓：總級數 = ${n2} − ${n2}·s。（電扶梯的總級數是同一個數）`,
            `兩個式子相等：${n1} + ${n1}s = ${n2} − ${n2}s，解出 s，再代回去算總級數。`,
          ],
          frames: () => [
            { html: eq(`上樓：總級數 = ${n1} + ${n1}s<br>下樓：總級數 = ${n2} − ${n2}s`), text: `設你跑一級台階的時間裡，電扶梯往上送 s 級。上樓時，台階是你跑的加上電扶梯送的；下樓時，你跑過的台階要扣掉電扶梯往上送的。` },
            { html: eq(`${n1} + ${n1}s = ${n2} − ${n2}s<br>${n1 + n2}s = ${n2 - n1}<br>s = ${fr(sp, sq)}`), text: '兩個式子的總級數一樣，解出 s。' },
            { html: eq(`總級數 = ${n1} + ${n1} × ${fr(sp, sq)} = <b>${N}</b>`), text: `把 s 代回去，電扶梯停住的時候有 ${N} 級台階。（有人會猜 ${(n1 + n2) / 2}，那是直接取平均，不對。）` },
          ],
        };
      }
      const { w, m } = p;
      const N = 2 * w - m;
      const a = 2 * (w - m);
      return {
        name: '電扶梯上的賽跑',
        lines: [
          '有個男人正在逃亡，他不想引人注目，很少四處張望。他踏上一座向上運行的電扶梯，為了縮短時間，他在電扶梯上升的同時向上走。這個男人並不知道有人正在跟蹤他。',
          `當這個男人正好走到電扶梯中間位置時，有一個女人也踏上了電扶梯。她向上跑，並且在電扶梯的終點抓到了這個男人。她跑了 ${w} 級台階，而這個男人一共走了 ${m} 級台階。`,
          '當電扶梯停止不動的時候，可以看見多少級台階？（假設電扶梯和這兩個人都是等速運動）',
        ],
        input: 'int',
        unit: '級',
        check: ([v]) => v === N,
        answer: String(N),
        hints: [
          `設男人從頭到尾「被電扶梯載著上升」的台階有 a 級，他自己走了 ${m} 級，所以電扶梯總共有 a + ${m} 級。`,
          '女人在男人走到一半時才上來，卻和他同時到達終點，所以她在電扶梯上的時間只有男人的一半。那她被電扶梯載著上升的是幾級？（a 的一半）',
          `女人自己跑 ${w} 級，加上被載著上升的 a ÷ 2 級，也是電扶梯的總級數。兩個式子相等就能解出 a。`,
        ],
        frames: () => [
          { html: eq(`男人：總級數 = a + ${m}<br>女人：總級數 = ${w} + a ÷ 2`), text: `a 是男人被載著上升的級數。女人在電扶梯上的時間只有男人的一半，所以她被載著上升的是 a ÷ 2 級。` },
          { html: eq(`a + ${m} = ${w} + a ÷ 2<br>a ÷ 2 = ${w - m}<br>a = ${a}`), text: '兩個式子都是電扶梯的總級數，解出 a。' },
          { html: eq(`總級數 = ${a} + ${m} = <b>${N}</b>`), text: `電扶梯停住的時候有 ${N} 級台階。` },
        ],
      };
    },
  };

  // ---- 狹路相逢（橋上的自行車）----

  const narrowOK = (p) => isInt(p.L, p.x, p.V) && p.L >= 60 && p.x >= 5 && 2 * p.x < p.L && (p.V * (p.L - 2 * p.x)) % p.L === 0;

  const NARROW = {
    make(lv) {
      for (;;) {
        const L = pick(lv === 1 ? [100, 200] : [100, 120, 150, 200, 250]);
        const x = (L / 10) * rand(1, 4);
        const V = pick([40, 50, 60, 70, 80, 90, 100, 120]);
        const p = { L, x, V };
        if (narrowOK(p)) return p;
      }
    },
    valid: narrowOK,
    build({ L, x, V }) {
      const v = (V * (L - 2 * x)) / L;
      const row = (...c) => `<tr>${c.map((t) => `<td>${t}</td>`).join('')}</tr>`;
      const table = `<table class="mt-table"><thead><tr><th>時刻</th><th>甲車手</th><th>乙車手</th><th>汽車</th></tr></thead><tbody>${
        row('① 出發', '0（上橋）', `${L}（對面上橋）`, '在橋外')
      }${row('② 兩人相遇', x, x, '在橋外')
      }${row('③ 乙離橋', `${2 * x}`, '0（離橋）', '0（剛上橋）')
      }${row('④ 汽車過橋', L, '—', `${L}（超過甲）`)}</tbody></table>`;
      return {
        name: '狹路相逢',
        lines: [
          `一個騎自行車的人勻速通過一座長 ${L} 公尺的橋。當他騎到 ${x} 公尺的時候，遇到了從對面騎過來的另一個自行車手，這個車手與他的速度相同。`,
          `有一輛汽車與第一個車手相同方向，以每小時 ${V} 公里的速度過橋。當汽車遇上第二個自行車手的時候，車手剛好離開這座橋。又剛好當汽車行駛到橋的另一頭時，超過了第一個自行車手。`,
          '請問自行車手的速度是每小時多少公里？',
        ],
        input: 'int',
        unit: '公里／小時',
        check: ([n]) => n === v,
        answer: String(v),
        hints: [
          '汽車遇上第二個車手時，車手「剛好離開橋」，所以汽車這一刻剛好在橋的入口。',
          `兩個車手相遇後，乙還要走 ${x} 公尺才離開橋；這段時間第一個車手（速度相同）也走了 ${x} 公尺。所以汽車上橋的時候，第一個車手在橋上的哪裡？`,
          '從汽車上橋到汽車過橋，汽車走了整座橋，第一個車手走了「橋剩下的部分」，兩者花的時間一樣，所以速度的比等於路程的比。',
        ],
        frames: () => [
          { html: table, text: `以橋的入口為 0，記下每個時刻各自的位置（公尺）。乙離橋時，甲和乙剛才一樣各走了 ${x} 公尺，所以甲在 ${2 * x} 公尺處。` },
          { html: eq(`汽車：${L} 公尺（橋長）&emsp; 甲：${L} − ${2 * x} = ${L - 2 * x} 公尺<br>時間一樣 ⇒ 汽車速度 ÷ 甲速度 = ${L} ÷ ${L - 2 * x}`), text: '從③到④，汽車走過整座橋，甲只走了剩下的路，兩者用的時間一樣。' },
          { html: eq(`甲的速度 = ${V} × ${fr(L - 2 * x, L)} = <b>${v}</b> 公里／小時`), text: `甲的速度是汽車的 ${fr(...reduce(L - 2 * x, L))}，所以是每小時 ${v} 公里。` },
        ],
      };
    },
  };

  // ---- 復古巴士 ----

  // 出發時 b 輛、每輛 p 人。k1 輛故障，其他每輛多載 e1 人；回程又少了 k2 輛，每輛比出發時多 e2 人（人數不變）
  const BUS_LIST = [];
  for (let p = 3; p <= 16; p++) {
    for (let k1 = 4; k1 <= 20; k1++) {
      for (let e1 = 1; e1 <= 3; e1++) {
        if ((k1 * (p + e1)) % e1) continue;
        const b = (k1 * (p + e1)) / e1;
        if (b > 240 || b <= k1) continue;
        for (let k2 = 4; k2 <= 30; k2++) {
          for (let e2 = e1 + 1; e2 <= 7; e2++) {
            if (b - k1 - k2 <= 0 || (b - k1 - k2) * (p + e2) !== b * p) continue;
            BUS_LIST.push({ k1, e1, k2, e2, b, p });
          }
        }
      }
    }
  }
  // 同一組 (k1, e1, k2, e2) 只能對到一組 (b, p)，答案才是唯一的
for (let i = BUS_LIST.length - 1; i >= 0; i--) {
  const r = BUS_LIST[i];
  if (BUS_LIST.filter((x) => x.k1 === r.k1 && x.e1 === r.e1 && x.k2 === r.k2 && x.e2 === r.e2).length > 1) BUS_LIST.splice(i, 1);
}
const busOK = (q) => isInt(q.k1, q.e1, q.k2, q.e2) && BUS_LIST.some((r) => r.k1 === q.k1 && r.e1 === q.e1 && r.k2 === q.k2 && r.e2 === q.e2);

  const BUSES = {
    make() {
      const { k1, e1, k2, e2 } = pick(BUS_LIST);
      return { k1, e1, k2, e2 };
    },
    valid: busOK,
    build({ k1, e1, k2, e2 }) {
      const r = BUS_LIST.find((x) => x.k1 === k1 && x.e1 === e1 && x.k2 === k2 && x.e2 === e2);
      const { b, p } = r;
      const K = k1 + k2;
      const total = b * p;
      return {
        name: '復古巴士的聚會',
        lines: [
          '復古巴士的愛好者每年都會約定一起出遊，從城市邊緣的停車場開到不遠處的一座城堡，舉行大型野餐會。',
          `出發時，每輛巴士載的人數都一樣。行駛 1 公里後，有 ${k1} 輛巴士故障，只好停在路邊。這 ${k1} 輛巴士上的乘客平均分配到其他可以繼續行駛的巴士上，每輛巴士都正好接收了 ${e1} 人。`,
          `到達城堡後，所有人都下車野餐。野餐結束後，又有 ${k2} 輛巴士無法發動，只能留在原地。原本坐在這些巴士的乘客再次被平均分配到剩下的巴士。回程路上，每輛還能開的復古巴士的乘客人數，正好比出發時多了 ${e2} 人。`,
          '總共有多少人一起出遊？',
        ],
        input: 'int',
        unit: '人',
        check: ([v]) => v === total,
        answer: String(total),
        hints: [
          '設出發時有 b 輛巴士，每輛 p 人。不管怎麼分配，總人數 b × p 都不會變。',
          `第一次：還能開的 (b − ${k1}) 輛，每輛 p + ${e1} 人，所以 (b − ${k1}) × (p + ${e1}) = b × p。回程：(b − ${K}) × (p + ${e2}) = b × p。`,
          `第一個式子整理成 ${e1 === 1 ? '' : `${e1} × `}b = ${k1} × (p + ${e1})，可以用 p 表示 b；代進第二個式子，就只剩一個未知數 p。`,
        ],
        frames: () => [
          { html: eq(`${e1} × b = ${k1} × (p + ${e1})<br>${e2} × b = ${K} × (p + ${e2})`), text: `兩次分配後人數都沒變：(b − ${k1})(p + ${e1}) = bp 整理成第一行；(b − ${K})(p + ${e2}) = bp 整理成第二行。` },
          { html: eq(`${e2} × ${k1} × (p + ${e1}) = ${e1} × ${K} × (p + ${e2})<br>p = ${e1 * e2 * k2} ÷ ${e2 * k1 - e1 * K} = ${p}`), text: '兩式消去 b（第一式乘 e₂、第二式乘 e₁ 再相除），解出 p。' },
          { html: eq(`b = ${k1} × (${p} + ${e1}) ÷ ${e1} = ${b}<br>人數 = ${b} × ${p} = <b>${total}</b>`), text: `出發時有 ${b} 輛巴士、每輛 ${p} 人，共 ${total} 人。` },
        ],
      };
    },
  };

  // ---- 寄宿家庭有幾個女孩 ----

  // 孩子從大到小排，每個是 G（女）或 B（男）。條件：atleast j（至少 j 個女孩）、eldest（最大的是女孩）
  function kidsOutcomes(n) {
    const list = [];
    for (let i = 0; i < 1 << n; i++) {
      let s = '';
      for (let k = n - 1; k >= 0; k--) s += i & (1 << k) ? 'G' : 'B';
      list.push(s);
    }
    return list;
  }
  const kidsFilter = ({ cond, j }) => (cond === 'eldest' ? (s) => s[0] === 'G' : (s) => (s.match(/G/g) || []).length >= j);
  const KIDS_SPEC = {
    1: [{ n: 2, cond: 'atleast', j: 1 }, { n: 2, cond: 'eldest', j: 0 }],
    2: [{ n: 3, cond: 'atleast', j: 1 }, { n: 3, cond: 'atleast', j: 2 }, { n: 3, cond: 'eldest', j: 0 }, { n: 4, cond: 'atleast', j: 1 }],
  };
  const kidsOK = (p) => isInt(p.n, p.j) && p.n >= 2 && p.n <= 4 && (p.cond === 'eldest' || (p.cond === 'atleast' && p.j >= 1 && p.j < p.n));

  const KIDS = {
    make: (lv) => ({ ...pick(KIDS_SPEC[lv]) }),
    valid: kidsOK,
    build(p) {
      const { n, cond, j } = p;
      const all = kidsOutcomes(n);
      const ok = all.filter(kidsFilter(p));
      const winner = 'G'.repeat(n);
      const condText = cond === 'eldest' ? '年紀最大的那一個是女孩' : `至少有 ${j} 個是女孩`;
      const chips = (mode) => `<div class="mt-outs">${all.map((s) => {
        const good = ok.includes(s);
        const cls = mode === 0 ? '' : s === winner ? 'win' : good ? 'ok' : 'no';
        return `<span class="${cls}">${s.replace(/G/g, '女').replace(/B/g, '男')}</span>`;
      }).join('')}</div>`;
      return {
        name: '寄宿家庭有幾個女孩？',
        lines: [
          `克莉絲蒂希望在英格蘭的寄宿家庭裡最好都是女孩子。交換學生機構只能保證，每個女孩分配到的寄宿家庭正好有 ${n} 個孩子，而其中${condText}。`,
          `假設每個孩子是男孩或女孩的機會都一樣，而且互不影響。這 ${n} 個孩子「全部都是女孩」的機率是多少？（答案是分數：分子、分母各填一格）`,
        ],
        input: 'frac',
        check: ([x, y]) => sameFrac(x, y, 1, ok.length),
        answer: fr(1, ok.length),
        hints: [
          `把 ${n} 個孩子（從大排到小）所有男女的排列都寫出來，一共有 ${1 << n} 種，每一種的機會一樣。`,
          `劃掉不符合「${condText}」的排列，剩下的每一種機會仍然一樣。`,
          `剩下的排列裡，「全部是女孩」只是其中一種。（不是 ${fr(1, 2)} 喔，要看剩下幾種）`,
        ],
        frames: () => [
          { html: chips(0), text: `${n} 個孩子，從大到小，男女的排列一共有 ${1 << n} 種，機會一樣大。` },
          { html: chips(1), text: `淺色的是不符合「${condText}」被排除的。剩下 ${ok.length} 種，機會一樣大，其中「全女」只有 1 種（綠框）。` },
          { html: eq(`機率 = <b>${fr(1, ok.length)}</b>`), text: `所以${n} 個孩子全是女孩的機率是 ${fr(1, ok.length)}。` },
        ],
      };
    },
  };

  // ---- 俄羅斯輪盤 ----

  function revolverSVG(n, k, mode) {
    const cx = 110;
    const cy = 110;
    const R = 74;
    let body = `<circle class="rv-body" cx="${cx}" cy="${cy}" r="102"/>`;
    for (let i = 0; i < n; i++) {
      const ang = (-90 + (360 / n) * i) * (Math.PI / 180);
      const x = cx + R * Math.cos(ang);
      const y = cy + R * Math.sin(ang);
      const bullet = i >= n - k;
      const last = i === n - k - 1;
      body += `<circle class="rv-hole${bullet ? ' rv-bullet' : ''}${mode === 1 && last ? ' rv-last' : ''}" cx="${f1(x)}" cy="${f1(y)}" r="${Math.min(22, 150 / n + 5)}"/>`;
      if (!bullet && mode === 1) body += `<text class="rv-num" x="${f1(x)}" y="${f1(y)}" dy=".35em" text-anchor="middle">${i + 1}</text>`;
    }
    return fig(220, 220, body, `${n} 個彈膛的轉輪，${k} 顆相鄰的子彈`);
  }

  const rouletteOK = (p) => isInt(p.n, p.k) && p.n >= 5 && p.n <= 12 && p.k >= 2 && p.k <= 3 && p.n - p.k >= 3 && (p.ask === 'spin' || p.ask === 'stay');
  const ROULETTE = {
    make(lv) {
      const ask = lv === 0 ? 'spin' : lv === 1 ? pick(['spin', 'stay']) : 'stay';
      return { n: pick(lv === 0 ? [6] : [6, 8, 10, 12]), k: pick(lv === 0 ? [2] : [2, 3]), ask };
    },
    valid: rouletteOK,
    build({ n, k, ask }) {
      const blanks = n - k;
      const [p, q] = ask === 'spin' ? reduce(k, n) : [1, blanks];
      return {
        name: '俄羅斯輪盤',
        lines: [
          `假設你被一個可惡的罪犯抓了。他拿出一把有 ${n} 個彈膛的左輪手槍，裡面裝了 ${k} 顆「相鄰」的子彈，另外 ${blanks} 個彈膛是空的。`,
          '罪犯轉動轉輪，對準一盞燈扣下了扳機。什麼都沒有發生，沒有子彈射出來。接著，他把手槍對準你，問道：「我該立刻扣扳機呢，還是你想要我轉幾圈再開槍？」',
          ask === 'spin'
            ? '如果他「重新轉動轉輪」再開槍，子彈射出來的機率是多少？（答案是分數：分子、分母各填一格）'
            : '如果他「不轉輪，直接再扣一次扳機」，子彈射出來的機率是多少？（答案是分數：分子、分母各填一格）',
        ],
        input: 'frac',
        check: ([x, y]) => sameFrac(x, y, p, q),
        answer: fr(p, q),
        hints: ask === 'spin'
          ? [
            '轉動轉輪之後，每個彈膛停在槍管後面的機會都一樣。',
            `${n} 個彈膛裡有 ${k} 個是子彈。`,
          ]
          : [
            `第一槍沒有射出子彈，所以槍管原本對準的是 ${blanks} 個空彈膛的其中一個，每個的機會一樣。`,
            '扣下扳機後，轉輪轉到下一個彈膛。下一個彈膛是子彈，要看剛才扣的是哪一個空彈膛。',
            `${k} 顆子彈排在一起，只有剛才對準「最後一個空彈膛」的時候，下一個才是子彈。`,
          ],
        frames: () => (ask === 'spin'
          ? [
            { html: revolverSVG(n, k, 0), text: `紅色是子彈，沒填色的是空彈膛。重新轉輪後，${n} 個彈膛停在槍管後面的機會都一樣。` },
            { html: eq(`機率 = ${k} ÷ ${n} = <b>${fr(p, q)}</b>`), text: '射出子彈的機率是子彈數除以彈膛數。' },
          ]
          : [
            { html: revolverSVG(n, k, 1), text: `紅色是子彈，沒填色的是空彈膛，空彈膛依順序標了 1～${blanks}（轉輪朝同一個方向轉）。第一槍是空的，所以槍管對準的是這 ${blanks} 個空膛的其中一個，機會一樣。` },
            { html: revolverSVG(n, k, 1), text: `下一槍打出子彈，只有剛才對準的是「第 ${blanks} 號」空膛（藍色粗框那個），因為它的下一格就是子彈。其他的下一格還是空的。` },
            { html: eq(`機率 = <b>${fr(1, blanks)}</b>`), text: `不轉輪的機率是 ${fr(1, blanks)}；重新轉輪則是 ${fr(...reduce(k, n))}。${1 / blanks < k / n ? '不轉輪比較安全' : '轉輪比較安全'}。` },
          ]),
      };
    },
  };

  // ---- 彩票機率的辯論 ----

  const lotteryOK = (p) => isInt(p.N, p.K, p.M) && p.N >= 15 && p.N <= 60 && p.K >= 3 && p.K <= 6 && p.M >= 3 && p.M <= 12 && p.K + 1 < p.N;
  const LOTTERY = {
    make(lv) {
      if (lv === 3 && Math.random() < 0.3) {
        // 兩種彩票的組合數剛好一樣多：N − K = M × (K + 1)
        const K = pick([4, 5, 6]);
        const M = rand(3, 6);
        return { N: K + M * (K + 1), K, M };
      }
      for (;;) {
        const p = { N: pick([35, 36, 40, 45, 48, 49, 50]), K: pick([5, 6]), M: rand(4, 12) };
        if (p.M * (p.K + 1) !== p.N - p.K) return p;
      }
    },
    valid: lotteryOK,
    build({ N, K, M }) {
      const c1 = binom(N, K) * M;
      const c2 = binom(N, K + 1);
      const right = c2 < c1 ? 0 : c1 < c2 ? 1 : 2;
      const [a, b, c] = ['小明', '小華', '小美'];
      return {
        name: '彩票機率的辯論',
        lines: [
          `${a}、${b}和${c}也想中大獎。彩票有兩種買法（都只有一個頭獎，全部猜中才算）：`,
          `甲：從 1～${N} 中選出 ${K} 個數字，再從 0～${M - 1} 中選出 1 個超級號碼。`,
          `乙：從 1～${N} 中選出 ${K + 1} 個數字，不選超級號碼。`,
          `${a}說：「乙比較好，中頭獎的機率比較大。」${b}說：「甲比較好，機率比較大。」${c}說：「兩種一樣大。」`,
          '請問他們誰說的對？',
        ],
        input: 'choice',
        multi: false,
        options: [`${a}對：乙（選 ${K + 1} 個數字）的機率比較大`, `${b}對：甲（${K} 個數字加超級號碼）的機率比較大`, `${c}對：兩種機率一樣`],
        check: ([i]) => i === right,
        answer: ['乙的機率比較大', '甲的機率比較大', '兩種一樣大'][right],
        hints: [
          '中頭獎的機率 = 1 ÷（所有可能的組合數）。組合數越多，機率越小。所以只要比較兩種買法各有幾種組合。',
          `甲：先從 ${N} 個數字選 ${K} 個（C(${N},${K}) 種），再乘上超級號碼的 ${M} 種。乙：從 ${N} 個數字選 ${K + 1} 個（C(${N},${K + 1}) 種）。`,
          `C(${N},${K + 1}) = C(${N},${K}) × ${N - K} ÷ ${K + 1}。所以只要比較 ${N - K} ÷ ${K + 1} 和超級號碼的 ${M} 種誰比較大。`,
        ],
        frames: () => [
          { html: eq(`甲的組合數 = C(${N},${K}) × ${M} = ${fmt(binom(N, K))} × ${M} = ${fmt(c1)}<br>乙的組合數 = C(${N},${K + 1}) = ${fmt(c2)}`), text: 'C(n,k) 是「從 n 個數字選 k 個（不管順序）」的組合數，= n×(n−1)×…（共 k 個）÷ (1×2×…×k)。' },
          { html: eq(`C(${N},${K + 1}) ÷ C(${N},${K}) = ${N - K} ÷ ${K + 1} = ${fr(...reduce(N - K, K + 1))}<br>超級號碼的種類 = ${M}`), text: `乙比「只選 ${K} 個」多了 ${fr(...reduce(N - K, K + 1))} 倍的組合；甲則是多了 ${M} 倍。` },
          { html: '', text: right === 2 ? '兩邊的組合數剛好一樣多，機率一樣大。' : `${right === 0 ? '甲' : '乙'}的組合數比較多（${fmt(Math.max(c1, c2))} 對 ${fmt(Math.min(c1, c2))}），所以機率比較小；因此<b>${right === 0 ? '乙' : '甲'}的機率比較大</b>。` },
        ],
      };
    },
  };

  // ---- 生日悖論 ----

  const pShared = (n, D) => {
    let p = 1;
    for (let i = 0; i < n; i++) p *= (D - i) / D;
    return 1 - p;
  };
  const birthMin = (D) => {
    let n = 1;
    while (pShared(n, D) <= 0.5) n++;
    return n;
  };
  const birthOK = (p) => (p.kind === 'pct'
    ? isInt(p.n) && p.D === 365 && p.n >= 10 && p.n <= 50
    : p.kind === 'min' && isInt(p.D) && p.D >= 50 && p.D <= 1000);

  const BIRTHDAY = {
    make(lv) {
      if (lv === 2) return { kind: 'pct', D: 365, n: pick([12, 15, 18, 20, 22, 25, 30, 35, 40, 50]) };
      return { kind: 'min', D: pick([365, 100, 150, 200, 500, 1000]), n: 0 };
    },
    valid: birthOK,
    build({ kind, D, n }) {
      if (kind === 'pct') {
        const c = Math.round(pShared(n, D) * 100);
        const naive = Math.max(1, Math.round((n / D) * 100));
        const spread = [5, 25, 50, 75, 90, 99].filter((x) => Math.abs(x - c) >= 12 && Math.abs(x - naive) >= 4);
        const wrong = [naive, ...spread.slice().sort(() => Math.random() - 0.5)].filter((x, i, arr) => Math.abs(x - c) >= 8 && arr.indexOf(x) === i).slice(0, 3);
        const opts = [c, ...wrong].sort((a, b) => a - b);
        const right = opts.indexOf(c);
        return {
          name: '生日悖論',
          lines: [
            `一場足球賽，場上有 ${n} 個人（球員加裁判）。一年當作 ${D} 天，不考慮閏年，每個人的生日在哪一天的機會都一樣。`,
            `這 ${n} 個人之中，至少有 2 個人是同一天生日的機率，最接近哪一個？`,
          ],
          input: 'choice',
          multi: false,
          options: opts.map((x) => `約 ${x}%`),
          check: ([i]) => i === right,
          answer: `約 ${c}%`,
          hints: [
            '直接算「有人同一天」要考慮好多種情形（兩個人同天、三個人同天、兩對同天……）。換個角度：算它的相反——「所有人的生日都不同」。',
            `第 1 個人隨便哪天；第 2 個人要避開 1 天，機率 ${D - 1}/${D}；第 3 個人要避開 2 天，機率 ${D - 2}/${D}……`,
            `把這 ${n} 個機率乘起來，就是「全都不同」的機率；再用 1 減掉。`,
          ],
          frames: () => {
            const ns = [...new Set([5, 10, 15, 20, 23, 30, 40, 50, 60, n])].sort((a, b) => a - b);
            const rows = ns.map((k) => `<tr class="${k === n ? 'pick' : ''}"><td>${k} 人</td><td>${(100 - pShared(k, D) * 100).toFixed(1)}%</td><td>${(pShared(k, D) * 100).toFixed(1)}%</td></tr>`).join('');
            return [
              { html: eq(`都不同的機率 = ${fr(D - 1, D)} × ${fr(D - 2, D)} × … × ${fr(D - n + 1, D)}`), text: `算「${n} 個人生日全都不同」的機率：第 k 個人要避開前面 k−1 個人的生日。` },
              { html: `<table class="mt-table mt-ages"><thead><tr><th>人數</th><th>全都不同</th><th>至少兩人同天</th></tr></thead><tbody>${rows}</tbody></table>`, text: `${n} 個人時，至少兩人同一天生日的機率約 <b>${c}%</b>。人數多一點，機率就會高得出乎意料${D === 365 ? '（23 個人就超過一半）' : ''}。` },
            ];
          },
        };
      }
      const ans = birthMin(D);
      const pool = [Math.round(D / 2), Math.round(D / 6), Math.round(D / 12), ans * 2, Math.round(D / 4)];
      const wrong = pool.filter((x, i, arr) => Math.abs(x - ans) >= 3 && arr.indexOf(x) === i).slice(0, 3);
      for (let x = ans + 7; wrong.length < 3; x += 5) if (!wrong.includes(x)) wrong.push(x);
      const opts = [ans, ...wrong].sort((a, b) => a - b);
      const right = opts.indexOf(ans);
      return {
        name: '生日悖論',
        lines: [
          `假設一年有 ${D} 天，每個人的生日在哪一天的機會都一樣。一個房間裡至少要有幾個人，才能讓「至少有兩個人同一天生日」的機率超過一半？`,
          '（猜猜看，再用圖看為什麼）',
        ],
        input: 'choice',
        multi: false,
        options: opts.map((x) => `${x} 人`),
        check: ([i]) => i === right,
        answer: `${ans} 人`,
        hints: [
          '直接算「有人同一天」要考慮很多種情形。換個角度：算它的相反——「所有人的生日都不同」，這個機率要降到一半以下。',
          `第 1 個人隨便哪天；第 2 個人要避開 1 天，機率 ${D - 1}/${D}；第 3 個人要避開 2 天，機率 ${D - 2}/${D}……逐項乘起來。`,
          `人數大約是 ${D} 的平方根的 1.2 倍左右（√${D} ≈ ${Math.sqrt(D).toFixed(1)}）。`,
        ],
        frames: () => {
          const ns = [...new Set([Math.max(2, ans - 4), ans - 2, ans - 1, ans, ans + 1, ans + 3])].filter((k) => k >= 2).sort((a, b) => a - b);
          const rows = ns.map((k) => `<tr class="${k === ans ? 'pick' : ''}"><td>${k} 人</td><td>${(100 - pShared(k, D) * 100).toFixed(1)}%</td><td>${(pShared(k, D) * 100).toFixed(1)}%</td></tr>`).join('');
          return [
            { html: eq(`${fr(D - 1, D)} × ${fr(D - 2, D)} × ${fr(D - 3, D)} × …`), text: '「全都不同」的機率，每多一個人就再乘上一個小於 1 的數，會越來越小。' },
            { html: `<table class="mt-table mt-ages"><thead><tr><th>人數</th><th>全都不同</th><th>至少兩人同天</th></tr></thead><tbody>${rows}</tbody></table>`, text: `到了 <b>${ans}</b> 人，「至少兩人同一天」的機率才超過 50%（${(pShared(ans, D) * 100).toFixed(1)}%）。需要的人數遠比一般人想的（${Math.round(D / 2)} 人）少。` },
          ];
        },
      };
    },
  };

  // ---- 互不信任的強盜（鎖與鑰匙）----

  const locksOK = (p) => isInt(p.n, p.k) && p.n >= 4 && p.n <= 10 && p.k >= 3 && p.k <= 5 && p.k < p.n - 1;
  const LOCKS = {
    make: (lv) => (lv === 2
      ? { n: rand(5, 7), k: 3 }
      : pick([{ n: 10, k: 4 }, { n: 8, k: 4 }, { n: 9, k: 4 }, { n: 8, k: 3 }, { n: 9, k: 5 }, { n: 10, k: 3 }])),
    valid: locksOK,
    build({ n, k }) {
      const locks = binom(n, k - 1);
      const per = binom(n - 1, k - 1);
      const total = locks * (n - k + 1);
      // 示範表：4 個強盜、任 3 個才能開（6 把鎖，每把鎖的鑰匙給 2 個人）
      const names = ['甲', '乙', '丙', '丁'];
      const pairs = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
      const rows = pairs.map((pr, i) => `<tr><td>鎖 ${i + 1}</td>${names.map((_, j) => `<td>${pr.includes(j) ? '<span class="no-key">✗</span>' : '✓'}</td>`).join('')}</tr>`).join('');
      const table = `<table class="mt-table"><thead><tr><th></th>${names.map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
      return {
        name: '十個互不信任的強盜',
        lines: [
          `${n} 個強盜共同撬開了一個保險櫃，然後將盜走的黃金藏在一個大箱子裡。這些強盜互不信任，因此他們決定將箱子鎖上，只有當隨機選出的 ${k} 個強盜共同在場時才有辦法打開。少於 ${k} 個強盜在場，箱子就打不開。`,
          '他們要在箱子上掛幾把不同的鎖，才能實現這個條件？每個強盜要拿幾把鑰匙？一共要做幾把鑰匙？（每把鎖的鑰匙可以複製很多把）',
        ],
        input: 'triple',
        labels: ['鎖', '每人鑰匙', '鑰匙總數'],
        check: (v) => v[0] === locks && v[1] === per && v[2] === total,
        answer: `${locks} 把鎖、每人 ${per} 把、共 ${total} 把鑰匙`,
        hints: [
          `任意 ${k - 1} 個強盜在一起，一定要有一把鎖打不開——這把鎖的鑰匙，他們 ${k - 1} 個人全都沒有。`,
          `所以每一種「${k - 1} 個人的組合」，都要有一把專屬的鎖，鑰匙給其他所有的人（除了這 ${k - 1} 個人）。`,
          `鎖的數量 = 從 ${n} 人中選 ${k - 1} 人的組合數。每個強盜拿到的鑰匙 = 他「不在」某一組裡的次數，也就是從其他 ${n - 1} 人選 ${k - 1} 人的組合數。總鑰匙 = 鎖 × 每把鎖的鑰匙數（${n - k + 1}）。`,
        ],
        frames: () => [
          { html: table, text: '用 4 個強盜、任意 3 個才能開來看：任意 2 個人（共 6 組）都要有一把專屬的鎖，這 2 人沒有這把鎖的鑰匙（✗），其他人有（✓）。任意 3 個人至少包含一個有鑰匙的人，每把鎖都打得開；但任意 2 個人總有一把打不開。' },
          { html: eq(`鎖 = C(${n},${k - 1}) = <b>${locks}</b><br>每人鑰匙 = C(${n - 1},${k - 1}) = <b>${per}</b><br>鑰匙總數 = ${locks} × ${n - k + 1} = <b>${total}</b>`), text: `照這個做法，${n} 個人、任意 ${k} 個才能開：每把鎖有 ${n - k + 1} 把鑰匙（給不在「專屬組合」裡的人）。` },
        ],
      };
    },
  };

  // ---- 玻璃杯的測試 ----

  // c 個杯子、最多摔 n 次，最多能分辨幾層：g(c,n) = g(c−1,n−1) + g(c,n−1) + 1
  const dropCover = (c, n) => {
    const g = Array.from({ length: c + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 1; i <= c; i++) for (let j = 1; j <= n; j++) g[i][j] = g[i - 1][j - 1] + g[i][j - 1] + 1;
    return g[c][n];
  };
  const cupsAnswer = (c, F) => {
    let n = 1;
    while (dropCover(c, n) < F) n++;
    return n;
  };
  const cupsOK = (p) => isInt(p.c, p.F) && (p.c === 2 || p.c === 3) && p.F >= 6 && p.F <= 300;

  const CUPS = {
    make(lv) {
      if (lv === 3) return { c: 3, F: pick([30, 40, 60, 80, 100, 120, 150, 200]) };
      return { c: 2, F: lv === 1 ? pick([10, 15, 21, 28, 36, 45, 50, 66]) : pick([55, 78, 91, 100, 101, 105, 120, 150]) };
    },
    valid: cupsOK,
    build({ c, F }) {
      const ans = cupsAnswer(c, F);
      return {
        name: '玻璃杯的測試',
        lines: [
          `一家工廠生產不容易破碎的玻璃杯，品管人員要從塔樓摔下玻璃杯，找出玻璃杯「最高從哪一層樓摔下來仍然完好無損」。塔樓共有 ${F} 層（地面算第 0 層）；沒有摔破的杯子可以重複使用，摔破了就不能再用了。`,
          `品管人員手上有 ${c} 個一模一樣的玻璃杯。在最壞的情況下，他最少要摔幾次，才一定能找出答案？`,
        ],
        input: 'int',
        unit: '次',
        check: ([v]) => v === ans,
        answer: String(ans),
        hints: c === 2
          ? [
            `如果只有 1 個杯子，只能從 1 層開始一層一層往上試，最壞要試 ${F} 次。`,
            '有 2 個杯子時，第 1 個杯子可以「跳著」試；破了之後，用第 2 個杯子在那個範圍裡一層一層試。',
            '設第 1 個杯子第一次從第 n 層摔。破了的話，第 2 個杯子最多再摔 n−1 次，總共 n 次。第 1 個杯子沒破時，下一次要多跳 n−1 層、再下一次多跳 n−2 層……才能讓總次數維持 n。',
          ]
          : [
            '有 3 個杯子。如果第 1 個杯子破了，剩下 2 個杯子的問題就是前面的「兩個杯子」。',
            '設最多摔 n 次，3 個杯子最多能分辨 g(3,n) 層。第一次摔：破了，剩 2 個杯子、n−1 次；沒破，還有 3 個杯子、n−1 次，再加上剛才這一層。',
            'g(3,n) = g(2,n−1) + g(3,n−1) + 1，而 g(2,n) = n(n+1)/2。一次一次往上算，直到大於等於樓層數。',
          ],
        frames: () => {
          if (c === 2) {
            const steps = [];
            let floor = 0;
            for (let i = ans; i >= 1 && floor < F; i--) {
              floor = Math.min(F, floor + i);
              steps.push(`<td>第 ${steps.length + 1} 次</td><td>${floor} 層</td><td>破了 → 第 2 杯從上一個位置 +1 層試到 ${floor - 1} 層，最多再摔 ${i - 1} 次</td>`);
            }
            return [
              { html: `<table class="mt-table mt-ages"><thead><tr><th></th><th>第 1 杯摔的樓層</th><th></th></tr></thead><tbody>${steps.map((s) => `<tr>${s}</tr>`).join('')}</tbody></table>`, text: `最多摔 ${ans} 次的做法：第 1 個杯子依序在第 ${ans} 層、再加 ${ans - 1} 層、再加 ${ans - 2} 層……的地方摔。每一次的間隔縮小 1，剛好讓第 2 個杯子「摔過的次數 + 第 1 個杯子已經摔的次數」永遠是 ${ans}。` },
              { html: eq(`${ans} + ${ans - 1} + … + 1 = ${fr(ans * (ans + 1), 2)} = ${dropCover(2, ans)} ≥ ${F}`), text: `摔 ${ans} 次最多可以分辨 ${dropCover(2, ans)} 層，剛好夠 ${F} 層；少摔 1 次（${ans - 1} 次）只能分辨 ${dropCover(2, ans - 1)} 層，不夠。所以最少要 <b>${ans}</b> 次。` },
            ];
          }
          const rows = [];
          for (let n = 1; n <= ans; n++) rows.push(`<tr class="${n === ans ? 'pick' : ''}"><td>${n}</td><td>${dropCover(1, n)}</td><td>${dropCover(2, n)}</td><td>${dropCover(3, n)}</td></tr>`);
          return [
            { html: `<table class="mt-table mt-ages"><thead><tr><th>最多摔</th><th>1 個杯子</th><th>2 個杯子</th><th>3 個杯子</th></tr></thead><tbody>${rows.join('')}</tbody></table>`, text: '每一格 = 左邊那一格（少一個杯子、少摔一次）+ 上面那一格（同樣杯子、少摔一次）+ 1。' },
            { html: eq(`g(3,${ans - 1}) = ${dropCover(3, ans - 1)} &lt; ${F} ≤ g(3,${ans}) = ${dropCover(3, ans)}`), text: `摔 ${ans - 1} 次只能分辨 ${dropCover(3, ans - 1)} 層，不夠；摔 ${ans} 次能分辨 ${dropCover(3, ans)} 層，所以最少要 <b>${ans}</b> 次。` },
          ];
        },
      };
    },
  };

  // ---- 誰與誰握手 ----

  const couplesOK = (p) => isInt(p.n) && p.n >= 3 && p.n <= 10;
  const COUPLES = {
    make: (lv) => ({ n: lv === 1 ? rand(3, 5) : rand(5, 9) }),
    valid: couplesOK,
    build({ n }) {
      const total = 2 * n;
      const pairs = [];
      for (let i = 0; i < n - 1; i++) pairs.push([i, total - 2 - i]);
      const rows = pairs.map(([a, b]) => `<tr><td>握 ${b} 次的人</td><td>握 ${a} 次的人（他的配偶）</td></tr>`).join('');
      return {
        name: '誰與誰握手？',
        lines: [
          `迦納夫婦參加一個派對，遇到了其他 ${n - 1} 對夫婦（派對上共 ${total} 個人）。主人出了一個特別的小遊戲來歡迎大家：每個人都要與在場所有不認識的人握手。（夫妻互相認識，所以不握手；沒有人和自己握手。）`,
          `過了一會兒，迦納先生詢問了一圈，確定其他在場的 ${total - 1} 個人，每個人都跟不同數量的人握手了。`,
          '請問迦納太太與多少個人握手了？',
        ],
        input: 'int',
        unit: '個人',
        check: ([v]) => v === n - 1,
        answer: String(n - 1),
        hints: [
          `每個人最多可以跟 ${total - 2} 個人握手（除了自己和配偶）。所以握手次數只可能是 0 到 ${total - 2}。`,
          `其他 ${total - 1} 個人的握手次數都不一樣，所以 0、1、2、……、${total - 2} 每個數字剛好出現一次。`,
          `握了 ${total - 2} 次的人，只有自己的配偶沒握；而握 0 次的人誰也沒握。所以握 ${total - 2} 次和握 0 次的兩個人，一定是一對夫妻。其他的也這樣一組一組配出來。`,
        ],
        frames: () => [
          { html: `<table class="mt-table mt-ages"><tbody>${rows}</tbody></table>`, text: `握 ${total - 2} 次的人，只有自己的配偶沒握到；握 0 次的人誰也沒握。所以他們兩個是夫妻。把這一對拿掉，剩下每個人的握手次數都少 1（因為都跟前者握過、沒跟後者握過），同樣推理：握 ${total - 3} 次和握 1 次的是一對……一對一對配好。` },
          { html: eq(`沒有配對的數字：<b>${n - 1}</b>`), text: `${total - 1} 個人的握手次數是 0 到 ${total - 2}，配完 ${n - 1} 對夫婦後，只剩握 ${n - 1} 次的人，他就是迦納太太。（迦納先生自己也是握 ${n - 1} 次，夫婦兩人一樣多。）迦納太太握了 <b>${n - 1}</b> 次手。` },
        ],
      };
    },
  };

  // ---- 儲物櫃 ----

  const lockersOK = (p) => isInt(p.N) && p.N >= 50 && p.N <= 3000 && (p.ask === 'count' || p.ask === 'max');
  const LOCKERS = {
    make(lv) {
      return { N: pick([100, 200, 300, 400, 500, 600, 800, 1000, 1500, 2000]), ask: lv === 1 ? 'count' : pick(['count', 'max']) };
    },
    valid: lockersOK,
    build({ N, ask }) {
      const s = Math.floor(Math.sqrt(N));
      const ans = ask === 'count' ? s : s * s;
      return {
        name: '薛丁格的儲物櫃',
        lines: [
          `某所高中的地下室，正好有 ${N} 個儲物櫃。開學第一天，儲物櫃的擁有者決定集體做一個瘋狂的舉動。`,
          `起初所有儲物櫃都是關著的：路過的 1 號學生將 ${N} 個儲物櫃全都打開；2 號學生則關閉「每第 2 個」儲物櫃，也就是所有偶數的儲物櫃；3 號學生改變「每第 3 個」儲物櫃的狀態（關閉的打開、打開的關閉）；4 號學生改變「每第 4 個」儲物櫃的狀態；以此類推，直到第 ${N} 號學生改變第 ${N} 個儲物櫃的狀態。`,
          ask === 'count' ? '最後有幾個儲物櫃是打開的？' : '最後打開的儲物櫃之中，編號最大的是幾號？',
        ],
        input: 'int',
        unit: ask === 'count' ? '個' : '號',
        check: ([v]) => v === ans,
        answer: String(ans),
        hints: [
          'n 號儲物櫃，只有「編號是 n 的因數」的學生會動它。所以它被動的次數 = n 的因數個數。（例如 6 的因數有 1、2、3、6，被動 4 次）',
          '櫃子一開始是關著的，被動奇數次就是打開、被動偶數次就是關著。哪些數的因數個數是奇數？',
          '因數通常成對出現（6 = 1×6 = 2×3）。只有「自己乘自己」的數（平方數，例如 9 = 3×3）會有一個因數自己配自己，因數個數才是奇數。',
        ],
        frames: () => {
          const cells = Array.from({ length: 36 }, (_, i) => i + 1).map((v) => `<span class="${Number.isInteger(Math.sqrt(v)) ? 'ok' : ''}">${v}</span>`).join('');
          const ex = [6, 9, 12, 16].map((v) => {
            const ds = [];
            for (let d = 1; d <= v; d++) if (v % d === 0) ds.push(d);
            return `<tr class="${ds.length % 2 ? 'pick' : ''}"><td>${v}</td><td>${ds.join('、')}</td><td>${ds.length}</td><td>${ds.length % 2 ? '開' : '關'}</td></tr>`;
          }).join('');
          return [
            { html: `<table class="mt-table mt-ages"><thead><tr><th>櫃子</th><th>動過它的學生</th><th>次數</th><th>最後</th></tr></thead><tbody>${ex}</tbody></table>`, text: '動過 n 號櫃子的學生，編號就是 n 的因數。因數的個數是奇數，櫃子最後就是開的。' },
            { html: `<div class="mt-outs mt-nums">${cells}</div>`, text: '因數會成對（6 = 1×6、2×3），只有平方數（藍色）有一個因數自己配自己，所以因數個數才是奇數。所以最後打開的，剛好是平方數號的櫃子。' },
            { html: eq(`1², 2², 3², … ，${s}² = ${s * s} ≤ ${N} &lt; ${(s + 1) ** 2} = ${s + 1}²`), text: `${N} 以內的平方數是 1²、2²、…、${s}²，共 ${s} 個；最大的是 ${s}² = ${s * s}。所以答案是 <b>${ans}</b>。` },
          ];
        },
      };
    },
  };

  // ---- 調皮的螺旋線 ----

  const TRIPLES = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [9, 12, 15], [8, 15, 17], [12, 16, 20], [7, 24, 25], [15, 20, 25], [10, 24, 26], [20, 21, 29], [18, 24, 30], [16, 30, 34], [12, 35, 37], [15, 36, 39], [24, 32, 40], [9, 40, 41]];
  const spiralOK = (p) => isInt(p.h, p.c, p.n) && p.n >= 2 && p.n <= 8 && p.c >= 2 && p.h >= 3 && Number.isInteger(Math.hypot(p.h, p.c * p.n));

  const SPIRAL = {
    make(lv) {
      for (;;) {
        const [a, b] = pick(TRIPLES.filter((t) => (lv === 1 ? t[2] <= 26 : true)));
        const [h, w] = Math.random() < 0.5 ? [a, b] : [b, a];
        const divs = [2, 3, 4, 5, 6].filter((n) => w % n === 0 && w / n >= 2);
        if (!divs.length) continue;
        const n = pick(divs);
        return { h, c: w / n, n };
      }
    },
    valid: spiralOK,
    build({ h, c, n }) {
      const w = c * n;
      const d = Math.round(Math.hypot(h, w));
      const k = 280 / Math.max(w, h);
      const W = w * k;
      const H = h * k;
      const X0 = 20;
      const Y0 = 16;
      let body = `<rect class="gx-rect" x="${X0}" y="${Y0}" width="${f1(W)}" height="${f1(H)}"/>`;
      for (let i = 1; i < n; i++) body += `<line class="gx-axis gx-dash" x1="${f1(X0 + (W * i) / n)}" y1="${Y0}" x2="${f1(X0 + (W * i) / n)}" y2="${f1(Y0 + H)}"/>`;
      body += `<line class="gx-b" x1="${X0}" y1="${Y0}" x2="${f1(X0 + W)}" y2="${f1(Y0 + H)}"/>`;
      body += `<text class="gx-t" x="${f1(X0 + W / 2)}" y="${f1(Y0 + H + 18)}" text-anchor="middle">${n} 圈 × ${c} = ${w}</text>`;
      body += `<text class="gx-t" x="${X0 - 6}" y="${f1(Y0 + H / 2)}" text-anchor="end" dy=".35em">${h}</text>`;
      const svg = fig(Math.round(W + 50), Math.round(H + 40), body, `攤平後的長方形，寬 ${w}，高 ${h}，對角線是螺旋線`);
      return {
        name: '調皮的螺旋線',
        lines: [
          `有一個細長的圓柱體（像一根長長的捲筒），長 ${h} 公分，底面圓繞一圈（周長）是 ${c} 公分。圓柱體上面畫了一條線，這條線從上到下均勻地螺旋纏繞著圓柱體，正好繞了 ${n} 圈。`,
          '請問這條線有多長（公分）？',
          '（提示：你可能會認為要有很強的空間概念，其實把問題簡化就好了。）',
        ],
        input: 'int',
        unit: '公分',
        check: ([v]) => v === d,
        answer: String(d),
        hints: [
          '把圓柱體的側面沿著一條直線剪開、攤平，會變成什麼形狀？',
          `攤平後是一個長方形：高 ${h} 公分，寬是繞 ${n} 圈的總長 ${n} × ${c} = ${w} 公分。螺旋線變成什麼？`,
          `螺旋線變成長方形的對角線。長方形的邊長是 ${h} 和 ${w}，用畢氏定理（a² + b² = c²）。`,
        ],
        frames: () => [
          { html: svg, text: `圓柱體側面攤開變成長方形：高 ${h}，寬是 ${n} 個周長（${n} × ${c} = ${w}）。螺旋線被「拉直」成長方形的對角線。` },
          { html: eq(`${h}² + ${w}² = ${h * h} + ${w * w} = ${h * h + w * w} = ${d}²<br>對角線 = <b>${d}</b> 公分`), text: `直角三角形兩股是 ${h} 和 ${w}，斜邊（螺旋線的長度）是 ${d} 公分。` },
        ],
      };
    },
  };

  // ---- 半圓的半徑 ----

  const CHORD_LIST = [];
  for (let a = 2; a <= 15; a++) {
    for (let hh = 3; hh <= 60; hh++) {
      if ((hh * hh) % a === 0 && (a + (hh * hh) / a) % 2 === 0 && (a + (hh * hh) / a) / 2 <= 60) CHORD_LIST.push([a, hh, (a + (hh * hh) / a) / 2]);
    }
  }
  const chordOK = (p) => isInt(p.a, p.hh) && CHORD_LIST.some(([a, hh]) => a === p.a && hh === p.hh);

  function chordSVG(a, hh, r, full) {
    const k = 120 / r;
    const cx = 150;
    const cy = 140;
    const X = (u) => cx + u * k;
    const Y = (v) => cy - v * k;
    let body = `<path class="gx-rect" d="M ${f1(X(-r))} ${f1(Y(0))} A ${f1(r * k)} ${f1(r * k)} 0 0 1 ${f1(X(r))} ${f1(Y(0))} Z"/>`;
    const A = [-r, 0];
    const D = [-r + a, 0];
    const B = [-r + a, hh];
    const C = [r, 0];
    body += `<line class="gx-a" x1="${f1(X(D[0]))}" y1="${f1(Y(0))}" x2="${f1(X(B[0]))}" y2="${f1(Y(B[1]))}"/>`;
    if (full) {
      body += `<line class="gx-b" x1="${f1(X(A[0]))}" y1="${f1(Y(0))}" x2="${f1(X(B[0]))}" y2="${f1(Y(B[1]))}"/><line class="gx-b" x1="${f1(X(C[0]))}" y1="${f1(Y(0))}" x2="${f1(X(B[0]))}" y2="${f1(Y(B[1]))}"/>`;
    }
    body += `<text class="gx-t" x="${f1((X(A[0]) + X(D[0])) / 2)}" y="${f1(Y(0) + 18)}" text-anchor="middle">${a}</text>`;
    body += `<text class="gx-t" x="${f1(X(D[0]) + 6)}" y="${f1(Y(hh / 2))}" dy=".35em">${hh}</text>`;
    if (full) {
      for (const [t, P, dx, dy] of [['A', A, -12, 16], ['B', B, -4, -8], ['C', C, 10, 16], ['D', D, 0, 16]]) body += `<text class="gx-t" x="${f1(X(P[0]) + dx)}" y="${f1(Y(P[1]) + dy)}" text-anchor="middle">${t}</text>`;
    }
    return fig(300, 170, body, `半圓，直徑左端 ${a} 公分處有一條垂直線段，長 ${hh} 公分`);
  }

  const CHORD = {
    make(lv) {
      const [a, hh] = pick(CHORD_LIST.filter(([, , r]) => (lv === 1 ? r <= 25 : r <= 60)));
      return { a, hh };
    },
    valid: chordOK,
    build({ a, hh }) {
      const dc = (hh * hh) / a;
      const r = (a + dc) / 2;
      return {
        name: '圓裡的相交直線',
        lines: [
          `下圖是一個半圓，但沒有給出它的半徑。在直徑上，從左端點量出 ${a} 公分，作一條垂直於直徑的線段，一直延伸到圓弧，剛好長 ${hh} 公分。`,
          chordSVG(a, hh, r, false),
          '這個半圓的半徑是多少公分？',
        ],
        input: 'int',
        unit: '公分',
        check: ([v]) => v === r,
        answer: String(r),
        hints: [
          '把垂直線段在圓弧上的那一點（叫 B）連到直徑的兩個端點 A、C。△ABC 有什麼特別？（直徑所對的圓周角）',
          '∠ABC 是直角。於是 △ABD 和 △BCD 是相似的直角三角形，對應邊的比相同。',
          'BD² = AD × DC。已知 BD 和 AD，就能算出 DC，直徑 = AD + DC。',
        ],
        frames: () => [
          { html: chordSVG(a, hh, r, true), text: `連 AB、BC：AC 是直徑，所以 ∠ABC = 90°（半圓內的圓周角）。BD 是直角三角形 ABC 斜邊上的高。` },
          { html: eq(`BD² = AD × DC<br>${hh}² = ${a} × DC<br>DC = ${hh * hh} ÷ ${a} = ${dc}`), text: '△ABD 和 △BCD 相似（角度都一樣），所以 BD ÷ AD = DC ÷ BD。' },
          { html: eq(`直徑 AC = ${a} + ${dc} = ${a + dc}<br>半徑 = ${a + dc} ÷ 2 = <b>${r}</b>`), text: `直徑是 ${a + dc} 公分，半徑是 ${r} 公分。` },
        ],
      };
    },
  };

  M.register('ferry', FERRY, [1, 2, 3]);
  M.register('hat', HAT, [1, 2]);
  M.register('rush', RUSH, [1, 2, 3]);
  M.register('wind', WIND, [2, 3]);
  M.register('escalator', ESC, [1, 2, 3]);
  M.register('narrow', NARROW, [1, 2]);
  M.register('buses', BUSES, [3]);
  M.register('kids', KIDS, [1, 2]);
  M.register('roulette', ROULETTE, [0, 1, 2]);
  M.register('lottery', LOTTERY, [2, 3]);
  M.register('birthday', BIRTHDAY, [2, 3]);
  M.register('locks', LOCKS, [2, 3]);
  M.register('cups', CUPS, [1, 2, 3]);
  M.register('couples', COUPLES, [1, 2]);
  M.register('lockers', LOCKERS, [1, 2]);
  M.register('spiral', SPIRAL, [1, 2]);
  M.register('chord', CHORD, [1, 2]);

  M.rates = { tri, kidsOutcomes, kidsFilter, pShared, birthMin, dropCover, cupsAnswer, RUSH_LIST, WIND_PAIRS, ESC_PAIRS, BUS_LIST, CHORD_LIST, TRIPLES, binom };
})();
