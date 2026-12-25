/* v5: chalk-themed, plain-JS takes on scroll progress, click spark, magnetic button, decrypted text, floating dock */
(function () {
  var d = document, root = d.documentElement, home = d.body.classList.contains('deskdual-home');
  var on = function () { return root.classList.contains('fx-ready'); };
  var snd = function (n) { var s = window.ClassroomSounds; if (s && s[n]) s[n](); };
  var make = function (t, c, x) { var e = d.createElement(t); e.className = c; if (x) e.textContent = x; return e; };
  var bar = make('div', 'v5-bar'); d.body.appendChild(bar);
  addEventListener('scroll', function () { var m = root.scrollHeight - innerHeight; bar.style.scale = (m > 0 ? scrollY / m : 0) + ' 1'; }, { passive: true });
  d.addEventListener('pointerdown', function (e) {
    snd('unlock');
    if (!on() || !e.target.closest('button,a,.btn')) return;
    var host = e.target.closest('dialog[open]') || d.body;
    for (var i = 0; i < 8; i++) (function (i) {
      var s = make('i', 'v5-spark'), a = i * Math.PI / 4; host.appendChild(s);
      s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.style.background = ['#fff', '#ffd66b', '#8fd0ff', '#ff9d9d'][i % 4];
      var an = s.animate([{ transform: 'rotate(' + a + 'rad) translateX(6px)', opacity: 1 }, { transform: 'rotate(' + a + 'rad) translateX(34px) scaleX(.2)', opacity: 0 }], 420);
      an.onfinish = function () { s.remove(); };
    })(i);
  }, true);
  if (!home) {
    d.addEventListener('pointerover', function (e) {
      var el = e.target.closest('button,.btn,.v5-tile,.contact-card');
      if (el && !el.disabled && e.pointerType === 'mouse' && !el.contains(e.relatedTarget)) snd('hover');
    });
    var dock = make('nav', 'v5-dock'), t = make('button', '', '🎒'); t.type = 'button'; t.setAttribute('aria-label', 'Open quick menu'); t.setAttribute('aria-expanded', 'false');
    t.onclick = function () { t.setAttribute('aria-expanded', String(dock.classList.toggle('open'))); snd('pop'); };
    dock.appendChild(t);
    [['🏠', 'Home', 'index.html'], ['📊', 'My stats', 'stats.html'], ['ℹ️', 'About', 'about.html'], ['✉️', 'Contact', 'contact.html']].forEach(function (x) {
      var a = make('a', '', x[0]); a.href = x[2]; a.title = x[1]; a.setAttribute('aria-label', x[1]); dock.appendChild(a);
    });
    d.body.appendChild(dock);
  }
  if (!on()) return;
  ['✏️', '📏', '📒', '🖍️', '📐'].forEach(function (x, i) { var c = make('span', 'v5-chalk', x); c.setAttribute('aria-hidden', 'true'); c.style.left = 4 + i * 22 + '%'; c.style.animationDelay = i * 3.4 + 's'; d.body.appendChild(c); });
  d.addEventListener('pointermove', function (e) {
    var el = e.target.closest('.btn-primary,.v5-tile'); if (!el || e.pointerType !== 'mouse' || el.disabled) return;
    var r = el.getBoundingClientRect(); el.style.transform = 'translate(' + (e.clientX - r.left - r.width / 2) * .08 + 'px,' + (e.clientY - r.top - r.height / 2) * .15 + 'px)';
    el.addEventListener('pointerleave', function () { el.style.transform = ''; }, { once: true });
  });
  var h = d.querySelector('h1');
  if (!home && h && !h.children.length && !h.classList.contains('about-chalk-title')) {
    var text = h.textContent, k = 0, abc = 'ABCDEFGHJKLMNPRSTUVWXYZ';
    h.setAttribute('aria-label', text.trim());
    var id = setInterval(function () {
      k += .5; h.textContent = text.split('').map(function (c, i) { return i < k || !/[A-Za-z]/.test(c) ? c : abc[Math.random() * abc.length | 0]; }).join('');
      if (k >= text.length) clearInterval(id);
    }, 35);
  }
})();
