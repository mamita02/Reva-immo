/* =====================================================================
   REVA — Assistant de secours (sans IA, sans réseau).
   Utilisé quand Gemini est surchargé ou indisponible : il comprend les demandes
   les plus courantes (recherche de biens, diaspora, financement, documents…)
   et répond à partir du catalogue chargé sur la page.
   Réponse au même format que l'IA : **gras**, [lien](page.html), [[réf]] = fiche du bien.
   ===================================================================== */

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nf = new Intl.NumberFormat('fr-FR');
const has = (t, re) => re.test(t);
const PAGE_OF = { ventes: 'ventes-directes.html', vefa: 'biens-en-vefa.html', terrains: 'terrains.html' };
const PAGE_NAME = { 'ventes-directes.html': 'Ventes directes', 'biens-en-vefa.html': 'Biens en VEFA', 'terrains.html': 'Terrains' };
// paliers du filtre de prix du catalogue (catalogue.js)
const PRICE_STEPS = [0, 5e6, 10e6, 20e6, 30e6, 50e6, 75e6, 100e6, 125e6, 150e6, 200e6, 250e6, 300e6, 400e6, 500e6, 750e6, 1e9];
const EUR = 655.957;

const AGENCE = "**REVA Immobilier** — Fann Résidence, Immeuble Nelly, 2e étage, Dakar.\n- Téléphone : +221 33 821 20 82\n- Mobile / WhatsApp : +221 78 175 23 23\n- E-mail : contact@reva.sn";

const TYPES = [
  ['Studio', /\bstudios?\b/],
  ['Appartement', /\b(appart\w*|apparts?|f[1-7]|t[1-7]|duplex|penthouse)\b/],
  ['Villa', /\b(villas?|maisons?)\b/],
  ['Terrain', /\b(terrains?|parcelles?|lots?)\b/],
  ['Immeuble', /\bimmeubles?\b/],
  ['Commerce', /\b(commerces?|local|locaux|bureaux?|boutiques?|magasins?)\b/],
];

/* ---------------------------------------------------------------- budget */
function parseBudget(t) {
  let s = t.replace(/(\d)[\s. ](?=\d{3}\b)/g, '$1'); // 100 000 000 -> 100000000
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  const re = /(\d+(?:\.\d+)?)\s*(milliards?|mds?|millions?|mio|m(?![²2])\b|mf\b|k\b|mille)?\s*(€|euros?|eur\b|f\s?cfa|fcfa|cfa|f\b|francs?)?/g;
  const vals = []; let m; let eur = false;
  while ((m = re.exec(s))) {
    let v = parseFloat(m[1]); const u = m[2] || ''; const cur = m[3] || '';
    if (/^(milliard|md)/.test(u)) v *= 1e9;
    else if (/^(million|mio|m$|mf)/.test(u)) v *= 1e6;
    else if (/^(k|mille)/.test(u)) v *= 1e3;
    else if (v < 100000) continue; // « 3 chambres », « F4 », une référence… : pas un prix
    if (/€|eur/.test(cur) || (/€|euros?/.test(s) && !/cfa/.test(cur))) { v *= EUR; eur = true; }
    vals.push(v);
  }
  if (!vals.length) return null;
  if (/\bentre\b/.test(s) && vals.length >= 2) return { min: Math.min(...vals), max: Math.max(...vals), eur };
  const v = vals[0];
  if (/(plus de|au moins|minimum|a partir de|superieur|au dela)/.test(s)) return { min: v, eur };
  if (/(environ|autour|aux alentours|a peu pres|vers)/.test(s)) return { min: v * 0.8, max: v * 1.2, eur };
  return { max: v, eur };
}
const fmtM = (v) => (v >= 1e9 ? `${nf.format(+(v / 1e9).toFixed(2))} milliard${v >= 2e9 ? 's' : ''}` : v >= 1e6 ? `${nf.format(Math.round(v / 1e6))} millions` : nf.format(Math.round(v))) + ' F CFA';

