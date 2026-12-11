/* =====================================================================
   Textes modifiables depuis l'espace admin.
   Chaque texte modifiable porte data-edit="clé" dans le HTML ; si une valeur
   est enregistrée dans Supabase (table site_texts), elle remplace le texte d'origine.
   Format : *texte* = italique doré, **texte** = gras, retour à la ligne = saut de ligne.
   ===================================================================== */
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js?v=20261207a';

// Pages anglaises (/en/) : on applique les textes enregistrés sous la clé « en:<clé> ».
// Sans texte anglais enregistré, la page garde sa traduction d'origine.
const PREFIX = /^en/i.test(document.documentElement.lang || '') ? 'en:' : '';

const CACHE = 'reva-texts-v1';
const escHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** texte "admin" -> HTML */
export function toHTML(v) {
  return escHTML(v)
    .replace(/\*\*(.+?)\*\*/gs, '<b>$1</b>')
    .replace(/\*(.+?)\*/gs, '<em>$1</em>')
    .replace(/\r?\n/g, '<br/>');
}
/** HTML d'origine -> texte "admin" */
export function fromHTML(html) {
  const d = document.createElement('div');
  d.innerHTML = html.replace(/\s*<br\s*\/?>\s*/gi, '\n');
  const walk = (n) => [...n.childNodes].map((c) => {
    if (c.nodeType === 3) return c.textContent.replace(/[ \t\r\n]+/g, ' ');
    if (c.nodeType !== 1) return '';
    const inner = walk(c);
    const t = c.tagName.toLowerCase();
    return t === 'em' || t === 'i' ? `*${inner}*` : t === 'b' || t === 'strong' ? `**${inner}**` : inner;
  }).join('');
  return walk(d).replace(/ *\n */g, '\n').trim();
}
/** applique une valeur à un élément (met aussi à jour le lien tel:/mailto:) */
export function applyText(el, value) {
  value = String(value).replace(/(?:\+?221[ \u00a0\u202f.-]*)?(?:77|78)[ \u00a0\u202f.-]*149[ \u00a0\u202f.-]*82[ \u00a0\u202f.-]*50(?!\d)/g, '+221 78 175 23 23'); // REVA mobile historique
  el.innerHTML = toHTML(value);
  if (el.tagName === 'A') {
    const href = el.getAttribute('href') || '';
    if (href.startsWith('tel:')) el.setAttribute('href', 'tel:+' + value.replace(/\D/g, ''));
    else if (href.startsWith('mailto:')) el.setAttribute('href', 'mailto:' + value.trim());
  }
}
function applyAll(map, root = document) {
  root.querySelectorAll('[data-edit]').forEach((el) => {
    const v = map[PREFIX + el.dataset.edit];
    if (typeof v === 'string' && v.trim()) applyText(el, v);
  });
}

// pas d'application automatique si la page est affichée dans l'aperçu de l'admin : l'admin s'en charge
if (document.querySelector('[data-edit]') && !window.frameElement?.hasAttribute('data-admin-preview')) {
  try { applyAll(JSON.parse(localStorage.getItem(CACHE) || '{}')); } catch { /* cache illisible : ignoré */ }
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    fetch(`${SUPABASE_URL}/rest/v1/site_texts?select=key,value`, { headers: { apikey: SUPABASE_ANON_KEY } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((rows) => {
        const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
        localStorage.setItem(CACHE, JSON.stringify(map));
        applyAll(map);
      })
      .catch(() => { /* hors ligne ou Supabase indisponible : textes d'origine */ });
  }
}
