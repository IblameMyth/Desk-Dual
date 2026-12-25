(function () {
  var d = document, on = function () { return d.documentElement.classList.contains('fx-ready'); };
  d.querySelectorAll('.game-card').forEach(function (c) {
    c.classList.add('td-card');
    if (getComputedStyle(c).position === 'static') c.style.position = 'relative';
    ['td-spot', 'td-beam'].forEach(function (n) { var s = d.createElement('span'); s.className = n; s.setAttribute('aria-hidden', 'true'); c.appendChild(s); });
    c.addEventListener('pointermove', function (e) {
      if (!on() || e.pointerType !== 'mouse') return;
      var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      c.style.setProperty('--x', x + 'px'); c.style.setProperty('--y', y + 'px');
      c.style.transform = 'perspective(700px) rotateX(' + (0.5 - y / r.height) * 9 + 'deg) rotateY(' + (x / r.width - 0.5) * 9 + 'deg) translateY(-6px)';
    });
    c.addEventListener('pointerleave', function () { c.style.transform = ''; });
  });
  if (!d.body.classList.contains('deskdual-home')) return;
  var head = d.querySelector('.home-header'), t = d.createElement('div');
  var items = ['✏️ Pen Fight at lunch break', '🔔 The bell has rung', '🏏 Hand Cricket on the last bench', '👑 Who is the chor?', '📒 No homework here']
    .map(function (s) { return '<span>' + s + '</span>'; }).join('');
  t.className = 'td-ticker'; t.setAttribute('aria-hidden', 'true'); t.innerHTML = '<div>' + items + items + '</div>';
  head.after(t);
  d.addEventListener('pointerover', function (e) {
    var el = e.target.closest && e.target.closest('.game-card,.footer-link,.account-btn');
    if (!el || e.pointerType !== 'mouse' || el.contains(e.relatedTarget)) return;
    var s = window.ClassroomSounds; if (s && s.hover) s.hover();
  });
  d.addEventListener('pointerdown', function () { var s = window.ClassroomSounds; if (s && s.unlock) s.unlock(); }, { once: true });
  var last = 0;
  d.addEventListener('pointermove', function (e) {
    if (!on() || e.pointerType !== 'mouse' || e.timeStamp - last < 45) return;
    last = e.timeStamp; var p = d.createElement('i'); p.className = 'td-dust';
    p.style.left = e.clientX + 'px'; p.style.top = e.clientY + 'px'; d.body.appendChild(p);
    setTimeout(function () { p.remove(); }, 700);
  });
})();