/* ---------------------------------------------------------------- critères */
function criteria(t, all) {
  const c = { types: [], quartiers: [], budget: parseBudget(t), ch: 0, fn: 0, vefa: false };
  for (const [type, re] of TYPES) if (re.test(t)) c.types.push(type);
  const f = t.match(/\b[ft]([1-7])\b/); if (f) c.fn = +f[1];
  const ch = t.match(/(\d)\s*(chambres?|ch\b|pieces?)/); if (ch) c.ch = +ch[1];
  if (!c.ch && c.fn) c.ch = Math.max(1, c.fn - 1); // F4 = 3 chambres
  c.vefa = /\b(vefa|sur plan|neufs?|neuve|programmes?|en construction|livraison)\b/.test(t);
  // quartiers connus du catalogue (le plus long d'abord : « Liberté 6 Extension » avant « Liberté 6 »)
  const qs = [...new Set(all.map((b) => b.quartier).filter(Boolean))].sort((a, b) => b.length - a.length);
  let rest = t;
  for (const q of qs) {
    const fq = fold(q);
    if (fq.length > 2 && new RegExp(`(^|[^a-z0-9])${fq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(rest)) { c.quartiers.push(q); rest = rest.replace(fq, ' '); }
  }
  return c;
}

function search(all, c, relax = 0) {
  return all.filter((b) => {
    if (b.statut === 'Vendu') return false;
    if (c.vefa && b.cat !== 'vefa') return false;
    if (c.types.length && !c.types.includes(b.type)) return false;
    if (relax < 3 && c.quartiers.length && !c.quartiers.some((q) => fold(b.quartier).includes(fold(q)) || fold(q).includes(fold(b.quartier)))) return false;
    if (relax < 1 && c.ch && b.chambres && b.chambres < c.ch) return false;
    if (relax < 1 && c.fn && !b.chambres && !new RegExp(`\\bf${c.fn}\\b`).test(fold(b.titre))) return false;
    const p = b.prix || 0;
    if (c.budget && p) {
      const k = relax >= 2 ? 1.25 : 1;
      if (c.budget.max && p > c.budget.max * k) return false;
      if (c.budget.min && p < c.budget.min / k) return false;
    }
    if (c.budget && !p && relax < 2) return false; // prix sur demande : seulement si on élargit
    return true;
  });
}

function catalogueLink(c, page) {
  const u = new URLSearchParams();
  if (c.types.length && page !== 'terrains.html') u.set('type', c.types.join('|'));
  if (c.quartiers.length) u.set('quartier', c.quartiers.join('|'));
  if (c.budget) {
    const lo = c.budget.min ? Math.max(0, PRICE_STEPS.findLastIndex((s) => s <= c.budget.min)) : 0;
    const hi = c.budget.max ? PRICE_STEPS.findIndex((s) => s >= c.budget.max) : -1;
    u.set('prix', `${lo}-${hi < 0 ? PRICE_STEPS.length - 1 : hi}`);
  }
  if (c.ch) u.set('ch', c.ch);
  const qs = u.toString().replace(/%7C/g, '|');
  return `${page}${qs ? '?' + qs : ''}`;
}

function describe(c) {
  const parts = [];
  const tl = { Appartement: 'appartements', Villa: 'villas', Terrain: 'terrains', Studio: 'studios', Immeuble: 'immeubles', Commerce: 'locaux commerciaux' };
  parts.push(c.types.length ? c.types.map((x) => tl[x] || x).join(' / ') : 'biens');
  if (c.vefa) parts.push('sur plan (VEFA)');
  if (c.ch) parts.push(`avec ${c.ch} chambre${c.ch > 1 ? 's' : ''} ou plus`);
  if (c.quartiers.length) parts.push(`à ${c.quartiers.join(', ')}`);
  if (c.budget) {
    const b = c.budget;
    parts.push(b.min && b.max ? `entre ${fmtM(b.min)} et ${fmtM(b.max)}` : b.max ? `jusqu'à ${fmtM(b.max)}` : `à partir de ${fmtM(b.min)}`);
  }
  return parts.join(' ');
}

function answerSearch(t, all) {
  const c = criteria(t, all);
  let res = search(all, c), relaxed = 0;
  while (!res.length && relaxed < 3) res = search(all, c, ++relaxed);
  if (c.budget) { // les plus proches du budget en premier
    const target = c.budget.max || c.budget.min;
    res.sort((a, b) => Math.abs((a.prix || 9e12) - target) - Math.abs((b.prix || 9e12) - target));
  }
  const what = describe(c);
  const eur = c.budget?.eur ? `\n(Budget converti au taux fixe 1 € = 655,957 F CFA.)` : '';
  if (!res.length) {
    return { text: `Je n'ai pas trouvé de ${what} dans notre catalogue pour le moment.${eur}\nUn conseiller peut vous prévenir dès qu'un bien correspondant arrive, ou vous proposer des alternatives.`, wa: true };
  }
  const pages = [...new Set(res.map((b) => b.page))];
  const page = c.vefa ? 'biens-en-vefa.html' : c.types.length === 1 && c.types[0] === 'Terrain' ? 'terrains.html' : pages.length === 1 ? pages[0] : (pages.includes('ventes-directes.html') ? 'ventes-directes.html' : pages[0]);
  const top = res.slice(0, 4).map((b) => `[[${b.id}]]`).join(' ');
  const head = relaxed
    ? `Je n'ai pas de correspondance exacte pour des ${what}, mais voici les biens les plus proches :`
    : `J'ai trouvé **${res.length} ${res.length > 1 ? 'biens' : 'bien'}** correspondant à votre recherche (${what}). Les plus pertinents :`;
  const more = res.length > 4 ? `\nVoir toute la sélection : [${PAGE_NAME[page] || 'le catalogue'}](${relaxed ? page : catalogueLink(c, page)})` : '';
  return { text: `${head}\n${top}${more}${eur}\nVoulez-vous organiser une visite, sur place ou en vidéo ?`, chips: ['Organiser une visite', 'Affiner ma recherche'] };
}

/* ---------------------------------------------------------------- questions fréquentes */
const FAQ = [
  { re: /\b(etranger|diaspora|a distance|visio|video|procuration|depuis (la )?france|depuis l'?exterieur|expatri|sans venir|je vis (en|au|aux|a))/, text:
    "Oui, vous pouvez acheter depuis l'étranger avec REVA, sans vous déplacer :\n- **Visite en visio** en direct, ou par un proche de confiance sur place\n- **Contrôle des documents** (titre foncier, état des droits réels, permis) avant toute offre\n- **Signature** lors de votre séjour ou par **procuration notariée**\n- **Paiement sécurisé** via le notaire\nTout le parcours est détaillé sur la page [Diaspora](diaspora.html).", chips: ['Appartements disponibles à Dakar', 'Financer mon achat'] },
  { re: /\b(plusieurs|a deux|a trois|a [2-9] (freres|soeurs|amis|personnes|associes|cousins)|en famille|freres?|soeurs?|cousins?|co.?financ|co.?acqu|indivision|sci\b|associes?|cotis)/, text:
    "Acheter à plusieurs, c'est possible et encadré :\n- **Indivision** : chacun possède une part du bien, inscrite dans l'acte\n- **SCI** : une société achète le bien, chacun détient des parts\n- **Apports + prêt** : les proches réunissent l'apport, un co-acquéreur emprunte le reste\nLes parts de chacun sont fixées chez le notaire dès le départ. Tout est expliqué sur la page [Co-financement](co-financement.html), avec un simulateur." },
  { re: /\b(pret|credit|banque|financ|mensualit|emprunt|taux|apport|echelonn|payer en plusieurs)/, text:
    "Pour financer votre achat :\n- Simulez votre mensualité sur la page [Prêt immobilier](pret-immobilier.html)\n- Nos conseillers montent le dossier avec les banques partenaires\n- Pour les biens **en VEFA** (sur plan), le paiement est **échelonné** selon l'avancement des travaux\nLes taux et l'éligibilité dépendent de votre situation : un conseiller peut faire le point avec vous.", chips: ['Biens en VEFA', 'Organiser un rendez-vous'] },
  { re: /\b(vendre|vends|estimation|estimer|mettre en vente|mandat|faire vendre)/, text:
    "Vous souhaitez vendre ? REVA s'occupe de tout : **estimation** de votre bien, **diffusion** auprès des acheteurs au Sénégal et dans la diaspora, **visites**, puis accompagnement jusqu'au notaire.\nDéposez votre bien sur la page [Vendez](vendez.html)." },
  { re: /\b(titre foncier|tf\b|bail|deliberation|documents?|papiers?|notaire|frais de notaire|droits reels|permis|cadastre|acte de vente|securis|arnaque)/, text:
    "Le **titre foncier** est le titre de propriété le plus sûr au Sénégal : c'est le document à vérifier en priorité.\nAvant toute offre, REVA contrôle le dossier (titre foncier, état des droits réels, permis), puis le compromis et la vente sont signés **chez le notaire**, qui reçoit aussi les paiements.\nPour les frais exacts d'un bien précis, un conseiller vous fera une estimation." },
  { re: /\b(adresse|ou etes|ou se trouve|agence|bureau|horaires?|ouvert|telephone|numero|appeler|joindre|contact|email|mail)\b/, text: AGENCE },
];

const SELL = /\b((je|nous|on)\s+(\w+\s+){0,2}(vendre|vends|vendons)|mettre (en vente|a vendre)|faire (estimer|vendre)|estimation|estimer|(vendre|vends) (ma|mon|notre|nos|mes))\b/;
const VISITE = /\b(visite|visiter|voir le bien|rendez.?vous|rdv|rencontrer|disponibilite)/;
const GREET = /^(bonjour|bonsoir|salut|slt|bjr|hello|hi|coucou|cc|salam|asalaa?m\w*|hey)\b/;
const THANKS = /^(merci|super|parfait|ok|d'accord|top|genial)\b/;

/**
 * Réponse locale à un message du visiteur.
 * @param {string} message
 * @param {Map<string, object>} biens  ref -> bien (avec .page)
 * @returns {{text: string, chips?: string[], wa?: boolean}}
 */
export function localAnswer(message, biens) {
  const t = fold(message).replace(/[’']/g, "'").trim();
  const all = [...biens.values()].map((b) => ({ ...b, cat: Object.keys(PAGE_OF).find((k) => PAGE_OF[k] === b.page) }));
  const words = t.split(/\s+/).filter(Boolean).length;

  if (GREET.test(t) && words <= 4) return { text: "Bonjour ! 😊 Je suis l'assistant de REVA Immobilier. Que recherchez-vous : un appartement, une villa, un terrain ? Dites-moi le quartier et votre budget, je vous montre ce que nous avons.", chips: ['Appartements disponibles à Dakar', 'Acheter depuis l’étranger', 'Terrains à vendre'] };
  if (THANKS.test(t) && words <= 4) return { text: "Avec plaisir ! N'hésitez pas si vous avez une autre question. 🙂" };
  if (/^affiner ma recherche$/.test(t)) return { text: "Bien sûr ! Précisez-moi par exemple : **le type** (appartement, villa, terrain), **le quartier**, **votre budget** et **le nombre de chambres**.\nExemple : « appartement 3 chambres à Mermoz, budget 150 millions »." };
  if (/^(organiser une visite|organiser un rendez-vous)$/.test(t) || (VISITE.test(t) && words <= 8)) return { text: "Avec plaisir ! Un conseiller organise la visite avec vous, sur place ou **en vidéo** si vous êtes à l'étranger. Écrivez-nous sur WhatsApp en précisant le bien qui vous intéresse.", wa: true };

  if (SELL.test(t)) return { text: FAQ.find((f) => f.re.source.includes('vendre')).text };

  // une référence de bien citée (ex. « réf 25619 »)
  const ref = t.match(/\b(\d{5})\b/);
  if (ref && biens.has(ref[1])) {
    const b = biens.get(ref[1]);
    return { text: `Voici le bien **réf. ${b.id}** : [[${b.id}]]\nStatut : **${b.statut || 'Disponible'}**. Pour une visite ou plus d'informations, un conseiller vous répond rapidement.`, chips: ['Organiser une visite'] };
  }

  const c = criteria(t, all);
  const looksSearch = c.types.length || c.quartiers.length || c.budget || c.ch || c.vefa ||
    /\b(acheter|achat|cherche|recherche|biens?|logements?|disponibles?|a vendre|proposez|avez.?vous|investir|investissement)\b/.test(t);
  // les questions « comment / est-ce possible » vont d'abord vers la FAQ
  const faq = FAQ.find((f) => f.re.test(t));
  if (faq && (!looksSearch || /\b(comment|est.?ce|possible|puis.?je|peut.?on|faut.?il|quels? sont|c'?est quoi|qu'?est.?ce)\b/.test(t) || !(c.types.length || c.quartiers.length || c.budget))) {
    return { text: faq.text, chips: faq.chips };
  }
  if (c.vefa && !c.types.length && !c.quartiers.length && !c.budget) {
    const n = all.filter((b) => b.cat === 'vefa' && b.statut !== 'Vendu');
    return { text: `La **VEFA** (vente sur plan) permet d'acheter un logement neuf avant ou pendant sa construction, avec un **paiement échelonné** selon l'avancement des travaux. Nous avons **${n.length} programmes** en ce moment, par exemple :\n${n.slice(0, 3).map((b) => `[[${b.id}]]`).join(' ')}\nTous les programmes : [Biens en VEFA](biens-en-vefa.html)` };
  }
  if (looksSearch) return answerSearch(t, all);

  return {
    text: "Je ne suis pas certain de bien comprendre votre demande. Je peux vous aider à :\n- **trouver un bien** (ex. « villa aux Almadies, budget 300 millions »)\n- **acheter depuis l'étranger**\n- **financer votre achat** ou **acheter à plusieurs**\n- **vendre votre bien**\nSinon, un conseiller vous répond directement sur WhatsApp.",
    chips: ['Appartements disponibles à Dakar', 'Acheter depuis l’étranger', 'Financer mon achat'], wa: true,
  };
}
