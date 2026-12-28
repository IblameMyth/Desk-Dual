/*
 * Game controller: two pens, alternating flicks, fall-off-the-desk scoring,
 * best-of-5 matches, AI opponent or local 2-player.
 *
 * Phases: 'aim' (a player may flick) -> 'move' (pens sliding) -> back to 'aim' with the
 * other player, or 'roundEnd' when a pen has left the desk.
 */
import * as ui from './ui.js';
import { FlickInput } from './input.js';
import { createDeskRenderer } from './render3d.js';
import { settings, vibrate } from './settings.js';
import { audio } from './penaudio.js';
import { AI_BY_LEVEL, PEN_BY_ID, STARTER, loadProgress, completeLevel } from './pens.js';

const params = new URLSearchParams(location.search);
const MODE = params.get('mode') === 'friends' ? 'friends' : (params.get('mode') === 'local' ? 'local' : 'ai');
const LEVEL = Math.max(1, Math.min(10, Number.parseInt(params.get('level') || '1', 10) || 1));
const ONLINE = params.get('online');
let net = null;
const WIN_SCORE = 3; // best of 5
const FALL_DELAY_MS = 350; // let a falling pen visibly go before the round is called
const MAX_MOVE_MS = 12000; // safety net so a round can never hang
const AI_AIM_MS = 520; // how long the AI "pulls back" before it lets go

const hud = ui.createHud();
const stage = document.getElementById('stage');
const canvas = document.getElementById('desk');

const savedPlayerName = (() => { try { return (localStorage.getItem('deskduel.playerName') || '').trim(); } catch (_) { return ''; } })();
const players = [
  { id: 'p1', name: savedPlayerName || 'YOU', ai: false }, // online: replaced by the room's names once both join
  { id: 'p2', name: MODE === 'ai' ? AI_BY_LEVEL[LEVEL].name : 'PLAYER 2', ai: MODE === 'ai' },
];

function spawnFor(index, portrait) {
  // Use the exact two-player spawn lanes from Friends mode. Only the opponent's
  // decision-making differs in AI mode; starting positions and physics rules do not.
  if (portrait) {
    return index === 0
      ? { fx: 0.50, fy: 0.34, angle: 0 }
      : { fx: 0.50, fy: 0.66, angle: Math.PI };
  }
  return index === 0
    ? { fx: 0.50, fy: 0.30, angle: 0 }
    : { fx: 0.50, fy: 0.70, angle: Math.PI };
}

