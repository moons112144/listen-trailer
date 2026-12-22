// 귀로 보는 예고편 - 여러 명이 함께하는 예고편 소리 맞히기 서버 (추가 설치 없이 Node.js 만으로 실행)
//   node server.js            같은 와이파이/공유기 안에서 함께하기
//   node server.js --public   인터넷 초대 링크까지 만들기 (ssh + localhost.run)
//   node server.js --local    이 컴퓨터에서만 (점검용)
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const crypto = require('crypto'), { spawn } = require('child_process');

const ARG = new Set(process.argv.slice(2));
let PORT = +process.env.PORT || 3000;
const HOST = ARG.has('--local') ? '127.0.0.1' : '0.0.0.0';
const MOVIES = JSON.parse(fs.readFileSync(path.join(__dirname, 'movies.json'), 'utf8'));
const MAX_PLAYERS = 12, MAX_ROOMS = 100, MAX_SOCKETS = 300;
const REVEAL_MS = 9000, LOAD_MAX_MS = 12000, COUNT_MS = 2400;
let publicUrl = '';

/* ───────── 정답 판정 ───────── */
const norm = s => String(s).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const answersOf = m => [m.title, ...(m.alt || [])].map(norm).filter(Boolean);
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const isAnswer = (m, text) => answersOf(m).includes(norm(text));
const isNear = (m, text) => { const t = norm(text); return t.length >= 3 && answersOf(m).some(a => a.length >= 4 && distance(a, t) === 1); };
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const hintOf = title => [...title].map(c => {           // 초성 힌트 (영어 글자는 빈칸)
  const k = c.charCodeAt(0) - 0xac00;
  return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : /\p{L}/u.test(c) ? '○' : c;
}).join('');

/* ───────── 방 ───────── */
const rooms = new Map();
const clean = (s, n) => String(s ?? '').replace(/[\p{C}]/gu, '').trim().slice(0, n);
const online = r => r.players.filter(p => p.sock);
const poolOf = cat => MOVIES.filter(m => cat === 'all' || m.cat === cat);

function newCode() {
  for (;;) { const c = String(crypto.randomInt(1000, 10000)); if (!rooms.has(c)) return c; }
}
function createRoom() {
  const r = { code: newCode(), players: [], host: null, phase: 'lobby', round: 0, total: 0, seq: 0, used: new Set(), history: [],
    set: { rounds: 10, clip: 25, cat: 'all' }, timers: new Set(), nextId: 1, endsAt: 0, emptyAt: 0 };
  rooms.set(r.code, r);
  return r;
}
function later(r, ms, fn) {
  const seq = r.seq, t = setTimeout(() => { r.timers.delete(t); if (r.seq === seq) fn(); }, ms);
  r.timers.add(t);
}
function setPhase(r, phase, ms = 0) {
  r.seq++; for (const t of r.timers) clearTimeout(t); r.timers.clear();
  r.phase = phase; r.endsAt = ms ? Date.now() + ms : 0; r.phaseMs = ms;
}
function view(r, me) {
  const q = r.q, open = r.phase === 'reveal';
  return { t: 'state', code: r.code, phase: r.phase, round: r.round, total: r.total, set: r.set, host: r.host, me: me.id,
    counts: { all: MOVIES.length, kr: poolOf('kr').length, world: poolOf('world').length, ani: poolOf('ani').length },
    remain: r.endsAt ? Math.max(0, r.endsAt - Date.now()) : 0, length: r.phaseMs || 0,
    video: q && ['load', 'count', 'play', 'reveal'].includes(r.phase) ? { id: q.movie.id, start: q.start, elapsed: r.playedAt ? (Date.now() - r.playedAt) / 1000 : 0, key: q.key } : null,
    hint: r.phase === 'play' ? (me.done ? q.movie.title : q.hint) : '', solved: r.phase === 'play' && me.done,
    answer: open ? { title: q.movie.title, year: q.movie.year } : null,
    history: r.phase === 'end' ? r.history : null, awards: r.phase === 'end' ? r.awards : null,
    players: r.players.map(p => ({ id: p.id, name: p.name, look: p.look, score: p.score, on: !!p.sock, streak: r.phase === 'play' ? 0 : p.streak,
      done: r.phase === 'play' ? (p.done ? 'right' : '') : open ? (p.gain ? 'right' : 'wrong') : '',
      gain: open || r.phase === 'play' ? p.gain : 0, ready: r.phase === 'load' && p.ready })) };
}
const sync = r => { for (const p of r.players) if (p.sock) p.sock.json(view(r, p)); };
const tell = (p, kind, text) => p.sock && p.sock.json({ t: 'msg', kind, text });
const say = (r, m, only) => { for (const p of r.players) if (p.sock && (!only || only(p))) p.sock.json({ t: 'msg', ...m }); };

