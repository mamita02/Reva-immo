import { BIENS } from './data/store.js?v=20261211a';
import { sendDemande } from './demandes.js?v=20261211a';
import { asset, EN } from './i18n.js?v=20261211a';

/* =========================================================================
   REVA — Accueil
   Hero vidéo + barre de recherche, carrousel 3D (CSS) des biens filtrables,
   section Financement, chiffres et formulaire de contact.
   ========================================================================= */

const $ = (s, el = document) => el.querySelector(s);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const isMobile = matchMedia('(max-width: 760px)').matches;

/* ---------- vidéo du hero ---------- */
const video = $('#heroVideo');
function startVideo() {
  video.src = isMobile ? video.dataset.srcMobile : video.dataset.src;
  video.muted = true;
  const p = video.play();
  if (p && p.catch) p.catch(() => {});                   // lecture auto bloquée : le poster reste affiché
}

/* =========================================================================
   SECTIONS : carrousel, biens, chiffres, formulaire
   ========================================================================= */
/* ---------- outils ---------- */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('fr-FR');
const fold = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const mill = (n) => (n >= 1e9 ? `${+(n / 1e9).toFixed(2)} Md` : `${+(n / 1e6).toFixed(1)} M`).replace('.', ',');

/* ---------- catalogue réuni : ventes directes, VEFA, terrains ---------- */
const CATS = {
  ventes:   { page: 'ventes-directes', label: 'Vente directe' },
  vefa:     { page: 'biens-en-vefa',   label: 'VEFA' },
  terrains: { page: 'terrains',        label: 'Terrain' },
};
const ALL = Object.keys(CATS).flatMap((c) => BIENS[c].map((b) => ({ ...b, cat: c })))
  .filter((b) => b.statut === 'Disponible' && b.imgs?.length);
const QUARTIERS = [...new Set(ALL.map((b) => b.quartier).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'fr'));
const BUDGETS = [[0, 50e6, 'Moins de 50 M'], [50e6, 100e6, '50 à 100 M'], [100e6, 200e6, '100 à 200 M'], [200e6, 500e6, '200 à 500 M'], [500e6, Infinity, 'Plus de 500 M']];
const CAROUSEL_MAX = 24;
// sélection par défaut : 4 biens de chaque catégorie, alternés, avec un prix affiché

// Sélection variée des trois catégories du catalogue
const DEFAULT = (() => {
  const shuffle = (list) => {
    const arr = [...list];

    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }

    return arr;
  };

  const seen = new Set();

  const pick = (cat) => {
    return shuffle(
      ALL.filter((b) => b.cat === cat && b.prix > 0)
    ).filter((b) => {
      if (seen.has(b.id)) return false;
      if (cat === 'ventes' && fold(b.type) === 'terrain') {
        return false;
      }
      return true;
    }).slice(0, 4).map((b) => {
      seen.add(b.id);
      return b;
    });
  };

  const terrains = pick('terrains');
  const vefa = pick('vefa');
  const ventes = pick('ventes');

  const result = [];

  for (let i = 0; i < 4; i++) {
    result.push(ventes[i], vefa[i], terrains[i]);
  }

  return result.filter(Boolean);
})();


// Accueil : 4 cartes catégories affichées par défaut dans le carrousel (photos du portefeuille REVA)
const isVilla = (b) => fold(b.type) === 'villa';
const CAT_CARDS = [
  { kind: 'cat', label: EN ? 'Off-plan (VEFA)' : 'Biens en VEFA', titre: EN ? 'Invest off-plan' : 'Investir sur plan', desc: EN ? 'New apartments, bought off-plan before completion.' : 'Appartements neufs, achetés sur plan avant leur livraison.', img: asset('assets/biens/23503-1.webp'), href: 'biens-en-vefa', n: ALL.filter((b) => b.cat === 'vefa').length },
  { kind: 'cat', label: EN ? 'Direct sales' : 'Ventes directes', titre: EN ? 'Ready to move in' : 'Prêts à habiter', desc: EN ? 'Apartments available in Dakar.' : 'Appartements disponibles à Dakar.', img: asset('assets/biens/25548-1.webp'), href: 'ventes-directes', n: ALL.filter((b) => b.cat === 'ventes').length },
  { kind: 'cat', label: EN ? 'Land' : 'Terrains', titre: EN ? 'Build your project' : 'Bâtir votre projet', desc: EN ? 'Building plots in Dakar and the surrounding region.' : 'Parcelles à bâtir à Dakar et dans sa région.', img: asset('assets/biens/25165-1.webp'), href: 'terrains', n: ALL.filter((b) => b.cat === 'terrains' && !isVilla(b)).length },
  { kind: 'cat', label: 'Villas', titre: EN ? 'Live large' : 'Vivre en grand', desc: EN ? 'Houses and villas for sale in Senegal.' : 'Maisons et villas à vendre au Sénégal.', img: asset('assets/biens/24528-1.webp'), href: 'ventes-directes?type=Villa', n: ALL.filter((b) => b.cat === 'ventes' && isVilla(b)).length },
];

