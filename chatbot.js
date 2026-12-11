/* =====================================================================
   REVA — Assistant du site (remplace la bulle WhatsApp).
   Les réponses viennent de la fonction Supabase « chat » (Gemini), qui garde la clé secrète.
   Le lien WhatsApp reste disponible dans l'en-tête de l'assistant et en cas de panne.
   Si JavaScript ne charge pas, la bulle WhatsApp d'origine (.wa-fab) reste affichée.
   ===================================================================== */
import { localAnswer } from './chatbot-local.js?v=20261211a';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js?v=20261207a';
import { EN, LANG, asset, t } from './i18n.js?v=20261211a';

const CHAT_URL = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/chat` : '';
const STORE_KEY = 'reva-chat-v1-' + ((document.documentElement.lang || 'fr').slice(0, 2));
const MAX_LEN = 600;
const PAGE_OF = { ventes: 'ventes-directes', vefa: 'biens-en-vefa', terrains: 'terrains' };

const WELCOME = EN
  ? "Hello 👋 I'm the **REVA Real Estate** assistant. I can help you find a property, understand buying from abroad or financing. What are you looking for?"
  : "Bonjour 👋 Je suis l'assistant de **REVA Immobilier**. Je peux vous aider à trouver un bien, à comprendre l'achat depuis l'étranger ou le financement. Que recherchez-vous ?";
const CHIPS = EN ? ['Apartments available in Dakar', 'Buying from abroad', 'Land for sale', 'Financing my purchase', 'Talk to an advisor'] : ['Appartements disponibles à Dakar', 'Acheter depuis l’étranger', 'Terrains à vendre', 'Financer mon achat', 'Parler à un conseiller'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('fr-FR');
const FROM = EN ? 'From ' : 'Dès ';

const ICON = {
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7.5L7 20.5V17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path class="dots" d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/></svg>',
  reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/></svg>',
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3a.5.5 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3z"/></svg>',
  window: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></svg>',
};

// ------------------------------------------------------------------ catalogue (pour les fiches dans le chat)
let biensP = null;
function biens() {
  if (!biensP) biensP = import('./data/store.js?v=20261211a').then(({ BIENS }) => {
    const map = new Map();
    for (const [cat, list] of Object.entries(BIENS)) for (const b of list) if (!map.has(String(b.id))) map.set(String(b.id), { ...b, page: PAGE_OF[cat] });
    return map;
  }).catch(() => new Map());
  return biensP;
}
const prixOf = (b) => b.prix ? `${b.lot ? FROM : ''}${nf.format(b.prix)} F CFA` : b.prixM2 ? `${FROM}${nf.format(b.prixM2)} F CFA/m²` : (EN ? 'Price on request' : 'Prix sur demande');
const imgOf = (b) => (b.imgs && b.imgs[0]) || asset('assets/biens/25527-1.webp');

// ------------------------------------------------------------------ rendu du texte (sûr : tout est échappé)
function renderText(text, map) {
  const refs = [];
  let s = esc(text);
  s = s.replace(/\[\[\s*(\w+)\s*\]\]/g, (_, ref) => {
    const b = map.get(ref);
    if (b && !refs.includes(ref)) refs.push(ref);
    return b ? `<b>${esc(b.titre)}</b>` : `${EN ? 'ref.' : 'réf.'} ${ref}`;
  });
  s = s.replace(/\[([^\]]{1,80})\]\(([^)\s]{1,120})\)/g, (m, label, url) => {
    // REVA URL PROPRES : liens IA compatibles (anciens et nouveaux).
    const local = url.match(/^(index|ventes-directes|biens-en-vefa|terrains|vendez|diaspora|pret-immobilier|co-financement|qui-sommes-nous)(?:\.html)?(\?[\w%=|.&;+\-]*)?(#[\w-]+)?$/i);
    if (local) {
      const slug = local[1].toLowerCase();
      const href = (slug === 'index' ? './' : slug) + (local[2] || '') + (local[3] || '');
      return `<a href="${href}">${label}</a>`;
    }
    return /^https:\/\/wa\.me\/\d+(?:\?[\w%=|.&;+\-]*)?$/.test(url) ? `<a href="${url}" target="_blank" rel="noopener">${label}</a>` : label;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  // listes « - » et retours à la ligne
  const out = []; let list = null;
  for (const line of s.split('\n')) {
    const li = line.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)/);
    if (li) { (list ||= []).push(`<li>${li[1]}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    if (line.trim()) out.push(`<p>${line}</p>`);
  }
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return { html: out.join(''), refs };
}

