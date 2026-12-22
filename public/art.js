'use strict';
/* 간식 캐릭터 그림. 모두 이 파일의 고정값으로만 만든다. */
const INK = '#2b1640';
const S4 = `stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
const puff = (x, y, r, c = '#fff1bd') => `<path d="M${x - r} ${y}q-${r * .5}-${r} ${r * .5}-${r}q${r * .5}-${r * .8} ${r}-${r * .1}q${r * .9} 0 ${r * .5} ${r * .9}q${r * .2} ${r} -${r * .9} ${r * .8}q-${r * .9} ${r * .5} -${r * 1.1}-${r * .6}z" fill="${c}" ${S4}/>`;
const NAMES = ['팝콘', '콜라', '나초', '핫도그', '입장권', '슬레이트', '아이스크림', '쿠키'];
/* b: 몸, f: 얼굴 위치, h: 헤드폰 [반너비, 높이, 꼭대기], a: 팔 높이 */
const BODY = [
  { f: [50, 76], h: [27, 72, 22], a: 82, s: '#ffd9dd', b: `${puff(34, 42, 13)}${puff(66, 42, 13, '#ffe08a')}${puff(50, 32, 15)}${puff(50, 48, 14, '#ffe9a3')}<path d="M21 52h58l-7 50q-22 7-44 0z" fill="#fff" ${S4}/><path d="M23 54h11l4 49-9-1.500zM77 54H66l-4 49 9-1.500z" fill="#ff4256"/><path d="M21 52h58l-7 50q-22 7-44 0z" fill="none" ${S4}/>` },
  { f: [50, 66], h: [25, 62, 14], a: 74, b: `<path d="M54 28V8l14-4" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M54 28V8l14-4" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 34h48l-6 69q-18 6-36 0z" fill="#ff5468" ${S4}/><path d="M29 84h42l-1.5 13H30.500z" fill="#fff"/><path d="M33 40l3 34" stroke="#ffa3ad" stroke-width="5" stroke-linecap="round"/><rect x="21" y="25" width="58" height="12" rx="5" fill="#fff" ${S4}/>` },
  { f: [50, 74], h: [28, 68, 8], a: 84, b: `<path d="M41 18q9-14 18 0l32 70q5 14-9 14H18q-14 0-9-14z" fill="#ffb21f" ${S4}/><path d="M41 18q9-14 18 0l14 31q-4 9-9 1-5 14-10 2-5 7-9-1-6 12-11-1-4 4-7-1z" fill="#ffe45c"/><path d="M41 18q9-14 18 0l32 70q5 14-9 14H18q-14 0-9-14z" fill="none" ${S4}/><g fill="#e8860c"><circle cx="22" cy="90" r="3"/><circle cx="79" cy="89" r="3"/><circle cx="50" cy="96" r="2.5"/></g>` },
  { f: [50, 62], h: [24, 58, 4], a: 72, b: `<rect x="20" y="26" width="60" height="77" rx="26" fill="#ffc872" ${S4}/><rect x="31" y="7" width="38" height="92" rx="19" fill="#ec5a3c" ${S4}/><path d="M42 20q16 3 6 10t8 12" fill="none" stroke="#ffd93b" stroke-width="6" stroke-linecap="round"/>` },
  { f: [50, 68], h: [38, 64, 22], a: 78, b: `<path d="M14 32h72v22a9 9 0 0 0 0 18v30H14V72a9 9 0 0 0 0-18z" fill="#3ed6b0" ${S4}/><path d="M24 42h52v50H24z" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="6 5"/><path d="M50 14l5 10 11 1.5-8 8 2 11-10-5-10 5 2-11-8-8 11-1.500z" fill="#ffd93b" ${S4}/>` },
  { f: [50, 74], h: [38, 70, 20], a: 84, b: `<rect x="13" y="44" width="74" height="58" rx="9" fill="#4a86ff" ${S4}/><g transform="rotate(-9 15 42)"><rect x="13" y="25" width="75" height="17" rx="4" fill="#fff" ${S4}/><path d="M23 25h12l-9 17H14zM47 25h12l-9 17H38zM71 25h12l-9 17H62z" fill="${INK}"/></g>` },
  { f: [50, 48], h: [30, 46, 8], a: 68, b: `<path d="M27 62h46L54 102q-4 6-8 0z" fill="#f3a950" ${S4}/><path d="M36 64l20 26M50 64l10 14M64 64L45 90M50 64L40 78" stroke="#c9782a" stroke-width="3"/><path d="M20 58q-8-46 30-46t30 46q-2 12-11 5-6 11-13 1-7 11-14 0-7 9-12-1-8 6-10-5z" fill="#ff9ac4" ${S4}/><g stroke-width="4" stroke-linecap="round"><path d="M36 25l5-3" stroke="#fff"/><path d="M62 22l4 4" stroke="#ffe45c"/><path d="M50 18l1 5" stroke="#4ad4ff"/></g><circle cx="50" cy="10" r="7" fill="#ff4256" ${S4}/>` },
  { f: [50, 64], h: [41, 60, 14], a: 72, b: `<circle cx="50" cy="62" r="40" fill="#ff9d2e" ${S4}/><circle cx="50" cy="62" r="30" fill="#ffc266"/><g fill="${INK}"><circle cx="50" cy="35" r="6.5"/><circle cx="26" cy="47" r="5.5"/><circle cx="74" cy="47" r="5.5"/><circle cx="33" cy="90" r="5"/><circle cx="67" cy="90" r="5"/></g>` },
];
const eye = x => `<g class="eye"><circle cx="${x}" cy="0" r="7.5" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="${x + (x < 0 ? 1 : -1)}" cy="1" r="4.2" fill="${INK}"/><circle cx="${x + (x < 0 ? 2.5 : .5)}" cy="-1" r="1.6" fill="#fff"/></g>`;
const LINE = `fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`;
const FACE = {
  idle: `${eye(-11)}${eye(11)}<path d="M-5 10q5 6 10 0" ${LINE}/>`,
  listen: `<path d="M-17 0q6 6 12 0M5 0q6 6 12 0" ${LINE}/><ellipse cy="11" rx="3.5" ry="4" fill="${INK}"/>`,
  happy: `<path d="M-18 2q7-10 13 0M5 2q7-10 13 0" ${LINE}/><path d="M-9 7h18q-1 13-9 13t-9-13z" fill="#a3152f" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><path d="M-5 16q5-4 10 0-5 6-10 0z" fill="#ff8b98"/>`,
  sad: `<path d="M-18 1l10-5M18 1L8-4" ${LINE}/><path d="M-13 4v9M13 4v9" stroke="#4ad4ff" stroke-width="5" stroke-linecap="round"/><path d="M-6 14q6-8 12 0" ${LINE}/>`,
  think: `${eye(-11)}${eye(11)}<path d="M-19-11l11 2M19-13L8-10" ${LINE}/><path d="M-4 12h8" ${LINE}/>`,
};
function char(look, mood = 'idle', phones = false) {
  const c = BODY[look] || BODY[0], [fx, fy] = c.f, [w, hy, top] = c.h, up = mood === 'happy', a = c.a;
  const x0 = 50 - w, x1 = 50 + w;
  const arms = up ? `<path d="M${x0 + 2} ${a - 4}Q${x0 - 10} ${a - 14} ${x0 - 7} ${a - 30}M${x1 - 2} ${a - 4}Q${x1 + 10} ${a - 14} ${x1 + 7} ${a - 30}" ${LINE}/>`
    : `<path d="M${x0 + 2} ${a}Q${x0 - 9} ${a + 4} ${x0 - 8} ${a + 14}M${x1 - 2} ${a}Q${x1 + 9} ${a + 4} ${x1 + 8} ${a + 14}" ${LINE}/>`;
  const hp = phones ? `<path d="M${50 - w - 3} ${hy}C${50 - w - 3} ${top - 14} ${50 + w + 3} ${top - 14} ${50 + w + 3} ${hy}" fill="none" stroke="${INK}" stroke-width="12"/><path d="M${50 - w - 3} ${hy}C${50 - w - 3} ${top - 14} ${50 + w + 3} ${top - 14} ${50 + w + 3} ${hy}" fill="none" stroke="#fff" stroke-width="5"/><rect x="${50 - w - 11}" y="${hy - 11}" width="15" height="25" rx="7" fill="#ffd93b" ${S4}/><rect x="${50 + w - 4}" y="${hy - 11}" width="15" height="25" rx="7" fill="#ffd93b" ${S4}/>` : '';
  return `<svg class="char ${mood}" viewBox="-6 -10 112 124" aria-hidden="true"><g class="body"><path d="M39 100v9M61 100v9" stroke="${INK}" stroke-width="5"/><path d="M29 110q0-6 7-6h7v6zM71 110q0-6-7-6h-7v6z" fill="#fff" ${S4}/>${arms}${c.b}<g transform="translate(${fx} ${fy})"><circle cx="-19" cy="8" r="4.5" fill="#ff7d8f" opacity=".7"/><circle cx="19" cy="8" r="4.5" fill="#ff7d8f" opacity=".7"/>${FACE[mood] || FACE.idle}</g>${hp}</g></svg>`;
}
const svg = (box, d) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${d}</svg>`;
const ICON = {
  crown: svg(40, `<path d="M5 31L3 11l10 8 7-13 7 13 10-8-2 20z" fill="#ffd93b" ${S4}/>`),
  gear: svg(40, `<path d="M17 3h6l1 5 4 2 5-3 4 5-3 4 1 4 4 2-2 6-5 0-3 4 1 5-6 2-3-4h-4l-4 4-5-3 1-5-3-4-5-1-1-6 5-2 1-5-3-4 5-4 4 3 4-2z" fill="#fff" ${S4}/><circle cx="20" cy="20" r="6" fill="#23b5e8" ${S4}/>`),
  plus: svg(40, `<path d="M20 9v22M9 20h22" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>`),
  check: svg(40, `<path d="M8 21l8 8 16-18" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`),
  prev: svg(40, `<path d="M25 8L12 20l13 12" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`),
  next: svg(40, `<path d="M15 8l13 12-13 12" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`),
  dice: svg(40, `<rect x="6" y="6" width="28" height="28" rx="7" fill="#fff" ${S4}/><g fill="${INK}"><circle cx="14" cy="14" r="2.8"/><circle cx="26" cy="14" r="2.8"/><circle cx="20" cy="20" r="2.8"/><circle cx="14" cy="26" r="2.8"/><circle cx="26" cy="26" r="2.8"/></g>`),
  link: svg(40, `<path d="M17 23l6-6M18 12l3-3a7 7 0 0 1 10 10l-3 3M22 28l-3 3a7 7 0 0 1-10-10l3-3" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`),
  note: svg(40, `<path d="M14 31V9l18-4v21" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><ellipse cx="10" cy="31" rx="6" ry="5" fill="#ffd93b" ${S4}/><ellipse cx="28" cy="27" rx="6" ry="5" fill="#ffd93b" ${S4}/>`),
  corn: svg(40, puff(19, 22, 12)),
  fast: svg(40, `<path d="M23 3L8 23h10l-3 14 16-21H21z" fill="#ffd93b" ${S4}/>`),
  streak: svg(40, `<path d="M20 3q3 8 9 13 6 9-1 17-8 6-16 0-7-7-2-16 3 4 5 4 1-10 5-18z" fill="#ff6a2b" ${S4}/><path d="M20 21q7 7 3 12-3 2-6 0-4-5 3-12z" fill="#ffe45c"/>`),
  near: svg(40, `<circle cx="20" cy="20" r="16" fill="#fff" ${S4}/><circle cx="20" cy="20" r="9" fill="#ff4d5e" ${S4}/><path d="M29 11l8-8" ${LINE}/><circle cx="29" cy="11" r="3" fill="${INK}"/>`),
  miss: svg(40, `<path d="M4 7h32v20H20l-9 9v-9H4z" fill="#fff" ${S4}/><path d="M12 14h16M12 20h10" ${LINE}/>`),
};
const EMO = [['ㅋㅋㅋ', '#ffd93b'], ['대박!', '#ff7a45'], ['헐…', '#6fd3ff'], ['아깝다', '#ff9ac4'], ['천재?', '#5fe0a5'], ['빨리~', '#fff']];
