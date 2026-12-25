(function () {
  var d = document, grid = d.querySelector('.game-grid');
  if (!grid) return;
  var snd = function () { var s = window.ClassroomSounds; if (s && s.hover) s.hover(); };
  var cards = [].slice.call(grid.querySelectorAll('.game-card'));
  cards.forEach(function (c) {
    var fx = d.createElement('span'); fx.className = 'v10-fx'; fx.setAttribute('aria-hidden', 'true'); c.appendChild(fx);
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      fx.style.setProperty('--mx', e.clientX - r.left + 'px');
      fx.style.setProperty('--my', e.clientY - r.top + 'px');
    });
  });
  var groups = [
    ['All games', ''],
    ['Quick reflex', 'penfight chidiya-udd bottle-flip pencil-tower stone-paper-scissors'],
    ['Brain games', 'battleship chop-sticks npat behrupiye-ko-pakdo ashta-chamma'],
    ['Guess and bluff', 'raja-rani behrupiye-ko-pakdo hand-cricket stone-paper-scissors']
  ];
  var bar = d.createElement('div'); bar.className = 'v10-tabs'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Filter games');
  groups.forEach(function (g, i) {
    var b = d.createElement('button'); b.type = 'button'; b.textContent = g[0]; b.setAttribute('aria-pressed', !i);
    b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') snd(); });
    b.addEventListener('click', function () {
      snd();
      [].forEach.call(bar.children, function (x) { x.setAttribute('aria-pressed', x === b); });
      grid.classList.toggle('v10-filtered', !!i);
      cards.forEach(function (c) {
        var id = c.getAttribute('href').split('.')[0];
        c.hidden = !!i && g[1].split(' ').indexOf(id) < 0;
      });
    });
    bar.appendChild(b);
  });
  grid.before(bar);
})();
(function(){var k=document.querySelector('.td-dock'),f=document.querySelector('.home-footer');if(k&&f)f.before(k);})();
