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
let EN = false; // langue de la réponse en cours (fixée par localAnswer)
const L = (fr, en) => (EN ? en : fr);
const PAGE_NAME = () => (EN ? { 'ventes-directes.html': 'Direct sales', 'biens-en-vefa.html': 'Off-plan (VEFA)', 'terrains.html': 'Land' } : { 'ventes-directes.html': 'Ventes directes', 'biens-en-vefa.html': 'Biens en VEFA', 'terrains.html': 'Terrains' });
// paliers du filtre de prix du catalogue (catalogue.js)
const PRICE_STEPS = [0, 5e6, 10e6, 20e6, 30e6, 50e6, 75e6, 100e6, 125e6, 150e6, 200e6, 250e6, 300e6, 400e6, 500e6, 750e6, 1e9];
const EUR = 655.957;

const AGENCE = () => L("**REVA Immobilier** — Fann Résidence, Immeuble Nelly, 2e étage, Dakar.\n- Téléphone : +221 33 821 20 82\n- Mobile / WhatsApp : +221 78 175 23 23\n- E-mail : contact@reva.sn",
  "**REVA Real Estate** — Fann Résidence, Immeuble Nelly, 2nd floor, Dakar.\n- Phone: +221 33 821 20 82\n- Mobile / WhatsApp: +221 78 175 23 23\n- Email: contact@reva.sn");

const TYPES = [
  ['Studio', /\bstudios?\b/],
  ['Appartement', /\b(appart\w*|apparts?|apartments?|flats?|f[1-7]|t[1-7]|duplex|penthouse)\b/],
  ['Villa', /\b(villas?|maisons?|houses?|homes?)\b/],
  ['Terrain', /\b(terrains?|parcelles?|lots?|land|plots?)\b/],
  ['Immeuble', /\b(immeubles?|buildings?)\b/],
  ['Commerce', /\b(commerces?|local|locaux|bureaux?|boutiques?|magasins?|shops?|commercial|retail)\b/],
];

/* ---------------------------------------------------------------- budget */
function parseBudget(t) {
  let s = t.replace(/(\d)[\s. ](?=\d{3}\b)/g, '$1'); // 100 000 000 -> 100000000
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  const re = /(\d+(?:\.\d+)?)\s*(milliards?|billions?|bn\b|mds?|millions?|mio|m(?![²2])\b|mf\b|k\b|mille|thousand)?\s*(€|euros?|eur\b|f\s?cfa|fcfa|cfa|f\b|francs?)?/g;
  const vals = []; let m; let eur = false;
  while ((m = re.exec(s))) {
    let v = parseFloat(m[1]); const u = m[2] || ''; const cur = m[3] || '';
    if (/^(milliard|md|billion|bn)/.test(u)) v *= 1e9;
    else if (/^(million|mio|m$|mf)/.test(u)) v *= 1e6;
    else if (/^(k|mille|thousand)/.test(u)) v *= 1e3;
    else if (v < 100000) continue; // « 3 chambres », « F4 », une référence… : pas un prix
    if (/€|eur/.test(cur) || (/€|euros?/.test(s) && !/cfa/.test(cur))) { v *= EUR; eur = true; }
    vals.push(v);
  }
  if (!vals.length) return null;
  if (/\b(entre|between)\b/.test(s) && vals.length >= 2) return { min: Math.min(...vals), max: Math.max(...vals), eur };
  const v = vals[0];
  if (/(plus de|au moins|minimum|a partir de|superieur|au dela|more than|at least|over|from|above)/.test(s)) return { min: v, eur };
  if (/(environ|autour|aux alentours|a peu pres|vers|around|about|approximately|roughly)/.test(s)) return { min: v * 0.8, max: v * 1.2, eur };
  return { max: v, eur };
}
const fmtM = (v) => (v >= 1e9 ? `${nf.format(+(v / 1e9).toFixed(2))} ${L('milliard' + (v >= 2e9 ? 's' : ''), 'billion')}` : v >= 1e6 ? `${nf.format(Math.round(v / 1e6))} ${L('millions', 'million')}` : nf.format(Math.round(v))) + ' F CFA';

