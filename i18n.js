/* =====================================================================
   REVA — Langue de la page (module partagé par les scripts du site).
   La langue vient de <html lang="…"> : "fr" pour le site d'origine,
   "en" pour les pages générées dans /en/.
   ===================================================================== */
export const LANG = (document.documentElement.lang || 'fr').slice(0, 2).toLowerCase() === 'en' ? 'en' : 'fr';
export const EN = LANG === 'en';

/** Racine du site (dossier de ce fichier), valable depuis / comme depuis /en/ */
export const ROOT = new URL('./', import.meta.url).href;

/** Chemin d'une ressource du site (images, css…) depuis n'importe quelle page */
export const asset = (p) => (!p || /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(p) ? p : ROOT + p);

/** Traduction ponctuelle d'un texte FR (dictionnaire i18n/en.js), sinon texte d'origine */
export function t(fr) {
  if (!EN || !window.REVA_T) return fr;
  const v = window.REVA_T.tr(fr);
  return v == null ? fr : v;
}

/** Formatage des nombres selon la langue */
export const nf = new Intl.NumberFormat(EN ? 'en-GB' : 'fr-FR');

/** Titre anglais automatique d'un bien (si la base n'a pas de titre_en) */
export function autoTitleEN(fr) {
  if (!fr) return fr;
  let s = ' ' + String(fr).replace(/’/g, "'") + ' ';
  const R = [
    [/ Trois Appartements Haut Standing /g, ' Three High-End Apartments '],
    [/ Terrain (\d+) m² /g, ' $1 m² Plot '],
    [/ Studio Moderne /g, ' Modern Studio '],
    [/ Haut Standing /g, ' High-End '],
    [/ Villa Basse en Angle /g, ' Single-Storey Corner Villa '],
    [/ Villa Basse /g, ' Single-Storey Villa '],
    [/ en Angle /g, ' Corner '],
    [/ Villa Angle /g, ' Corner Villa '],
    [/ Terrain d'Angle /g, ' Corner Plot '],
    [/ face à la Mer /g, ' Facing the Sea '],
    [/ Appartements /g, ' Apartments '],
    [/ Appartement /g, ' Apartment '],
    [/ Terrains /g, ' Plots '],
    [/ Terrain /g, ' Plot '],
    [/ (\d+) Parcelles /g, ' $1 Plots '],
    [/ Immeuble /g, ' Building '],
    [/ Trois /g, ' Three '],
    [/ Restaurant à la Lagune de Somone /g, ' Restaurant on the Somone Lagoon '],
    [/ Studios /g, ' Studios '],
    [/ Hectares /g, ' Hectares '],
    [/ à Rénover ou Démolir /g, ' to Renovate or Demolish '],
    [/ dans une /g, ' in a '],
    [/ sur la /g, ' on the '],
    [/ à la /g, ' in '],
    [/ à l'/g, ' in '],
    [/ aux /g, ' in '],
    [/ au /g, ' in '],
    [/ à /g, ' in '],
    [/ et /g, ' and '],
    [/ de (\d[\d ]*) m² /g, ' of $1 m² '],
    [/ de (\d+) and (\d+) m² /g, ' of $1 and $2 m² '],
    [/ de (\d+) Hectares /g, ' of $1 Hectares '],
  ];
  for (const [a, b] of R) s = s.replace(a, b);
  s = s.trim()
    // « Apartment F4 … » → « F4 Apartment … »
    .replace(/^((?:\d+|Three) )?(Apartments?|Studio|Studios|Villa|Building) ((?:F\d(?: and | )?)+|R\+\d )/, (_, n, noun, f) => `${n || ''}${f.trim()} ${noun} `)
    // « … Meublé(s) / Neuf(s) » → adjectif devant
    .replace(/^(.*?) (Meublés?|Neufs?)(?=\s|$)/, (_, a, adj) => `${/^Meubl/.test(adj) ? 'Furnished' : 'New'} ${a}`)
    // « Plot of 400 m² » → « 400 m² Plot »
    .replace(/^(Plots?) of (\d[\d ]*(?: and \d+)? m²|\d+ Hectares)/, '$2 $1')
    .replace(/\s+/g, ' ');
  return s;
}