/* ───────── 진행 ───────── */
function pickMovie(r) {
  const pool = poolOf(r.set.cat); let left = pool.filter(m => !r.used.has(m.id));
  if (!left.length) {                       // 한 바퀴 다 돌면 이번 판에 나온 것만 빼고 다시
    for (const m of pool) if (!r.history.some(h => h.id === m.id)) r.used.delete(m.id);
    left = pool.filter(m => !r.used.has(m.id)); if (!left.length) left = pool;
  }
  return left[crypto.randomInt(left.length)];
}
function startGame(r) {
  r.round = 0; r.history = []; r.total = Math.min(r.set.rounds, poolOf(r.set.cat).length);
  for (const p of r.players) { p.score = p.gain = p.streak = p.best = p.near = p.miss = 0; p.fast = 0; }
  nextRound(r);
}
function nextRound(r) {
  if (r.round >= r.total) return finish(r);
  r.round++; r.retry = 0; loadQuestion(r);
}
function loadQuestion(r) {
  const m = pickMovie(r); r.used.add(m.id);
  const latest = Math.max(4, (m.dur || 90) - r.set.clip - REVEAL_MS / 1000 - 12);   // 끝부분의 제목 화면은 피한다
  const q = { movie: m, start: 3 + crypto.randomInt(Math.max(1, Math.floor(latest) - 3)), hint: '', firstRight: false, key: crypto.randomBytes(4).toString('hex') };
  r.q = q; r.playedAt = 0;
  for (const p of r.players) { p.ready = p.fail = p.done = false; p.gain = 0; }
  setPhase(r, 'load', LOAD_MAX_MS); r.loadedAt = Date.now();
  later(r, LOAD_MAX_MS, () => count(r)); sync(r);
}
function checkLoad(r) {
  if (r.phase !== 'load') return;
  const on = online(r), fails = on.filter(p => p.fail).length;
  if (fails && fails * 2 >= on.length && r.retry < 4) { r.retry++; return loadQuestion(r); }
  if (on.length && on.every(p => p.ready || p.fail)) { const wait = Math.max(200, 1900 - (Date.now() - r.loadedAt)); later(r, wait, () => count(r)); }
}
function count(r) {                                    // 3, 2, 1
  if (r.phase !== 'load') return;
  setPhase(r, 'count', COUNT_MS); later(r, COUNT_MS, () => play(r)); sync(r);
}
function play(r) {
  if (r.phase !== 'count') return;
  const ms = r.set.clip * 1000;
  setPhase(r, 'play', ms); r.playedAt = Date.now();
  later(r, ms * .5, () => { r.q.hint = hintOf(r.q.movie.title); sync(r); });   // 절반이 지나기 전에는 아무 힌트도 보내지 않는다
  later(r, ms, () => reveal(r)); sync(r);
}
function right(r, p) {                                 // 빠를수록, 연속으로 맞힐수록 높은 점수
  const took = Date.now() - r.playedAt; if (!p.fast || took < p.fast) p.fast = took;
  p.gain = 500 + Math.round(500 * Math.max(0, r.endsAt - Date.now()) / (r.set.clip * 1000)) + Math.min(200, p.streak * 50);
}
function checkDone(r) { if (r.phase === 'play' && online(r).length && online(r).every(p => p.done)) { const seq = r.seq; setTimeout(() => r.seq === seq && reveal(r), 700); } }
function reveal(r) {
  if (r.phase !== 'play') return;
  for (const p of r.players) { p.score += p.gain; p.streak = p.gain ? p.streak + 1 : 0; p.best = Math.max(p.best, p.streak); }
  const m = r.q.movie; r.history.push({ id: m.id, title: m.title, year: m.year });
  setPhase(r, 'reveal', REVEAL_MS); later(r, REVEAL_MS, () => nextRound(r)); sync(r);
}
function awardsOf(r) {
  const top = (key, min, low) => { const c = r.players.filter(p => p[key] >= min).sort((a, b) => low ? a[key] - b[key] : b[key] - a[key]); return c[0]; };
  const a = [], add = (id, p, text) => p && a.push({ id, name: p.name, look: p.look, text });
  let p = top('fast', 1, true); add('fast', p, p && (p.fast / 1000).toFixed(1) + '초 만에 정답');
  p = top('best', 2); add('streak', p, p && p.best + '연속 정답');
  p = top('near', 1); add('near', p, p && '한 글자 차이 ' + p.near + '번');
  p = top('miss', 3); add('miss', p, p && '틀린 도전 ' + p.miss + '번');
  return a.slice(0, 3);
}
function finish(r) {
  r.awards = awardsOf(r); setPhase(r, 'end'); r.q = null; sync(r); }

