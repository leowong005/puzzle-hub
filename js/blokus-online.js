// Blokus 連線對戰的網路層：WebSocket 連線、斷線自動重連、記住自己在哪個房間的哪個座位。
// 憑證放在 sessionStorage（每個分頁各自一份，同一台電腦開兩個分頁才不會互相搶座位）；
// 憑證不見了（例如整個 App 被關掉）時，伺服器也允許用原本的暱稱認回掉線的座位。
(function () {
  const SESSION_KEY = 'puzzle-hub:blokus-online';
  const RETRY_MS = [1000, 2000, 4000, 8000];
  const QUEUED = ['create', 'join']; // 還沒連上時可以先排隊的訊息

  function readSession() {
    try {
      return JSON.parse(sessionStorage.getItem(SESSION_KEY));
    } catch (e) {
      return null;
    }
  }

  function writeSession(session) {
    try {
      if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {
      // 無法寫入時略過，只是斷線後不能自動回到房間
    }
  }

  // 從網頁檔案（file://）直接開啟時沒有伺服器可以連
  const available = () => location.protocol === 'http:' || location.protocol === 'https:';

  // handlers.onMessage(msg)：伺服器傳來的訊息；handlers.onStatus(status, attempt)：'connecting'、'open'、'retrying'
  function connect(handlers) {
    const url = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`;
    const queue = [];
    let ws = null;
    let closed = false;
    let attempt = 0;
    let retryTimer = null;

    function open() {
      if (closed) return;
      handlers.onStatus('connecting', attempt);
      ws = new WebSocket(url);
      const mine = ws;
      mine.onopen = () => {
        attempt = 0;
        handlers.onStatus('open', 0);
        const session = readSession();
        if (session) {
          mine.send(JSON.stringify({ t: 'rejoin', code: session.code, token: session.token }));
          queue.length = 0;
        } else {
          queue.splice(0).forEach((msg) => mine.send(JSON.stringify(msg)));
        }
      };
      mine.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch (e) {
          return;
        }
        if (msg.t === 'joined') writeSession({ code: msg.code, token: msg.token });
        else if (msg.t === 'left' || (msg.t === 'error' && (msg.code === 'noroom' || msg.code === 'badtoken'))) writeSession(null);
        handlers.onMessage(msg);
      };
      mine.onclose = () => {
        if (ws === mine) ws = null;
        if (closed) return;
        attempt++;
        handlers.onStatus('retrying', attempt);
        retryTimer = setTimeout(open, RETRY_MS[Math.min(attempt - 1, RETRY_MS.length - 1)]);
      };
    }

    open();

    return {
      // 連線中直接送出；還沒連上時只有建立、加入房間會先排隊。回傳是否送出（或排上隊）
      send(msg) {
        if (ws && ws.readyState === 1) {
          ws.send(JSON.stringify(msg));
          return true;
        }
        if (QUEUED.includes(msg.t)) {
          queue.push(msg);
          return true;
        }
        return false;
      },
      leave() {
        if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'leave' }));
        writeSession(null);
      },
      retryNow() {
        clearTimeout(retryTimer);
        if (!ws) open();
      },
      close() {
        closed = true;
        clearTimeout(retryTimer);
        if (ws) ws.close();
      },
    };
  }

  window.BlokusOnline = {
    available,
    connect,
    hasSession: () => Boolean(readSession()),
    clearSession: () => writeSession(null),
  };
})();
