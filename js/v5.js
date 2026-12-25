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

/* app navigation: bottom tabs on phones, game drawer with search everywhere */
(function () {
  var d = document, page = location.pathname.split('/').pop().replace('.html', '') || 'index';
  var games = [["ashta-chamma.html", "🎲", "Ashta Chamma"], ["battleship.html", "🚢", "Battleship"], ["behrupiye-ko-pakdo.html", "🕵️", "Behrupiye Ko Pakdo"], ["bottle-flip.html", "🍾", "Bottle Flip"], ["chidiya-udd.html", "🐦", "Chidiya Udd"], ["chop-sticks.html", "🥢", "Chop Sticks"], ["hand-cricket.html", "🏏", "Hand Cricket"], ["npat.html", "📝", "Name Place Animal Thing"], ["pencil-tower.html", "✏️", "Pencil-Box Tower"], ["penfight.html", "🖊️", "Pen Fight"], ["raja-rani.html", "👑", "Raja Rani Chor Sipahi"], ["stone-paper-scissors.html", "✊", "Stone Paper Scissors"]];
  var el = function (h) { var t = d.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  var links = [['index', '🏠', 'Home'], ['stats', '📊', 'My stats'], ['about', 'ℹ️', 'About'], ['contact', '✉️', 'Contact']];
  var sheet = el('<dialog class="v5-sheet" aria-label="All games"><header><input type="search" placeholder="Search games" aria-label="Search games"><button type="button" aria-label="Close">✕</button></header><div class="v5-bento"></div><p hidden>No game by that name. Try another word.</p><nav></nav></dialog>');
  var list = sheet.querySelector('.v5-bento'), input = sheet.querySelector('input'), none = sheet.querySelector('p');
  games.forEach(function (g) { list.appendChild(el('<a class="v5-tile" href="' + g[0] + '"><b>' + g[1] + '</b>' + g[2] + '</a>')); });
  links.forEach(function (l) { sheet.querySelector('nav').appendChild(el('<a href="' + l[0] + '.html">' + l[1] + ' ' + l[2] + '</a>')); });
  input.oninput = function () {
    var q = input.value.trim().toLowerCase(), hits = 0;
    Array.prototype.forEach.call(list.children, function (c) { c.hidden = c.textContent.toLowerCase().indexOf(q) < 0; if (!c.hidden) hits++; });
    none.hidden = hits > 0;
  };
  sheet.querySelector('button').onclick = function () { sheet.close(); };
  sheet.onclick = function (e) { if (e.target === sheet) sheet.close(); };
  /* keep typing in the search box away from the games' key controls */
  sheet.onkeydown = sheet.onkeyup = function (e) { e.stopPropagation(); };
  var open = function () { sheet.showModal(); var s = window.ClassroomSounds; if (s && s.pop) s.pop(); };
  d.body.appendChild(sheet);
  var menu = el('<button type="button" class="v5-menu" aria-label="All games and pages">🎒</button>'); menu.onclick = open; d.body.appendChild(menu);
  if (page !== 'index' && !links.some(function (l) { return l[0] === page; })) return;
  d.body.classList.add('v5-hastabs');
  var tabs = el('<nav class="v5-tabs" aria-label="Main"></nav>');
  links.forEach(function (l) { tabs.appendChild(el('<a href="' + l[0] + '.html"' + (l[0] === page ? ' aria-current="page"' : '') + '><b>' + l[1] + '</b>' + l[2] + '</a>')); });
  var b = el('<button type="button"><b>🎮</b>Games</button>'); b.onclick = open; tabs.insertBefore(b, tabs.children[1]);
  d.body.appendChild(tabs);
})();