/* ---------- carrousel 3D des biens ---------- */
// Les cadres sont espacés de 30° quel que soit leur nombre ; l'anneau boucle sur la liste filtrée.
// Rotation uniquement par glissement horizontal (souris, doigt, pavé tactile) — pas au scroll vertical.
const ring = $('#ring'), carouselEl = $('#carousel'), idxEl = $('#carouselIndex');
let ringRot = 0, ringTarget = 0, dragging = false;
const cardAngle = 30;
let shown = [];
function buildCarousel(list) {
  shown = list;
  ring.innerHTML = list.map((b, k) => {
    if (b.kind === 'cat') return `
    <article class="card" data-i="${k}">
      <a class="card-zoom" href="${b.href}" draggable="false" style="cursor:pointer" aria-label="${esc(b.label)}">
        <img src="${b.img}" alt="${esc(b.label)} — ${EN ? 'REVA Real Estate' : 'REVA Immobilier'}" draggable="false" loading="lazy" />
      </a>
      <div class="card-body">
        <span class="num" style="font-size:14px;letter-spacing:.14em;font-weight:600">${String(k + 1).padStart(2, '0')} — ${esc(b.label)}</span>
        <h3><a href="${b.href}" draggable="false">${esc(b.titre)}</a></h3>
        <p>${esc(b.desc)}</p>
        <div class="card-foot"><em>${b.n ? (EN ? `${b.n} propert${b.n > 1 ? 'ies' : 'y'}` : `${b.n} bien${b.n > 1 ? 's' : ''}`) : ''}</em><a class="card-go" href="${b.href}" draggable="false">${EN ? 'See properties' : 'Voir les biens'} →</a></div>
      </div>
    </article>`;
    const specs = [b.surface && `${nf.format(b.surface)} m²`, b.chambres && `${b.chambres} chambres`, b.sdb && `${b.sdb} sdb`, !b.chambres && b.type].filter(Boolean).join(' · ');
    const price = b.prix ? `${b.lot ? 'dès ' : ''}${mill(b.prix)} F CFA` : 'Prix sur demande';
    const url = `${CATS[b.cat].page}#bien-${b.id}`;
    return `
    <article class="card" data-i="${k}">
      <button class="card-zoom" type="button" data-zoom="${k}" aria-label="Agrandir les photos : ${esc(b.titre)}">
        <img src="${b.imgs[0]}" alt="${esc(b.titre)}" draggable="false" loading="lazy" />
        <span class="card-photos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>${b.imgs.length} photo${b.imgs.length > 1 ? 's' : ''}</span>
      </button>
      <div class="card-body">
        <span class="num">${String(k + 1).padStart(2, '0')} — ${CATS[b.cat].label} · ${esc(b.quartier)}</span>
        <h3><a href="${url}" draggable="false">${esc(b.titre)}</a></h3>
        <p>${esc(specs)}</p>
        <div class="card-foot"><em>${price}</em><a class="card-go" href="${url}" draggable="false">Voir le bien →</a></div>
      </div>
    </article>`;
  }).join('');
  ringRot = ringTarget = 0;
  carouselEl.classList.toggle('empty', !list.length);
}
const snap = () => { ringTarget = Math.round(ringTarget / cardAngle) * cardAngle; };
function layoutCarousel() {
  const R = innerWidth < 760 ? Math.max(420, innerWidth * 1.28) : Math.min(840, innerWidth * 0.56);   // mobile : les voisines dépassent juste sur les bords
  const cards = ring.children, n = cards.length;
  if (!n) { idxEl.textContent = '00 / 00'; return; }
  const pos = -ringRot / cardAngle;
  let best = 0, bestD = 1e9;
  for (let i = 0; i < n; i++) {
    let off = (((i - pos) % n) + n) % n;
    if (off > n / 2) off -= n;
    const a = off * cardAngle, d = Math.abs(a);
    cards[i].style.transform = `rotateY(${a}deg) translateZ(${R}px)`;
    const op = d < 8 ? 1 : d < 22 ? lerp(1, 0.38, (d - 8) / 14) : d < 80 ? lerp(0.38, 0, (d - 22) / 58) : 0;
    cards[i].style.opacity = op.toFixed(3);
    cards[i].style.zIndex = String(200 - Math.round(d));   // la carte du centre toujours devant
    cards[i].style.pointerEvents = d < 15 && !dragging ? 'auto' : 'none';
    if (d < bestD) { bestD = d; best = i; }
  }
  ring.style.transform = `translateZ(${-R}px) rotateX(-3deg)`;
  idxEl.textContent = `${String(best + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
}
function carouselLoop() {
  ringRot += (ringTarget - ringRot) * (dragging ? 0.35 : 0.1);
  layoutCarousel();
  requestAnimationFrame(carouselLoop);
}
{
  const DEG_PER_PX = 0.16;
  let x0 = 0, lastX = 0, lastT = 0, vel = 0, startTarget = 0;
  let down = false, pid = 0;
  carouselEl.addEventListener('pointerdown', (e) => {
    down = true; pid = e.pointerId; x0 = lastX = e.clientX; lastT = performance.now(); vel = 0; startTarget = ringTarget;
  });
  carouselEl.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (!dragging) {
      if (Math.abs(e.clientX - x0) < 6) return;
      dragging = true; carouselEl.setPointerCapture(pid); carouselEl.classList.add('grabbing');
    }
    const now = performance.now();
    vel = (e.clientX - lastX) / Math.max(1, now - lastT); lastX = e.clientX; lastT = now;
    ringTarget = startTarget + (e.clientX - x0) * DEG_PER_PX;
  });
  const end = () => {
    down = false;
    if (!dragging) return;
    dragging = false; carouselEl.classList.remove('grabbing');
    ringTarget += clamp(vel * 80, -45, 45);   // élan : un geste rapide fait tourner plus loin
    snap();
  };
  carouselEl.addEventListener('pointerup', end);
  carouselEl.addEventListener('click', (e) => {
    if (Math.abs(lastX - x0) > 6) { e.preventDefault(); e.stopPropagation(); lastX = x0; return; }
    const z = e.target.closest('[data-zoom]');
    if (z) openViewer(shown[+z.dataset.zoom]);
  }, true);
  carouselEl.addEventListener('pointercancel', end);
  // pavé tactile / molette horizontale (gauche ↔ droite) ; la molette verticale fait défiler la page normalement
  let wheelTimer;
  carouselEl.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    ringTarget -= e.deltaX * DEG_PER_PX * 0.6;
    clearTimeout(wheelTimer); wheelTimer = setTimeout(snap, 140);
  }, { passive: false });
  $('#prev').onclick = () => { ringTarget += cardAngle; snap(); };
  $('#next').onclick = () => { ringTarget -= cardAngle; snap(); };
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (document.querySelector('.vw.open')) return;
    const r = carouselEl.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    if (e.key === 'ArrowLeft') { ringTarget += cardAngle; snap(); }
    if (e.key === 'ArrowRight') { ringTarget -= cardAngle; snap(); }
  });
}


/* ---------- visionneuse : toutes les photos d'un bien, en grand ---------- */
const VW = (() => {
  const root = document.createElement('div');
  root.className = 'vw'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Photos du bien');
  root.innerHTML = `
    <div class="vw-top"><div class="vw-t"><b id="vwTitle"></b><small id="vwN"></small></div>
      <a class="btn btn-gold vw-go" id="vwGo" href="#">Voir le bien →</a>
      <button class="vw-x" type="button" aria-label="Fermer">✕</button></div>
    <div class="vw-stage"><button class="vw-nav prev" type="button" aria-label="Photo précédente">←</button>
      <img id="vwImg" alt="" /><button class="vw-nav next" type="button" aria-label="Photo suivante">→</button></div>
    <div class="vw-thumbs" id="vwThumbs"></div>`;
  document.body.append(root);
  return root;
})();
let vwB = null, vwI = 0;
function vwShow(i) {
  const n = vwB.imgs.length; vwI = (i + n) % n;
  $('#vwImg').src = vwB.imgs[vwI]; $('#vwImg').alt = `${vwB.titre} — photo ${vwI + 1}`;
  $('#vwN').textContent = `${vwI + 1} / ${n}`;
  VW.querySelectorAll('.vw-thumbs button').forEach((t, k) => t.classList.toggle('on', k === vwI));
  { const st = VW.querySelector('.vw-thumbs'), on = st?.querySelector('.on'); if (on) st.scrollTo({ left: on.offsetLeft - (st.clientWidth - on.offsetWidth) / 2 }); }
}
function openViewer(b) {
  if (!b) return;
  vwB = b;
  $('#vwTitle').textContent = b.titre;
  $('#vwGo').href = `${CATS[b.cat].page}#bien-${b.id}`;
  $('#vwThumbs').innerHTML = b.imgs.length > 1 ? b.imgs.map((src, k) => `<button type="button" data-k="${k}" aria-label="Photo ${k + 1}"><img src="${src}" alt="" loading="lazy" /></button>`).join('') : '';
  VW.classList.toggle('single', b.imgs.length < 2);
  vwShow(0);
  VW.classList.add('open'); document.body.classList.add('lock');
  VW.querySelector('.vw-x').focus();
}
function closeViewer() { VW.classList.remove('open'); document.body.classList.remove('lock'); }
VW.querySelector('.vw-x').addEventListener('click', closeViewer);
VW.querySelector('.prev').addEventListener('click', () => vwShow(vwI - 1));
VW.querySelector('.next').addEventListener('click', () => vwShow(vwI + 1));
$('#vwThumbs').addEventListener('click', (e) => { const t = e.target.closest('[data-k]'); if (t) vwShow(+t.dataset.k); });
VW.querySelector('.vw-stage').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeViewer(); });
addEventListener('keydown', (e) => {
  if (!VW.classList.contains('open')) return;
  if (e.key === 'Escape') closeViewer();
  if (e.key === 'ArrowLeft') vwShow(vwI - 1);
  if (e.key === 'ArrowRight') vwShow(vwI + 1);
}, true);
{ let sx = null; const st = VW.querySelector('.vw-stage');
  st.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  st.addEventListener('pointerup', (e) => { if (sx !== null && Math.abs(e.clientX - sx) > 50) vwShow(vwI + (e.clientX < sx ? 1 : -1)); sx = null; }); }