/* ───────── 메시지 처리 ───────── */
function handle(s, m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'create' || m.t === 'join') return enter(s, m);
  const r = s.room, p = s.player; if (!r || p.sock !== s) return;
  const host = r.host === p.id;
  if (m.t === 'settings' && host && r.phase === 'lobby') {
    const v = m.set || {}, S = r.set;
    if ([5, 10, 15, 20].includes(v.rounds)) S.rounds = v.rounds;
    if ([15, 25, 35].includes(v.clip)) S.clip = v.clip;
    if (['all', 'kr', 'world', 'ani'].includes(v.cat)) S.cat = v.cat;
    sync(r);
  } else if (m.t === 'start' && host && r.phase === 'lobby') startGame(r);
  else if (m.t === 'again' && host && r.phase === 'end') { setPhase(r, 'lobby'); for (const x of r.players) x.score = x.gain = 0; dropAway(r); sync(r); }
  else if (m.t === 'skip' && host) { if (r.phase === 'play') reveal(r); else if (r.phase === 'reveal') nextRound(r); }
  else if (m.t === 'ready' && r.phase === 'load' && m.key === r.q.key) { p.ready = true; sync(r); checkLoad(r); }
  else if (m.t === 'fail' && r.phase === 'load' && m.key === r.q.key) { p.fail = true; checkLoad(r); }
  else if (m.t === 'say') talk(r, p, clean(m.text, 80));
  else if (m.t === 'emo' && Number.isInteger(m.i) && m.i >= 0 && m.i < 6) { for (const x of r.players) if (x.sock) x.sock.json({ t: 'emo', id: p.id, i: m.i }); }
  else if (m.t === 'leave') { leave(s, true); s.json({ t: 'left' }); }
}
function talk(r, p, text) {
  if (!text) return;
  const chat = { kind: 'chat', id: p.id, name: p.name, look: p.look, text };
  if (r.phase !== 'play') return say(r, chat);
  const m = r.q.movie, hit = isAnswer(m, text), leaks = norm(text).includes(norm(m.title)) || hit;
  if (p.done) return leaks ? tell(p, 'note', '아직 푸는 사람이 있어요. 정답은 비밀!') : say(r, chat, x => x.done);
  if (hit) {
    p.done = true; right(r, p);
    const first = !r.q.firstRight; if (first) { r.q.firstRight = true; p.gain += 200; }
    say(r, { kind: 'good', id: p.id, first, text: `${p.name} 정답!` });
    sync(r); return checkDone(r);
  }
  if (isNear(m, text)) { p.near++; return tell(p, 'near', '아깝다! 딱 한 글자 차이'); }
  p.miss++; tell(p, 'miss', '');
  say(r, chat);
}
function enter(s, m) {
  if (s.room) return;
  const name = clean(m.name, 10), token = clean(m.token, 40);
  if (!name || token.length < 8) return s.json({ t: 'err', text: '닉네임을 적어 주세요.' });
  let r;
  if (m.t === 'create') {
    if (rooms.size >= MAX_ROOMS) return s.json({ t: 'err', text: '지금은 방을 더 만들 수 없어요.' });
    r = createRoom();
  } else r = rooms.get(clean(m.code, 4).toUpperCase());
  if (!r) return s.json({ t: 'err', gone: true, text: '그런 방이 없어요. 방 코드를 확인해 주세요.' });
  let p = r.players.find(x => x.token === token);
  if (p) { if (p.sock && p.sock !== s) { p.sock.room = null; p.sock.end(); } }
  else {
    if (r.players.length >= MAX_PLAYERS) return s.json({ t: 'err', text: `방이 가득 찼어요. (최대 ${MAX_PLAYERS}명)` });
    let n = name, k = 2; while (r.players.some(x => x.name === n)) n = name.slice(0, 8) + k++;
    const look = Number.isInteger(m.look) && m.look >= 0 && m.look < 8 ? m.look : crypto.randomInt(8);
    p = { id: r.nextId++, name: n, token, look, score: 0, gain: 0, streak: 0, best: 0, near: 0, miss: 0, fast: 0, done: false, ready: false, fail: false };
    r.players.push(p);
    say(r, { kind: 'in', text: `${n} 등장!` });
  }
  p.sock = s; p.awayAt = 0; s.room = r; s.player = p; r.emptyAt = 0;
  if (!r.host) r.host = p.id;
  sync(r);
}
function leave(s, forGood) {
  const r = s.room, p = s.player; s.room = s.player = null;
  if (!r || p.sock !== s) return;
  p.sock = null; p.awayAt = Date.now();
  if (forGood) { r.players = r.players.filter(x => x !== p); say(r, { kind: 'note', text: `${p.name} 님이 나갔어요.` }); if (r.host === p.id) passHost(r); }
  if (!online(r).length) r.emptyAt = Date.now();
  sync(r); checkLoad(r); checkDone(r);
}
function passHost(r) {
  const n = online(r)[0]; r.host = n ? n.id : null;
  if (n) say(r, { kind: 'note', text: `이제 ${n.name} 님이 방장이에요.` });
}
function dropAway(r) { r.players = r.players.filter(p => p.sock || Date.now() - p.awayAt < 20000); }
setInterval(() => {
  const now = Date.now();
  for (const r of rooms.values()) {
    if (r.emptyAt && now - r.emptyAt > 120000) { setPhase(r, 'gone'); rooms.delete(r.code); continue; }
    const h = r.players.find(p => p.id === r.host), n = r.players.length;
    if (r.phase === 'lobby') dropAway(r);
    const lost = (!h || (!h.sock && now - h.awayAt > 12000)) && online(r).length;
    if (lost) passHost(r);
    if (lost || n !== r.players.length) sync(r);
  }
}, 4000).unref();

