// Friends list, game invites and room-code copy/share. Loaded on every signed-in page.
import { services } from './cloud.js';

const INVITE_MS = 120000; // invites expire after 2 minutes
let f, user;

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const btn = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, onclick, className: cls });
const codeOf = (uid) => uid.slice(0, 8).toUpperCase();
const myName = () => {
  let n = '';
  try { n = localStorage.getItem('deskduel.playerName') || ''; } catch (_) {}
  return (n || user.displayName || 'Player').trim().slice(0, 16);
};

async function copy(text, button) {
  try { await navigator.clipboard.writeText(text); button.textContent = 'COPIED'; }
  catch (_) { button.textContent = 'LONG-PRESS CODE TO COPY'; }
}
async function share(text, button) {
  if (!navigator.share) return copy(text, button);
  try { await navigator.share({ text }); } catch (_) { /* share sheet closed */ }
}
function codeRow(code, message) {
  const c = btn('COPY', () => copy(code, c));
  const s = btn('SHARE', () => share(message, s));
  return el('div', { className: 'so-row' }, el('b', { textContent: code }), c, s);
}

export function showRoomCode(code) {
  hideRoomCode();
  const link = `${location.origin}/penfight.html?mode=local&online=join&code=${code}`;
  document.body.append(el('div', { id: 'so-room', className: 'so-card' },
    el('p', { textContent: 'Waiting for your friend. Room code:' }),
    codeRow(code, `Play Pen Fight with me on Desk Dual. Room code: ${code}\n${link}`)));
}
export const hideRoomCode = () => document.getElementById('so-room')?.remove();

export async function invite(toUid, room) {
  if (!user) return;
  await f.setDoc(f.doc(f.db, 'invites', toUid, 'from', user.uid), { from: user.uid, name: myName(), room, at: Date.now() });
}

const dialog = el('dialog', { className: 'so-dialog' });
const status = el('p', { className: 'so-status' });
const list = el('div');

async function renderFriends() {
  list.textContent = 'Loading…';
  const snap = await f.getDocs(f.collection(f.db, 'users', user.uid, 'friends'));
  list.textContent = snap.empty ? 'No friends yet. Ask your friend for their code.' : '';
  snap.forEach((d) => list.append(el('div', { className: 'so-row' },
    el('span', { textContent: d.data().name }),
    btn('INVITE · PEN FIGHT', () => { location.href = `penfight.html?mode=local&online=create&invite=${d.id}`; }),
    btn('✕', async () => { await f.deleteDoc(d.ref); renderFriends(); }))));
}

async function addFriend(input) {
  const code = input.value.trim().toUpperCase();
  if (!code) return;
  try {
    const found = (await f.getDoc(f.doc(f.db, 'friendCodes', code))).data();
    if (!found) { status.textContent = 'No player has that code.'; return; }
    if (found.uid === user.uid) { status.textContent = 'That is your own code.'; return; }
    await f.setDoc(f.doc(f.db, 'users', user.uid, 'friends', found.uid), { name: found.name });
    input.value = ''; status.textContent = `${found.name} added.`;
    renderFriends();
  } catch (_) { status.textContent = 'Could not add. Check your internet and try again.'; }
}

function openFriends() {
  const input = el('input', { placeholder: "Friend's code", maxLength: 8 });
  const code = codeOf(user.uid);
  status.textContent = '';
  dialog.replaceChildren(el('h2', { textContent: 'Friends' }),
    el('p', { textContent: 'Your friend code' }), codeRow(code, `Add me on Desk Dual. My friend code: ${code}`),
    el('div', { className: 'so-row' }, input, btn('ADD', () => addFriend(input))),
    status, list, btn('CLOSE', () => dialog.close()));
  dialog.showModal();
  renderFriends().catch(() => { list.textContent = 'Could not load your friends.'; });
}

function showInvite(d) {
  document.getElementById('so-invite')?.remove();
  const data = d.data();
  const box = el('div', { id: 'so-invite', className: 'so-card' });
  const done = () => { box.remove(); return f.deleteDoc(d.ref).catch(() => {}); };
  box.append(el('p', { textContent: `${data.name} invited you to Pen Fight` }), el('div', { className: 'so-row' },
    btn('JOIN', async () => {
      try { localStorage.setItem('deskduel.playerName', myName()); } catch (_) {}
      await done();
      location.href = `penfight.html?mode=local&online=join&code=${encodeURIComponent(data.room)}`;
    }),
    btn('IGNORE', done)));
  document.body.append(box);
}

async function start() {
  f = await services();
  await f?.auth.authStateReady();
  user = f?.auth.currentUser;
  if (!user) return;
  document.head.append(el('style', { textContent: `
.so-tab{position:fixed;left:0;top:45%;z-index:60;padding:10px 8px;border:2px solid #68472c;border-left:0;border-radius:0 12px 12px 0;background:#f6edda;font-size:1.3rem;cursor:pointer}
.so-dialog{width:min(92vw,420px);max-height:85dvh;overflow:auto}
.so-card{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:200;width:min(92vw,380px);box-sizing:border-box;padding:12px;background:#f6edda;color:#302216;border:3px solid #68472c;border-radius:12px;text-align:center}
.so-row{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;margin:8px 0}
.so-row b{font-size:1.4rem;letter-spacing:2px;user-select:all}
.so-row button,.so-dialog>button,.so-row input{font:inherit;padding:8px 12px;border:2px solid #68472c;border-radius:8px;background:#fffaf0;color:#302216;min-width:0}` }));
  await f.setDoc(f.doc(f.db, 'friendCodes', codeOf(user.uid)), { uid: user.uid, name: myName() }).catch(() => {});
  const inMatch = new URLSearchParams(location.search).has('mode');
  if (inMatch) return; // never cover a match in progress
  document.body.append(dialog, btn('👥', openFriends, 'so-tab'));
  document.querySelector('.so-tab').setAttribute('aria-label', 'Friends');
  f.onSnapshot(f.collection(f.db, 'invites', user.uid, 'from'), (snap) => {
    const fresh = snap.docs.filter((d) => Date.now() - d.data().at < INVITE_MS);
    if (fresh.length) showInvite(fresh[fresh.length - 1]);
    else document.getElementById('so-invite')?.remove();
  }, () => {});
}
start().catch(() => {});