/* ---------- barre de recherche du hero : filtre le carrousel ---------- */
function setupSearch() {
  const form = $('#heroSearch');
  const hsRO = new ResizeObserver(() => document.documentElement.style.setProperty('--hs-h', `${form.offsetHeight}px`)); hsRO.observe(form);
  const q = form.elements.q, cat = form.elements.cat, quart = form.elements.quartier, bud = form.elements.budget;
  quart.innerHTML += QUARTIERS.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
  bud.innerHTML += BUDGETS.map((x, i) => `<option value="${i}">${x[2]} F CFA</option>`).join('');
  const res = $('#svcResult'), all = $('#svcAll'), reset = $('#svcReset');
  const active = () => q.value.trim() || cat.value || quart.value || bud.value !== '';
  const apply = () => {
    const words = fold(q.value).split(/\s+/).filter(Boolean);
    const B = bud.value === '' ? null : BUDGETS[+bud.value];
    const list = !active() ? CAT_CARDS : ALL.filter((b) =>
      (!cat.value || b.cat === cat.value) &&
      (!quart.value || b.quartier === quart.value) &&
      (!B || (b.prix && b.prix >= B[0] && b.prix < B[1])) &&
      words.every((w) => fold(`${b.titre} ${b.quartier} ${b.type} ${b.adresse || ''}`).includes(w)));
    buildCarousel(list.slice(0, CAROUSEL_MAX));
    const n = list.length;
    res.textContent = !active() ? (EN ? 'Our four property categories.' : 'Nos quatre catégories de biens.')
      : n ? `${n} bien${n > 1 ? 's' : ''} correspond${n > 1 ? 'ent' : ''} à votre recherche${n > CAROUSEL_MAX ? ` (${CAROUSEL_MAX} affichés)` : ''}.` : 'Aucun bien ne correspond : élargissez votre recherche.';
    reset.hidden = !active();
    const u = new URLSearchParams();
    if (q.value.trim()) u.set('q', q.value.trim());
    if (quart.value) u.set('quartier', quart.value);
    all.href = `${CATS[cat.value || 'ventes'].page}${u.toString() ? '?' + u : ''}`;
    all.firstChild.textContent = cat.value ? `Voir tous les résultats dans « ${$('option:checked', cat).textContent} » →` : 'Voir tout le catalogue →';
  };
  let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(apply, 180); });
  [cat, quart, bud].forEach((el) => el.addEventListener('change', apply));
  form.addEventListener('submit', (e) => { e.preventDefault(); apply(); $('#services').scrollIntoView({ behavior: 'smooth' }); });
  reset.addEventListener('click', () => { form.reset(); apply(); });
  apply();
}

