// 首頁與遊戲切換
(function () {
  const TITLE = '益智小遊戲';
  const GAMES = {
    sudoku: { name: '數獨', mount: window.Sudoku.mount },
    kakuro: { name: '數織', mount: window.Kakuro.mount },
    slitherlink: { name: '數迴', mount: window.Slitherlink.mount },
    blokus: { name: 'Blokus', mount: window.Blokus.mount },
    cubes: { name: '方塊逃脫', mount: window.Cubes.mount },
    calc: { name: '算式填空', mount: window.Calc.mount },
    pond: { name: '池塘', mount: window.Pond.mount },
    jump: { name: '跳格', mount: window.Jump.mount },
    rooms: { name: '分房', mount: window.Rooms.mount },
    octa: { name: '數圈', mount: window.Octa.mount },
    math: { name: '數學謎題', mount: window.MathPuzzles.mount },
    lateral: { name: '情境推理', mount: window.Lateral.mount },
  };

  const menu = document.getElementById('menu');
  const gameEl = document.getElementById('game');
  const backBtn = document.getElementById('back');
  const titleEl = document.getElementById('title');

  let destroyGame = null;

  function openGame(key) {
    closeGame();
    menu.classList.add('hidden');
    gameEl.classList.remove('hidden');
    backBtn.classList.remove('hidden');
    titleEl.textContent = GAMES[key].name;
    destroyGame = GAMES[key].mount(gameEl);
    window.scrollTo(0, 0);
  }

  function closeGame() {
    if (destroyGame) destroyGame();
    destroyGame = null;
    gameEl.replaceChildren();
  }

  function goHome() {
    closeGame();
    gameEl.classList.add('hidden');
    menu.classList.remove('hidden');
    backBtn.classList.add('hidden');
    titleEl.textContent = TITLE;
  }

  menu.querySelectorAll('[data-game]').forEach((btn) => {
    btn.addEventListener('click', () => openGame(btn.dataset.game));
  });
  backBtn.addEventListener('click', goHome);

  // 朋友分享的連結（?room=代碼）直接進 Blokus 連線對戰
  if (new URLSearchParams(location.search).get('room')) openGame('blokus');

  // 離線快取只能在 HTTPS 或 localhost 下使用（用區域網路的 http 位址開啟時會自動略過）
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
