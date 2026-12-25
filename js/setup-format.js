/* Ashta Chamma format for every setup screen: header, card, BACK, "Before you play".
   Layout only; the game scripts keep control of showing and hiding panels. */
(function () {
  var d = document, menu = d.querySelector('main.menu'), play = d.getElementById('play-area');
  if (!menu || !play) return;
  var panels = [].slice.call(play.querySelectorAll('#setup-ai,#setup-friends,#ai-panel,#friends-panel'));
  if (!panels.length) return;

  var head = d.createElement('div');
  head.className = menu.className.replace(/\bhidden\b/, '') + ' dd-head';
  [].forEach.call(menu.children, function (n) {
    if (n.matches('nav,dialog,section,.v7-acc,.khc-player-grid')) return;
    var c = n.cloneNode(true);
    c.removeAttribute('id');
    [].forEach.call(c.querySelectorAll('[id]:not(svg [id])'), function (x) { x.removeAttribute('id'); });
    head.appendChild(c);
  });
  play.insertBefore(head, play.firstChild);

  panels.forEach(function (p) {
    var back = d.createElement('button');
    back.type = 'button';
    back.className = 'btn dd-back';
    back.textContent = 'BACK';
    back.addEventListener('click', function () {
      var main = d.getElementById('back-menu');
      if (main && !/all games/i.test(main.textContent)) main.click(); else location.reload();
    });
    p.appendChild(back);
  });

  var on = false;
  function sync() {
    var now = !play.classList.contains('hidden') &&
      panels.some(function (p) { return !p.classList.contains('hidden'); });
    var acc = d.querySelector('.v7-acc');
    if (now === on) return;
    on = now;
    d.body.classList.toggle('dd-setup', on);
    if (acc) (on ? play : menu).appendChild(acc);
    if (on) window.scrollTo(0, 0);
  }
  new MutationObserver(sync).observe(play, { subtree: true, attributes: true, attributeFilter: ['class'] });
  sync();
})();