/* ---------- Financement : liste éditoriale + grande photo en arche ---------- */
const FIN = {
  pret: { page: 'pret-immobilier', label: 'Découvrir le prêt immobilier', rows: [
    { t: 'Simuler ma mensualité', d: 'Prix, apport, taux et durée : votre mensualité calculée en direct.', tag: 'Simulateur', img: asset('assets/financement/Simuler_ma_ mensualité.png'), href: 'pret-immobilier#simulateur' },
    { t: 'Connaître ma capacité d’emprunt', d: 'À partir de vos revenus, le budget d’achat à viser.', tag: 'Simulateur', img: asset('assets/financement/Capacité_demprunt.png'), href: 'pret-immobilier#simulateur' },
    { t: 'Un dossier bien monté', d: 'Nous réunissons les pièces et présentons un dossier complet à la banque.', tag: 'Accompagnement', img: asset('assets/financement/Un_dossier_bien_ monté.png'), href: 'pret-immobilier' },
    { t: 'Résidents et diaspora', d: 'Salarié, entrepreneur ou Sénégalais de l’extérieur : un dossier adapté.', tag: 'Dakar & étranger', img: asset('assets/financement/Résidents_et_diaspora.png'), href: 'pret-immobilier' },
  ] },
  cofi: { page: 'co-financement', label: 'Découvrir le co-financement', rows: [
    { t: 'L’achat en indivision', d: 'Chacun devient propriétaire d’une part du bien, à hauteur de son apport.', tag: 'Le plus simple', img: asset('assets/financement/Achat_en_ indivision.png'), href: 'co-financement' },
    { t: 'La société civile immobilière', d: 'Une société achète le bien ; chaque co-acquéreur détient des parts.', tag: 'Le plus encadré', img: asset('assets/financement/Société_civile_ immobilière.png'), href: 'co-financement' },
    { t: 'Apports + prêt bancaire', d: 'Les proches réunissent l’apport, un co-acquéreur emprunte le reste.', tag: 'Le plus souple', img: asset('assets/financement/Apports_et_prêt bancaire.png'), href: 'co-financement' },
    { t: 'Simuler la répartition', d: 'Qui met combien, qui possède quoi : la part de chacun calculée.', tag: 'Simulateur', img: asset('assets/financement/Simulation_de_la_répartition.png'), href: 'co-financement#repartition' },
  ] },
};
function buildFinance() {
  const list = $('#finList'), more = $('#finMore');
  const frame = $('#hxFrame'), imgs = [...frame.querySelectorAll('img')], cap = $('#hxCap'), link = $('#hxLink');
  const tabs = [...document.querySelectorAll('.hl-tab')];
  let rows = [], key = 'pret', cur = -1, front = 0, timer;
  const focus = (i) => {
    if (i === cur) return; cur = i;
    const r = rows[i];
    front = 1 - front;
    imgs[front].src = r.img; imgs[front].alt = r.t;
    imgs[front].classList.add('on'); imgs[1 - front].classList.remove('on');
    cap.innerHTML = `<b>${esc(r.tag)}</b>${esc($('.hl-tab.on').firstChild.textContent.trim())}`;
    link.href = r.href;
    list.querySelectorAll('.hx-row').forEach((el) => el.classList.toggle('on', +el.dataset.i === i));
  };
  const auto = () => { clearInterval(timer); timer = setInterval(() => focus((cur + 1) % rows.length), 4200); };
  const show = (k) => {
    key = k; cur = -1; rows = FIN[k].rows;
    tabs.forEach((t) => { const on = t.dataset.fin === k; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
    list.classList.remove('in');
    list.innerHTML = rows.map((r, i) => `
      <li style="--d:${i * 0.06}s"><a class="hx-row" href="${r.href}" data-i="${i}">
        <img class="hx-thumb" src="${r.img}" alt="" loading="lazy" />
        <span class="hx-main"><span class="hx-title">${esc(r.t)}</span><span class="hx-meta">${esc(r.d)}</span></span>
        <span class="hx-price"><small>${esc(r.tag)}</small></span>
        <span class="hx-go" aria-hidden="true">→</span>
      </a></li>`).join('');
    requestAnimationFrame(() => requestAnimationFrame(() => list.classList.add('in')));
    focus(0); auto();
    more.href = FIN[k].page; more.firstChild.textContent = `${FIN[k].label} →`;
  };
  list.addEventListener('pointerover', (e) => { const r = e.target.closest('.hx-row'); if (r) { focus(+r.dataset.i); clearInterval(timer); } });
  list.addEventListener('focusin', (e) => { const r = e.target.closest('.hx-row'); if (r) { focus(+r.dataset.i); clearInterval(timer); } });
  list.addEventListener('pointerleave', auto);
  tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.fin)));
  show('pret');
}

