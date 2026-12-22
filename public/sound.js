'use strict';
/* 효과음과 배경음은 파일 없이 브라우저에서 바로 만든다. */
const Snd = (() => {
  let ac, fx, bg, timer = 0, step = 0, at = 0, want = false, lvFx = .7, lvBg = .5;
  function wake() {
    if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); fx = ac.createGain(); bg = ac.createGain(); fx.connect(ac.destination); bg.connect(ac.destination); level(); }
    if (ac.state === 'suspended') ac.resume();
    if (want && !timer) loop();
  }
  function level(f = lvFx, b = lvBg) { lvFx = f; lvBg = b; if (ac) { fx.gain.value = f * .5; bg.gain.value = b * .16; } }
  function tone(out, f, t, d, type = 'triangle', v = .5, to) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .02);
  }
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  const seq = (ns, gap, d, type, v) => ns.forEach((n, i) => tone(fx, hz(n), ac.currentTime + i * gap, d, type, v));
  const FX = {
    tap: () => tone(fx, 520, ac.currentTime, .07, 'triangle', .4, 760), move: () => tone(fx, 700, ac.currentTime, .06, 'sine', .4, 980),
    pop: () => tone(fx, 260, ac.currentTime, .13, 'sine', .7, 820), out: () => tone(fx, 500, ac.currentTime, .16, 'sine', .4, 200),
    count: () => seq([72], 0, .16, 'square', .2), go: () => seq([84, 84], .001, .4, 'square', .16), tick: () => tone(fx, 1300, ac.currentTime, .035, 'square', .1),
    right: () => seq([72, 76, 79, 84], .07, .3, 'triangle', .5), other: () => seq([79, 84], .08, .14, 'sine', .22),
    miss: () => tone(fx, 210, ac.currentTime, .18, 'sawtooth', .16, 120), near: () => seq([67, 71], .09, .14, 'triangle', .4),
    wrong: () => seq([64, 60, 55], .13, .24, 'triangle', .4), round: () => seq([60, 67, 72], .08, .16, 'square', .14),
    end: () => seq([72, 72, 72, 76, 79, 76, 79, 84], .13, .3, 'triangle', .5), emo: () => tone(fx, 640, ac.currentTime, .08, 'sine', .35, 1100),
  };
  const BASS = [48, 45, 53, 55], TUNE = [76, 0, 79, 0, 84, 0, 79, 76, 72, 0, 76, 0, 81, 0, 76, 72, 77, 0, 81, 0, 84, 0, 81, 77, 79, 0, 83, 0, 86, 83, 79, 74];
  function loop() {
    at = ac.currentTime + .08; step = 0;
    timer = setInterval(() => {
      if (at < ac.currentTime) at = ac.currentTime + .05;
      while (at < ac.currentTime + .25) {
        const i = step % 32, b = BASS[i >> 3], n = TUNE[i];
        if (i % 4 === 0) tone(bg, hz(b), at, .26, 'triangle', .9); if (i % 4 === 2) { tone(bg, hz(b + 12), at, .1, 'triangle', .45); tone(bg, hz(b + 19), at, .1, 'triangle', .3); }
        if (n && (step >> 5) % 3 !== 2) tone(bg, hz(n), at, .2, 'square', .22);
        at += .155; step++;
      }
    }, 80);
  }
  return { wake, level, play: n => { if (ac && ac.state === 'running' && lvFx) FX[n](); },
    music: on => { want = on; if (on && ac && !timer) loop(); if (!on && timer) { clearInterval(timer); timer = 0; } } };
})();
