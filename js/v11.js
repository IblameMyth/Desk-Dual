(function () {
  var d = document;
  var snd = function () { var s = window.ClassroomSounds; if (s && s.hover) s.hover(); };
  function chips(sel) {
    if (sel.dataset.v11 || sel.options.length < 2 || sel.options.length > 5) return;
    sel.dataset.v11 = 1;
    var box = d.createElement('div'); box.className = 'v11-chips'; box.setAttribute('role', 'group');
    var label = sel.labels && sel.labels[0]; if (label) box.setAttribute('aria-label', label.textContent.trim());
    function paint() { [].forEach.call(box.children, function (b, i) { b.setAttribute('aria-pressed', i === sel.selectedIndex); b.disabled = sel.disabled; }); }
    [].forEach.call(sel.options, function (o, i) {
      var b = d.createElement('button'); b.type = 'button'; b.textContent = o.textContent;
      b.addEventListener('click', function (e) {
        e.preventDefault(); sel.selectedIndex = i; snd();
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        paint();
      });
      box.appendChild(b);
    });
    sel.style.display = 'none'; sel.after(box); sel.addEventListener('change', paint); paint();
  }
  d.querySelectorAll('select').forEach(chips);
})();