/* ───────── 최소 웹소켓 ───────── */
const sockets = new Set();
class Sock {
  constructor(raw) {
    this.raw = raw; this.buf = Buffer.alloc(0); this.alive = true; this.tokens = 20; this.last = Date.now(); this.room = this.player = null;
    sockets.add(this); raw.setNoDelay(true);
    raw.on('data', d => this.read(d)); raw.on('error', () => raw.destroy()); raw.on('close', () => this.closed());
  }
  closed() { if (sockets.delete(this)) leave(this, false); }
  end() { this.frame(8, Buffer.alloc(0)); this.raw.end(); }
  json(o) { this.frame(1, Buffer.from(JSON.stringify(o))); }
  frame(op, data) {
    if (this.raw.destroyed || !this.raw.writable) return;
    const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : null;
    if (head) this.raw.write(Buffer.concat([head, data]));
  }
  read(d) {
    this.buf = Buffer.concat([this.buf, d]);
    while (this.buf.length >= 2) {
      const b = this.buf, fin = b[0] & 0x80, op = b[0] & 15; let n = b[1] & 127, at = 2;
      if (!(b[1] & 0x80) || !fin || n === 127) return this.raw.destroy();   // 짧은 메시지만 주고받는다
      if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); at = 4; }
      if (n > 4096) return this.raw.destroy();
      if (b.length < at + 4 + n) return;
      const key = b.subarray(at, at + 4), body = Buffer.from(b.subarray(at + 4, at + 4 + n));
      for (let i = 0; i < n; i++) body[i] ^= key[i & 3];
      this.buf = b.subarray(at + 4 + n);
      if (op === 8) { this.end(); return; }
      if (op === 9) this.frame(10, body); else if (op === 10) this.alive = true;
      else if (op === 1) {
        const now = Date.now(); this.tokens = Math.min(20, this.tokens + (now - this.last) / 150); this.last = now; this.alive = true;
        if (this.tokens < 1) continue; this.tokens--;
        let m; try { m = JSON.parse(body.toString('utf8')); } catch { continue; }
        try { handle(this, m); } catch (e) { console.error('처리 오류:', e); }
      }
    }
  }
}
setInterval(() => { for (const s of sockets) { if (!s.alive) { s.raw.destroy(); continue; } s.alive = false; s.frame(9, Buffer.alloc(0)); } }, 20000).unref();

