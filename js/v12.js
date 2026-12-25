/* v12: floating dock on every page, and shrink-to-fit for phone game screens */
(function () {
  var d = document;
  var games = [['penfight','🖊️','Pen Fight'],['raja-rani','👑','Raja Rani'],['hand-cricket','🏏','Hand Cricket'],['behrupiye-ko-pakdo','🕵️','Behrupiya'],['stone-paper-scissors','✊','Stone Paper Scissors'],['ashta-chamma','🎲','Ashta Chamma'],['chidiya-udd','🐦','Chidiya Udd'],['chop-sticks','🥢','Chop Sticks'],['battleship','🚢','Battleship'],['pencil-tower','✏️','Pencil Tower'],['bottle-flip','🍾','Bottle Flip'],['npat','📝','Name Place']];
  var page = (location.pathname.split('/').pop() || 'index').replace('.html', '');
  var dock = d.createElement('nav'); dock.className = 'dd-dock'; dock.setAttribute('aria-label', 'Games');
  [['index','🏠','Home']].concat(games).forEach(function (g) {
    var a = d.createElement('a'); a.href = g[0] + '.html'; a.textContent = g[1];
    a.title = g[2]; a.setAttribute('aria-label', g[2]);
    if (g[0] === 'index') a.insertAdjacentHTML('beforeend', '<small>Home</small>');
    if (g[0] === page) a.setAttribute('aria-current', 'page');
    dock.appendChild(a);
  });
  var menu = d.querySelector('.v5-menu');
  if (menu) {
    var more = d.createElement('button'); more.type = 'button'; more.innerHTML = '🎒<small>More</small>';
    more.onclick = function () { menu.click(); }; dock.appendChild(more);
  }
  if (['', 'index', 'about', 'contact', 'stats'].indexOf(page) > -1) d.body.appendChild(dock);
  else d.body.classList.add('no-dock');
  var cur = dock.querySelector('[aria-current]');
  if (cur) dock.scrollLeft = cur.offsetLeft - dock.clientWidth / 2 + 22;

  var timer;
  function fit() {
    timer = 0;
    var els = d.querySelectorAll('.khc-play,.hc-play,.rrc-play,.menu,.app-view');
    [].forEach.call(els, function (el) {
      var y = window.scrollY;
      el.style.zoom = '';
      if (window.innerWidth > 760 || !el.getClientRects().length) return;
      var r = el.getBoundingClientRect();
      var room = window.innerHeight - Math.max(0, r.top + y) - dock.offsetHeight - 14;
      if (r.height > room) el.style.zoom = Math.max(0.64, room / r.height);
      window.scrollTo(0, y);
    });
  }
  function later() { if (!timer) timer = setTimeout(fit, 120); }
  new MutationObserver(later).observe(d.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  addEventListener('resize', later);
  addEventListener('load', later);
  later();
})();
