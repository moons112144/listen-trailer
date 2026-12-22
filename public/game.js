'use strict';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const body = document.body, store = (box, k, v) => { try { if (v === undefined) return box.getItem(k); v === null ? box.removeItem(k) : box.setItem(k, v); } catch { return null; } };
const PLAYING = ['load', 'count', 'play', 'reveal'];

let S = null, ws = null, room = '', deadline = 0, stateAt = 0, last = {}, testing = false, retry = 0, marks = [], busy = false;
let token = store(sessionStorage, 'token');
if (!token) { token = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); store(sessionStorage, 'token', token); }

/* ───────── 내 캐릭터 ───────── */
const A = ['졸린', '신난', '배고픈', '용감한', '수줍은', '엉뚱한', '빛나는', '춤추는', '느긋한', '시크한'];
const randomName = () => A[Math.floor(Math.random() * A.length)] + ' ' + NAMES[look];
let look = +(store(localStorage, 'look') ?? Math.floor(Math.random() * 8)); if (!(look >= 0 && look < 8)) look = 0;
let autoName = !store(localStorage, 'name');
$('name').value = store(localStorage, 'name') || randomName();
function showMe(d = 0) {
  look = (look + d + 8) % 8; store(localStorage, 'look', look); $('me').innerHTML = char(look, d ? 'happy' : 'idle');
  if (d) { if (autoName) $('name').value = randomName(); clearTimeout(showMe.t); showMe.t = setTimeout(() => $('me').innerHTML = char(look), 900); }
  const spots = [['.5rem', '-2.5rem'], ['27.5rem', '-2.5rem'], ['-1rem', '14.5rem'], ['29rem', '14.5rem']];
  $('crew').innerHTML = spots.map(([x, y], i) => { const s = char((look + 1 + i * 2 - (i > 2)) % 8, i % 2 ? 'idle' : 'listen', !(i % 2)); return s.replace('<svg', `<svg style="left:${x};top:${y}"`); }).join('');
}
const myName = () => $('name').value.trim();

/* ───────── 서버 연결 ───────── */
function connect(first) {
  const w = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  w.onopen = () => { retry = 0; $('net').classList.remove('show'); w.send(JSON.stringify(first)); };
  w.onmessage = e => { if (w === ws) receive(JSON.parse(e.data)); };
  w.onclose = () => {
    if (w !== ws) return; ws = null;
    if (!room) { if (busy) toast('서버에 연결하지 못했어요. 게임이 켜져 있는지 확인해 주세요.'); busy = false; return; }
    $('net').classList.add('show');
    setTimeout(() => room && !ws && connect({ t: 'join', code: room, name: myName(), look, token }), Math.min(5000, 600 * 2 ** retry++));
  };
}
const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
function enter(m) {
  if (busy) return; if (!myName()) $('name').value = randomName();
  if (!autoName) store(localStorage, 'name', myName());
  busy = true; makePlayer(); const w = ws; ws = null; if (w) w.close();
  connect({ ...m, name: myName(), look, token });
}
function goHome(text) {
  room = ''; S = null; last = {}; busy = false; test(false); store(sessionStorage, 'room', null);
  const w = ws; ws = null; if (w) w.close();
  history.replaceState(null, '', '/'); $('joinInvite').hidden = true; $('create').hidden = false; $('net').classList.remove('show');
  document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('crowd').replaceChildren(); $('cast').replaceChildren();
  scene('home'); body.dataset.phase = 'home'; body.className = ''; stopVideo(); Snd.music(true); if (text) toast(text);
}
function receive(m) {
  if (m.t === 'state') {
    S = m; stateAt = performance.now(); deadline = stateAt + m.remain;
    if (room !== m.code) { room = m.code; busy = false; store(sessionStorage, 'room', room); history.replaceState(null, '', '/?room=' + room); $('roomcode').textContent = room; loadInvite(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); }
    render();
  } else if (m.t === 'msg') message(m);
  else if (m.t === 'emo') { bubble(m.id, EMO[m.i][0], EMO[m.i][1]); Snd.play('emo'); }
  else if (m.t === 'err') { busy = false; if (room || m.gone) goHome(m.text); else toast(m.text); }
  else if (m.t === 'left') goHome();
}
function message(m) {
  if (m.kind === 'chat') return bubble(m.id, m.text);
  if (m.kind === 'good') { if (!S || m.id === S.me) return; Snd.play('other'); return toast(m.text); }
  if (m.kind === 'miss' || m.kind === 'near') { Snd.play(m.kind); const f = $('say'); f.classList.remove('bad'); void f.offsetWidth; f.classList.add('bad'); if (m.kind === 'near') toast(m.text, true); return; }
  if (m.kind === 'in') Snd.play('pop'); if (m.text) toast(m.text);
}
function toast(text, hot) { const p = el('p', hot ? 'hot' : '', text), t = $('toasts'); t.append(p); while (t.children.length > 2) t.firstChild.remove(); setTimeout(() => p.remove(), 2300); }
function bubble(id, text, color) {
  const box = document.querySelector(`.scene.on .pl[data-id="${id}"]`); if (!box) return;
  box.querySelector('.bub')?.remove(); const b = el('div', 'bub' + (color ? ' emo' : ''), text); if (color) b.style.setProperty('--c', color); box.append(b); setTimeout(() => b.remove(), color ? 1900 : 3200);
}

