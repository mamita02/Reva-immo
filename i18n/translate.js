/* =====================================================================
   REVA — Moteur de traduction FR → EN (partagé navigateur / Node).
   - Un « bloc » (élément ne contenant que du texte et des balises de mise
     en forme : em, b, br, a, span…) est traduit d'un seul tenant, clé =
     son HTML intérieur normalisé.
   - Sinon chaque morceau de texte est traduit séparément.
   - Attributs traduits : alt, aria-label, placeholder, title, content (meta).
   Le dictionnaire vient de i18n/en.js ({ phrases, patterns }).
   ===================================================================== */
(function (g) {
  var INLINE = { EM: 1, B: 1, STRONG: 1, I: 1, BR: 1, SPAN: 1, A: 1, SMALL: 1, SUP: 1, SUB: 1, U: 1, MARK: 1 };
  var SKIP = { SCRIPT: 1, STYLE: 1, SVG: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, TEMPLATE: 1, svg: 1 };
  var ATTRS = ['alt', 'aria-label', 'placeholder', 'title'];
  var META = /^(description|og:title|og:description|og:image:alt|og:site_name|twitter:title|twitter:description|twitter:image:alt)$/;

  function norm(s) { return String(s).replace(/\s+/g, ' ').replace(/\s*<br\s*\/?>\s*/gi, '<br>').trim(); }
  function hasLetters(s) { return /[A-Za-zÀ-ÿ]{2}/.test(s); }

  function make(dict) {
    var phrases = dict.phrases || {};
    var patterns = (dict.patterns || []).map(function (p) { return [new RegExp('^' + p[0] + '$'), p[1]]; });

    function tr(s) {
      var k = norm(s);
      if (!k || !hasLetters(k)) return null;
      if (Object.prototype.hasOwnProperty.call(phrases, k)) return phrases[k];
      for (var i = 0; i < patterns.length; i++) {
        var m = k.match(patterns[i][0]);
        if (m) {
          var rep = patterns[i][1];
          return typeof rep === 'function' ? rep.apply(null, m) : k.replace(patterns[i][0], rep);
        }
      }
      return null;
    }

    // élément « bloc » : uniquement texte + balises inline, et au moins une balise
    function isBlock(el) {
      var kids = el.childNodes, hasEl = false;
      for (var i = 0; i < kids.length; i++) {
        var c = kids[i];
        if (c.nodeType === 1) {
          if (!INLINE[c.tagName] || c.hasAttribute('data-edit') || c.hasAttribute('data-no-i18n')) return false;
          if (c.tagName !== 'BR' && !isInline(c)) return false;
          hasEl = true;
        } else if (c.nodeType !== 3 && c.nodeType !== 8) return false;
      }
      return hasEl && hasLetters(el.textContent);
    }
    function isInline(el) {
      var kids = el.childNodes;
      for (var i = 0; i < kids.length; i++) {
        var c = kids[i];
        if (c.nodeType === 1 && (!INLINE[c.tagName] || !isInline(c))) return false;
      }
      return true;
    }
    function blockKey(el) { return norm(el.innerHTML.replace(/<!--[\s\S]*?-->/g, '')); }

    function attrs(el, collect) {
      for (var i = 0; i < ATTRS.length; i++) {
        var a = ATTRS[i], v = el.getAttribute(a);
        if (v && hasLetters(v)) {
          if (collect) collect(norm(v));
          else { var t = tr(v); if (t != null) el.setAttribute(a, t); }
        }
      }
      if (el.tagName === 'META') {
        var n = el.getAttribute('name') || el.getAttribute('property') || '';
        var c = el.getAttribute('content');
        if (META.test(n) && c) { if (collect) collect(norm(c)); else { var t2 = tr(c); if (t2 != null) el.setAttribute('content', t2); } }
      }
      if (el.tagName === 'INPUT' && /^(submit|button)$/i.test(el.type || '') && el.value) {
        if (collect) collect(norm(el.value)); else { var t3 = tr(el.value); if (t3 != null) el.value = t3; }
      }
    }

    function textNode(n, collect) {
      var v = n.nodeValue;
      if (!hasLetters(v)) return;
      if (collect) return collect(norm(v));
      var t = tr(v);
      if (t == null) return;
      var lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
      var out = lead + t + trail;
      if (out !== v) n.nodeValue = out;
    }

    /** traduit (ou collecte, si collect est fourni) un sous-arbre */
    function walk(node, collect) {
      if (!node) return;
      if (node.nodeType === 3) return textNode(node, collect);
      if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
      if (node.nodeType === 1) {
        if (node.hasAttribute('data-no-i18n')) return;
        if (SKIP[node.tagName]) { if (node.tagName === 'TEXTAREA') attrs(node, collect); return; }
        attrs(node, collect);
        if (isBlock(node)) {
          var k = blockKey(node);
          if (collect) return collect(k, true);
          var t = tr(k);
          if (t != null) { if (t !== k) node.innerHTML = t; return; }
        }
      }
      var kids = Array.prototype.slice.call(node.childNodes);
      for (var i = 0; i < kids.length; i++) walk(kids[i], collect);
    }

    return { tr: tr, walk: walk, norm: norm };
  }

  var api = { make: make, norm: norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else g.REVA_I18N = api;
})(this);