/* round 2 (home page only) */
(function () {
  var d = document, grid = d.querySelector('.deskdual-home .game-grid');
  if (!grid) return;
  var on = function () { return d.documentElement.classList.contains('fx-ready'); };
  var sound = function (n) { var s = window.ClassroomSounds; if (s && s[n]) s[n](); };
  var cards = Array.prototype.slice.call(grid.querySelectorAll('.game-card'));
  var playable = cards.filter(function (c) { return c.classList.contains('playable'); });

  var pick = d.createElement('button'), busy = false;
  pick.type = 'button'; pick.className = 'td-pick'; pick.textContent = '🎲 Roll call: pick a game for us';
  grid.before(pick);
  pick.addEventListener('click', function () {
    if (busy || !playable.length) return; busy = true;
    cards.forEach(function (c) { c.classList.remove('td-chosen'); });
    var end = Math.floor(Math.random() * playable.length), i = 0, steps = on() ? 12 + end : 1, prev;
    (function hop() {
      if (prev) prev.classList.remove('td-chosen');
      prev = playable[(end - (steps - 1 - i) + playable.length * 9) % playable.length];
      prev.classList.add('td-chosen');
      if (++i < steps) { sound('hover'); setTimeout(hop, 60 + i * 7); }
      else { busy = false; sound('pop'); prev.scrollIntoView({ block: 'center', behavior: on() ? 'smooth' : 'auto' }); prev.focus({ preventScroll: true }); }
    })();
  });

  var dock = d.createElement('nav'); dock.className = 'td-dock'; dock.setAttribute('aria-label', 'Quick game dock');
  playable.forEach(function (c) {
    var b = d.createElement('button'); b.type = 'button';
    b.textContent = (c.querySelector('.game-icon') || {}).textContent || '🎮';
    b.setAttribute('aria-label', (c.querySelector('h2') || c).textContent.trim());
    b.addEventListener('click', function () { c.click(); });
    b.addEventListener('pointerenter', function () { sound('hover'); });
    dock.appendChild(b);
  });
  d.body.appendChild(dock);
  function size(x) {
    Array.prototype.forEach.call(dock.children, function (b) {
      var r = b.getBoundingClientRect(), k = x === null || !on() ? 0 : Math.max(0, 1 - Math.abs(x - r.left - r.width / 2) / 110);
      b.style.width = b.style.height = 40 + 24 * k + 'px'; b.style.fontSize = 21 + 13 * k + 'px';
    });
  }
  dock.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') size(e.clientX); });
  dock.addEventListener('pointerleave', function () { size(null); });

  if (!on()) return;
  var sub = d.querySelector('.home-subtitle'), lines = [sub.textContent, 'Free period? Start a match.', 'Last bench champions play here.'], n = 0, len = lines[0].length, dir = -1;
  sub.classList.add('td-type'); sub.style.minHeight = '3em'; sub.setAttribute('aria-label', lines[0]);
  setTimeout(function type() {
    len += dir; sub.textContent = lines[n].slice(0, len);
    var wait = dir > 0 ? 55 : 25;
    if (len <= 0) { dir = 1; n = (n + 1) % lines.length; }
    else if (len >= lines[n].length && dir > 0) { dir = -1; wait = 2600; }
    setTimeout(type, wait);
  }, 3000);

  function plane() { if (d.hidden) return; var p = d.createElement('div'); p.className = 'td-plane'; p.textContent = '✈️'; p.setAttribute('aria-hidden', 'true'); d.body.appendChild(p); setTimeout(function () { p.remove(); }, 6100); }
  setTimeout(plane, 1500); setInterval(plane, 18000);

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) {
      if (!e.isIntersecting) return; io.unobserve(e.target); e.target.classList.add('td-in');
      setTimeout(function () { e.target.classList.remove('td-in'); }, 600);
    }); });
    cards.forEach(function (c) { if (c.getBoundingClientRect().top > innerHeight) io.observe(c); });
  }
})();

/* round 3: game pages */
(function () {
  var d = document;
  if (d.body.classList.contains('deskdual-home') || !d.documentElement.classList.contains('fx-ready')) return;
  var glow = d.createElement('div'), current = null;
  glow.className = 'td-glow'; glow.setAttribute('aria-hidden', 'true'); glow.innerHTML = '<span class="td-beam"></span>';
  function hide() { current = null; glow.classList.remove('on'); }
  d.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var el = e.target.closest && e.target.closest('button,.btn,.game-card');
    if (!el || el.disabled) return hide();
    var r = el.getBoundingClientRect(), s = glow.style;
    if (el !== current) {
      current = el;
      /* a modal dialog sits above the page, so the glow has to live inside it */
      (el.closest('dialog[open]') || d.body).appendChild(glow);
      s.borderRadius = getComputedStyle(el).borderRadius;
    }
    s.left = r.left + 'px'; s.top = r.top + 'px'; s.width = r.width + 'px'; s.height = r.height + 'px';
    var g = glow.getBoundingClientRect(); /* correct for transformed parents */
    s.left = 2 * r.left - g.left + 'px'; s.top = 2 * r.top - g.top + 'px';
    s.setProperty('--x', e.clientX - r.left + 'px'); s.setProperty('--y', e.clientY - r.top + 'px');
    glow.classList.add('on');
  }, true);
  ['pointerdown', 'scroll'].forEach(function (n) { d.addEventListener(n, hide, true); });

  var tips = ['✏️ Chalk ready. Choose your mode!', '🔔 Bell rung. Challenge your benchmate.', '📒 Notebook closed, game on.', '👀 Watch out, the teacher is coming!'];
  if (/signin|stats|about|contact/.test(location.pathname)) return;
  var tip = d.createElement('div'); tip.className = 'td-tip'; tip.setAttribute('role', 'status');
  tip.textContent = tips[Math.floor(Math.random() * tips.length)];
  d.body.appendChild(tip); setTimeout(function () { tip.remove(); }, 4600);
})();