/* ───────── 예고편 재생 (유튜브 공식 플레이어) ───────── */
const SAMPLE = { id: 'aqz-KE-bpKQ', start: 30 };          // 소리 확인용 공개 영상
let yt = null, ytReady = false, made = false, now = null;   // now: { key, id, start, stage }
function makePlayer() {
  if (made) return; made = true;
  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player('player', { width: '100%', height: '100%', playerVars: { controls: 1, rel: 0, playsinline: 1, iv_load_policy: 3, origin: location.origin },
      events: { onReady: () => { ytReady = true; setVol(); video(); if (testing) playTest(); }, onStateChange: onState,
        onError: () => { if (now && now.stage === 'warm') { now.stage = 'bad'; send({ t: 'fail', key: now.key }); } } } });
  };
  const s = el('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.append(s);
}
const setVol = () => ytReady && yt.setVolume(+$('vol').value);
function stopVideo() { now = null; if (ytReady) yt.stopVideo(); }
function video() {
  if (!ytReady || !S) return;
  const v = S.video;
  if (!v) { if (now) stopVideo(); return; }
  if (!now || now.key !== v.key) {                          // 새 문제: 소리 없이 미리 받아 둔다
    now = { key: v.key, id: v.id, start: v.start, stage: 'warm' };
    yt.mute(); yt.loadVideoById({ videoId: v.id, startSeconds: v.start });
  }
  if (rolling() && now.stage === 'ready') roll();
}
const rolling = () => S && (S.phase === 'play' || S.phase === 'reveal');
function onState(e) {
  if (!now) return;
  if (e.data === 1 && now.stage === 'warm') {
    now.stage = 'ready'; yt.pauseVideo(); yt.seekTo(now.start, true); send({ t: 'ready', key: now.key });
    if (rolling()) roll();
  }
  if (e.data === 1 && now.stage === 'roll') $('unlock').classList.remove('show');
}
function roll() {                                          // 다 같이 재생 시작
  const n = now, late = S.video.elapsed + (performance.now() - stateAt) / 1000; n.stage = 'roll';
  if (late > 1.5) yt.seekTo(n.start + late, true);
  yt.unMute(); setVol(); yt.playVideo();
  setTimeout(() => { if (now === n && rolling() && (yt.getPlayerState() !== 1 || yt.isMuted())) $('unlock').classList.add('show'); }, 1800);
}
function playTest() { if (!ytReady) return; yt.loadVideoById({ videoId: SAMPLE.id, startSeconds: SAMPLE.start }); yt.unMute(); setVol(); }
function test(on) {
  if (testing === on) return; testing = on; body.classList.toggle('testing', on); document.querySelector('.tv').classList.toggle('open', on);
  Snd.music(!on && !(S && PLAYING.includes(S.phase))); if (on) playTest(); else if (ytReady && !now) yt.stopVideo();
}

