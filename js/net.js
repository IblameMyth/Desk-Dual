// Online Pen Fight: Firestore rooms, quick match or 5-letter code.
import { services } from './cloud.js';
export async function join(mode, code, pen, name) {
  const f = await services();
  await f?.auth.authStateReady();
  const uid = f?.auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to play online.');
  const ref = (id) => f.doc(f.db, 'rooms', id);
  const take = (id) => f.runTransaction(f.db, async (t) => {
    const r = (await t.get(ref(id))).data();
    if (!r || r.guest || r.host === uid) return false;
    t.update(ref(id), { guest: uid, open: false, names: [r.names[0], name], pens: [r.pens[0], pen] });
    return true;
  });
  let id = (code || '').trim().toUpperCase(), me = 1;
  if (mode === 'join') { if (!await take(id)) throw new Error('That room is full or does not exist.'); }
  else {
    id = '';
    if (mode === 'quick') {
      const q = f.query(f.collection(f.db, 'rooms'), f.where('open', '==', true), f.limit(10));
      for (const d of (await f.getDocs(q)).docs) {
        if (Date.now() - d.data().at < 120000 && await take(d.id)) { id = d.id; break; }
      }
    }
    if (!id) {
      me = 0;
      id = Math.random().toString(36).slice(2, 7).toUpperCase();
      await f.setDoc(ref(id), { host: uid, guest: null, open: mode === 'quick', names: [name], pens: [pen], moves: [], at: Date.now() });
    }
  }
  return {
    id, me,
    watch: (fn) => f.onSnapshot(ref(id), (s) => fn(s.data())),
    send: (m) => f.updateDoc(ref(id), { moves: f.arrayUnion(m) }),
  };
}