/* ───────── 웹 ───────── */
const FILES = { '/': ['index.html', 'text/html'], '/style.css': ['style.css', 'text/css'], '/game.js': ['game.js', 'text/javascript'], '/art.js': ['art.js', 'text/javascript'], '/sound.js': ['sound.js', 'text/javascript'] };
const lanUrls = () => Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
  .map(a => a.address).sort((a, b) => b.startsWith('192.168.') - a.startsWith('192.168.')).map(a => `http://${a}:${PORT}`);
const server = http.createServer((q, s) => {
  const url = q.url.split('?')[0], send = (c, type, body) => { s.writeHead(c, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' }); s.end(body); };
  if (q.method !== 'GET' && q.method !== 'HEAD') return send(405, 'text/plain', '');
  if (url === '/invite') {     // 방장이 localhost 로 접속했을 때 친구에게 줄 주소
    const mine = /^(localhost|127\.0\.0\.1)(:|$)/.test(q.headers.host || '');
    return send(200, 'application/json', JSON.stringify({ base: publicUrl || (mine && HOST !== '127.0.0.1' && lanUrls()[0]) || '', open: !!publicUrl }));
  }
  if (url === '/movies-check' && ARG.has('--local')) return send(200, 'application/json', JSON.stringify(MOVIES));
  const f = FILES[url]; if (!f) return send(404, 'text/plain', '없는 페이지입니다.');
  fs.readFile(path.join(__dirname, 'public', f[0]), (e, b) => e ? send(500, 'text/plain', '') : send(200, f[1], b));
});
server.on('upgrade', (q, raw) => {
  const key = q.headers['sec-websocket-key'];
  if (q.url !== '/ws' || !key || sockets.size >= MAX_SOCKETS) return raw.destroy();
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  raw.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  new Sock(raw);
});
server.on('error', e => { if (e.code === 'EADDRINUSE' && PORT < 3010 && !ARG.has('--local')) { PORT++; server.listen(PORT, HOST); } else { console.error('서버를 열지 못했습니다:', e.message); process.exit(1); } });
server.on('listening', () => {
  console.log(`\n  귀로 보는 예고편  (문제 ${MOVIES.length}개)\n\n  내 컴퓨터        http://localhost:${PORT}`);
  if (HOST !== '127.0.0.1') for (const u of lanUrls()) console.log(`  같은 와이파이    ${u}`);
  console.log('\n  이 창을 닫으면 게임이 꺼집니다.\n');
  if (ARG.has('--public')) tunnel(); else openBrowser();
});
server.listen(PORT, HOST);

function openBrowser() { if (ARG.has('--open') && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}`], { stdio: 'ignore' }); }
let opened = false;
function tunnel() {
  console.log('  인터넷 초대 링크를 만드는 중...');
  const c = spawn('ssh', ['-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new', '-o', `UserKnownHostsFile="${path.join(__dirname, '.known_hosts')}"`,
    '-o', 'ServerAliveInterval=30', '-o', 'ExitOnForwardFailure=yes', '-R', `80:127.0.0.1:${PORT}`, 'nokey@localhost.run'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  const read = d => {
    log = (log + d).slice(-6000); const m = log.match(/https:\/\/[a-z0-9-]+\.lhr\.(?:life|rocks|pro)/g); const u = m && m[m.length - 1];
    if (u && u !== publicUrl) { publicUrl = u; console.log(`\n  인터넷 초대 주소  ${u}\n  (방을 만들면 게임 화면에 초대 링크가 나옵니다)\n`); }
    if (u && !opened) { opened = true; openBrowser(); }
  };
  c.stdout.on('data', read); c.stderr.on('data', read);
  c.on('error', e => console.log('  ssh 를 실행하지 못했습니다:', e.message));
  c.on('close', () => { publicUrl = ''; console.log('  인터넷 연결이 끊겼습니다. 10초 뒤 다시 시도합니다.' + (opened ? '' : '\n  ' + log.trim().split('\n').slice(-2).join('\n  '))); if (!opened) { opened = true; openBrowser(); } setTimeout(tunnel, 10000); });
  process.on('exit', () => c.kill());
}