/* ───────── 화면 ───────── */
function scene(id) { for (const s of document.querySelectorAll('.scene')) s.classList.toggle('on', s.id === id); }
function countUp(e, to) {
  const from = +e.dataset.v || 0; if (from === to && e.textContent) return; e.dataset.v = to; const t0 = performance.now();
  const f = t => { if (+e.dataset.v !== to) return; const k = Math.min(1, (t - t0) / 700); e.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)).toLocaleString(); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
}
function draw(e, l, mood, hp) { const k = l + mood + hp; if (e.dataset.k !== k) { e.dataset.k = k; e.innerHTML = char(l, mood, hp); } }
function person(p) {
  const e = el('div', 'pl'); e.dataset.id = p.id; const c = el('div', 'crown'), f = el('div', 'fire'); c.innerHTML = ICON.crown; f.innerHTML = ICON.streak; f.append(el('em'));
  const t = el('div', 'tag'); t.append(el('b', '', p.name), el('span')); e.append(c, el('div', 'who'), t, f); return e;
}
/* 참가자를 새로 그리지 않고 바뀐 것만 고친다. 순서가 바뀌면 미끄러지듯 자리를 옮긴다. */
function people(box, list, fn) {
  const old = new Map([...box.querySelectorAll('.pl')].map(e => [e.dataset.id, e])), pos = new Map([...old].map(([id, e]) => [id, e.getBoundingClientRect()]));
  const nodes = list.map(p => { const e = old.get(String(p.id)) || person(p); old.delete(String(p.id)); fn(e, p); return e; });
  old.forEach(e => e.remove());
  nodes.forEach((e, i) => { if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); });
  for (const e of nodes) { const a = pos.get(e.dataset.id); if (!a) continue; const b = e.getBoundingClientRect(), x = a.x - b.x, y = a.y - b.y; if (Math.abs(x) + Math.abs(y) > 4) e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.3,1.3,.6,1)' }); }
}

