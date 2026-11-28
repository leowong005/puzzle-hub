// Blokus 連線對戰伺服器：同一個程式提供網頁檔案（HTTP）和房間對戰（WebSocket，路徑 /ws）。
// 規則判斷全在伺服器：玩家只能送出「想下哪一步」，合不合法由 js/blokus-engine.js 決定。
// 啟動：npm install && npm start（預設埠 8766，可用環境變數 PORT 更改）
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { WebSocketServer } = require('ws');
const Engine = require('../js/blokus-engine.js');

const ROOT = path.join(__dirname, '..');
const MAX_ROOMS = 300;
const AI_DELAY_MS = Number(process.env.BLOKUS_AI_DELAY_MS) || 600; // 電腦玩家每步的間隔
const ABSENT_MS = Number(process.env.BLOKUS_ABSENT_MS) || 30000; // 輪到掉線的玩家時，等多久才由電腦代打
const IDLE_MS = 30 * 60000; // 房間裡沒人在線超過這段時間就刪除
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 去掉容易看錯的 I、O、0、1

// 只提供前端需要的檔案，不開放 server/、node_modules/ 等其他路徑
const PUBLIC_FILE = /^\/(index\.html|style\.css|manifest\.webmanifest|sw\.js|js\/[\w.-]+\.js|icons\/[\w.-]+\.(png|svg))$/;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const cleanName = (name) => String(name || '').trim().slice(0, 12) || '玩家';

