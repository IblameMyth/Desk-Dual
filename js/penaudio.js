/* Pen Fight sounds: plastic clacks, desk knocks, a school bell, applause and a quiet fan. */
import { audio as base, strike } from './audio.js';
import { settings } from './settings.js';

let ctx, out, hiss, last = 0;
function ready() {
  if (!settings.sound) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
const play = (name, o) => { if (ready()) strike(name, { ...o, context: ctx, dest: out }); };

// very quiet ceiling fan, silent when sound is switched off
function fan() {
  hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = hiss; src.loop = true;
  const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 220;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(low).connect(g).connect(out);
  src.start();
  setInterval(() => g.gain.setTargetAtTime(settings.sound && !document.hidden ? .018 : 0, ctx.currentTime, .3), 500);
}
// applause: many separate hand claps, swelling then thinning out
function applause(size) {
  for (let i = 0; i < 70 * size; i++) {
    const t = (Math.random() + Math.random()) * .9 * size;
    play('clap', { vol: .03 + Math.random() * .07, delay: .2 + t, rate: .8 + Math.random() * .5 });
  }
}

// Per pen: [main Hz, ring seconds, overtone ratio, contact noise]. Kept high: low tones sound like wood.
const PROFILE = {
  starter: [2700, .0035, 1.7, 1.1],
  pen1: [3300, .0040, 1.37, 1.2],
  pen2: [3900, .0030, 1.29, 1.3],
  pen3: [2900, .0055, 1.61, 1.0],
  pen4: [4400, .0045, 1.21, .9],
  pen5: [4100, .0050, 1.33, .95],
  pen6: [5200, .016, 1.47, .7],
  pen7: [2500, .0065, 1.83, 1.1],
  pen8: [4700, .040, 1.59, .5],
  pen9: [5600, .032, 1.41, .55],
  pen10: [6100, .055, 1.54, .45],
};
const buffers = {}, files = {};
let pens = ['starter', 'starter'];

function synth(id) {
  if (buffers[id]) return buffers[id];
  const [f, decay, ratio, grit] = PROFILE[id] || PROFILE.starter;
  const rate = ctx.sampleRate, len = Math.ceil(rate * Math.max(.04, decay * 6));
  const buf = ctx.createBuffer(1, len, rate), d = buf.getChannelData(0);
  const modes = [[f, decay, .7], [f * ratio, decay * .7, .5], [f * ratio * ratio, decay * .5, .3]];
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / rate, white = Math.random() * 2 - 1;
    const t2 = t - .011;
    let v = (white - prev) * grit * (Math.exp(-t / .0008) + (t2 > 0 ? .4 * Math.exp(-t2 / .0006) : 0)); prev = white;
    for (const [hz, dc, amp] of modes) v += amp * Math.sin(2 * Math.PI * hz * t) * (Math.exp(-t / dc) + (t2 > 0 ? .35 * Math.exp(-t2 / dc) : 0));
    d[i] = v * .4 * Math.min(1, i / (rate * .0003));
  }
  return (buffers[id] = buf);
}

// A real recording at assets/sounds/<pen id>.mp3 replaces the generated sound.
function loadRecording(id) {
  if (id in files || !ready()) return;
  files[id] = null;
  fetch(`assets/sounds/${id}.mp3`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
    .then((data) => ctx.decodeAudioData(data))
    .then((buf) => { files[id] = buf; })
    .catch(() => {});
}

function penSound(id, vol, delay = 0) {
  if (!ready()) return;
  loadRecording(id);
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = files[id] || synth(id);
  src.playbackRate.value = .96 + Math.random() * .08;
  g.gain.value = vol;
  src.connect(g).connect(out);
  src.start(ctx.currentTime + delay);
}

export const audio = {
  setPens(a, b) { pens = [a, b]; pens.forEach(loadRecording); },
  ...base,
  unlock() { if (ready() && !hiss) fan(); },
  click() { play('tick', { vol: .14 }); },
  flick(power, id = pens[0]) { penSound(id, .2 + power * .35); },
  hit(speed) { // one crisp clack per contact, louder and brighter when harder
    if (!ready() || ctx.currentTime - last < .045) return;
    last = ctx.currentTime;
    const s = Math.min(speed / 15, 1);
    pens.forEach((id, i) => penSound(id, .05 + s ** 1.3 * .45, i * .004));
  },
  thud() {},
  fall() { [[.28, .45], [.46, .24], [.57, .12]].forEach(([delay, vol]) => penSound(pens[0], vol, delay)); },
  bell() { for (let i = 0; i < 6; i++) play('bell', { vol: .16, delay: i * .1, vary: .003 }); },
  roundWin() { base.roundWin(); applause(1); },
  matchWin() { base.matchWin(); applause(1.8); },
};