async function main() {
  if (!window.Matter) {
    hud.showFatal('The physics engine could not load. Check your internet connection and refresh the page.');
    return;
  }
  const [{ PhysicsWorld, CONFIG }, { planShot }] = await Promise.all([import('./physics.js'), import('./ai.js')]);
  // AI mode uses the same launch speed and physics as Friends mode.
  // Keep matchups fair by matching the AI pen's physical tier to the player's
  // equipped pen; AI level differences come from decision-making, not stronger stats.
  const renderer = createDeskRenderer(canvas);
  canvas.addEventListener('pen-model-loaded', () => { dirty = true; });

  let physics = null;
  let dirty = true;
  let phase = 'boot';
  let turn = 0;
  let round = 1;
  let scores = [0, 0];
  let stats = { rounds: 0, collisions: 0, strongest: 0 };
  let aiPlan = null;
  let fallAt = 0;
  let moveStart = 0;
  let endTimer = 0;
  let slideLevel = -1;

  const progress = loadProgress();
  if (MODE === 'ai' && LEVEL > progress.unlockedLevel) { location.replace('penfight.html?view=levels'); return; }
  let onlinePen = null; // online players may pick any of the 10 pens
  if (ONLINE) try { onlinePen = PEN_BY_ID[localStorage.getItem('deskduel.onlinePen')]; } catch (_) {}
  const playerPen = onlinePen || PEN_BY_ID[progress.equipped] || STARTER;
  const opponentPen = MODE === 'ai' ? PEN_BY_ID[AI_BY_LEVEL[LEVEL].penId] : STARTER;
  document.title = `Desk Duel - ${MODE === 'ai' ? `Level ${LEVEL} vs ${AI_BY_LEVEL[LEVEL].name}` : 'Local 2 player'}`;
  hud.setNames(players[0].name, players[1].name);

  // ---------- input ----------
  const input = new FlickInput({
    element: canvas,
    toWorld(e) {
      if (renderer.screenToWorld) return renderer.screenToWorld(e);
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) * physics.size.w) / r.width,
        y: ((e.clientY - r.top) * physics.size.h) / r.height,
      };
    },
    pick(pt) {
      if (phase !== 'aim' || players[turn].ai || (ONLINE && (!net?.ready || turn !== net.me))) return null; // only the player whose turn it is, never the CPU's pen
      const id = players[turn].id;
      return physics.penContains(id, pt, CONFIG.grabPadding) ? id : null;
    },
    onStart() {
      audio.unlock();
      document.body.classList.add('is-aiming');
    },
    onRelease({ penId, start, current }) {
      document.body.classList.remove('is-aiming');
      if (phase !== 'aim' || (ONLINE && tickClock())) return;
      const result = physics.flick(penId, start, { x: start.x - current.x, y: start.y - current.y });
      if (result) { onShot(result); net?.send({ t: 'shot', n: Date.now(), by: net.me, s: { x: start.x, y: start.y }, c: { x: current.x, y: current.y } }); }
      dirty = true;
    },
    onCancel() {
      document.body.classList.remove('is-aiming');
      dirty = true;
    },
  });

  // ---------- layout ----------
  // Phone desk: world width is kept small (pens are a fixed 153 units long, so a
  // smaller world makes the bench smaller relative to the pens). The height is
  // derived once from the screen shape and then cached, so mobile address-bar
  // show/hide never changes the world or resets the pens mid-round.
  let mobileWorld = null;
  function mobileDesk(cw, ch) {
    if (!mobileWorld) {
      const aspect = Math.min(Math.max(cw / ch, 0.5), 0.8);
      const w = 540;
      const h = Math.round(w / aspect);
      mobileWorld = { w, h, playArea: { x: 40, y: 36, w: w - 80, h: h - 76 } };
    }
    return mobileWorld;
  }

  function applyLayout() {
    const cs = getComputedStyle(stage);
    const cw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ch = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (cw < 50 || ch < 50) return;

    // Portrait screens get a portrait desk. On phones (narrow portrait) the desk
    // uses a much smaller world so the bench is not oversized and the pens look
    // bigger. Desktop / landscape keep the original desk untouched.
    let d;
    if (cw < ch && cw <= 820) d = mobileDesk(cw, ch);
    else d = cw < ch ? CONFIG.desk.portrait : CONFIG.desk.landscape;
    if (ONLINE) d = CONFIG.desk.landscape; // both phones must share one world

    // Fill the entire available stage: no centered letterbox / empty side bands.
    // Keep the same 2D procedural classroom renderer and physics-world dimensions;
    // pointer coordinates are mapped through the canvas bounds below, so input
    // continues to line up with the rendered scene on desktop and Android.
    const cssW = Math.floor(cw);
    const cssH = Math.floor(ch);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const dpr = Math.min(window.devicePixelRatio || 1, settings.graphics === 'low' ? 1 : 2);

    const first = !physics;
    if (first) {
      physics = new PhysicsWorld(d.w, d.h, d.playArea);
      const portrait = d.h > d.w;
      players.forEach((p, i) => {
        const model = i === 0 ? playerPen : opponentPen;
        const baseStrength = model.strength || 1;
        const matchStrength = baseStrength; // same rules for you and the CPU
        physics.addPen(p.id, { ...spawnFor(i, portrait), skin: i === 0 ? 'blue' : 'red', asset: model.asset, modelId: model.id, strength: matchStrength });
      });
      audio.setPens(playerPen.id, opponentPen.id);
      if (ONLINE) goOnline();
      physics.onCollision = ({ speed }) => {
        if (speed < 0.5) return;
        stats.collisions++;
        audio.hit(speed);
        if (speed > 8) { vibrate(15); audio.thud(); try { window.FX?.shake(document.getElementById('stage')); } catch (_) {} }
      };
    } else if (physics.size.w !== d.w || physics.size.h !== d.h) {
      input.cancel();
      physics.resize(d.w, d.h, d.playArea);
      const portrait = d.h > d.w;
      players.forEach((p, i) => physics.resetPen(p.id, spawnFor(i, portrait)));
      if (aiPlan) planAi(0);
    }
    renderer.resize({ cssW, cssH, dpr, world: d });
    dirty = true;
    if (first) startRound();
  }

  let layoutQueued = false;
  new ResizeObserver(() => {
    if (layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(() => {
      layoutQueued = false;
      applyLayout();
    });
  }).observe(stage);

  // ---------- match flow ----------
  function penPos(i) {
    const p = physics.pens.get(players[i].id).body.position;
    return { x: p.x, y: p.y };
  }

  function planAi(extraDelayMs) {
    if (!players[turn].ai) {
      aiPlan = null;
      return;
    }
    aiPlan = { ...planShot(LEVEL, penPos(turn), penPos(1 - turn), physics.size, physics.playArea), t0: performance.now() + extraDelayMs };
  }

  function turnLabel() {
    if (!ONLINE || !net?.ready) return `${players[turn].name} TURN`;
    return turn === net.me ? 'YOUR TURN' : `${players[turn].name}'S TURN`;
  }

  function updateHud() {
    hud.setScores(scores[0], scores[1]);
    hud.setRound(round);
    hud.setTurn(turnLabel(), turn === 0 ? 'p1' : 'p2');
  }

  function startRound() {
    clearTimeout(endTimer);
    audio.unlock();
    audio.bell();
    audio.whoosh();
    ui.hideOverlay();
    const portrait = physics.size.h > physics.size.w;
    players.forEach((p, i) => physics.resetPen(p.id, spawnFor(i, portrait)));
    turn = (round - 1) % 2; // the starting player alternates each round
    phase = 'aim';
    fallAt = 0;
    updateHud();
    ui.banner(`ROUND ${round}`);
    planAi(800);
    dirty = true;
  }

  const inbox = [];
  // Online turn limit: each turn must be played within 60 seconds.
  const TURN_MS = 60000;
  const GRACE_MS = 5000; // network delay allowance before claiming the opponent's timeout
  let clockKey = '', clockStart = 0;

  let claiming = false;
  let over = false; // the online result is fixed: leaving no longer matters

  /* Ask the room to record a winner. Both phones then show whatever was stored. */
  async function claim(winner, reason) {
    if (claiming || over) return;
    claiming = true;
    try {
      const result = await net.finish(winner, reason);
      if (result) applyResult(result);
    } catch (_) { /* offline: tried again on the next tick */ }
    claiming = false;
  }

  function applyResult({ winner, reason }) {
    if (over) return;
    over = true;
    net.settle(); // saves my win or loss
    if (reason === 'score') return; // the normal match screen is shown by the game itself
    clearTimeout(endTimer);
    phase = 'matchEnd';
    input.cancel();
    document.body.classList.remove('is-aiming');
    const loser = 1 - winner;
    const iWon = winner === net.me;
    if (iWon) { audio.matchWin(); ui.confetti(); }
    const kicker = reason === 'timeout' ? 'TIME UP' : 'MATCH LEFT';
    hud.setTurn(kicker, winner === 0 ? 'p1' : 'p2');
    ui.showOverlay({
      kicker,
      title: `🏆 ${players[winner].name} WINS`,
      scoreLabel: reason === 'timeout' ? `${players[loser].name} did not play in 60 seconds` : `${players[loser].name} left the match`,
      score: `${scores[0]} - ${scores[1]}`,
      side: winner === 0 ? 'p1' : 'p2',
      buttons: [{ label: 'MAIN MENU', primary: true, onClick: () => (location.href = 'penfight.html') }],
    });
  }

  // ---------- leaving an online match ----------
  const live = () => !!net?.ready && !over;
  let leaving = false;
  if (ONLINE) {
    // menu links: warn first, then save the result before the page changes
    document.addEventListener('click', async (e) => {
      const link = e.target.closest?.('a[href]');
      if (!link || !live() || leaving) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!window.confirm(`Leave the match? ${players[1 - net.me].name} will win.`)) return;
      leaving = true;
      await Promise.race([net.leave(), new Promise((done) => setTimeout(done, 2500))]);
      location.href = link.href;
    }, true);
    // back button, refresh, closing the tab
    window.addEventListener('beforeunload', (e) => { if (live() && !leaving) { e.preventDefault(); e.returnValue = ''; } });
    window.addEventListener('pagehide', () => { if (net && !over && !leaving) net.leave(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  }

  /* Returns true when the match has been decided by the clock. */
  function tickClock() {
    if (!net?.ready || phase === 'matchEnd') return phase === 'matchEnd';
    if (net.opponentGone()) claim(net.me, 'quit');
    const mine = turn === net.me;
    // Time my own turn, or the opponent's turn (including a result that never arrives).
    if (!(phase === 'aim' || (phase === 'move' && !mine))) return false;
    const key = `${stats.rounds}:${turn}:${phase}`;
    if (key !== clockKey) { clockKey = key; clockStart = Date.now(); }
    const used = Date.now() - clockStart;
    if (phase === 'aim') hud.setTurn(`${turnLabel()} · ${Math.max(0, Math.ceil((TURN_MS - used) / 1000))}s`, turn === 0 ? 'p1' : 'p2');
    if (inbox.length && !mine) return false; // their move has arrived
    if (used < TURN_MS + (mine ? 0 : GRACE_MS) || (!mine && !navigator.onLine)) return false;
    claim(1 - turn, 'timeout');
    return true;
  }
  async function goOnline() {
    try {
      const { join } = await import('./net.js');
      net = await join(ONLINE, params.get('code'), playerPen.id, players[0].name);
      const social = await import('./social.js');
      if (ONLINE === 'create') {
        social.showRoomCode(net.id);
        if (params.get('invite')) social.invite(params.get('invite'), net.id).catch(() => ui.banner('INVITE FAILED, SHARE THE CODE'));
      }
      ui.banner(net.me ? 'CONNECTED' : ONLINE === 'quick' ? 'FINDING A PLAYER…' : `CODE: ${net.id}`);
      document.getElementById('hint').textContent = `Room ${net.id}. You are player ${net.me + 1}.`;
      document.getElementById('btn-restart').hidden = true;
      let ready = false;
      const seen = new Set(); // by message id, not list position, so none is skipped
      net.watch((r) => {
        if (!r) return;
        net.hear(r);
        if (!ready && r.guest) {
          ready = true; net.ready = true;
          net.start();
          social.hideRoomCode();
          players.forEach((p, i) => { p.name = r.names[i]; const m = PEN_BY_ID[r.pens[i]] || STARTER, pen = physics.pens.get(p.id); pen.asset = m.asset; pen.modelId = m.id; pen.strength = m.strength; });
          dirty = true;
          audio.setPens(...r.pens);
          hud.setNames(...r.names); updateHud(); ui.banner('GO!');
        }
        for (const m of r.moves) {
          const key = `${m.by}:${m.t}:${m.n}`;
          if (m.by !== net.me && !seen.has(key)) { seen.add(key); inbox.push(m); }
        }
        if (ready && r.result) applyResult(r.result);
      });
      setInterval(() => {
        if (tickClock()) return;
        if (phase !== 'aim' || turn === net.me || !inbox.length) return;
        // If only the result arrived, leave it for resolveShot to apply.
        const m = inbox[0].t === 'shot' ? inbox.shift() : null;
        const res = m && physics.flick(players[turn].id, m.s, { x: m.s.x - m.c.x, y: m.s.y - m.c.y });
        onShot(res || { power: 0 }); // always move on, then copy the shooter's final positions
      }, 200);
    } catch (e) { hud.showFatal(e.message); }
  }

  function nextRound() {
    round++;
    startRound();
  }

  function restartMatch() {
    scores = [0, 0];
    round = 1;
    stats = { rounds: 0, collisions: 0, strongest: 0 };
    startRound();
  }

  function onShot({ power }) {
    phase = 'move';
    moveStart = performance.now();
    fallAt = 0;
    stats.strongest = Math.max(stats.strongest, power);
    audio.chalk();
    audio.flick(power, (turn === 0 ? physics.pens.get('p1') : physics.pens.get('p2')).modelId || (turn === 0 ? playerPen : opponentPen).id);
    vibrate(12);
    dirty = true;
  }

  function resolveShot() {
    if (net && turn !== net.me) {
      const end = inbox[0];
      if (end?.t !== 'end') return; // wait for the shooter's result
      inbox.shift();
      physics.freeze();
      players.forEach((p, i) => { const b = physics.pens.get(p.id).body, [x, y, a] = end.pos[i].v; window.Matter.Body.setPosition(b, { x, y }); window.Matter.Body.setAngle(b, a); });
      dirty = true;
    } else net?.send({ t: 'end', by: net.me, n: Date.now(), pos: players.map((p) => { const b = physics.pens.get(p.id).body; return { v: [b.position.x, b.position.y, b.angle] }; }) });
    const fell = players.map((p) => {
      const s = physics.penStatus(p.id);
      return s.centerOut;
    });
    if (fell[0] && fell[1]) return endRound(null);
    if (fell[0] || fell[1]) return endRound(fell[0] ? 1 : 0); // the opponent of the fallen pen scores
    turn = 1 - turn;
    phase = 'aim';
    updateHud();
    planAi(0);
    dirty = true;
  }

  function endRound(winner) {
    phase = 'roundEnd';
    stats.rounds++;
    aiPlan = null;
    if (winner !== null) {
      scores[winner]++;
      audio.roundWin(); renderer.cheer?.();
      audio.sparkle();
      try { window.FX?.burst(innerWidth / 2, innerHeight / 2, { count: 36 }); } catch (_) {}
      vibrate([30, 40, 30]);
    }
    hud.setScores(scores[0], scores[1]);
    const matchOver = winner !== null && scores[winner] >= WIN_SCORE;
    if (ONLINE && matchOver) claim(winner, 'score'); // save now, even if someone leaves right away
    endTimer = setTimeout(() => (matchOver ? showMatch(winner) : showRound(winner)), 800);
  }

  function showRound(winner) {
    const score = `${scores[0]} - ${scores[1]}`;
    if (ONLINE) {
      ui.showOverlay({
        kicker: winner === null ? 'DRAW' : 'ROUND WINNER',
        title: winner === null ? 'BOTH PENS FELL' : `${players[winner].name} WINS!`,
        score,
        side: winner === 1 ? 'p2' : 'p1',
        buttons: [],
      });
      endTimer = setTimeout(winner === null ? startRound : nextRound, 3000);
      return;
    }
    if (winner === null) {
      ui.showOverlay({
        kicker: 'DRAW',
        title: 'BOTH PENS FELL',
        score,
        buttons: [{ label: 'REPLAY ROUND', primary: true, onClick: startRound }],
      });
      return;
    }
    ui.showOverlay({
      kicker: 'ROUND WINNER',
      title: `${players[winner].name} WINS!`,
      score,
      side: winner === 0 ? 'p1' : 'p2',
      buttons: [{ label: 'NEXT ROUND', primary: true, onClick: nextRound }],
    });
  }

  function showMatch(winner) {
    phase = 'matchEnd';
    audio.matchWin();
    ui.confetti();
    const playerWon = MODE === 'ai' && winner === 0;
    const reward = playerWon ? PEN_BY_ID[AI_BY_LEVEL[LEVEL].penId] : null;
    if (playerWon) completeLevel(LEVEL);
    if (MODE === 'ai' && window.DeskStats) {
      const saved = loadProgress();
      window.DeskStats.record('penfight', {
        inc: { [playerWon ? 'wins' : 'losses']: 1 },
        max: { level: saved.unlockedLevel },
        union: { pensUnlocked: saved.owned }
      });
    }
    const next = Math.min(10, LEVEL + 1);
    const buttons = [];
    if (playerWon && LEVEL < 10) {
      buttons.push({ label: `NEXT: LEVEL ${next}`, primary: true, onClick: () => (location.href = `penfight.html?mode=ai&level=${next}`) });
    } else if (playerWon && LEVEL === 10) {
      buttons.push({ label: 'PLAY AGAIN', primary: true, onClick: restartMatch });
    } else {
      buttons.push({ label: 'TRY AGAIN', primary: true, onClick: restartMatch });
    }
    buttons.push({ label: 'PEN COLLECTION', onClick: () => (location.href = 'penfight.html?view=levels') });
    buttons.push({ label: 'MAIN MENU', onClick: () => (location.href = 'penfight.html') });
    if (ONLINE) buttons.splice(0, buttons.length, { label: 'MAIN MENU', primary: true, onClick: () => (location.href = 'penfight.html') });
    ui.showOverlay({
      kicker: playerWon ? 'PEN CAPTURED' : 'MATCH COMPLETE',
      title: playerWon ? `🏆 ${players[winner].name} WINS` : `💥 ${players[winner].name} WINS`,
      scoreLabel: playerWon ? `You won ${reward?.name || 'the opponent pen'}` : 'Final score',
      score: `${scores[0]} - ${scores[1]}`,
      side: winner === 0 ? 'p1' : 'p2',
      stats: [
        ['rounds', String(stats.rounds)],
        ['collisions', String(stats.collisions)],
        ['top shot', `${Math.round(stats.strongest * 100)}%`],
      ],
      buttons,
    });
  }

  // restart button: tap twice so it can't be hit by accident
  const restartBtn = document.getElementById('btn-restart');
  let restartArmed = 0;
  restartBtn.addEventListener('click', () => {
    if (restartArmed) {
      clearTimeout(restartArmed);
      restartArmed = 0;
      restartBtn.textContent = 'RESTART';
      input.cancel();
      restartMatch();
      return;
    }
    restartBtn.textContent = 'SURE?';
    restartArmed = setTimeout(() => {
      restartArmed = 0;
      restartBtn.textContent = 'RESTART';
    }, 2500);
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && aiPlan) aiPlan.t0 = performance.now(); // don't let the CPU "think" while the tab was hidden
  });

  if (params.has('debug')) window.deskDuel = { physics, CONFIG, players, input };

  // ---------- main loop ----------
  function makeAim(pen, grab, current) {
    const px = grab.x - current.x;
    const py = grab.y - current.y;
    const len = Math.hypot(px, py);
    return {
      pen,
      grab,
      current,
      dir: len > 0 ? { x: px / len, y: py / len } : { x: 1, y: 0 },
      power: len < CONFIG.minPull ? 0 : Math.min(len / CONFIG.maxPull, 1),
    };
  }

  const HINTS = {
    human: MODE === 'local' ? null : 'Press your pen, drag backwards, then release.',
    aiming: 'Release to flick!',
    cpu: 'CPU is thinking...',
    moving: 'Sliding... wait for the pens to stop.',
    over: '',
  };

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame); // queued first, so one error can never freeze the game
    const dt = Math.min(now - last, 50);
    last = now;
    physics.update(dt);

    let aim = null;
    let needDraw = dirty || renderer.busy;
    const drag = input.state;

    if (phase === 'aim') {
      const pl = players[turn];
      const pos = penPos(turn);
      if (drag) {
        aim = makeAim(pos, drag.start, drag.current);
        hud.setHint(HINTS.aiming);
      } else if (aiPlan) {
        hud.setHint(HINTS.cpu);
        const el = now - aiPlan.t0;
        const think = aiPlan.thinkMs;
        if (el >= think + AI_AIM_MS) {
          const len = aiPlan.power * CONFIG.maxPull;
          const result = physics.flick(pl.id, aiPlan.grab, { x: aiPlan.dir.x * len, y: aiPlan.dir.y * len });
          aiPlan = null;
          if (result) onShot(result);
          needDraw = true;
        } else if (el > think) {
          const k = 1 - (1 - (el - think) / AI_AIM_MS) ** 2; // ease-out pull-back
          const len = aiPlan.power * CONFIG.maxPull * k;
          const cur = { x: aiPlan.grab.x - aiPlan.dir.x * len, y: aiPlan.grab.y - aiPlan.dir.y * len };
          aim = makeAim(pos, aiPlan.grab, cur);
        }
      } else {
        hud.setHint(HINTS.human ?? `${pl.name}: press your pen, drag backwards, release.`);
      }
      hud.setPower(aim ? aim.power : 0);
      if (aim) needDraw = true;
    } else {
      hud.setPower(0);
      hud.setHint(phase === 'move' ? HINTS.moving : HINTS.over);
    }

    if (phase === 'move') {
      needDraw = true;
      // A pen is out once its centre crosses the desk boundary. Waiting for the
      // whole long body to clear allowed visibly-fallen pens to keep playing.
      if (!fallAt && players.some((p) => physics.penStatus(p.id).centerOut)) {
        fallAt = now;
        audio.fall();
        audio.thud();
      }
      const rested = physics.allResting();
      const timedOut = now - moveStart > MAX_MOVE_MS;
      if ((fallAt && now - fallAt > FALL_DELAY_MS) || (!fallAt && rested) || timedOut) {
        if (!rested) physics.freeze();
        resolveShot();
      }
    }

    // pen-on-desk scratch sound follows the fastest pen
    const level = phase === 'move' ? Math.round(Math.min(physics.maxSpeed() / CONFIG.maxSpeed, 1) * 20) / 20 : 0;
    if (level !== slideLevel) {
      slideLevel = level;
      audio.slide(level);
    }

    if (needDraw || ((phase === 'roundEnd' || phase === 'matchEnd') && !physics.allResting())) {
      for (const pen of physics.pens.values()) pen.renderPose = physics.getRenderPose(pen.id);
      renderer.draw(physics, aim, { guide: settings.guide, highlight: phase === 'aim' ? players[turn].id : null });
      dirty = false;
    }
  }

  applyLayout();
  requestAnimationFrame(frame);
}

if (MODE === 'friends') {
  import('./friends.js').then(({ startFriendsGame }) => startFriendsGame());
} else {
  main();
}
