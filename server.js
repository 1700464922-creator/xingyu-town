/* 星语小镇 · 局域网多人服务器（零依赖）
 * 启动：node server.js [端口]
 * 玩法同步：POST /state 上报位置，GET /events 用 SSE 接收世界快照
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || process.argv[2] || 8090);
const ROOT = __dirname;

const players = new Map();   // id -> {id,name,avatar,x,dir,anim,bubble,bubbleT,lastSeen}
const sseClients = new Set(); // { res, id }
let quitReq = null;           // { from, name, game, need:[ids], yes:Set, no:Set, t }

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
};

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req, cb) {
  let data = '';
  req.on('data', c => { data += c; if (data.length > 1e6) req.destroy(); });
  req.on('end', () => {
    try { cb(JSON.parse(data || '{}')); } catch (e) { cb({}); }
  });
}

function broadcast(obj) {
  const msg = 'data: ' + JSON.stringify(obj) + '\n\n';
  for (const c of sseClients) {
    try { c.res.write(msg); } catch (e) { sseClients.delete(c); }
  }
}

/* ---------- 世界快照 ---------- */
setInterval(() => {
  const now = Date.now();
  for (const [id, p] of players) {
    if (now - p.lastSeen > 25000) players.delete(id); // 掉线清理
  }
  if (quitReq && now - quitReq.t > 20000) {
    broadcast({ type: 'quitend', ok: true, from: quitReq.from, by: '超时' });
    quitReq = null;
  }
  broadcast({
    type: 'world',
    t: now,
    players: [...players.values()].map(p => ({
      id: p.id, name: p.name, avatar: p.avatar, x: p.x, z: p.z, yaw: p.yaw, dir: p.dir,
      anim: p.anim, bubble: p.bubble && now - p.bubbleT < 4000 ? p.bubble : '', status: p.status || ''
    }))
  });
}, 120);

/* ---------- 路由 ---------- */
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p === '/join' && req.method === 'POST') {
    return readBody(req, b => {
      const id = crypto.randomBytes(6).toString('hex');
      const name = String(b.name || '旅人').slice(0, 12);
      const avatar = Math.max(1, Math.min(4, Number(b.avatar) || 1));
      players.set(id, {
        id, name, avatar, x: 0.5, z: 0.7, dir: 1, anim: 'idle',
        bubble: '', bubbleT: 0, lastSeen: Date.now(), status: ''
      });
      send(res, 200, JSON.stringify({ id }), 'application/json');
    });
  }

  if (p === '/state' && req.method === 'POST') {
    return readBody(req, b => {
      const pl = players.get(b.id);
      if (pl) {
        if (typeof b.x === 'number') pl.x = Math.max(0.02, Math.min(0.98, b.x));
        if (typeof b.z === 'number') pl.z = Math.max(0.05, Math.min(0.95, b.z));
        if (typeof b.yaw === 'number') pl.yaw = b.yaw;
        if (b.dir) pl.dir = b.dir;
        if (b.anim) pl.anim = b.anim;
        if (typeof b.status === 'string') pl.status = b.status.slice(0, 24);
        pl.lastSeen = Date.now();
      }
      res.writeHead(204); res.end();
    });
  }

  if (p === '/say' && req.method === 'POST') {
    return readBody(req, b => {
      const pl = players.get(b.id);
      if (!pl) return send(res, 404, 'no player');
      const text = String(b.text || '').slice(0, 40);
      pl.bubble = text; pl.bubbleT = Date.now();
      broadcast({ type: 'say', id: pl.id, name: pl.name, text });
      send(res, 200, 'ok');
    });
  }

  if (p === '/quitreq' && req.method === 'POST') {
    return readBody(req, b => {
      const pl = players.get(b.id);
      const others = [...players.keys()].filter(k => k !== b.id);
      if (!others.length) return send(res, 200, JSON.stringify({ instant: true }), 'application/json');
      quitReq = {
        from: b.id, name: pl ? pl.name : '有人', game: String(b.game || '小游戏').slice(0, 20),
        need: others, yes: new Set(), no: new Set(), t: Date.now()
      };
      broadcast({ type: 'quitreq', from: b.id, name: quitReq.name, game: quitReq.game, need: others.length });
      send(res, 200, JSON.stringify({ pending: true, need: others.length }), 'application/json');
    });
  }

  if (p === '/quitvote' && req.method === 'POST') {
    return readBody(req, b => {
      if (!quitReq) return send(res, 404, JSON.stringify({ err: 'no request' }), 'application/json');
      if (b.agree) quitReq.yes.add(b.id); else quitReq.no.add(b.id);
      if (quitReq.no.size) {
        broadcast({ type: 'quitend', ok: false, from: quitReq.from, by: '有人拒绝' });
        quitReq = null;
        return send(res, 200, JSON.stringify({ ok: false }), 'application/json');
      }
      const voted = new Set([...quitReq.yes, ...quitReq.no]);
      if (voted.size >= quitReq.need.length) {
        broadcast({ type: 'quitend', ok: true, from: quitReq.from, by: '全体同意' });
        quitReq = null;
        return send(res, 200, JSON.stringify({ ok: true }), 'application/json');
      }
      broadcast({ type: 'quitvote', yes: quitReq.yes.size, need: quitReq.need.length });
      send(res, 200, JSON.stringify({ ok: false, yes: quitReq.yes.size }), 'application/json');
    });
  }

  if (p === '/healthz') {
    return send(res, 200, JSON.stringify({ ok: true, players: players.size }), 'application/json');
  }

  if (p === '/info') {
    const nets = require('os').networkInterfaces();
    const lan = [];
    for (const k of Object.keys(nets)) {
      for (const n of nets[k] || []) {
        if (n.family === 'IPv4' && !n.internal) lan.push(n.address);
      }
    }
    return send(res, 200, JSON.stringify({ port: PORT, lan }), 'application/json');
  }

  if (p === '/events') {
    const pid = url.searchParams.get('id') || '';
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write('retry: 2000\n\n');
    const client = { res, id: pid };
    sseClients.add(client);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 15000);
    req.on('close', () => { clearInterval(ping); sseClients.delete(client); });
    return;
  }

  // 静态文件
  let rel = decodeURIComponent(p === '/' ? '/index.html' : p);
  const file = path.join(ROOT, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(ROOT)) return send(res, 403, 'forbidden');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'not found');
    const ext = path.extname(file).toLowerCase();
  const cache = (ext === '.mp3' || file.indexOf(path.sep + 'lib' + path.sep) >= 0)
    ? 'public, max-age=31536000, immutable'
    : (ext === '.html' ? 'no-cache' : 'public, max-age=3600');
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': cache
  });
  res.end(buf);
  });
});

server.listen(PORT, () => {
  console.log(`星语小镇 已启动: http://127.0.0.1:${PORT}`);
  const nets = require('os').networkInterfaces();
  for (const k of Object.keys(nets)) {
    for (const n of nets[k] || []) {
      if (n.family === 'IPv4' && !n.internal) console.log(`  局域网: http://${n.address}:${PORT}`);
    }
  }
});