function setupStats() {
  const n = { ventes: BIENS.ventes.length, vefa: BIENS.vefa.length, terrains: BIENS.terrains.length };
  document.querySelectorAll('[data-stat]').forEach((el) => { el.dataset.count = n[el.dataset.stat]; });
}
function setupReveals() {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    e.target.querySelectorAll('[data-count]').forEach(countUp);
    io.unobserve(e.target);
  }), { threshold: 0.2 });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
}
function countUp(el) {
  const to = +el.dataset.count, suf = el.dataset.suffix || '', t0 = performance.now(), dur = 1800;
  const tick = (now) => { const k = easeOut(clamp((now - t0) / dur)); el.textContent = Math.round(to * k) + suf; if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget, status = $('#formOk');
  const button = form.querySelector('button[type="submit"]');
  if (button.disabled) return;
  const d = Object.fromEntries(new FormData(form));
  const nom = String(d.nom || '').trim(), telephone = String(d.tel || '').trim(), email = String(d.email || '').trim();
  const message = [`Projet : ${d.projet || '—'}`, `Budget : ${d.budget || '—'}`, '', String(d.message || '').trim()].join('\n');
  const show = (msg, ok) => {
    status.textContent = msg;
    status.style.color = ok ? 'var(--green)' : '#9f2d25';
    status.classList.add('show');
  };
  status.setAttribute('role', 'status');
  if (nom.length < 2 || nom.length > 120) return show('Veuillez vérifier votre nom.', false);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) return show('Adresse e-mail invalide.', false);
  if (telephone && (telephone.replace(/\D/g, '').length < 8 || telephone.length > 40)) return show('Téléphone invalide.', false);
  if (message.length > 3000) return show('Votre message est trop long.', false);
  const demande = {
    bien_ref: null, bien_titre: null, bien_url: location.href,
    nom, telephone: telephone || null, email, contact_pref: telephone ? 'Appel' : 'E-mail',
    sujets: ['Contact depuis l’accueil', d.projet || 'Projet immobilier'], message, traite: false
  };
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Envoi en cours…';
  status.classList.remove('show');
  try {
    await sendDemande(demande);
    form.reset();
    show('Merci ! Votre demande a bien été enregistrée. Un conseiller REVA vous contactera.', true);
  } catch {
    show('Impossible de confirmer la transmission. Veuillez réessayer ou contacter REVA.', false);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
});

/* =========================================================================
   DÉMARRAGE
   ========================================================================= */
startVideo();
setupSearch();
buildFinance();
setupStats();
setupReveals();
requestAnimationFrame(carouselLoop);