function render() {
  const p = S.phase, me = S.players.find(x => x.id === S.me), host = S.host === S.me, fresh = last.phase !== p || last.round !== S.round;
  const from = last.phase; last.phase = p; last.round = S.round;
  if (p !== 'lobby') test(false);
  body.dataset.phase = p; scene(p === 'lobby' ? 'lobby' : p === 'end' ? 'end' : 'play');
  $('skip').hidden = !host || !['play', 'reveal'].includes(p); $('skip').textContent = p === 'play' ? '정답 공개하기' : '다음 문제로';
  if (fresh && !testing) Snd.music(p === 'lobby' || p === 'end');
  if (p === 'lobby') lobby(host); else if (p === 'end') { if (fresh) ending(host); $('again').hidden = !host; $('againwait').hidden = host; } else play(p, me, host, fresh, from);
  tick(); video();
}
function lobby(host) {
  marks = []; const n = S.players.length + (S.players.length < 12), rem = parseFloat(getComputedStyle(document.documentElement).fontSize), W = $('crowd').clientWidth / rem, H = $('crowd').clientHeight / rem - 3;
  let w = 15; while (w > 5 && Math.ceil(n / Math.floor((W + .8) / (w + .8))) * (w * 1.11 + 4.6) > H + 1.4) w -= .25;   // 자리에 맞는 가장 큰 크기
  $('crowd').style.setProperty('--w', w + 'rem'); $('crowd').classList.toggle('small', w < 8);
  $('crowd').querySelector('.seat')?.remove();
  people($('crowd'), S.players, (e, x) => { e.className = 'pl' + (x.id === S.me ? ' me' : '') + (x.id === S.host ? ' host' : '') + (x.on ? '' : ' off'); draw(e.querySelector('.who'), x.look, 'idle', false); });
  if (S.players.length < 12) { const s = el('button', 'seat'); s.type = 'button'; s.innerHTML = ICON.plus; s.append(el('span', '', '친구 초대')); s.onclick = copy; $('crowd').append(s); }
  $('settings').classList.toggle('locked', !host);
  for (const g of document.querySelectorAll('[data-set]')) for (const b of g.children) { const on = S.set[g.dataset.set] === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.disabled = !host; }
  for (const s of document.querySelectorAll('.step')) { const l = s.dataset.list.split(',').map(Number), i = l.indexOf(S.set[s.dataset.step]); s.children[1].textContent = l[i] + (s.dataset.step === 'clip' ? '초 듣기' : '문제'); s.children[0].disabled = !host || i === 0; s.children[2].disabled = !host || i === l.length - 1; }
  $('start').hidden = !host; $('wait').hidden = host;
}
function play(p, me, host, fresh, from) {
  document.querySelector('.tv').classList.toggle('open', p === 'reveal'); if (p !== 'play' && p !== 'reveal') $('unlock').classList.remove('show');
  $('roundno').textContent = `${S.round} / ${S.total}`; countUp($('myscore'), me.score);
  if (p === 'reveal' && fresh) marks[S.round - 1] = me.gain ? 'o' : 'x';
  $('dots').replaceChildren(...Array.from({ length: S.total }, (_, i) => el('i', i === S.round - 1 && p !== 'reveal' ? 'now' : marks[i] || '')));
  if (fresh) {
    $('banner').textContent = ''; if (p === 'load') { $('banner').append(`${S.round}번째 예고편`, el('small', '', S.round === S.total ? '마지막 문제!' : '귀 쫑긋 준비…')); $('banner').style.animation = 'none'; void $('banner').offsetWidth; $('banner').style.animation = ''; Snd.play('round'); }
    if (p !== 'count') $('count').textContent = ''; last.n = null;
    if (p === 'play' && from === 'count') Snd.play('go');
  }
  draw($('listener'), me.look, 'listen', true);

  // 글자 칸: 초성 힌트가 오기 전에는 글자 수도 보이지 않는다
  const shown = p === 'reveal' ? S.answer.title : p === 'play' ? S.hint : '';
  if (last.shown !== shown + S.solved + p) { slots(shown, last.word || '', p === 'reveal' ? !!me.gain : S.solved); last.shown = shown + S.solved + p; last.word = shown; }
  const guess = p === 'play' && !me.done;
  $('text').placeholder = guess ? '영화 제목은?' : p === 'play' ? '맞힌 사람끼리 수다 떨기' : '채팅하기'; $('send').textContent = guess ? '정답!' : '보내기';
  if (guess && fresh && matchMedia('(pointer:fine)').matches && !document.querySelector('dialog[open]')) $('text').focus();
  if (me.done && p === 'play' && last.cheer !== S.round) { last.cheer = S.round; Snd.play('right'); stamp('정답!', 'good', me.gain); confetti(60); }

  // 참가자
  const list = p === 'reveal' || !last.order ? [...S.players].sort((a, b) => b.score - a.score || a.id - b.id) : [...S.players].sort((a, b) => (last.order.indexOf(a.id) + 1 || 99) - (last.order.indexOf(b.id) + 1 || 99));
  if (p === 'reveal' || !last.order) last.order = list.map(x => x.id);
  const n = list.length, best = Math.max(...list.map(x => x.score)), top = list.filter(x => x.score === best).length <= 3 ? best : 0;   // 동점이 많으면 왕관을 아낀다
  $('cast').style.setProperty('--w', n <= 4 ? '8.8rem' : n <= 5 ? '7rem' : n <= 6 ? '5.8rem' : '5.7rem'); $('cast').style.setProperty('--row', n <= 4 ? '6.4rem' : n <= 6 ? '4.4rem' : n <= 8 ? '3.3rem' : '2.1rem'); body.classList.toggle('crowded', n > 6);
  people($('cast'), list, (e, x) => {
    const st = x.done; e.className = `pl ${x.id === S.me ? 'me ' : ''}${x.on ? '' : 'off '}${st ? 'is-' + st : ''}${top && x.score === top ? ' first' : ''}${x.streak > 1 && p !== 'play' ? ' streaky' : ''}`;
    draw(e.querySelector('.who'), x.look, st === 'right' ? 'happy' : st === 'wrong' ? 'sad' : p === 'play' ? 'listen' : 'idle', p === 'play' && !st); e.querySelector('.fire em').textContent = x.streak;
    countUp(e.querySelector('.tag span'), x.score);
    if (x.gain && (e.dataset.g !== S.round + 'g') && (p === 'reveal' || p === 'play')) { e.dataset.g = S.round + 'g'; const g = el('div', 'gain', '+' + x.gain); e.append(g); setTimeout(() => g.remove(), 1900); }
  });
  if (p === 'reveal' && fresh && last.cheer !== S.round) {
    if (me.gain) { stamp('정답!', 'good', me.gain, me.streak); Snd.play('right'); confetti(90); } else { stamp('시간 끝!', 'bad'); Snd.play('wrong'); }
  }
}
function slots(text, before, solved) {
  const t = $('title'), n = [...text].length; t.className = (n > 13 ? 'long' : n > 8 ? 'mid' : '') + (solved ? ' solved' : ''); let i = 0, old = [...before];
  t.replaceChildren(...text.split(' ').filter(Boolean).map(w => { const s = el('span'); for (const c of w) { while ([...text][i] === ' ') i++; const mark = !/[\p{L}\p{N}○]/u.test(c), b = el('i', mark ? 'p' : c === '○' ? 'blank' : /[ㄱ-ㅎ]/.test(c) ? 'cho' : '', c === '○' ? '' : c); if (old[i] !== c || solved) { b.classList.add('new'); b.style.setProperty('--d', i * .04 + 's'); } i++; s.append(b); } return s; }));
}
function stamp(text, cls, gain, streak) {
  const s = $('stamp'); s.className = ''; s.textContent = text; if (gain) s.append(el('small', '', streak > 1 ? `${streak}연속! +${gain}` : `+${gain}`)); void s.offsetWidth; s.className = cls + ' go'; clearTimeout(stamp.t); stamp.t = setTimeout(() => s.className = '', 1750);
}
function ending(host) {
  last.order = null; const top = [...S.players].sort((a, b) => b.score - a.score || a.id - b.id), rank = x => 1 + top.filter(y => y.score > x.score).length, tie = top.length > 1 && top[0].score === top[1].score;
  $('winner').textContent = tie ? '공동 우승!' : `${top[0].name} 우승!`;
  const order = [top[1], top[0], top[2]].filter(Boolean);
  $('stand').replaceChildren(...order.map(x => {
    const r = rank(x), i = top.indexOf(x), e = person(x); e.querySelector('.tag').remove(); e.className = 'pl' + (r === 1 ? ' first' : '') + (x.id === S.me ? ' me' : ''); e.style.setProperty('--d', [.9, .5, .1][i] + 's');
    draw(e.querySelector('.who'), x.look, r < 3 ? 'happy' : 'idle', false); const b = el('div', 'box'); b.style.setProperty('--h', [15, 11.5, 9.5][Math.min(2, r - 1)] + 'rem'); b.style.setProperty('--c', ['#ffd93b', '#d7e6f2', '#ffb27a'][Math.min(2, r - 1)]); b.append(el('em', '', r), el('b', '', x.name), el('span', '', x.score.toLocaleString() + '점')); e.append(b); return e;
  }));
  $('rest').replaceChildren(...top.slice(3).map(x => el('li', '', `${rank(x)}등 ${x.name} · ${x.score.toLocaleString()}점`)));
  const T = { fast: '번개 귀', streak: '연속 정답왕', near: '아깝상', miss: '도전 정신상' };
  $('awards').replaceChildren(...S.awards.map((a, i) => { const d = el('div'), ic = el('i'); d.style.setProperty('--d', 1.4 + i * .25 + 's'); ic.innerHTML = ICON[a.id]; d.append(ic, el('b', '', `${T[a.id]} ${a.name}`), el('span', '', a.text)); return d; }));
  $('history').replaceChildren(...S.history.map(h => { const li = el('li'), a = el('a'); a.append(el('span', '', h.title), el('span', '', h.year)); a.href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(h.id); a.target = '_blank'; a.rel = 'noopener'; li.append(a); return li; }));
  Snd.play('end'); setTimeout(() => S && S.phase === 'end' && confetti(200), 1100);
}
function tick() {
  if (!S || !PLAYING.includes(S.phase)) return;
  const left = Math.max(0, deadline - performance.now()), p = S.phase, sec = Math.ceil(left / 1000), hurry = p === 'play' && left < 5200;
  $('fill').style.transform = `scaleX(${p === 'play' || p === 'reveal' ? left / (S.length || 1) : 1})`; $('sec').textContent = p === 'play' ? sec : ''; body.classList.toggle('hurry', hurry);
  if (p === 'play' && hurry && last.sec !== sec && sec > 0) { last.sec = sec; Snd.play('tick'); }
  if (p === 'count') { const n = Math.min(3, Math.ceil(left / 800)); if (n && last.n !== n) { last.n = n; const c = $('count'); c.textContent = n; c.className = ''; void c.offsetWidth; c.className = 'hit'; Snd.play('count'); } }
}
setInterval(tick, 80);
addEventListener('resize', () => S && S.phase === 'lobby' && render());

