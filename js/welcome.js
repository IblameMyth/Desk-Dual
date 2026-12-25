(function () {
  var d = document, shell = d.querySelector('.home-shell');
<<<<<<< HEAD
  var cl = d.body.classList, welcome = cl.contains('welcome-page'), lobby = welcome || cl.contains('games-page') || cl.contains('signin-page') || cl.contains('board-page');
=======
  var cl = d.body.classList, welcome = cl.contains('welcome-page'), lobby = welcome || cl.contains('games-page') || cl.contains('signin-page');
>>>>>>> 86ad88054365a8b4ddc190d7852cd1fb7dae61b4
  if (!welcome) cl.add('wl-page');
  var bg = d.createElement('div'); bg.className = 'wl-bg'; bg.setAttribute('aria-hidden', 'true');
  bg.innerHTML = '<i></i><i></i><i></i>'; d.body.prepend(bg);
  addEventListener('pointermove', function (e) { bg.style.setProperty('--x', e.clientX + 'px'); bg.style.setProperty('--y', e.clientY + 'px'); }, { passive: true });
  [['penfight','🖊️','Pen Fight','8%','24%','-10deg'],['hand-cricket','🏏','Hand Cricket','3%','50%','8deg'],['raja-rani','👑','Raja Rani','10%','74%','-6deg'],
   ['ashta-chamma','🎲','Ashta Chamma','85%','26%','10deg'],['battleship','🚢','Battleship','90%','52%','-8deg'],['npat','📝','Name Place Animal Thing','83%','75%','7deg']]
  .forEach(function (g, i) {
    if (!lobby) return; // no clickable stickers over a game in progress
    var a = d.createElement('a'); a.className = 'wl-sticker'; a.href = g[0] + '.html'; a.textContent = g[1];
    a.title = g[2]; a.setAttribute('aria-label', g[2]);
    a.style.cssText = 'left:' + g[3] + ';top:' + g[4] + ';--r:' + g[5] + ';--d:-' + i * 0.8 + 's';
    d.body.appendChild(a); a.style.position = 'fixed'; a.style.zIndex = 2;
  });
  if (!welcome || !shell) return;
  var tiles = d.createElement('div'); tiles.className = 'wl-tiles';
  tiles.innerHTML = '<div class="wl-tile"><b>12 games</b>straight from the last bench</div><div class="wl-tile"><b>AI or friends</b>pick your rival</div><div class="wl-tile"><b>Saved</b>progress follows your account</div>';
  shell.appendChild(tiles);
})();
