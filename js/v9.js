(function () {
  var d = document, home = d.body.classList.contains('deskdual-home');
  var snd = function (n) { var s = window.ClassroomSounds; if (s && s[n]) s[n](); };
  var make = function (t, c, x) { var e = d.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  var acc = make('section', 'v7-acc');
  function item(title, fill) {
    var el = make('details'), sum = make('summary', '', title), body = make('div', 'v7-body');
    el.name = 'v7'; el.append(sum, body); acc.appendChild(el);
    sum.addEventListener('click', function () { snd('hover'); });
    sum.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') snd('hover'); });
    var done = false;
    el.addEventListener('toggle', function () { if (el.open && !done) { done = true; fill(body); } });
  }
  function rules(doc) {
    var dlg = [].find.call(doc.querySelectorAll('dialog,#how-panel'), function (x) { var h = x.querySelector('h2'); return h && /how to play/i.test(h.textContent); });
    if (!dlg) return null;
    var box = make('div');
    dlg.querySelectorAll('h3,p,ul,ol').forEach(function (n) { if (!n.closest('button,form')) box.appendChild(d.importNode(n, true)); });
    box.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    return box;
  }
  if (home) {
    var head = d.querySelector('.home-header'), board = make('div', 'v7-board');
    [].slice.call(head.children).forEach(function (c) { if (c.tagName !== 'NAV') board.appendChild(c); });
    var lines = ['Today’s lesson: beat your benchmate.', 'Free period! Pick a game.', 'No talking. Only playing.', 'Homework: win one round of Battleship.'];
    var chalk = make('p', 'v7-chalk'), wipe = make('button', 'v7-wipe', '🧽 Wipe the board'), n = 0, timer;
    wipe.type = 'button'; chalk.setAttribute('aria-live', 'off');
    var write = function () {
      var t = lines[n++ % lines.length], i = 0; clearInterval(timer);
      if (matchMedia('(prefers-reduced-motion:reduce)').matches) { chalk.textContent = t; return; }
      timer = setInterval(function () { chalk.textContent = t.slice(0, ++i); if (i >= t.length) clearInterval(timer); }, 45);
    };
    wipe.onclick = function () { snd('hover'); write(); };
    board.append(chalk, wipe); head.appendChild(board); write();
    var font = make('link'); font.rel = 'stylesheet'; font.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@600&display=swap'; d.head.appendChild(font);
    d.querySelectorAll('.game-card').forEach(function (c) {
      c.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse' || !d.documentElement.classList.contains('fx-ready')) return;
        var r = c.getBoundingClientRect(); c.classList.add('v7-tilt');
        c.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 10 + 'deg');
        c.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 10 + 'deg');
      });
      c.addEventListener('pointerleave', function () { c.classList.remove('v7-tilt'); });
    });
  } else {
    var menu = d.querySelector('main.menu'), own = rules(d);
    if (!menu || !own) return;
    acc.appendChild(make('h2', '', 'Before you play'));
    item('📒 How to play', function (b) { b.appendChild(own); });
    item('🔊 Sound and vibration', function (b) { b.textContent = 'You can turn sound and vibration on or off in Settings on the home page.'; });
    menu.appendChild(acc);
  }
})();
(function () {
  var d = document, b = d.body;
  if (!b.classList.contains('menu-page') || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  for (var i = 0; i < 5; i++) {
    var m = d.createElement('i'); m.className = 'v9-meteor'; m.setAttribute('aria-hidden', 'true');
    m.style.left = 20 + i * 19 + '%'; m.style.animationDelay = i * 1.7 + 's'; b.appendChild(m);
  }
  d.addEventListener('pointerdown', function (e) {
    if (!d.documentElement.classList.contains('fx-ready') || !e.target.closest('button,a') || e.target.closest('.game-card')) return;
    var r = d.createElement('i'); r.className = 'v9-ripple';
    r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
    (e.target.closest('dialog[open]') || b).appendChild(r);
    r.animate([{ scale: 1, opacity: .8 }, { scale: 5, opacity: 0 }], 500).onfinish = function () { r.remove(); };
  });
})();
