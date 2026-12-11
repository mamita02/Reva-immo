/* =====================================================================
   REVA — Traduction en direct des pages anglaises (/en/).
   Les pages /en/ sont déjà traduites à la génération (pour Google) ;
   ce script traduit en plus tout ce que le JavaScript affiche ensuite
   (fiches des biens, filtres, simulateurs, formulaires…).
   Sur les pages françaises, il ne fait que tenir à jour le lien FR / EN.
   ===================================================================== */
(function () {
  var html = document.documentElement;
  var en = /^en/i.test(html.lang || '');

  // lien FR / EN : garde les filtres (?…) et la fiche ouverte (#bien-…)
  function syncSwitch() {
    var links = document.querySelectorAll('a[data-lang-switch]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i], base = a.getAttribute('data-href') || a.getAttribute('href').split(/[?#]/)[0];
      a.setAttribute('data-href', base);
      a.setAttribute('href', base + location.search + location.hash);
    }
  }
  document.addEventListener('DOMContentLoaded', syncSwitch);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-lang-switch]');
    if (a) { syncSwitch(); try { localStorage.setItem('reva-lang', a.getAttribute('hreflang') || ''); } catch (_) {} }
  }, true);

  if (!en || !window.REVA_I18N || !window.REVA_EN) return;
  var T = window.REVA_T = window.REVA_I18N.make(window.REVA_EN);

  var busy = false;
  function run(nodes) {
    busy = true;
    try {
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n.isConnected !== false && (n.nodeType !== 3 || n.parentNode)) T.walk(n);
      }
    }
    finally { busy = false; }
  }
  function skip(n) {
    var el = n.nodeType === 1 ? n : n.parentNode;
    return !el || (el.closest && el.closest('[data-no-i18n]'));
  }
  var mo = new MutationObserver(function (list) {
    if (busy) return;
    var todo = [];
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'childList') {
        // le bloc parent d'abord (ex. « <b>3</b> biens » se traduit d'un seul tenant),
        // puis les éléments ajoutés
        if (m.target.nodeType === 1 && m.target.childElementCount < 8 && !skip(m.target)) todo.push(m.target);
        for (var j = 0; j < m.addedNodes.length; j++) if (!skip(m.addedNodes[j])) todo.push(m.addedNodes[j]);
      } else if (m.type === 'characterData') {
        if (!skip(m.target)) todo.push(m.target);
      } else if (m.type === 'attributes' && !skip(m.target)) {
        var v = m.target.getAttribute(m.attributeName), t = v && T.tr(v);
        if (t != null && t !== v) { busy = true; m.target.setAttribute(m.attributeName, t); busy = false; }
      }
    }
    if (todo.length) run(todo);
  });
  mo.observe(html, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title', 'alt'] });
  // textes déjà présents (ex. remplacés par l'admin avant ce script)
  document.addEventListener('DOMContentLoaded', function () { run([document.body]); });
})();
