// 算式填空：「1 ＋ ？ ＝ 3」，三選一選出缺的數字。每一題都限時，答錯或超時就扣一條命，命用完結束。
// 加減乘除都有，答對越多數字越大、時間越緊；答得快、連續答對都有加分。出題（makeQuestion）是純函式，畫面在 mount。
(function () {
  const { h } = window.Common;
  const Store = window.Store;

  const GAME = 'calc';
  const LEVEL_KEY = `level:${GAME}`;
  const MUTE_KEY = `muted:${GAME}`;
  const bestKey = (level) => `best:${GAME}:lives:${level}`;

  const LIVES = 3; // 答錯或超時扣一條命
  const SECONDS = 5; // 每題給幾秒
  const STAGE_SIZE = 5; // 每答對幾題升一階（數字變大、出現新的運算）
  const STREAK_BONUS = 2; // 連續答對時，每多一題多加幾分
  const STREAK_BONUS_MAX = 10;
  const SPEED_BONUS_MAX = 10; // 時間還剩越多，最多多加幾分
  const SQUEEZE = 0.5; // 過了最後一階，每多答對一階，每題少幾秒
  const MIN_SECONDS = 3; // 每題最少給幾秒
  const LOW_SECONDS = 2; // 剩幾秒開始變紅、滴答聲
  const LOCK_OK = 180; // 答對後多久換下一題（毫秒）
  const LOCK_BAD = 850; // 答錯或超時後，讓人看一下正確答案的時間

  // 每個難度是一串「階」：ops 是這階會出現的運算，max 是加減法的上限，mul 是乘除法用到的最大因數
  const stage = (ops, max, mul = 0) => ({ ops: [...ops], max, mul });
  const LEVELS = [
    {
      key: 'easy',
      label: '簡單',
      stages: [stage('+−', 10), stage('+−', 20), stage('+−×', 20, 5), stage('+−×÷', 30, 6), stage('+−×÷', 50, 9)],
    },
    {
      key: 'normal',
      label: '普通',
      stages: [stage('+−', 20), stage('+−×', 50, 6), stage('+−×÷', 50, 9), stage('+−×÷', 100, 9), stage('+−×÷', 100, 12)],
    },
    {
      key: 'hard',
      label: '困難',
      stages: [stage('+−×÷', 50, 9), stage('+−×÷', 100, 12), stage('+−×÷', 200, 15), stage('+−×÷', 300, 20)],
    },
  ];

  const levelOf = (key) => LEVELS.find((lv) => lv.key === key) || LEVELS[0];

  // 答對 correct 題之後的第幾階（從 0 起算）
  function stageIndex(levelKey, correct) {
    return Math.min(Math.floor(correct / STAGE_SIZE), levelOf(levelKey).stages.length - 1);
  }

  // 下一題給幾秒。固定 SECONDS 秒；過了最後一階還繼續答對，時間會一階一階縮短，所以再厲害的人最後也會被時間追上
  function secondsFor(levelKey, correct) {
    const beyond = Math.max(0, Math.floor(correct / STAGE_SIZE) - (levelOf(levelKey).stages.length - 1));
    return Math.max(MIN_SECONDS, SECONDS - beyond * SQUEEZE);
  }

  // ---- 出題 ----

  const int = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

  // 每種運算回傳 [a, b, c]，滿足 a 運算 b ＝ c，而且全是正整數
  const MAKERS = {
    '+': (s, rand) => {
      const c = int(rand, 2, s.max);
      const a = int(rand, 1, c - 1);
      return [a, c - a, c];
    },
    '−': (s, rand) => {
      const a = int(rand, 2, s.max);
      const b = int(rand, 1, a - 1);
      return [a, b, a - b];
    },
    '×': (s, rand) => {
      const a = int(rand, 2, s.mul);
      const b = int(rand, 2, s.mul);
      return [a, b, a * b];
    },
    '÷': (s, rand) => {
      const b = int(rand, 2, s.mul);
      const c = int(rand, 2, s.mul);
      return [b * c, b, c];
    },
  };

  // 把 nums 的第 blank 個換成 v，看算式還成不成立
  function holds(q, v) {
    const [a, b, c] = q.nums.map((n, i) => (i === q.blank ? v : n));
    switch (q.op) {
      case '+': return a + b === c;
      case '−': return a - b === c;
      case '×': return a * b === c;
      default: return a === b * c;
    }
  }

  // 兩個錯誤選項：接近正確答案的數字（差 1、2、3、10），加上「把運算看錯」會算出來的數字，
  // 以及算式裡已經出現的其他數字，這些都是容易手滑點到的
  function makeChoices(q, rand) {
    const [a, b, c] = q.nums;
    const near = [1, 2, 3, 10].flatMap((d) => [q.answer + d, q.answer - d]);
    const slips = [a + b, Math.abs(a - b), a * b, c + a, c + b, Math.abs(c - a), Math.abs(c - b), a, b, c];
    const pool = [...new Set([...near, ...slips])].filter((v) => Number.isInteger(v) && v >= 1 && v !== q.answer && !holds(q, v));
    const wrong = pool
      .map((v) => ({ v, k: Math.abs(v - q.answer) * (0.6 + rand() * 0.8) }))
      .sort((x, y) => x.k - y.k)
      .slice(0, 2)
      .map((e) => e.v);
    const list = [q.answer, ...wrong];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // 出一題。prev 是上一題，避免連續出一樣的
  function makeQuestion(levelKey, correct, rand = Math.random, prev = null) {
    const s = levelOf(levelKey).stages[stageIndex(levelKey, correct)];
    let q;
    for (let tries = 0; tries < 6; tries++) {
      const op = s.ops[Math.floor(rand() * s.ops.length)];
      const nums = MAKERS[op](s, rand);
      const r = rand();
      const blank = r < 0.4 ? 0 : r < 0.8 ? 1 : 2; // 缺前面、中間、還是答案
      q = { op, nums, blank, answer: nums[blank] };
      if (!prev || prev.op !== op || prev.nums.join() !== nums.join()) break;
    }
    q.choices = makeChoices(q, rand);
    return q;
  }

  // 答對的得分：基本 10 分，加上連續答對的加分，再加上答得快的加分（ratio 是答題時剩下的時間比例）
  const pointsFor = (streak, ratio) =>
    10 + STREAK_BONUS * Math.min(streak - 1, STREAK_BONUS_MAX) + Math.round(SPEED_BONUS_MAX * Math.min(Math.max(ratio, 0), 1));

  // ---- 畫面 ----

  function mount(root) {
    const sound = window.Common.createSound(MUTE_KEY);
    const { tone } = sound;
    const sounds = {
      ok: (streak) => tone(sound.note(streak), 0.16, 'triangle', 0.2, 1.4),
      bad: () => {
        tone(180, 0.22, 'sawtooth', 0.14, 0.6);
        tone(140, 0.28, 'sawtooth', 0.12, 0.6, 0.12);
      },
      up: () => [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'triangle', 0.16, 1, i * 0.07)),
      tick: () => tone(880, 0.06, 'square', 0.06),
      end: () => [523, 392, 330, 262].forEach((f, i) => tone(f, 0.3, 'sine', 0.18, 1, i * 0.12)),
    };

    // 狀態：ready 還沒開始、playing 進行中、over 結束
    let state = 'ready';
    let levelKey = levelOf(Store.read(LEVEL_KEY, LEVELS[0].key)).key;
    let q = null;
    let score = 0;
    let correct = 0;
    let streak = 0;
    let bestStreak = 0;
    let lives = LIVES;
    let answerMs = []; // 每題答對花了多久
    let seconds = 0; // 這題給幾秒
    let startedAt = 0;
    let deadline = 0; // 這題的截止時間（performance.now 的毫秒）
    let hiddenAt = 0;
    let lastTick = -1;
    let locked = true; // 答完、換題之間不再收答案
    let timer = 0;
    let raf = 0;

    const livesEl = h('span', { class: 'cl-lives' });
    const scoreEl = h('span', { class: 'cl-score' });
    const streakEl = h('span', { class: 'cl-streak' });
    const barFill = h('i');
    const bar = h('div', { class: 'cl-bar' }, barFill);
    const secEl = h('span', { class: 'cl-sec' });
    const questionEl = h('div', { class: 'cl-question' });
    const choicesEl = h('div', { class: 'cl-choices' });
    const bannerEl = h('div', { class: 'cl-banner' });
    const overlay = h('div', { class: 'cl-overlay' });
    const stageEl = h('div', { class: 'cl-stage' },
      h('div', { class: 'cl-hud' }, livesEl, scoreEl, streakEl),
      h('div', { class: 'cl-timer' }, bar, secEl),
      questionEl,
      choicesEl,
      bannerEl,
      overlay,
    );
    const bestEl = h('span', { class: 'cl-best-line' });
    const muteBtn = h('button', { onclick: () => { sound.toggle(); renderBest(); } });

    root.replaceChildren(
      stageEl,
      h('div', { class: 'toolbar' }, muteBtn, bestEl),
      h('p', { class: 'rules' }, `每一題只有 ${SECONDS} 秒：選錯或沒在時間內選，就扣一條命（共 ${LIVES} 條），命用完就結束。答得越快、連續答對越多，分數越高；答對越多，數字越大。電腦鍵盤可以按 1、2、3。`),
    );

    const setText = (el, text) => {
      if (el.textContent !== text) el.textContent = text;
    };

    function renderBest() {
      const best = Store.read(bestKey(levelKey), 0);
      bestEl.textContent = best ? `${levelOf(levelKey).label}最佳紀錄 ${best}` : '';
      muteBtn.textContent = sound.isMuted() ? '音效：關' : '音效：開';
    }

    function renderHud() {
      setText(livesEl, '♥'.repeat(lives) + '♡'.repeat(LIVES - lives));
      setText(scoreEl, `分數 ${score}`);
      setText(streakEl, streak >= 2 ? `連對 ×${streak}` : '');
    }

    function restart(el, cls) {
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
    }

    function floatText(text, cls) {
      const span = h('span', { class: `cl-pop ${cls}` }, text);
      span.style.left = '50%';
      span.style.top = `${questionEl.offsetTop + questionEl.offsetHeight * 0.2}px`;
      stageEl.append(span);
      setTimeout(() => span.remove(), 900);
    }

    // 算式的每個部分：數字、運算符號、等號，缺的那格畫成虛線框
    function renderQuestion() {
      const [a, b, c] = q.nums;
      const cell = (i, n) => (i === q.blank ? h('span', { class: 'cl-blank' }, '?') : h('span', { class: 'cl-n' }, String(n)));
      questionEl.replaceChildren(cell(0, a), h('span', { class: 'cl-op' }, q.op), cell(1, b), h('span', { class: 'cl-op' }, '＝'), cell(2, c));
      restart(questionEl, 'in');
      choicesEl.replaceChildren(...q.choices.map((v, i) => h('button', { class: 'cl-choice', onclick: () => resolve(i) }, String(v))));
    }

    function nextQuestion() {
      q = makeQuestion(levelKey, correct, Math.random, q);
      renderQuestion();
      seconds = secondsFor(levelKey, correct);
      startedAt = performance.now();
      deadline = startedAt + seconds * 1000;
      lastTick = -1;
      barFill.style.transform = 'scaleX(1)';
      bar.classList.remove('low');
      secEl.classList.remove('low');
      setText(secEl, String(Math.ceil(seconds)));
      locked = false;
    }

    // 收一個答案：i 是點了第幾個選項，-1 代表時間到
    function resolve(i) {
      if (state !== 'playing' || locked) return;
      locked = true;
      const now = performance.now();
      const buttons = [...choicesEl.children];
      const blank = questionEl.querySelector('.cl-blank');
      blank.textContent = String(q.answer);
      blank.classList.add('ok');
      if (i >= 0 && holds(q, q.choices[i])) {
        const before = stageIndex(levelKey, correct);
        correct++;
        streak++;
        bestStreak = Math.max(bestStreak, streak);
        answerMs.push(now - startedAt);
        const gain = pointsFor(streak, (deadline - now) / (seconds * 1000));
        score += gain;
        buttons[i].classList.add('ok');
        floatText(`+${gain}`, 'good');
        sounds.ok(streak);
        if (stageIndex(levelKey, correct) > before) {
          bannerEl.textContent = '挑戰升級！';
          restart(bannerEl, 'show');
          stageEl.style.setProperty('--hue', String((215 + stageIndex(levelKey, correct) * 55) % 360));
          setTimeout(sounds.up, 120);
        }
        renderHud();
        timer = setTimeout(nextQuestion, LOCK_OK);
        return;
      }
      lives--;
      streak = 0;
      if (i >= 0) buttons[i].classList.add('bad');
      else barFill.style.transform = 'scaleX(0)';
      buttons[q.choices.indexOf(q.answer)].classList.add('ok');
      floatText(i >= 0 ? '答錯了' : '超時了', 'miss');
      restart(stageEl, 'hurt');
      restart(livesEl, 'lost');
      sounds.bad();
      renderHud();
      timer = setTimeout(lives > 0 ? nextQuestion : endGame, LOCK_BAD);
    }

    // ---- 流程 ----

    function startGame() {
      sound.unlock();
      state = 'playing';
      score = 0;
      correct = 0;
      streak = 0;
      bestStreak = 0;
      lives = LIVES;
      answerMs = [];
      stageEl.style.setProperty('--hue', '215');
      overlay.replaceChildren();
      questionEl.classList.remove('idle');
      choicesEl.classList.remove('idle');
      renderBest();
      renderHud();
      nextQuestion();
    }

    function endGame() {
      state = 'over';
      clearTimeout(timer);
      locked = true;
      const best = Store.read(bestKey(levelKey), 0);
      const isNew = score > best;
      if (isNew) Store.write(bestKey(levelKey), score);
      renderBest();
      sounds.end();
      const avg = answerMs.length ? (answerMs.reduce((a, b) => a + b, 0) / answerMs.length / 1000).toFixed(1) : null;
      overlay.replaceChildren(h('div', { class: 'cl-card' },
        h('h2', {}, '遊戲結束'),
        h('p', { class: 'cl-big' }, String(score)),
        h('p', {}, correct ? `答對 ${correct} 題・最高連對 ${bestStreak}・平均 ${avg} 秒` : '這輪沒有答對'),
        h('p', { class: 'cl-best' }, isNew ? '新紀錄！' : best ? `${levelOf(levelKey).label}最佳紀錄 ${best}` : '再試一次！'),
        h('button', { class: 'primary cl-go', onclick: startGame }, '再玩一次'),
        h('button', { class: 'cl-other', onclick: showStart }, '換難度'),
      ));
    }

    // 開始畫面：選難度。後面墊一題示範算式
    function showStart() {
      state = 'ready';
      locked = true;
      score = 0;
      streak = 0;
      lives = LIVES;
      q = { op: '+', nums: [1, 2, 3], blank: 1, answer: 2, choices: [1, 2, 3] };
      renderQuestion();
      questionEl.classList.add('idle');
      choicesEl.classList.add('idle');
      setText(secEl, '');
      barFill.style.transform = 'scaleX(1)';
      bar.classList.remove('low');
      renderHud();
      const chips = h('div', { class: 'chips cl-levels' });
      const best = h('p', { class: 'cl-best' });
      const refresh = () => {
        chips.replaceChildren(...LEVELS.map((lv) => h('button', {
          class: `chip${lv.key === levelKey ? ' active' : ''}`,
          onclick: () => {
            levelKey = lv.key;
            Store.write(LEVEL_KEY, levelKey);
            refresh();
            renderBest();
          },
        }, lv.label)));
        const top = Store.read(bestKey(levelKey), 0);
        best.textContent = top ? `最佳紀錄 ${top}` : '看你能連對幾題';
      };
      refresh();
      overlay.replaceChildren(h('div', { class: 'cl-card' },
        h('h2', {}, '算式填空'),
        h('p', {}, `每題 ${SECONDS} 秒，答錯或超時扣一條命（共 ${LIVES} 條）`),
        chips,
        best,
        h('button', { class: 'primary cl-go', onclick: startGame }, '開始'),
      ));
      renderBest();
    }

    // ---- 每一幀：更新這題的倒數與進度條 ----

    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (state !== 'playing' || locked) return;
      const left = Math.max(0, (deadline - now) / 1000);
      const whole = Math.ceil(left);
      setText(secEl, String(whole));
      barFill.style.transform = `scaleX(${Math.min(left / seconds, 1)})`;
      const low = left <= LOW_SECONDS;
      bar.classList.toggle('low', low);
      secEl.classList.toggle('low', low);
      if (low && whole !== lastTick) {
        lastTick = whole;
        if (whole > 0) sounds.tick();
      }
      if (left <= 0) resolve(-1);
    }

    // 切到別的分頁或程式時暫停倒數，回來再接著算（離開多久，截止時間就往後延多久）。
    // 不論目前是不是正在倒數，都要記下離開的時間點，否則回來時會拿到過期的時間點
    function onVisibility() {
      const now = performance.now();
      if (document.hidden) {
        hiddenAt = now;
        return;
      }
      if (hiddenAt && state === 'playing' && !locked) deadline += now - hiddenAt;
      hiddenAt = 0;
    }

    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const i = ['1', '2', '3'].indexOf(e.key);
      if (i !== -1) resolve(i);
    }

    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('keydown', onKey);
    showStart();
    raf = requestAnimationFrame(frame);

    return function destroy() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('keydown', onKey);
      sound.close();
    };
  }

  window.Calc = { mount, makeQuestion, holds, stageIndex, secondsFor, LEVELS, LIVES, pointsFor };
})();
