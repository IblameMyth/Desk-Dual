// PLAY ONLINE: 1) name, 2) pen, 3) random player or friend room.
import { PENS } from './pens.js';

const dialog = document.getElementById('online-dialog');
const nameInput = document.getElementById('online-name');
const list = document.getElementById('online-pens');
const read = (key) => { try { return localStorage.getItem(key) || ''; } catch (_) { return ''; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch (_) {} };
let penId = PENS.some((p) => p.id === read('deskduel.onlinePen')) ? read('deskduel.onlinePen') : PENS[0].id;

function show(step) {
  dialog.querySelectorAll('[data-step]').forEach((el) => { el.hidden = el.dataset.step !== step; });
  const pen = PENS.find((p) => p.id === penId);
  document.getElementById('online-summary').textContent = `${nameInput.value} with ${pen.name}`;
  dialog.scrollTop = 0;
}
function choose(id) {
  penId = id;
  save('deskduel.onlinePen', id);
  list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pen === id)));
}

PENS.forEach((pen) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.pen = pen.id;
  const img = document.createElement('img');
  img.src = pen.asset; img.alt = ''; img.loading = 'lazy';
  button.append(img, pen.name);
  button.addEventListener('click', () => choose(pen.id));
  list.append(button);
});
choose(penId);

dialog.querySelector('form[data-step="name"]').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = nameInput.value.trim().replace(/\s+/g, ' ').slice(0, 16);
  nameInput.value = name;
  if (!name) { nameInput.reportValidity(); return; }
  save('deskduel.playerName', name);
  show('pen');
});
dialog.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go)));
document.getElementById('btn-online').addEventListener('click', () => {
  nameInput.value = read('deskduel.playerName');
  show('name');
  dialog.showModal();
});