/* 색종이 */
let bits = [], fly = 0;
function confetti(n) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; const c = $('confetti'), W = c.width = innerWidth, H = c.height = innerHeight, u = Math.min(W, H) / 40;
  for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; bits.push({ x: W / 2 + s * W * .42, y: H * .72, vx: -s * (Math.random() * .75 + .1) * W / 55, vy: -(Math.random() * .7 + .5) * H / 38, r: Math.random() * 6, w: u * (Math.random() * .6 + .5), c: ['#ffd93b', '#ff4256', '#22c56e', '#fff', '#ff9ac4', '#6fd3ff'][i % 6], t: 0 }); }
  if (!fly) fly = requestAnimationFrame(function f() {
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); bits = bits.filter(b => b.y < c.height + 40 && b.t++ < 260);
    for (const b of bits) { b.x += b.vx; b.y += b.vy; b.vy += c.height / 2600; b.vx *= .985; b.r += .13; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.r * 1.7)); g.fillStyle = b.c; g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.rect(-b.w, -b.w * .6, b.w * 2, b.w * 1.2); g.fill(); g.stroke(); g.restore(); }
    fly = bits.length ? requestAnimationFrame(f) : 0;
  });
}

/* ───────── 초대 ───────── */
let invite = { url: '', tip: '' };
async function loadInvite() {
  let base = location.origin, tip = '친구에게 붙여넣기만 하면 돼요'; const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  try { const r = await (await fetch('/invite')).json(); if (r.base) base = r.base; if (local && !r.open) tip = r.base ? '같은 와이파이 친구만 들어올 수 있어요' : '지금은 이 컴퓨터에서만 열려요'; } catch { }
  invite = { url: `${base}/?room=${room}`, tip };
}
async function copy() {
  await loadInvite(); let ok = false; try { await navigator.clipboard.writeText(invite.url); ok = true; } catch { const t = el('textarea'); t.value = invite.url; body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch { } t.remove(); }
  toast(ok ? '초대 링크 복사 완료!' : invite.url, true); toast(invite.tip);
}