function cardHTML(b) {
  const meta = [t(b.type), b.surface ? `${nf.format(b.surface)} m²` : '', b.chambres ? `${b.chambres} ${EN ? 'bd.' : 'ch.'}` : ''].filter(Boolean).join(' · ');
  return `<a class="rc-card" href="${b.page}#bien-${encodeURIComponent(b.id)}">
    <img src="${esc(imgOf(b))}" alt="" loading="lazy" />
    <span class="rc-card-b"><b>${esc(b.titre)}</b><small>${esc(b.quartier || '')}${meta ? ` — ${esc(meta)}` : ''}</small><em>${esc(prixOf(b))}</em></span>
    <span class="rc-card-go" aria-hidden="true">›</span></a>`;
}

// ------------------------------------------------------------------ widget
function init() {
  const fab0 = document.querySelector('.wa-fab');
  const waHref = fab0?.getAttribute('href') || 'https://wa.me/221781752323';
  const waUrl = (t) => `https://wa.me/221781752323?text=${encodeURIComponent(t)}`;
  fab0?.remove();

  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = new URL('chatbot.css?v=20261211a', import.meta.url).href;
  document.head.appendChild(css);

  const fab = document.createElement('button');
  fab.className = 'rc-fab'; fab.type = 'button';
  fab.setAttribute('aria-label', 'Ouvrir l’assistant REVA'); fab.setAttribute('aria-expanded', 'false');
  fab.innerHTML = `${ICON.chat}<i class="rc-dot" aria-hidden="true"></i>`;

  const hint = document.createElement('button');
  hint.className = 'rc-hint'; hint.type = 'button'; hint.hidden = true;
  hint.innerHTML = 'Une question ? <b>Je vous réponds</b>';

  const box = document.createElement('section');
  box.className = 'rc'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Assistant REVA Immobilier');
  box.innerHTML = `
    <header class="rc-head">
      <span class="rc-ava">${ICON.window}</span>
      <span class="rc-ttl"><b>Assistant REVA</b><small><i></i>En ligne · réponse immédiate</small></span>
      <a class="rc-ic rc-wa" href="${esc(waHref)}" target="_blank" rel="noopener" title="Écrire à un conseiller sur WhatsApp" aria-label="Écrire à un conseiller sur WhatsApp">${ICON.wa}</a>
      <button class="rc-ic rc-reset" type="button" title="Nouvelle conversation" aria-label="Nouvelle conversation">${ICON.reset}</button>
      <button class="rc-ic rc-close" type="button" title="Fermer" aria-label="Fermer l’assistant">${ICON.close}</button>
    </header>
    <div class="rc-log" aria-live="polite" data-no-i18n></div>
    <form class="rc-form">
      <textarea rows="1" maxlength="${MAX_LEN}" placeholder="Écrivez votre question…" aria-label="Votre question"></textarea>
      <button type="submit" class="rc-send" aria-label="Envoyer">${ICON.send}</button>
    </form>
    <p class="rc-note">Assistant automatique : informations à confirmer avec un conseiller. Ne partagez pas de données sensibles.</p>`;

  document.body.append(box, hint, fab);
  const log = box.querySelector('.rc-log');
  const form = box.querySelector('.rc-form');
  const ta = box.querySelector('textarea');
  const sendBtn = box.querySelector('.rc-send');

  let history = [];
  try { history = JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]'); } catch { history = []; }
  const save = () => { try { sessionStorage.setItem(STORE_KEY, JSON.stringify(history.slice(-30))); } catch {} };
  let busy = false;
  let aiPauseUntil = 0;

  const scroll = () => requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });

  async function addBot(text, { extra = '', chips = null } = {}) {
    text = String(text).replace(/(?:\+?221[ \u00a0\u202f.-]*)?(?:77|78)[ \u00a0\u202f.-]*149[ \u00a0\u202f.-]*82[ \u00a0\u202f.-]*50(?!\d)/g, '+221 78 175 23 23'); // REVA mobile historique
    const map = await biens();
    const { html, refs } = renderText(text, map);
    const el = document.createElement('div');
    el.className = 'rc-msg bot';
    el.innerHTML = `<div class="rc-bub">${html}${extra}</div>${refs.length ? `<div class="rc-cards">${refs.slice(0, 4).map((r) => cardHTML(map.get(r))).join('')}</div>` : ''}`;
    if (chips) el.insertAdjacentHTML('beforeend', `<div class="rc-chips">${chips.map((c) => `<button type="button" class="rc-chip">${esc(c)}</button>`).join('')}</div>`);
    log.appendChild(el); scroll();
  }
  function addUser(text) {
    const el = document.createElement('div');
    el.className = 'rc-msg me';
    el.innerHTML = `<div class="rc-bub">${esc(text).replace(/\n/g, '<br>')}</div>`;
    log.appendChild(el); scroll();
  }
  function typing(on) {
    log.querySelector('.rc-typing')?.remove();
    if (on) { log.insertAdjacentHTML('beforeend', '<div class="rc-msg bot rc-typing"><div class="rc-bub"><i></i><i></i><i></i></div></div>'); scroll(); }
  }

  async function renderAll() {
    log.innerHTML = '';
    await addBot(WELCOME, { chips: history.length ? null : CHIPS });
    for (const m of history) m.role === 'user' ? addUser(m.text) : await addBot(m.text);
  }

  const fallback = (why) => `<div class="rc-fallback"><span>${why}</span><a class="rc-wa-btn" href="${esc(waUrl(EN ? 'Hello REVA, I am contacting you from your website.' : 'Bonjour REVA, je vous contacte depuis votre site.'))}" target="_blank" rel="noopener">${ICON.wa} ${EN ? 'Message us on WhatsApp' : 'Écrire sur WhatsApp'}</a></div>`;

  async function ask(text) {
    text = text.trim().slice(0, MAX_LEN);
    if (!text || busy) return;
    log.querySelectorAll('.rc-chips').forEach((c) => c.remove());
    if (/^(parler à un conseiller|talk to an advisor)$/i.test(text)) {
      addUser(text);
      await addBot(EN ? 'With pleasure! A REVA advisor will answer you directly on WhatsApp.' : 'Avec plaisir ! Un conseiller REVA vous répond directement sur WhatsApp.', { extra: fallback('') });
      return;
    }
    busy = true; sendBtn.disabled = true;
    addUser(text);
    history.push({ role: 'user', text }); save();
    typing(true);
    // réponse de secours, sans IA (catalogue + questions fréquentes)
    const local = async (why) => {
      console.info('Assistant REVA : réponse de secours (' + why + ')');
      const a = localAnswer(text, await biens(), LANG);
      typing(false);
      history.push({ role: 'assistant', text: a.text }); save();
      await addBot(a.text, { chips: a.chips, extra: a.wa ? fallback('') : '' });
    };
    try {
      if (!CHAT_URL) return await local('IA non configurée');
      if (Date.now() < aiPauseUntil) return await local('IA en pause après une surcharge');
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 45000);
      const r = await fetch(CHAT_URL, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ messages: history.slice(-12), page: location.pathname.split('/').pop() || './', lang: LANG }),
      });
      clearTimeout(t);
      const data = await r.json().catch(() => ({}));
      if (data.tried) console.warn('Assistant REVA — essais Gemini :\n' + data.tried.join('\n'));
      if (r.ok && data.reply) {
        typing(false);
        history.push({ role: 'assistant', text: data.reply }); save();
        await addBot(data.reply);
        return;
      }
      if (r.status === 429 || r.status === 503) aiPauseUntil = Date.now() + 60000; // on laisse souffler Google 1 min
      await local(`${data.error || 'HTTP ' + r.status}${data.detail ? ' — ' + data.detail : ''}`);
    } catch (e) {
      aiPauseUntil = Date.now() + 30000;
      await local(String(e));
    } finally {
      busy = false; sendBtn.disabled = false;
    }
  }

  let rendered = false;
  async function open() {
    hint.hidden = true; sessionStorage.setItem('reva-chat-hint', '1');
    box.hidden = false; fab.setAttribute('aria-expanded', 'true'); fab.classList.add('is-open');
    fab.innerHTML = ICON.close;
    document.documentElement.classList.add('rc-open');
    requestAnimationFrame(() => box.classList.add('in'));
    if (!rendered) { rendered = true; await renderAll(); }
    scroll();
    if (matchMedia('(hover: hover)').matches) ta.focus();
  }
  function close() {
    box.classList.remove('in'); fab.setAttribute('aria-expanded', 'false'); fab.classList.remove('is-open');
    fab.innerHTML = `${ICON.chat}<i class="rc-dot" aria-hidden="true"></i>`;
    document.documentElement.classList.remove('rc-open');
    setTimeout(() => { if (!box.classList.contains('in')) box.hidden = true; }, 220);
    fab.focus();
  }

  fab.addEventListener('click', () => (box.hidden ? open() : close()));
  hint.addEventListener('click', open);
  box.querySelector('.rc-close').addEventListener('click', close);
  box.querySelector('.rc-reset').addEventListener('click', async () => { if (busy) return; history = []; save(); await renderAll(); ta.focus(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  log.addEventListener('click', (e) => {
    const chip = e.target.closest('.rc-chip');
    if (chip) { ask(chip.textContent); return; }
    if (e.target.closest('.rc-card')) close(); // la fiche du bien s'ouvre sur la page
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); const v = ta.value; ta.value = ''; ta.style.height = ''; ask(v); });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  ta.addEventListener('input', () => { ta.style.height = ''; ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`; });

  // petite invitation, une fois par visite
  if (!sessionStorage.getItem('reva-chat-hint')) setTimeout(() => { if (box.hidden) hint.hidden = false; }, 6000);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