/* round 4: about, contact, stats */
(function () {
  var d = document, board = d.querySelector('.about-board');
  if (!board) return;
  var on = d.documentElement.classList.contains('fx-ready');
  var make = function (tag, cls, text) { var e = d.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
  function deco(c) {
    if (c.classList.contains('td-card')) return;
    c.classList.add('td-card'); c.style.position = 'relative';
    ['td-spot', 'td-beam'].forEach(function (n) { c.appendChild(make('span', n)); });
    c.addEventListener('pointermove', function (e) {
      if (!on || e.pointerType !== 'mouse') return;
      var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      c.style.setProperty('--x', x + 'px'); c.style.setProperty('--y', y + 'px');
      c.style.transform = 'perspective(800px) rotateX(' + (0.5 - y / r.height) * 7 + 'deg) rotateY(' + (x / r.width - 0.5) * 7 + 'deg) translateY(-5px)';
    });
    c.addEventListener('pointerenter', function () { var s = window.ClassroomSounds; if (s && s.hover) s.hover(); });
    c.addEventListener('pointerleave', function () { c.style.transform = ''; });
  }
  d.querySelectorAll('.about-card,.contact-card').forEach(deco);

  var title = board.querySelector('.about-chalk-title');
  if (on && title) {
    var words = title.textContent.trim().split(/\s+/); title.setAttribute('aria-label', words.join(' ')); title.textContent = '';
    words.forEach(function (w, i) { var s = make('span', 'td-word', w + ' '); s.style.animationDelay = i * 0.18 + 's'; title.appendChild(s); });
  }
  if (title) {
    var orbit = make('span', 'td-orbit'); orbit.setAttribute('aria-hidden', 'true');
    ['✏️', '📏', '📒', '🖊️'].forEach(function (x, i) { var b = make('b', '', x); b.style.setProperty('--a', i * 90 + 'deg'); b.style.transform = 'rotate(' + i * 90 + 'deg) translateX(65px) rotate(' + -i * 90 + 'deg)'; if (!on) b.style.animation = 'none'; orbit.appendChild(b); });
    title.before(orbit);
  }
  if (on) for (var i = 0; i < 6; i++) { var m = make('i', 'td-meteor'); m.style.left = i * 17 + '%'; m.style.top = (i * 29) % 60 + '%'; m.style.animationDelay = i * 1.3 + 's'; d.body.appendChild(m); }

  var mail = (d.querySelector('.contact-card') || {}).textContent, found = mail && mail.match(/[\w.+-]+@[\w-]+\.\w+/);
  if (found) {
    var copy = make('button', 'td-copy', '📋 Copy email address'); copy.type = 'button';
    copy.addEventListener('click', function () {
      (navigator.clipboard ? navigator.clipboard.writeText(found[0]) : Promise.reject()).then(function () { copy.textContent = '✅ Email copied'; }, function () { copy.textContent = found[0]; });
    });
    d.querySelector('.contact-grid').after(copy);
  }

  var grid = d.getElementById('stats-grid');
  if (!grid) return;
  function tick(el, to) {
    if (!on || !to) { el.textContent = to; return; }
    var start = performance.now();
    (function step(t) { var k = Math.min(1, Math.max(0, (t - start) / 1200)); el.textContent = Math.round(to * k); if (k < 1) requestAnimationFrame(step); })(start);
  }
  var watch = new MutationObserver(function () {
    if (!grid.children.length) return;
    watch.disconnect();
    var wins = 0;
    Array.prototype.forEach.call(grid.children, deco);
    grid.querySelectorAll('*').forEach(function (el) {
      if (el.children.length || !/^\d+$/.test(el.textContent.trim())) return;
      var v = +el.textContent, label = el.parentElement.textContent;
      if (/^\s*Wins|Wins\s*\d+\s*$/.test(label)) wins += v;
      tick(el, v);
    });
    var box = make('div', 'td-total', '🏆 Total wins'), num = make('b', ''); box.appendChild(num); grid.before(box); tick(num, wins);
  });
  watch.observe(grid, { childList: true });
})();