/* ───────── 버튼 ───────── */
document.querySelector('.logo').innerHTML = [['귀', '로', ' ', '보', '는'], ['예', '고', '편']].map((l, j) => '<span aria-hidden="true">' + l.map((c, i) => c === ' ' ? '<i style="width:2rem"></i>' : `<b style="--r:${[-7, 4, 0, -4, 7][i]}deg;--y:${[.9, 0, 0, 0, .9][i] * (j ? .5 : 1)}rem;--d:${(j * 4 + i) * .07}s">${c}</b>`).join('') + '</span>').join('');
for (const [id, i] of [['lookPrev', 'prev'], ['lookNext', 'next'], ['dice', 'dice'], ['gear', 'gear']]) $(id).innerHTML = ICON[i];
$('copy').innerHTML = ICON.link + '<span>초대</span>'; document.querySelector('.score i').innerHTML = ICON.crown;
document.querySelectorAll('.ears span').forEach(e => e.innerHTML = ICON.note);
$('corns').innerHTML = Array.from({ length: 9 }, (_, i) => ICON.corn.replace('<svg', `<svg style="left:${(i * 37 + 6) % 100}%;width:${2.6 + i % 3 * 1.1}rem;animation-duration:${13 + i * 5 % 11}s;animation-delay:-${i * 3.7}s"`)).join('');
$('emos').append(...EMO.map(([t, c], i) => { const b = el('button', '', t); b.type = 'button'; b.style.setProperty('--c', c); b.onclick = () => { if (performance.now() - (copy.e || 0) < 500) return; copy.e = performance.now(); send({ t: 'emo', i }); }; return b; }));
document.querySelectorAll('.step').forEach(s => [0, 2].forEach(k => { const b = s.children[k]; b.innerHTML = ICON[k ? 'next' : 'prev']; b.onclick = () => { const l = s.dataset.list.split(',').map(Number), v = l[l.indexOf(S.set[s.dataset.step]) + k - 1]; if (v) send({ t: 'settings', set: { [s.dataset.step]: v } }); }; }));
document.querySelectorAll('[data-set] button').forEach(b => b.onclick = () => send({ t: 'settings', set: { [b.parentElement.dataset.set]: b.dataset.v } }));

