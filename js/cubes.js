// 方塊逃脫：2 分鐘的 3D 小遊戲。一堆彩色方塊各有一個箭頭，點箭頭前方沒被擋住的方塊讓它飛走，
// 清光一關再來下一關；連續清除有連擊加分，時間到結算。3D 畫面用 Three.js（js/three.min.js，進遊戲才載入）。
(function () {
  const { h } = window.Common;
  const Store = window.Store;

  const GAME = 'cubes';
  const BEST_KEY = `best:${GAME}`;
  const MUTE_KEY = `muted:${GAME}`;

  const DURATION = 120; // 一輪 2 分鐘
  const LEVEL_BONUS_TIME = 5; // 清完一關加幾秒
  const LEVEL_BONUS_SCORE = 50;
  const COMBO_WINDOW = 2; // 幾秒內接著清除才算連擊
  const COMBO_MAX = 8;
  const HINT_DELAY = 5; // 幾秒沒動作就讓一顆可以點的方塊跳動提示
  const CUBE = 0.8; // 方塊邊長（格子間距是 1，留縫隙）
  const POP = 0.35; // 方塊彈出的動畫秒數
  const SHAKE = 0.35;
  const BUMP = 0.3;

  const COLORS = [0xff6b6b, 0xffb03a, 0x2ec4a6, 0x4cc9f0, 0xa78bfa];
  const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

  // BoxGeometry 六個面的貼圖朝向（順序：+x -x +y -y +z -z）：n 是法線，right、up 是貼圖的右方與上方在世界座標的方向
  const FACES = [
    { n: [1, 0, 0], right: [0, 0, -1], up: [0, 1, 0] },
    { n: [-1, 0, 0], right: [0, 0, 1], up: [0, 1, 0] },
    { n: [0, 1, 0], right: [1, 0, 0], up: [0, 0, -1] },
    { n: [0, -1, 0], right: [1, 0, 0], up: [0, 0, 1] },
    { n: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0] },
    { n: [0, 0, -1], right: [-1, 0, 0], up: [0, 1, 0] },
  ];

  // ---- 關卡 ----

  // 方塊 p 是否在 c 朝 d 方向的射線上（不含 c 自己）
  function onRay(c, d, p) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const dz = p.z - c.z;
    if (d[0]) return dy === 0 && dz === 0 && dx * d[0] > 0;
    if (d[1]) return dx === 0 && dz === 0 && dy * d[1] > 0;
    return dx === 0 && dy === 0 && dz * d[2] > 0;
  }

  // 方塊 c 現在能不能飛走：箭頭前方沒有別的方塊
  function isFree(cubes, c) {
    return !cubes.some((p) => p !== c && onRay(c, c.dir, p));
  }

  // 第 n 關（從 0 起算）的大小：越後面方塊越多、堆得越大
  function levelSpec(n) {
    const dim = Math.min(5, 3 + Math.floor(n / 2));
    const count = Math.min(4 + n * 3, Math.round(dim ** 3 * 0.55));
    return { dim, count };
  }

  // 產生一關，保證有解：照「放置順序」逐顆加入，每顆只挑「目前已放的方塊都沒擋到」的方向。
  // 實際玩的時候就是反過來，從最後放的那顆開始拿，所以一定拿得完。
  // bias 控制難度：挑方向時，射線上「還沒放」的方塊越多越容易被選中（那些之後會擋住這顆），
  // bias 為 0 就完全隨機，越大越容易形成「要先拿這顆才能拿那顆」的連鎖。
  // noise 越大放置順序越隨機（箭頭比較亂、關卡比較有變化），但方塊多時容易卡住（回傳 null）；
  // noise 為 0 時由中心往外放，每顆至少有「朝外」這個方向可選，一定成功
  function tryBuild(dim, count, rand, noise, bias) {
    const center = (dim - 1) / 2;
    const cells = [];
    for (let x = 0; x < dim; x++) {
      for (let y = 0; y < dim; y++) {
        for (let z = 0; z < dim; z++) {
          cells.push({ x, y, z, d: Math.hypot(x - center, y - center, z - center) });
        }
      }
    }
    // 靠近中心的優先入選，邊緣帶一點隨機，堆起來像一團
    const chosen = cells.sort((a, b) => a.d + rand() * 1.2 - (b.d + rand() * 1.2)).slice(0, count);
    const remaining = chosen
      .map((cell) => ({ cell, k: cell.d + rand() * noise }))
      .sort((a, b) => a.k - b.k)
      .map((e) => ({ x: e.cell.x, y: e.cell.y, z: e.cell.z }));
    const placed = [];
    while (remaining.length) {
      let found = false;
      for (let i = 0; i < remaining.length && !found; i++) {
        const free = DIRS.filter((d) => !placed.some((p) => onRay(remaining[i], d, p)));
        if (free.length) {
          const [cell] = remaining.splice(i, 1);
          const weights = free.map((d) => 1 + bias * remaining.filter((p) => onRay(cell, d, p)).length);
          let pick = rand() * weights.reduce((a, b) => a + b, 0);
          let dir = free[free.length - 1];
          for (let k = 0; k < free.length; k++) {
            pick -= weights[k];
            if (pick <= 0) {
              dir = free[k];
              break;
            }
          }
          placed.push({ ...cell, dir, color: Math.floor(rand() * COLORS.length) });
          found = true;
        }
      }
      if (!found) return null;
    }
    return placed;
  }

  const BUILD_TRIES = 12;

  // 第 n 關的連鎖程度：前幾關幾乎不會被擋（暖身），之後慢慢變得要想一下先後順序
  function levelBias(n) {
    return Math.min(n * 0.5, 3);
  }

  function makeLevel(n, rand = Math.random, bias = levelBias(n)) {
    const { dim, count } = levelSpec(n);
    for (let attempt = 0; ; attempt++) {
      const noise = attempt >= BUILD_TRIES - 1 ? 0 : dim * 2 * (1 - attempt / (BUILD_TRIES - 1));
      const cubes = tryBuild(dim, count, rand, noise, bias);
      if (cubes) return { dim, cubes };
    }
  }

  // ---- 貼圖 ----

  // 方塊一個面的貼圖：白底（會被方塊顏色染色）加一個深色圖案，kind 是 arrow 朝向（du, dv 是在這個面上的方向）、
  // out 箭頭朝向你、in 箭頭背向你
  function drawTile(kind, du, dv) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, size, size);
    g.strokeStyle = 'rgba(0, 0, 0, 0.14)'; // 內側淡淡的邊框，讓每顆方塊看起來有厚度
    g.lineWidth = 8;
    g.strokeRect(4, 4, size - 8, size - 8);
    g.fillStyle = '#1d2230';
    g.strokeStyle = '#1d2230';
    g.translate(size / 2, size / 2);
    if (kind === 'arrow') {
      g.rotate(Math.atan2(-dv, du)); // canvas 的 y 軸向下，貼圖的 v 向上，所以 dv 要反號
      g.beginPath();
      g.moveTo(-36, -10);
      g.lineTo(6, -10);
      g.lineTo(6, -28);
      g.lineTo(42, 0);
      g.lineTo(6, 28);
      g.lineTo(6, 10);
      g.lineTo(-36, 10);
      g.closePath();
      g.fill();
    } else if (kind === 'out') {
      g.lineWidth = 10;
      g.beginPath();
      g.arc(0, 0, 30, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 12, 0, Math.PI * 2);
      g.fill();
    } else {
      g.lineWidth = 10;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-24, -24);
      g.lineTo(24, 24);
      g.moveTo(24, -24);
      g.lineTo(-24, 24);
      g.stroke();
    }
    return canvas;
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // 方向 d 的方塊，在 face 這個面上要畫哪種圖案
  function tileKey(d, face) {
    const along = dot(d, face.n);
    if (along === 1) return 'out';
    if (along === -1) return 'in';
    return `arrow:${dot(d, face.right)}:${dot(d, face.up)}`;
  }

  function loadThree() {
    if (window.THREE) return Promise.resolve();
    if (!loadThree.pending) {
      loadThree.pending = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'js/three.min.js';
        script.onload = resolve;
        script.onerror = () => {
          loadThree.pending = null;
          reject(new Error('three.js 載入失敗'));
        };
        document.head.append(script);
      });
    }
    return loadThree.pending;
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const easeOutBack = (k) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;

  function mount(root) {
    let destroyed = false;
    let stop = null;
    const note = h('p', { class: 'notice' }, '載入 3D 畫面中…');
    root.replaceChildren(note);
    loadThree()
      .then(() => {
        if (destroyed) return;
        try {
          stop = start(root);
        } catch (err) {
          note.textContent = '這個瀏覽器不支援 3D 繪圖（WebGL），沒辦法玩這個遊戲。';
        }
      })
      .catch(() => {
        if (!destroyed) note.textContent = '載入 3D 程式失敗，請確認網路後重新整理。';
      });
    return function destroy() {
      destroyed = true;
      if (stop) stop();
    };
  }

  function start(root) {
    const THREE = window.THREE;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    canvas.className = 'cb-canvas';
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xaab4d4, 0.95));
    const sun = new THREE.DirectionalLight(0xffffff, 0.75);
    sun.position.set(3, 6, 5);
    scene.add(sun);
    const pile = new THREE.Group();
    pile.rotation.order = 'YXZ';
    scene.add(pile);

    const boxGeo = new THREE.BoxGeometry(CUBE, CUBE, CUBE);
    const textures = new Map();
    const materials = new Map();

    function materialFor(color, key) {
      const id = `${color}:${key}`;
      if (!materials.has(id)) {
        if (!textures.has(key)) {
          const [kind, du, dv] = key.split(':');
          const texture = new THREE.CanvasTexture(drawTile(kind, Number(du), Number(dv)));
          texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
          textures.set(key, texture);
        }
        materials.set(id, new THREE.MeshLambertMaterial({ color: COLORS[color], map: textures.get(key) }));
      }
      return materials.get(id);
    }

    // 狀態：ready 還沒開始（展示用）、playing 進行中、over 時間到
    let state = 'ready';
    let level = 0;
    let score = 0;
    let timeLeft = DURATION;
    let combo = 0;
    let comboTimer = 0;
    let removed = 0; // 這一輪清掉的方塊數
    let levelsDone = 0;
    let nextLevelIn = null; // 過關後等多久換下一關
    let cubes = [];
    let dim = 3;
    let yaw = 0.6;
    let pitch = 0.55;
    let yawVel = 0;
    let fitRadius = 3; // 鏡頭取景的半徑：剛好容納目前這一關的方塊
    let lift = 0; // 開始、結算卡片出現時，方塊堆往上移開
    let idleTime = 0;
    let hintCube = null;
    let clock = 0;
    const sound = window.Common.createSound(MUTE_KEY);
    let press = null; // 進行中的指標：{ pointerId, x, y, lastX, lastY, lastT, moved }

    // ---- 畫面元素 ----

    const timeEl = h('span', { class: 'cb-time' });
    const scoreEl = h('span', { class: 'cb-score' });
    const levelEl = h('span', { class: 'cb-level' });
    const comboEl = h('div', { class: 'cb-combo' });
    const bannerEl = h('div', { class: 'cb-banner' });
    const overlay = h('div', { class: 'cb-overlay' });
    const stage = h('div', { class: 'cb-stage' },
      canvas,
      h('div', { class: 'cb-hud' }, timeEl, scoreEl, levelEl),
      comboEl,
      bannerEl,
      overlay,
    );
    const bestEl = h('span', { class: 'cb-best-line' });
    const muteBtn = h('button', { onclick: () => toggleMute() });

    root.replaceChildren(
      stage,
      h('div', { class: 'toolbar cb-bar' }, muteBtn, bestEl),
      h('p', { class: 'rules' }, '點一下箭頭前方沒被擋住的方塊，它就會飛走；被擋住的不會動。拖曳可以旋轉視角。連續清除會有連擊加分，清完一關再加 5 秒。'),
    );

    const setText = (el, text) => {
      if (el.textContent !== text) el.textContent = text;
    };

    function renderBest() {
      const best = Store.read(BEST_KEY, 0);
      bestEl.textContent = best ? `最佳紀錄 ${best}` : '';
      muteBtn.textContent = sound.isMuted() ? '音效：關' : '音效：開';
    }

    function toggleMute() {
      sound.toggle();
      renderBest();
    }

    // ---- 音效 ----

    const { tone } = sound;
    const sounds = {
      pop: (c) => tone(sound.note(c), 0.18, 'triangle', 0.18, 1.5),
      blocked: () => tone(150, 0.16, 'sawtooth', 0.12, 0.6),
      clear: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.16, 1, i * 0.08)),
      end: () => [523, 392, 330, 262].forEach((f, i) => tone(f, 0.3, 'sine', 0.18, 1, i * 0.12)),
    };

    // ---- 粒子與浮動文字 ----

    const bitGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const bits = Array.from({ length: 60 }, () => {
      const mesh = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, vel: new THREE.Vector3(), life: 0, max: 0.6 };
    });
    const tmp = new THREE.Vector3();

    function burst(cube) {
      cube.mesh.getWorldPosition(tmp);
      let spawned = 0;
      for (const bit of bits) {
        if (bit.life > 0) continue;
        bit.mesh.position.copy(tmp);
        bit.mesh.material.color.setHex(COLORS[cube.color]);
        bit.vel.set(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(4);
        bit.vel.x += cube.dir[0] * 2;
        bit.vel.y += cube.dir[1] * 2;
        bit.vel.z += cube.dir[2] * 2;
        bit.max = 0.45 + Math.random() * 0.3;
        bit.life = bit.max;
        bit.mesh.visible = true;
        if (++spawned >= (calm ? 3 : 7)) break;
      }
    }

    function floatText(cube, text) {
      cube.mesh.getWorldPosition(tmp);
      tmp.project(camera);
      const span = h('span', { class: 'cb-pop' }, text);
      span.style.left = `${((tmp.x + 1) / 2) * stage.clientWidth}px`;
      span.style.top = `${((1 - tmp.y) / 2) * stage.clientHeight}px`;
      stage.append(span);
      setTimeout(() => span.remove(), 900);
    }

    function restart(el, cls) {
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
    }

    // ---- 關卡 ----

    function fitCamera() {
      const vFov = (camera.fov * Math.PI) / 180;
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      camera.position.set(0, 0, fitRadius / Math.sin(Math.min(vFov, hFov) / 2));
      camera.lookAt(0, 0, 0);
    }

    function resize() {
      const w = stage.clientWidth;
      const hgt = stage.clientHeight;
      if (!w || !hgt) return;
      renderer.setSize(w, hgt, false);
      camera.aspect = w / hgt;
      camera.updateProjectionMatrix();
      fitCamera();
    }

    function buildLevel(n) {
      cubes.forEach((c) => pile.remove(c.mesh));
      const spec = makeLevel(n);
      dim = spec.dim;
      const center = (dim - 1) / 2;
      fitRadius = Math.max(...spec.cubes.map((c) => Math.hypot(c.x - center, c.y - center, c.z - center)), 1.4) + 0.8;
      cubes = spec.cubes.map((c, i) => {
        const mesh = new THREE.Mesh(boxGeo, FACES.map((f) => materialFor(c.color, tileKey(c.dir, f))));
        const base = new THREE.Vector3(c.x - center, c.y - center, c.z - center);
        mesh.position.copy(base);
        mesh.scale.setScalar(0.001);
        pile.add(mesh);
        const cube = {
          ...c,
          mesh,
          base,
          state: 'idle', // idle 在場上、flying 飛走中、gone 已移除
          inT: -0.04 * i - Math.random() * 0.06, // 負值是彈出前的等待，讓方塊依序冒出來
          flyT: 0,
          shakeT: 0,
          bumpT: 0,
          spin: [(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12],
        };
        mesh.userData.cube = cube;
        return cube;
      });
      stage.style.setProperty('--hue', String((205 + n * 47) % 360));
      idleTime = 0;
      hintCube = null;
      fitCamera();
    }

    // ---- 流程 ----

    function startGame() {
      sound.unlock();
      state = 'playing';
      level = 0;
      score = 0;
      timeLeft = DURATION;
      combo = 0;
      comboTimer = 0;
      removed = 0;
      levelsDone = 0;
      nextLevelIn = null;
      yaw = 0.6;
      pitch = 0.55;
      yawVel = 0;
      overlay.replaceChildren();
      buildLevel(0);
      renderBest();
    }

    function endGame() {
      state = 'over';
      timeLeft = 0;
      combo = 0;
      comboEl.textContent = '';
      press = null;
      const best = Store.read(BEST_KEY, 0);
      const isNew = score > best;
      if (isNew) Store.write(BEST_KEY, score);
      renderBest();
      sounds.end();
      overlay.replaceChildren(h('div', { class: 'cb-card' },
        h('h2', {}, '時間到！'),
        h('p', { class: 'cb-big' }, String(score)),
        h('p', {}, `清除 ${removed} 個方塊・通過 ${levelsDone} 關`),
        h('p', { class: 'cb-best' }, isNew ? '新紀錄！' : `最佳紀錄 ${best}`),
        h('button', { class: 'primary cb-go', onclick: startGame }, '再玩一次'),
      ));
    }

    function showStart() {
      const best = Store.read(BEST_KEY, 0);
      overlay.replaceChildren(h('div', { class: 'cb-card' },
        h('h2', {}, '方塊逃脫'),
        h('p', {}, '點箭頭前方沒被擋住的方塊，讓它飛走！'),
        h('p', { class: 'cb-best' }, best ? `最佳紀錄 ${best}` : '2 分鐘挑戰，看你能清多少'),
        h('button', { class: 'primary cb-go', onclick: startGame }, '開始'),
      ));
    }

    function levelClear() {
      levelsDone++;
      score += LEVEL_BONUS_SCORE + level * 10;
      timeLeft += LEVEL_BONUS_TIME;
      nextLevelIn = 0.9;
      bannerEl.textContent = `第 ${level + 1} 關完成　+${LEVEL_BONUS_TIME} 秒`;
      restart(bannerEl, 'show');
      sounds.clear();
    }

    // 點到一顆方塊：沒被擋住就飛走並加分；被擋住就抖一下，並讓擋路的那顆彈一下，連擊中斷
    function pick(cube) {
      idleTime = 0;
      hintCube = null;
      const idle = cubes.filter((c) => c.state === 'idle');
      const blockers = idle.filter((p) => p !== cube && onRay(cube, cube.dir, p));
      if (blockers.length) {
        const dist = (p) => Math.abs(p.x - cube.x) + Math.abs(p.y - cube.y) + Math.abs(p.z - cube.z);
        blockers.sort((a, b) => dist(a) - dist(b));
        cube.shakeT = SHAKE;
        blockers[0].bumpT = BUMP;
        combo = 0;
        comboTimer = 0;
        sounds.blocked();
        return;
      }
      combo = comboTimer > 0 ? combo + 1 : 1;
      comboTimer = COMBO_WINDOW;
      const gain = 10 * Math.min(combo, COMBO_MAX);
      score += gain;
      removed++;
      cube.state = 'flying';
      cube.flyT = 0;
      burst(cube);
      floatText(cube, `+${gain}`);
      sounds.pop(combo);
      if (combo >= 2) {
        comboEl.textContent = `連擊 ×${Math.min(combo, COMBO_MAX)}`;
        restart(comboEl, 'pulse');
      }
      if (idle.length === 1) levelClear();
    }

    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    function tap(clientX, clientY) {
      if (state !== 'playing' || nextLevelIn !== null) return;
      const rect = canvas.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const meshes = cubes.filter((c) => c.state === 'idle').map((c) => c.mesh);
      const hit = ray.intersectObjects(meshes, false)[0];
      if (hit) pick(hit.object.userData.cube);
    }

    // ---- 手指、Apple Pencil、滑鼠 ----

    canvas.addEventListener('pointerdown', (e) => {
      if (press || (e.pointerType === 'mouse' && e.button !== 0)) return;
      sound.unlock();
      press = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, lastT: e.timeStamp, moved: false };
      yawVel = 0;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        // 沒有對應的指標（例如程式模擬的事件）時略過
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!press || e.pointerId !== press.pointerId) return;
      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.moved = true;
      if (!press.moved) return;
      const dx = e.clientX - press.lastX;
      const dy = e.clientY - press.lastY;
      const dt = Math.max((e.timeStamp - press.lastT) / 1000, 0.008);
      yaw += dx * 0.012;
      pitch = clamp(pitch + dy * 0.012, -1.3, 1.3);
      yawVel = clamp((dx * 0.012) / dt, -8, 8);
      press.lastX = e.clientX;
      press.lastY = e.clientY;
      press.lastT = e.timeStamp;
      idleTime = 0;
    });

    function release(e) {
      if (!press || e.pointerId !== press.pointerId) return;
      const wasTap = !press.moved && e.type === 'pointerup';
      press = null;
      if (wasTap) tap(e.clientX, e.clientY);
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    // ---- 動畫 ----

    function animateCube(c, dt) {
      const m = c.mesh;
      let s = 1;
      let off = 0;
      if (c.inT < POP) {
        c.inT += dt;
        s = c.inT <= 0 ? 0.001 : easeOutBack(Math.min(c.inT / POP, 1));
      }
      if (c.shakeT > 0) {
        c.shakeT = Math.max(0, c.shakeT - dt);
        off = Math.sin(c.shakeT * 70) * 0.09 * (c.shakeT / SHAKE);
      }
      if (c.bumpT > 0) {
        c.bumpT = Math.max(0, c.bumpT - dt);
        s *= 1 + 0.2 * Math.sin(Math.PI * (1 - c.bumpT / BUMP));
      }
      if (c === hintCube) s *= 1 + 0.07 * Math.sin(clock * 9);
      if (c.state === 'flying') {
        c.flyT += dt;
        off = 2.2 * c.flyT + 20 * c.flyT * c.flyT;
        s *= Math.max(0, 1 - Math.max(0, c.flyT - 0.45) * 2);
        m.rotation.x += c.spin[0] * dt;
        m.rotation.y += c.spin[1] * dt;
        m.rotation.z += c.spin[2] * dt;
        if (c.flyT > 0.9) {
          c.state = 'gone';
          pile.remove(m);
          return;
        }
      }
      m.position.set(c.base.x + c.dir[0] * off, c.base.y + c.dir[1] * off, c.base.z + c.dir[2] * off);
      m.scale.setScalar(Math.max(s, 0.001));
    }

    function update(dt) {
      clock += dt;
      if (state === 'playing') {
        timeLeft -= dt;
        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) {
            combo = 0;
            comboEl.textContent = '';
          }
        }
        if (nextLevelIn !== null) {
          nextLevelIn -= dt;
          if (nextLevelIn <= 0) {
            nextLevelIn = null;
            level++;
            buildLevel(level);
          }
        } else {
          idleTime += dt;
          if (idleTime > HINT_DELAY && !hintCube) {
            const idle = cubes.filter((c) => c.state === 'idle');
            const free = idle.filter((c) => isFree(idle, c));
            if (free.length) hintCube = free[Math.floor(Math.random() * free.length)];
          }
        }
        if (timeLeft <= 0) endGame();
      }

      if (!press) {
        yaw += yawVel * dt;
        yawVel *= Math.exp(-3 * dt);
        if (state !== 'playing' && !calm) yaw += 0.15 * dt; // 還沒開始或結束時，慢慢轉動展示
      }
      lift += ((overlay.firstChild ? fitRadius * 0.34 : 0) - lift) * Math.min(1, dt * 6);
      pile.position.y = lift;
      pile.rotation.y = yaw;
      pile.rotation.x = pitch;
      cubes.forEach((c) => {
        if (c.state !== 'gone') animateCube(c, dt);
      });

      for (const bit of bits) {
        if (bit.life <= 0) continue;
        bit.life -= dt;
        if (bit.life <= 0) {
          bit.mesh.visible = false;
          continue;
        }
        bit.vel.y -= 9 * dt;
        bit.mesh.position.addScaledVector(bit.vel, dt);
        bit.mesh.scale.setScalar(bit.life / bit.max);
      }

      const t = Math.max(0, Math.ceil(timeLeft));
      setText(timeEl, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
      timeEl.classList.toggle('low', state === 'playing' && timeLeft <= 10);
      setText(scoreEl, `分數 ${score}`);
      setText(levelEl, state === 'playing' ? `第 ${level + 1} 關` : '');
      if (!combo && comboEl.textContent) comboEl.textContent = '';
    }

    let last = performance.now();
    let raf = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      update(dt);
      renderer.render(scene, camera);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    renderBest();
    buildLevel(4); // 開始前先展示一堆方塊
    showStart();
    raf = requestAnimationFrame(frame);

    return function stop() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      boxGeo.dispose();
      bitGeo.dispose();
      bits.forEach((b) => b.mesh.material.dispose());
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch (err) {
        // 已經失效時略過
      }
      sound.close();
    };
  }

  window.Cubes = { mount, makeLevel, levelSpec, levelBias, isFree, onRay, COLORS };
})();
