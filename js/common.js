// 共用工具：洗牌、計時器、建立 DOM 元素、完成面板與排行榜
(function () {
  const HINT_PENALTY = 30; // 每次提示加 30 秒，分數越低越好
  const { read, write, scores } = window.Store;

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function formatTime(ms) {
    const s = Math.floor(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function createTimer(el) {
    let total = 0;
    let startedAt = null;
    let timerId = null;

    function elapsed() {
      return total + (startedAt === null ? 0 : Date.now() - startedAt);
    }

    function render() {
      el.textContent = formatTime(elapsed());
    }

    return {
      start() {
        if (startedAt !== null) return;
        startedAt = Date.now();
        timerId = setInterval(render, 250);
        render();
      },
      stop() {
        if (startedAt === null) return;
        total += Date.now() - startedAt;
        startedAt = null;
        clearInterval(timerId);
        render();
      },
      reset() {
        this.stop();
        total = 0;
        render();
      },
      // 還原存檔時使用：把計時器設成已經過的毫秒數
      restore(ms) {
        this.stop();
        total = ms;
        render();
      },
      elapsed,
    };
  }

  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
  }

  function scoreOf(timeMs, hints) {
    return Math.floor(timeMs / 1000) + hints * HINT_PENALTY;
  }

  function scoreTable(entries, highlightId) {
    if (!entries.length) return h('p', { class: 'empty' }, '還沒有紀錄');
    return h('table', { class: 'scores' },
      h('thead', {}, h('tr', {},
        h('th', {}, '#'),
        h('th', {}, '暱稱'),
        h('th', {}, '時間'),
        h('th', {}, '提示'),
        h('th', {}, '分數'),
      )),
      h('tbody', {}, ...entries.map((e, i) =>
        h('tr', { class: e.id === highlightId ? 'me' : '' },
          h('td', {}, String(i + 1)),
          h('td', {}, e.name),
          h('td', {}, formatTime(e.seconds * 1000)),
          h('td', {}, String(e.hints)),
          h('td', {}, String(e.score)),
        )
      )),
    );
  }

  // 過關後的「下一盤」「升級難度」按鈕：升級就是排在目前難度後面的那一個，已經是最高難度就只有「下一盤」
  function nextActions(levels, level, start) {
    const next = levels[levels.indexOf(level) + 1];
    return [
      { label: '下一盤', onclick: () => start(level) },
      ...(next ? [{ label: `升級：${next.label}`, upgrade: true, to: next.label, onclick: () => start(next) }] : []),
    ];
  }

  const AUTO_UPGRADE_KEY = 'auto-upgrade';
  const AUTO_UPGRADE_SECONDS = 3;

  // 解完後顯示的面板：可輸入暱稱並儲存成績。
  // 預設分數是「秒數 + 提示懲罰」；不是計時型的遊戲可以自己給 score 與 summary（結果說明文字）。
  // actions 是成績下面的一排按鈕（{ label, onclick }），給「下一盤」之類的用；其中標了 upgrade: true（並用 to 寫出目標難度）的是「升級」：
  // 沒用提示就過關（或由 qualifies 自己決定，例如對戰要贏）時，升級會排在最前面當主要按鈕；
  // 「自動升級」開著的話，會先幫忙儲存成績，倒數幾秒後自動升級，倒數中可以取消。這個設定每個遊戲共用，記在本機；
  // 過關後還要留時間看東西的遊戲可以傳 autoUpgrade: false，就不倒數、也不顯示這個設定，只在面板上建議升級
  function completionPanel({ game, levelKey, levelLabel, timeMs, hints, score: givenScore, summary, actions = [], qualifies, autoUpgrade = true }) {
    const seconds = Math.floor(timeMs / 1000);
    const score = givenScore === undefined ? scoreOf(timeMs, hints) : givenScore;
    const nameInput = h('input', {
      class: 'name-input',
      type: 'text',
      maxlength: '12',
      value: read('player-name', '玩家'),
      'aria-label': '暱稱',
    });
    const notice = h('p', { class: 'notice' });
    const listEl = h('div', {}, scoreTable(scores.top(game, levelKey)));
    const saveBtn = h('button', { class: 'primary', onclick: save }, '儲存成績');

    function save() {
      const name = nameInput.value.trim().slice(0, 12) || '玩家';
      write('player-name', name);
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        seconds,
        hints,
        score,
      };
      const list = scores.add(game, levelKey, entry);
      const rank = list.findIndex((e) => e.id === entry.id);
      saveBtn.disabled = true;
      listEl.replaceChildren(scoreTable(list, entry.id));
      notice.textContent = rank === -1
        ? `未進入${levelLabel}前 10 名`
        : `已記錄：${levelLabel}排行榜第 ${rank + 1} 名`;
    }

    const upgrade = actions.find((a) => a.upgrade);
    const earned = Boolean(upgrade) && (qualifies === undefined ? hints === 0 : qualifies);
    const ordered = earned ? [upgrade, ...actions.filter((a) => a !== upgrade)] : actions;

    let auto = autoUpgrade && read(AUTO_UPGRADE_KEY, true);
    let timerId = null;
    const autoNote = h('span', { class: 'auto-note' });
    const cancelBtn = h('button', { onclick: () => stopCountdown(`已取消自動升級，要升級請按「${upgrade && upgrade.label}」`) }, '取消');
    cancelBtn.hidden = true;
    const autoBox = h('input', { type: 'checkbox', 'aria-label': '自動升級' });
    autoBox.checked = auto;
    autoBox.addEventListener('change', () => {
      auto = autoBox.checked;
      write(AUTO_UPGRADE_KEY, auto);
      if (!auto && timerId !== null) stopCountdown(suggestion());
    });

    const suggestion = () => `表現不錯，建議升級到${upgrade.to}`;

    function stopCountdown(text) {
      clearInterval(timerId);
      timerId = null;
      cancelBtn.hidden = true;
      autoNote.textContent = text || '';
    }

    function startCountdown() {
      let left = AUTO_UPGRADE_SECONDS;
      const show = () => { autoNote.textContent = `${left} 秒後自動升級到${upgrade.to}…`; };
      show();
      cancelBtn.hidden = false;
      timerId = setInterval(() => {
        // 面板已經被換掉（按了別的按鈕、離開遊戲）就不用升級了
        if (!panel.isConnected) {
          stopCountdown();
          return;
        }
        left -= 1;
        if (left > 0) {
          show();
          return;
        }
        stopCountdown();
        upgrade.onclick();
      }, 1000);
    }

    const panel = h('div', { class: 'panel' },
      h('p', { class: 'result' }, summary || `完成！用時 ${formatTime(timeMs)}，提示 ${hints} 次，分數 ${score}（越低越好）`),
      h('div', { class: 'save-row' }, h('label', {}, '暱稱 ', nameInput), saveBtn),
      notice,
      upgrade ? h('div', { class: 'auto-row' }, autoNote, cancelBtn) : '',
      ordered.length
        ? h('div', { class: 'panel-actions' }, ...ordered.map((a, i) => h('button', { class: i === 0 ? 'primary' : '', onclick: a.onclick }, a.label)))
        : '',
      upgrade && autoUpgrade ? h('label', { class: 'auto-toggle' }, autoBox, ' 沒用提示就過關時，自動升級到下一個難度') : '',
      listEl,
    );

    if (earned && auto) {
      if (!saveBtn.disabled) save(); // 自動升級會離開這個面板，成績先存起來
      startCountdown();
    } else if (earned) {
      autoNote.textContent = suggestion();
    }

    // 面板放進頁面之後，如果被捲到畫面外就捲回來，才看得到按鈕
    requestAnimationFrame(() => panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    return panel;
  }

  function showModal(title, body) {
    const backdrop = h('div', {
      class: 'modal-backdrop',
      onclick: (e) => { if (e.target === backdrop) close(); },
    },
      h('div', { class: 'modal' },
        h('div', { class: 'modal-head' },
          h('h2', {}, title),
          h('button', { onclick: () => close() }, '關閉'),
        ),
        body,
      ),
    );
    function close() {
      backdrop.remove();
    }
    document.body.append(backdrop);
    return close;
  }

  // 打開某個遊戲的排行榜，每個難度各一張表
  function openLeaderboard(game, title, levels) {
    showModal(`${title}排行榜`, h('div', {},
      ...levels.map((lv) => h('section', {},
        h('h3', {}, lv.label),
        scoreTable(scores.top(game, lv.key)),
      )),
    ));
  }

  // 小遊戲共用的音效：用 WebAudio 現場合成簡單的音，不需要音檔。
  // 瀏覽器規定要在使用者操作之後才能出聲，所以遊戲要在按下「開始」時呼叫 unlock()
  const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19];

  function createSound(muteKey) {
    let ctx = null;
    let muted = read(muteKey, false);

    function unlock() {
      if (!ctx) {
        try {
          ctx = new (window.AudioContext || window.webkitAudioContext)();
        } catch (err) {
          ctx = null;
        }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume();
    }

    function tone(freq, dur, type, vol, slide, delay = 0) {
      if (!ctx || muted) return;
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    }

    return {
      unlock,
      tone,
      // 五聲音階的第 n 個音（從 1 起算，超過就停在最高音），連擊越高音越高
      note: (n) => 392 * 2 ** (PENTATONIC[Math.min(Math.max(n, 1), PENTATONIC.length) - 1] / 12),
      isMuted: () => muted,
      toggle() {
        muted = !muted;
        write(muteKey, muted);
        return muted;
      },
      close() {
        if (ctx) ctx.close().catch(() => {});
        ctx = null;
      },
    };
  }

  window.Common = {
    createSound,
    shuffle,
    formatTime,
    createTimer,
    h,
    scoreOf,
    completionPanel,
    nextActions,
    openLeaderboard,
  };
})();