addEventListener('pointerdown', () => Snd.wake()); addEventListener('keydown', () => Snd.wake());
addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.closest('#emos')) Snd.play(b.closest('.arrow,.step,.chips') ? 'move' : 'tap'); if (e.target.closest('[data-close]') || e.target.matches('dialog')) e.target.closest('dialog').close(); });
$('lookPrev').onclick = () => showMe(-1); $('lookNext').onclick = () => showMe(1);
$('name').oninput = () => { autoName = false; }; $('name').onfocus = () => $('name').select(); $('dice').onclick = () => { autoName = true; store(localStorage, 'name', null); $('name').value = randomName(); };
$('create').onclick = () => enter({ t: 'create' }); $('homeform').onsubmit = e => { e.preventDefault(); if (asked && !$('joinInvite').hidden) enter({ t: 'join', code: asked }); else enter({ t: 'create' }); };
$('openCode').onclick = () => { $('code').value = ''; $('codebox').showModal(); $('code').focus(); };
$('code').oninput = () => { $('code').value = $('code').value.replace(/\D/g, ''); if ($('code').value.length === 4) $('codeform').requestSubmit(); };
$('codeform').onsubmit = e => { e.preventDefault(); if ($('code').value.length === 4) enter({ t: 'join', code: $('code').value }); };
$('copy').onclick = copy; $('test').onclick = () => test(true); $('testdone').onclick = () => test(false);
$('start').onclick = () => send({ t: 'start' }); $('again').onclick = () => send({ t: 'again' }); $('films').onclick = () => $('filmbox').showModal();
$('unlock').onclick = () => { yt.unMute(); setVol(); yt.playVideo(); $('unlock').classList.remove('show'); };
$('gear').onclick = () => { $('leave').hidden = !S; $('skip').hidden = $('skip').hidden || !S; $('setbox').showModal(); };
$('skip').onclick = () => { send({ t: 'skip' }); $('setbox').close(); };
$('leave').onclick = () => { if (ws && ws.readyState === 1) send({ t: 'leave' }); else goHome(); };
for (const [id, d] of [['vol', 70], ['volfx', 70], ['volbg', 50]]) { $(id).value = store(localStorage, id) ?? d; $(id).oninput = () => { store(localStorage, id, $(id).value); setVol(); Snd.level($('volfx').value / 100, $('volbg').value / 100); }; }
$('volfx').onchange = () => Snd.play('tap'); Snd.level($('volfx').value / 100, $('volbg').value / 100);
$('say').onsubmit = e => { e.preventDefault(); setTimeout(() => { const t = $('text').value.trim(); $('text').value = ''; if (t) send({ t: 'say', text: t }); }, 0); };
if (window.visualViewport) { const f = () => { const v = visualViewport, kb = document.activeElement === $('text') && v.height < innerHeight * .78; body.classList.toggle('kb', kb); body.style.setProperty('--vh', kb ? v.height + 'px' : '100dvh'); if (kb) scrollTo(0, 0); }; visualViewport.addEventListener('resize', f); $('text').addEventListener('blur', f); }

showMe(); scene('home'); Snd.music(true); $('skip').hidden = true;
const asked = (new URLSearchParams(location.search).get('room') || '').replace(/\D/g, '').slice(0, 4);
if (asked.length === 4) { $('joinInvite').hidden = false; $('joinInvite').textContent = `${asked}번 방 입장!`; $('create').hidden = true; }
if (asked && store(sessionStorage, 'room') === asked) enter({ t: 'join', code: asked });   // 새로고침해도 자리 유지