function createServer() {
  const rooms = new Map();

  const httpServer = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch (e) {
      res.writeHead(400).end();
      return;
    }
    if (pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
      return;
    }
    if (pathname === '/') pathname = '/index.html';
    if (!PUBLIC_FILE.test(pathname)) {
      res.writeHead(404).end('Not found');
      return;
    }
    fs.readFile(path.join(ROOT, pathname), (err, data) => {
      if (err) {
        res.writeHead(404).end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(pathname)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });

  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 2048, perMessageDeflate: false });

  // ---- 房間 ----

  function randomCode() {
    for (;;) {
      let code = '';
      for (let i = 0; i < 4; i++) code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
      if (!rooms.has(code)) return code;
    }
  }

  const emptySeat = () => ({ kind: 'empty', name: '', token: null, ws: null, bot: false });

  function createRoom(board, aiKind) {
    const room = {
      code: randomCode(),
      board,
      aiKind,
      seats: Array.from({ length: Engine.BOARDS[board].players }, emptySeat),
      host: 0,
      status: 'lobby', // lobby 等人、playing 對戰中、over 已結束
      st: null,
      last: null, // 最近一步放下的格子編號
      startedAt: 0,
      timer: null,
      touched: Date.now(),
    };
    rooms.set(room.code, room);
    return room;
  }

  function deleteRoom(room) {
    clearTimeout(room.timer);
    rooms.delete(room.code);
  }

  const humanSeats = (room) => room.seats.map((s, i) => (s.kind === 'human' ? i : -1)).filter((i) => i >= 0);

  function send(ws, msg) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  }

  function roomMsg(room, you) {
    return {
      t: 'room',
      code: room.code,
      board: room.board,
      aiKind: room.aiKind,
      status: room.status,
      host: room.host,
      you,
      seats: room.seats.map((s) => ({ kind: s.kind, name: s.name, online: s.kind === 'human' && Boolean(s.ws) })),
    };
  }

  function broadcastRoom(room) {
    room.seats.forEach((seat, i) => send(seat.ws, roomMsg(room, i)));
  }

  function stateMsg(room, skipped) {
    return {
      t: 'state',
      st: room.st,
      last: room.last,
      skipped,
      over: room.status === 'over',
      elapsed: Date.now() - room.startedAt,
    };
  }

  function broadcastState(room, skipped = []) {
    const msg = stateMsg(room, skipped);
    room.seats.forEach((seat) => send(seat.ws, msg));
  }

  function attach(room, seatIndex, ws) {
    const seat = room.seats[seatIndex];
    if (seat.ws && seat.ws !== ws) {
      seat.ws.ctx = null; // 同一個座位從別處連線：舊的連線退場
      seat.ws.close(4000, 'replaced');
    }
    seat.ws = ws;
    seat.bot = false;
    ws.ctx = { room, seat: seatIndex };
    room.touched = Date.now();
  }

  // ---- 遊戲進行 ----

  function playMove(room, p, move) {
    Engine.applyMove(room.st, p, move);
    room.last = move.cells.map(([dr, dc]) => (move.r0 + dr) * room.st.n + move.c0 + dc);
  }

  // 一步走完：換下一位還有地方可放的玩家，沒人能放就結束
  function advance(room) {
    const { over, skipped } = Engine.nextTurn(room.st);
    if (over) {
      room.status = 'over';
      clearTimeout(room.timer);
      broadcastRoom(room);
    }
    broadcastState(room, skipped);
    if (!over) scheduleTurn(room);
  }

  // 輪到電腦座位就安排電腦下；輪到掉線的玩家就等一陣子，沒回來由電腦代打
  function scheduleTurn(room) {
    clearTimeout(room.timer);
    if (room.status !== 'playing') return;
    const seat = room.seats[room.st.turn];
    if (seat.kind === 'ai' || (seat.kind === 'human' && !seat.ws)) {
      const delay = seat.kind === 'ai' || seat.bot ? AI_DELAY_MS : ABSENT_MS;
      room.timer = setTimeout(() => autoMove(room), delay);
    }
  }

  function autoMove(room) {
    if (room.status !== 'playing') return;
    const p = room.st.turn;
    const seat = room.seats[p];
    if (seat.kind === 'human' && seat.ws) return; // 已經回來了
    if (seat.kind === 'human') seat.bot = true;
    const move = Engine.pickMove(room.st, p, room.aiKind);
    if (move) playMove(room, p, move);
    advance(room);
  }

  // ---- 玩家操作 ----

  function fail(ws, code, msg) {
    send(ws, { t: 'error', code, msg });
  }

  function joined(room, seat, ws) {
    send(ws, { t: 'joined', code: room.code, seat, token: room.seats[seat].token });
  }

  function onCreate(ws, msg) {
    if (rooms.size >= MAX_ROOMS) return fail(ws, 'busy', '伺服器上的房間太多了，請稍後再試');
    if (!Engine.BOARDS[msg.board]) return fail(ws, 'bad', '棋盤種類不正確');
    const room = createRoom(msg.board, msg.aiKind === 'strong' ? 'strong' : 'easy');
    room.seats[0] = { kind: 'human', name: cleanName(msg.name), token: crypto.randomBytes(12).toString('hex'), ws: null, bot: false };
    attach(room, 0, ws);
    joined(room, 0, ws);
    broadcastRoom(room);
  }

  // 加入房間。掉線的玩家（例如整個 App 被關掉、重連用的憑證不見了）可以用原本的暱稱認回自己的座位
  function onJoin(ws, msg) {
    const room = rooms.get(String(msg.code || '').trim().toUpperCase());
    if (!room) return fail(ws, 'noroom', '找不到這個房間，請確認代碼');
    const name = cleanName(msg.name);
    let seat = room.seats.findIndex((s) => s.kind === 'human' && !s.ws && s.name === name);
    if (seat >= 0) {
      room.seats[seat].token = crypto.randomBytes(12).toString('hex');
    } else {
      if (room.status !== 'lobby') return fail(ws, 'started', '這個房間已經開始遊戲了（掉線的玩家請用原本的暱稱加入）');
      seat = room.seats.findIndex((s) => s.kind === 'empty');
      if (seat < 0) return fail(ws, 'full', '房間已經滿了');
      room.seats[seat] = { kind: 'human', name, token: crypto.randomBytes(12).toString('hex'), ws: null, bot: false };
    }
    attach(room, seat, ws);
    joined(room, seat, ws);
    broadcastRoom(room);
    if (room.st) send(ws, stateMsg(room, []));
    if (room.status === 'playing') scheduleTurn(room);
  }

  // 斷線重連：用加入時拿到的 token 認回自己的座位
  function onRejoin(ws, msg) {
    const room = rooms.get(String(msg.code || '').trim().toUpperCase());
    if (!room) return fail(ws, 'noroom', '這個房間已經不存在');
    const seat = room.seats.findIndex((s) => s.kind === 'human' && s.token && s.token === msg.token);
    if (seat < 0) return fail(ws, 'badtoken', '找不到你在這個房間的座位');
    attach(room, seat, ws);
    joined(room, seat, ws);
    broadcastRoom(room);
    if (room.st) send(ws, stateMsg(room, []));
    if (room.status === 'playing') scheduleTurn(room);
  }

  function onStart(ws) {
    const { room, seat } = ws.ctx;
    if (seat !== room.host || room.status !== 'lobby') return;
    if (humanSeats(room).length < 2) return fail(ws, 'need', '至少要有兩位真人玩家才能開始');
    room.seats.forEach((s, i) => {
      if (s.kind === 'empty') room.seats[i] = { kind: 'ai', name: '電腦', token: null, ws: null, bot: false };
    });
    room.st = Engine.newState(Engine.BOARDS[room.board]);
    room.status = 'playing';
    room.last = null;
    room.startedAt = Date.now();
    broadcastRoom(room);
    broadcastState(room);
    scheduleTurn(room);
  }

  function onMove(ws, msg) {
    const { room, seat } = ws.ctx;
    if (room.status !== 'playing' || room.st.turn !== seat) return fail(ws, 'turn', '還沒輪到你');
    const move = Engine.buildMove(msg.id, msg.oi, msg.r0, msg.c0);
    if (!move || room.st.used[seat][move.id]) return fail(ws, 'bad', '這一步的資料不正確');
    if (Engine.check(room.st, seat, move.cells, move.r0, move.c0) !== 0) return fail(ws, 'illegal', '這一步不合規則');
    playMove(room, seat, move);
    advance(room);
  }

  // 結束後回到等待室，電腦座位清空，掉線的玩家也移除
  function onAgain(ws) {
    const { room, seat } = ws.ctx;
    if (seat !== room.host || room.status !== 'over') return;
    room.seats.forEach((s, i) => {
      if (s.kind !== 'human' || !s.ws) room.seats[i] = emptySeat();
    });
    room.status = 'lobby';
    room.st = null;
    room.last = null;
    broadcastRoom(room);
  }

  // 玩家離開座位：等待中或結束後座位清空；對戰中改由電腦接手
  function vacate(room, seatIndex) {
    const seat = room.seats[seatIndex];
    if (seat.ws) seat.ws.ctx = null;
    room.seats[seatIndex] = room.status === 'playing'
      ? { kind: 'ai', name: '電腦', token: null, ws: null, bot: false }
      : emptySeat();
    const humans = humanSeats(room);
    if (!humans.length) {
      deleteRoom(room);
      return;
    }
    if (room.host === seatIndex) room.host = humans[0];
    broadcastRoom(room);
    if (room.status === 'playing' && room.st.turn === seatIndex) scheduleTurn(room);
  }

  function onLeave(ws) {
    const { room, seat } = ws.ctx;
    send(ws, { t: 'left' });
    vacate(room, seat);
  }

  function onKick(ws, msg) {
    const { room, seat } = ws.ctx;
    const target = msg.seat;
    if (seat !== room.host || room.status !== 'lobby' || !Number.isInteger(target) || target === seat) return;
    const victim = room.seats[target];
    if (!victim || victim.kind !== 'human') return;
    send(victim.ws, { t: 'left', reason: 'kicked' });
    vacate(room, target);
  }

  const HANDLERS = { create: onCreate, join: onJoin, rejoin: onRejoin };
  const ROOM_HANDLERS = { start: onStart, move: onMove, again: onAgain, leave: onLeave, kick: onKick };

  wss.on('connection', (ws) => {
    ws.ctx = null;
    ws.isAlive = true;
    ws.windowStart = Date.now();
    ws.count = 0;
    ws.on('pong', () => { ws.isAlive = true; });
    // 收到超大或格式錯誤的資料時 ws 會丟出 error（接著關閉連線）；沒處理的話整個伺服器會跟著崩潰
    ws.on('error', () => {});

    ws.on('message', (data) => {
      const now = Date.now();
      if (now - ws.windowStart > 10000) {
        ws.windowStart = now;
        ws.count = 0;
      }
      if (++ws.count > 60) {
        ws.close(1008, 'too many messages');
        return;
      }
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch (e) {
        return;
      }
      if (!msg || typeof msg.t !== 'string') return;

      if (ws.ctx) {
        ws.ctx.room.touched = now;
        const handler = ROOM_HANDLERS[msg.t];
        if (handler) handler(ws, msg);
        else if (HANDLERS[msg.t]) fail(ws, 'inroom', '你已經在房間裡了');
      } else if (HANDLERS[msg.t]) {
        HANDLERS[msg.t](ws, msg);
      }
    });

    ws.on('close', () => {
      const ctx = ws.ctx;
      if (!ctx) return;
      const { room, seat } = ctx;
      if (room.seats[seat].ws !== ws) return;
      room.seats[seat].ws = null;
      room.touched = Date.now();
      broadcastRoom(room);
      if (room.status === 'playing' && room.st.turn === seat) scheduleTurn(room);
    });
  });

  // 定期檢查：踢掉沒有回應的連線，並清掉久沒人在線的房間
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) {
        ws.terminate();
        return;
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const room of [...rooms.values()]) {
      const online = room.seats.some((s) => s.kind === 'human' && s.ws);
      if (!online && now - room.touched > IDLE_MS) deleteRoom(room);
    }
  }, 60000);

  function close() {
    clearInterval(heartbeat);
    clearInterval(sweeper);
    rooms.forEach(deleteRoom);
    wss.clients.forEach((ws) => ws.terminate());
    return new Promise((resolve) => httpServer.close(resolve));
  }

  return { httpServer, wss, rooms, close };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8766;
  const { httpServer } = createServer();
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Blokus 伺服器已啟動：http://localhost:${port}`);
    for (const list of Object.values(os.networkInterfaces())) {
      for (const addr of list || []) {
        if (addr.family === 'IPv4' && !addr.internal) console.log(`同一個 Wi‑Fi 的其他裝置可以開：http://${addr.address}:${port}`);
      }
    }
  });
}

module.exports = { createServer };
