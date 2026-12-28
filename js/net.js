// Online Pen Fight: Firestore rooms, quick match or 5-letter code.
import { services, settleOnline, finishMatch, readMatch, writeMatch, AWAY_MS } from './cloud.js';
const BEAT_MS = 5000;
export async function join(mode, code, pen, name) {
  const f = await services();
  await f?.auth.authStateReady();
  const uid = f?.auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to play online.');
  await settleOnline(); // count an earlier match this player walked out of
  const ref = (id) => f.doc(f.db, 'rooms', id);
  const take = (id) => f.runTransaction(f.db, async (t) => {
    const r = (await t.get(ref(id))).data();
    if (!r || r.guest || r.closed || r.host === uid) return false;
    t.update(ref(id), { guest: uid, open: false, names: [r.names[0], name], pens: [r.pens[0], pen] });
    return true;
  });
  let id = (code || '').trim().toUpperCase(), me = 1;
  if (mode === 'join') { if (!await take(id)) throw new Error('That room is full or does not exist.'); }
  else {
    id = '';
    if (mode === 'quick') {
      const q = f.query(f.collection(f.db, 'rooms'), f.where('at', '>', Date.now() - 120000), f.limit(20));
      for (const d of (await f.getDocs(q)).docs) {
        if (d.data().open && await take(d.id)) { id = d.id; break; }
      }
    }
    if (!id) {
      me = 0;
      id = Math.random().toString(36).slice(2, 7).toUpperCase();
      await f.setDoc(ref(id), { host: uid, guest: null, open: mode === 'quick', names: [name], pens: [pen], moves: [], at: Date.now() });
    }
  }
  /* Heartbeat: tells the other phone we are still here, and notices when they are not. */
  let timer = 0, theirBeat, heardAt = 0;
  const beat = () => {
    const match = readMatch();
    if (match?.room === id) writeMatch({ ...match, beat: Date.now() });
    f.updateDoc(ref(id), { [`beat${me}`]: Date.now() }).catch(() => {});
  };
  return {
    id, me,
    /* Both players are in: from now on, leaving means losing. */
    start: () => {
      writeMatch({ uid, room: id, me, beat: Date.now() });
      heardAt = Date.now();
      beat();
      timer = setInterval(beat, BEAT_MS);
    },
    /* Call with every room snapshot. Uses this phone's clock only, so wrong clocks don't matter. */
    hear: (r) => {
      const value = r[`beat${1 - me}`];
      if (value !== theirBeat) { theirBeat = value; heardAt = Date.now(); }
    },
    opponentGone: () => heardAt > 0 && navigator.onLine && Date.now() - heardAt > AWAY_MS,
    finish: (winner, reason) => finishMatch(id, winner, reason),
    settle: () => { clearInterval(timer); return settleOnline(); },
    /* This player is closing or leaving the page. */
    leave: () => {
      clearInterval(timer);
      const match = readMatch();
      if (match?.room === id) {
        writeMatch({ ...match, left: true });
        return finishMatch(id, 1 - me, 'quit').then(settleOnline).catch(() => {});
      }
      // nobody joined yet: just close the room, no loss
      return me === 0 ? f.updateDoc(ref(id), { open: false, closed: true }).catch(() => {}) : Promise.resolve();
    },
    watch: (fn) => f.onSnapshot(ref(id), (s) => fn(s.data())),
    send: (m) => f.updateDoc(ref(id), { moves: f.arrayUnion(m) }),
  };
}