/* ---------------------------------------------------------------- critères */
function criteria(t, all) {
  const c = { types: [], quartiers: [], budget: parseBudget(t), ch: 0, fn: 0, vefa: false };
  for (const [type, re] of TYPES) if (re.test(t)) c.types.push(type);
  const f = t.match(/\b[ft]([1-7])\b/); if (f) c.fn = +f[1];
  const ch = t.match(/(\d)\s*(chambres?|ch\b|pieces?|bed(?:room)?s?\b|bd\b|br\b)/); if (ch) c.ch = +ch[1];
  if (!c.ch && c.fn) c.ch = Math.max(1, c.fn - 1); // F4 = 3 chambres
  c.vefa = /\b(vefa|sur plan|neufs?|neuve|programmes?|en construction|livraison|off.?plan|new.?builds?|under construction|developments?)\b/.test(t);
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
  const tl = EN
    ? { Appartement: 'apartments', Villa: 'villas', Terrain: 'plots of land', Studio: 'studios', Immeuble: 'buildings', Commerce: 'commercial premises' }
    : { Appartement: 'appartements', Villa: 'villas', Terrain: 'terrains', Studio: 'studios', Immeuble: 'immeubles', Commerce: 'locaux commerciaux' };
  parts.push(c.types.length ? c.types.map((x) => tl[x] || x).join(' / ') : L('biens', 'properties'));
  if (c.vefa) parts.push(L('sur plan (VEFA)', 'off-plan (VEFA)'));
  if (c.ch) parts.push(L(`avec ${c.ch} chambre${c.ch > 1 ? 's' : ''} ou plus`, `with ${c.ch} bedroom${c.ch > 1 ? 's' : ''} or more`));
  if (c.quartiers.length) parts.push(`${L('à', 'in')} ${c.quartiers.join(', ')}`);
  if (c.budget) {
    const b = c.budget;
    parts.push(EN
      ? (b.min && b.max ? `between ${fmtM(b.min)} and ${fmtM(b.max)}` : b.max ? `up to ${fmtM(b.max)}` : `from ${fmtM(b.min)}`)
      : (b.min && b.max ? `entre ${fmtM(b.min)} et ${fmtM(b.max)}` : b.max ? `jusqu'à ${fmtM(b.max)}` : `à partir de ${fmtM(b.min)}`));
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
  const eur = c.budget?.eur ? L(`\n(Budget converti au taux fixe 1 € = 655,957 F CFA.)`, `\n(Budget converted at the fixed rate 1 € = 655.957 F CFA.)`) : '';
  if (!res.length) {
    return { text: L(`Je n'ai pas trouvé de ${what} dans notre catalogue pour le moment.${eur}\nUn conseiller peut vous prévenir dès qu'un bien correspondant arrive, ou vous proposer des alternatives.`,
      `I couldn't find any ${what} in our catalogue at the moment.${eur}\nAn advisor can let you know as soon as a matching property comes in, or suggest alternatives.`), wa: true };
  }
  const pages = [...new Set(res.map((b) => b.page))];
  const page = c.vefa ? 'biens-en-vefa.html' : c.types.length === 1 && c.types[0] === 'Terrain' ? 'terrains.html' : pages.length === 1 ? pages[0] : (pages.includes('ventes-directes.html') ? 'ventes-directes.html' : pages[0]);
  const top = res.slice(0, 4).map((b) => `[[${b.id}]]`).join(' ');
  const head = relaxed
    ? L(`Je n'ai pas de correspondance exacte pour des ${what}, mais voici les biens les plus proches :`, `I have no exact match for ${what}, but here are the closest properties:`)
    : L(`J'ai trouvé **${res.length} ${res.length > 1 ? 'biens' : 'bien'}** correspondant à votre recherche (${what}). Les plus pertinents :`,
      `I found **${res.length} ${res.length > 1 ? 'properties' : 'property'}** matching your search (${what}). The most relevant:`);
  const more = res.length > 4 ? `\n${L('Voir toute la sélection', 'See the full selection')} : [${PAGE_NAME()[page] || L('le catalogue', 'the catalogue')}](${relaxed ? page : catalogueLink(c, page)})` : '';
  return { text: `${head}\n${top}${more}${eur}\n${L('Voulez-vous organiser une visite, sur place ou en vidéo ?', 'Would you like to arrange a viewing, on site or by video?')}`, chips: CHIPS_VISIT() };
}

/* ---------------------------------------------------------------- questions fréquentes */
const CHIPS_VISIT = () => L(['Organiser une visite', 'Affiner ma recherche'], ['Arrange a viewing', 'Refine my search']);
const CHIPS_START = () => L(['Appartements disponibles à Dakar', 'Acheter depuis l’étranger', 'Terrains à vendre'], ['Apartments available in Dakar', 'Buying from abroad', 'Land for sale']);

const FAQ = [
  { id: 'diaspora', re: /\b(etranger|diaspora|a distance|visio|video|procuration|depuis (la )?france|depuis l'?exterieur|expatri|sans venir|je vis (en|au|aux|a)|abroad|overseas|remote(ly)?|power of attorney|expat|without (coming|travel)|i live in|from (france|the (uk|us|usa))|outside senegal)/,
    fr: "Oui, vous pouvez acheter depuis l'étranger avec REVA, sans vous déplacer :\n- **Visite en visio** en direct, ou par un proche de confiance sur place\n- **Contrôle des documents** (titre foncier, état des droits réels, permis) avant toute offre\n- **Signature** lors de votre séjour ou par **procuration notariée**\n- **Paiement sécurisé** via le notaire\nTout le parcours est détaillé sur la page [Diaspora](diaspora.html).",
    en: "Yes, you can buy from abroad with REVA, without travelling:\n- **Live video viewing**, or by a trusted relative on site\n- **Document checks** (land title, statement of property rights, permits) before any offer\n- **Signing** during your stay or by **notarised power of attorney**\n- **Secure payment** through the notary\nThe whole process is explained on the [Diaspora](diaspora.html) page.",
    chips: () => L(['Appartements disponibles à Dakar', 'Financer mon achat'], ['Apartments available in Dakar', 'Financing my purchase']) },
  { id: 'cofi', re: /\b(plusieurs|a deux|a trois|a [2-9] (freres|soeurs|amis|personnes|associes|cousins)|en famille|freres?|soeurs?|cousins?|co.?financ|co.?acqu|indivision|sci\b|associes?|cotis|together|several people|with (my )?(family|friends|brothers?|sisters?|partners?)|joint(ly)?|co.?own|co.?buy|pool)/,
    fr: "Acheter à plusieurs, c'est possible et encadré :\n- **Indivision** : chacun possède une part du bien, inscrite dans l'acte\n- **SCI** : une société achète le bien, chacun détient des parts\n- **Apports + prêt** : les proches réunissent l'apport, un co-acquéreur emprunte le reste\nLes parts de chacun sont fixées chez le notaire dès le départ. Tout est expliqué sur la page [Co-financement](co-financement.html), avec un simulateur.",
    en: "Buying with others is possible and well structured:\n- **Joint ownership (indivision)**: each person owns a share of the property, recorded in the deed\n- **SCI**: a company buys the property and each person holds shares\n- **Contributions + loan**: relatives pool the contribution, one co-buyer borrows the rest\nEveryone's share is set at the notary's office from the start. It is all explained on the [Co-financing](co-financement.html) page, with a simulator." },
  { id: 'fin', re: /\b(pret|credit|banque|financ|mensualit|emprunt|taux|apport|echelonn|payer en plusieurs|loan|mortgage|bank|monthly|borrow|interest rate|deposit|instal?ments?)/,
    fr: "Pour financer votre achat :\n- Simulez votre mensualité sur la page [Prêt immobilier](pret-immobilier.html)\n- Nos conseillers montent le dossier avec les banques partenaires\n- Pour les biens **en VEFA** (sur plan), le paiement est **échelonné** selon l'avancement des travaux\nLes taux et l'éligibilité dépendent de votre situation : un conseiller peut faire le point avec vous.",
    en: "To finance your purchase:\n- Simulate your monthly payment on the [Mortgage](pret-immobilier.html) page\n- Our advisors build your file with partner banks\n- For **off-plan (VEFA)** properties, payment is **staged** as construction progresses\nRates and eligibility depend on your situation: an advisor can review it with you.",
    chips: () => L(['Biens en VEFA', 'Organiser un rendez-vous'], ['Off-plan properties', 'Arrange an appointment']) },
  { id: 'sell', re: /\b(vendre|vends|estimation|estimer|mettre en vente|mandat|faire vendre|sell|selling|valuation|value my|appraisal)/,
    fr: "Vous souhaitez vendre ? REVA s'occupe de tout : **estimation** de votre bien, **diffusion** auprès des acheteurs au Sénégal et dans la diaspora, **visites**, puis accompagnement jusqu'au notaire.\nDéposez votre bien sur la page [Vendez](vendez.html).",
    en: "Want to sell? REVA takes care of everything: **valuation** of your property, **marketing** to buyers in Senegal and in the diaspora, **viewings**, then support all the way to the notary.\nList your property on the [Sell](vendez.html) page." },
  { id: 'docs', re: /\b(titre foncier|tf\b|bail|deliberation|documents?|papiers?|notaire|frais de notaire|droits reels|permis|cadastre|acte de vente|securis|arnaque|land title|title deed|lease|papers|notary|permit|deed|safe|scam|fraud)/,
    fr: "Le **titre foncier** est le titre de propriété le plus sûr au Sénégal : c'est le document à vérifier en priorité.\nAvant toute offre, REVA contrôle le dossier (titre foncier, état des droits réels, permis), puis le compromis et la vente sont signés **chez le notaire**, qui reçoit aussi les paiements.\nPour les frais exacts d'un bien précis, un conseiller vous fera une estimation.",
    en: "The **land title (titre foncier)** is the safest form of ownership in Senegal: it is the first document to check.\nBefore any offer, REVA checks the file (land title, statement of property rights, permits); the preliminary contract and the sale are then signed **at the notary's office**, which also receives the payments.\nFor the exact costs of a specific property, an advisor will give you an estimate." },
  { id: 'contact', re: /\b(adresse|ou etes|ou se trouve|agence|bureau|horaires?|ouvert|telephone|numero|appeler|joindre|contact|email|mail|address|where are you|office|opening hours|open|phone|number|call)\b/, text: AGENCE },
];
const faqText = (f) => (f.text ? f.text() : L(f.fr, f.en));

const SELL = /\b((je|nous|on)\s+(\w+\s+){0,2}(vendre|vends|vendons)|mettre (en vente|a vendre)|faire (estimer|vendre)|estimation|estimer|(vendre|vends) (ma|mon|notre|nos|mes)|(i|we)\s+(\w+\s+){0,2}(sell|selling)|sell (my|our)|valuation|value my)\b/;
const VISITE = /\b(visite|visiter|voir le bien|rendez.?vous|rdv|rencontrer|disponibilite|viewing|visit|see the property|appointment|meet)/;
const GREET = /^(bonjour|bonsoir|salut|slt|bjr|hello|hi|coucou|cc|salam|asalaa?m\w*|hey|good (morning|afternoon|evening))\b/;
const THANKS = /^(merci|super|parfait|ok|d'accord|top|genial|thanks?|thank you|great|perfect|cheers)\b/;

/**
 * Réponse locale à un message du visiteur.
 * @param {string} message
 * @param {Map<string, object>} biens  ref -> bien (avec .page)
 * @param {'fr'|'en'} [lang]
 * @returns {{text: string, chips?: string[], wa?: boolean}}
 */
export function localAnswer(message, biens, lang = 'fr') {
  EN = lang === 'en';
  const t = fold(message).replace(/[’']/g, "'").trim();
  const all = [...biens.values()].map((b) => ({ ...b, cat: Object.keys(PAGE_OF).find((k) => PAGE_OF[k] === b.page) }));
  const words = t.split(/\s+/).filter(Boolean).length;

  if (GREET.test(t) && words <= 4) return { text: L("Bonjour ! 😊 Je suis l'assistant de REVA Immobilier. Que recherchez-vous : un appartement, une villa, un terrain ? Dites-moi le quartier et votre budget, je vous montre ce que nous avons.", "Hello! 😊 I'm the REVA Real Estate assistant. What are you looking for: an apartment, a villa, a plot of land? Tell me the area and your budget and I'll show you what we have."), chips: CHIPS_START() };
  if (THANKS.test(t) && words <= 4) return { text: L("Avec plaisir ! N'hésitez pas si vous avez une autre question. 🙂", "You're welcome! Feel free to ask if you have another question. 🙂") };
  if (/^(affiner ma recherche|refine my search)$/.test(t)) return { text: L("Bien sûr ! Précisez-moi par exemple : **le type** (appartement, villa, terrain), **le quartier**, **votre budget** et **le nombre de chambres**.\nExemple : « appartement 3 chambres à Mermoz, budget 150 millions ».", "Of course! Tell me for example: **the type** (apartment, villa, land), **the area**, **your budget** and **the number of bedrooms**.\nExample: \"3-bedroom apartment in Mermoz, budget 150 million\".") };
  if (/^(organiser une visite|organiser un rendez-vous|arrange a viewing|arrange an appointment)$/.test(t) || (VISITE.test(t) && words <= 8)) return { text: L("Avec plaisir ! Un conseiller organise la visite avec vous, sur place ou **en vidéo** si vous êtes à l'étranger. Écrivez-nous sur WhatsApp en précisant le bien qui vous intéresse.", "With pleasure! An advisor will arrange the viewing with you, on site or **by video** if you are abroad. Message us on WhatsApp with the property you are interested in."), wa: true };

  if (SELL.test(t)) return { text: faqText(FAQ.find((f) => f.id === 'sell')) };

  // une référence de bien citée (ex. « réf 25619 »)
  const ref = t.match(/\b(\d{5})\b/);
  if (ref && biens.has(ref[1])) {
    const b = biens.get(ref[1]);
    const st = b.statut || 'Disponible';
    const stEN = { Disponible: 'Available', 'En attente': 'Pending', Vendu: 'Sold' }[st] || st;
    return { text: L(`Voici le bien **réf. ${b.id}** : [[${b.id}]]\nStatut : **${st}**. Pour une visite ou plus d'informations, un conseiller vous répond rapidement.`,
      `Here is property **ref. ${b.id}**: [[${b.id}]]\nStatus: **${stEN}**. For a viewing or more information, an advisor will reply quickly.`), chips: [CHIPS_VISIT()[0]] };
  }

  const c = criteria(t, all);
  const looksSearch = c.types.length || c.quartiers.length || c.budget || c.ch || c.vefa ||
    /\b(acheter|achat|cherche|recherche|biens?|logements?|disponibles?|a vendre|proposez|avez.?vous|investir|investissement|buy|buying|purchase|looking for|search|propert(y|ies)|available|for sale|do you have|invest(ment)?)\b/.test(t);
  // les questions « comment / est-ce possible » vont d'abord vers la FAQ
  const faq = FAQ.find((f) => f.re.test(t));
  if (faq && (!looksSearch || /\b(comment|est.?ce|possible|puis.?je|peut.?on|faut.?il|quels? sont|c'?est quoi|qu'?est.?ce|how|is it|can i|can we|do i|what is|what are|is there)\b/.test(t) || !(c.types.length || c.quartiers.length || c.budget))) {
    return { text: faqText(faq), chips: faq.chips?.() };
  }
  if (c.vefa && !c.types.length && !c.quartiers.length && !c.budget) {
    const n = all.filter((b) => b.cat === 'vefa' && b.statut !== 'Vendu');
    const ex = n.slice(0, 3).map((b) => `[[${b.id}]]`).join(' ');
    return { text: L(`La **VEFA** (vente sur plan) permet d'acheter un logement neuf avant ou pendant sa construction, avec un **paiement échelonné** selon l'avancement des travaux. Nous avons **${n.length} programmes** en ce moment, par exemple :\n${ex}\nTous les programmes : [Biens en VEFA](biens-en-vefa.html)`,
      `**VEFA** (off-plan sale) lets you buy a new home before or during construction, with **staged payments** as the works progress. We currently have **${n.length} developments**, for example:\n${ex}\nAll developments: [Off-plan (VEFA)](biens-en-vefa.html)`) };
  }
  if (looksSearch) return answerSearch(t, all);

  return {
    text: L("Je ne suis pas certain de bien comprendre votre demande. Je peux vous aider à :\n- **trouver un bien** (ex. « villa aux Almadies, budget 300 millions »)\n- **acheter depuis l'étranger**\n- **financer votre achat** ou **acheter à plusieurs**\n- **vendre votre bien**\nSinon, un conseiller vous répond directement sur WhatsApp.",
      "I'm not sure I understand your request. I can help you:\n- **find a property** (e.g. \"villa in Almadies, budget 300 million\")\n- **buy from abroad**\n- **finance your purchase** or **buy with others**\n- **sell your property**\nOtherwise, an advisor will answer you directly on WhatsApp."),
    chips: L(['Appartements disponibles à Dakar', 'Acheter depuis l’étranger', 'Financer mon achat'], ['Apartments available in Dakar', 'Buying from abroad', 'Financing my purchase']), wa: true,
  };
}
