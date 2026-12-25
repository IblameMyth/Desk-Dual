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
