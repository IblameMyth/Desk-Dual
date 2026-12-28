/* Sound effects generated with the Web Audio API (no audio files, nothing copyrighted). */
import { settings } from './settings.js';

let ctx = null;
let master = null;
let noiseBuf = null;
let slideGain = null;

function ensure() {
  if (!settings.sound) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Real objects ring at several unrelated pitches that die away at different speeds.
// Each sound is rendered once from [frequency, decay seconds, level] modes plus a contact click.
const cache = {};
function render(c, name, modes, click, clickDecay) {
  const key = name + c.sampleRate;
  if (cache[key]) return cache[key];
  const rate = c.sampleRate, len = Math.ceil(rate * Math.max(.05, ...modes.map((m) => m[1] * 6)));
  const buf = c.createBuffer(1, len, rate), d = buf.getChannelData(0);
  let prev = 0, peak = 0;
  for (let i = 0; i < len; i++) {
    const t = i / rate, white = Math.random() * 2 - 1;
    let v = (white - prev) * click * Math.exp(-t / clickDecay); prev = white;
    for (const [f, decay, a] of modes) v += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / decay);
    d[i] = v * Math.min(1, i / (rate * .0004));
    peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let i = 0; i < len; i++) d[i] /= peak || 1;
  return (cache[key] = buf);
}

const SOUNDS = {
  clack: [[[1850, .009, 1], [2930, .006, .7], [4700, .003, .45], [690, .014, .35]], .9, .0012], // hollow plastic pens
  desk: [[[145, .035, 1], [310, .022, .5], [640, .009, .2]], .25, .002], // wood
  tick: [[[2400, .004, 1], [1200, .006, .5]], .5, .001],
  bell: [[[830, .5, 1], [1672, .34, .55], [2290, .24, .35], [3420, .12, .2]], .15, .002],
  chime: [[[1046, .16, 1], [2093, .06, .25], [3140, .03, .1]], 0, .001], // soft mallet note
  clap: [[[1150, .006, .5], [1900, .004, .3]], 1, .007],
};

/** Play one named impact. rate shifts pitch, vary adds natural variation between hits. */
export function strike(name, { vol = .3, rate = 1, delay = 0, vary = .05, context, dest } = {}) {
  const c = context || ensure();
  if (!c) return;
  const src = c.createBufferSource(), g = c.createGain();
  src.buffer = render(c, name, ...SOUNDS[name]);
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
  g.gain.value = vol;
  src.connect(g).connect(dest || master);
  src.start(c.currentTime + delay);
}

// soft filtered air or friction, fading in and out
function noise({ dur, vol, freq, to, delay = 0, q = .8 }) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime + delay;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noiseBuf; src.loop = true;
  f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * .25);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * .5);
  src.stop(t + dur + .03);
}
const notes = (list, gap, vol = .22) => list.forEach((n, i) => strike('chime', { vol, rate: 2 ** (n / 12), delay: i * gap, vary: 0 }));

export const audio = {
  /** Call from a user gesture so mobile browsers allow audio. */
  unlock() { ensure(); },
  click() { strike('tick', { vol: .14 }); },
  flick(power) { // fingertip snapping against the barrel
    strike('clack', { vol: .12 + power * .25, rate: .8 });
    noise({ dur: .08, vol: .03 + power * .07, freq: 2200, to: 900 });
  },
  hit(speed) { const s = Math.min(speed / 18, 1); strike('clack', { vol: .08 + s * .45, rate: .9 + s * .15 }); },
  fall() { // drops off the desk: two or three bounces on the floor
    [[.28, .4], [.45, .2], [.55, .1]].forEach(([delay, vol]) => { strike('clack', { vol, delay, rate: .85 }); strike('desk', { vol: vol * .7, delay }); });
  },
  roundWin() { notes([0, 4, 7], .11); },
  matchWin() { notes([0, 4, 7, 12, 7, 12], .13, .26); },
  whoosh() { noise({ dur: .28, vol: .07, freq: 400, to: 1600 }); },
  sparkle() { notes([12, 16, 19, 24], .06, .07); },
  thud() { strike('desk', { vol: .3 }); },
  bell() { strike('bell', { vol: .2, vary: 0 }); },
  chalk() { noise({ dur: .12, vol: .04, freq: 2600, q: 1.2 }); strike('tick', { vol: .06, rate: .7 }); },
  reveal() { notes([-5, 2], .12, .16); },
  vote() { strike('tick', { vol: .18, rate: .65 }); },
  page() { noise({ dur: .2, vol: .05, freq: 3000, to: 1500, q: .5 }); },
  lose() { notes([0, -3, -7], .18, .18); },
  /** Quiet scratchy loop whose volume follows the pen speed (level 0..1). */
  slide(level) {
    if (!ctx) return;
    if (!slideGain) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      slideGain = ctx.createGain();
      slideGain.gain.value = 0;
      src.connect(f).connect(slideGain).connect(master);
      src.start();
    }
    slideGain.gain.setTargetAtTime(settings.sound ? level * 0.05 : 0, ctx.currentTime, 0.06);
  },
};
