/* =====================================================================
   REVA — Génération de la version anglaise + SEO.

   À relancer après chaque modification d'une page française :
       cd tools
       npm install        (une seule fois)
       npm run build-en

   Ce script :
   1. met à jour l'en-tête SEO des pages françaises (canonical, hreflang,
      Open Graph, Twitter, données structurées JSON-LD) et le lien FR / EN ;
   2. génère les pages anglaises dans /en/ à partir du dictionnaire
      i18n/en.js (les textes absents du dictionnaire restent en français
      et sont listés à la fin) ;
   3. écrit sitemap.xml et robots.txt.
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Adresse définitive du site (avec / final). À changer ici si le domaine change. */
const SITE_URL = (process.env.SITE_URL || 'https://www.reva.sn/').replace(/\/?$/, '/');

const PAGES = [
  { file: 'index.html', priority: '1.0', freq: 'daily' },
  { file: 'ventes-directes.html', priority: '0.9', freq: 'daily' },
  { file: 'biens-en-vefa.html', priority: '0.9', freq: 'daily' },
  { file: 'terrains.html', priority: '0.9', freq: 'daily' },
  { file: 'vendez.html', priority: '0.8', freq: 'monthly' },
  { file: 'diaspora.html', priority: '0.8', freq: 'monthly' },
  { file: 'pret-immobilier.html', priority: '0.7', freq: 'monthly' },
  { file: 'co-financement.html', priority: '0.7', freq: 'monthly' },
  { file: 'qui-sommes-nous.html', priority: '0.6', freq: 'yearly' },
];
const PAGE_SET = new Set(PAGES.map((p) => p.file));
const OG_IMAGE = 'assets/maison.jpg';

const I18N = require(path.join(ROOT, 'i18n/translate.js'));
const DICT = require(path.join(ROOT, 'i18n/en.js'));

const urlOf = (lang, file) => SITE_URL + (lang === 'en' ? 'en/' : '') + (file === 'index.html' ? '' : file);
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// ---------------------------------------------------------------- données structurées
const ORG = (lang) => ({
  '@context': 'https://schema.org',
  '@type': 'RealEstateAgent',
  '@id': SITE_URL + '#reva',
  name: 'REVA Immobilier',
  alternateName: 'REVA Real Estate',
  description: lang === 'en'
    ? 'REVA, a subsidiary of Habiter.Biz, specialises in selling property in Senegal and abroad: apartments, villas, off-plan (VEFA) properties and land in Dakar.'
    : "REVA, filiale d'Habiter.Biz, est spécialisée dans la vente de biens immobiliers au Sénégal et à l'international : appartements, villas, biens en VEFA et terrains à Dakar.",
  url: urlOf(lang, 'index.html'),
  logo: SITE_URL + 'assets/logo-reva.png',
  image: SITE_URL + OG_IMAGE,
  email: 'contact@reva.sn',
  telephone: '+221781752323',
  address: {
    '@type': 'PostalAddress',
    streetAddress: lang === 'en' ? 'Fann Résidence, Immeuble Nelly, 2nd floor' : 'Fann Résidence, Immeuble Nelly, 2ème étage',
    addressLocality: 'Dakar',
    addressCountry: 'SN',
  },
  areaServed: [{ '@type': 'Country', name: 'Senegal' }],
  parentOrganization: { '@type': 'Organization', name: 'Habiter.Biz' },
  knowsLanguage: ['fr', 'en'],
  sameAs: [
    'https://www.facebook.com/share/19FcY6fVL2/',
    'https://www.instagram.com/revasenegal',
    'https://www.linkedin.com/company/reva-immobilier/',
  ],
});

function breadcrumbLD(document, lang, file) {
  const nav = document.querySelector('nav.crumbs');
  if (!nav) return null;
  const items = [];
  for (const n of nav.children) {
    if (n.tagName === 'A') items.push({ name: n.textContent.trim(), url: urlOf(lang, n.getAttribute('href').split('#')[0]) });
    else if (n.tagName === 'B') items.push({ name: n.textContent.trim(), url: urlOf(lang, file) });
  }
  if (!items.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })),
  };
}

function faqLD(document) {
  const qs = [...document.querySelectorAll('.faq details')].map((d) => {
    const q = d.querySelector('summary')?.textContent.replace(/\s+/g, ' ').trim();
    const a = d.querySelector('.a')?.textContent.replace(/\s+/g, ' ').trim();
    return q && a ? { '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } } : null;
  }).filter(Boolean);
  return qs.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qs } : null;
}

/** Bloc SEO de l'en-tête (remplacé à chaque génération) */
function seoBlock(document, lang, file) {
  const title = document.querySelector('title')?.textContent.trim() || 'REVA Immobilier';
  const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
  const img = SITE_URL + OG_IMAGE;
  const ld = [file === 'index.html' || file === 'qui-sommes-nous.html' ? ORG(lang) : null, breadcrumbLD(document, lang, file), faqLD(document)].filter(Boolean);
  const L = [
    `<link rel="canonical" href="${urlOf(lang, file)}" />`,
    `<link rel="alternate" hreflang="fr" href="${urlOf('fr', file)}" />`,
    `<link rel="alternate" hreflang="en" href="${urlOf('en', file)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${urlOf('fr', file)}" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="REVA Immobilier" />`,
    `<meta property="og:locale" content="${lang === 'en' ? 'en_GB' : 'fr_FR'}" />`,
    `<meta property="og:locale:alternate" content="${lang === 'en' ? 'fr_FR' : 'en_GB'}" />`,
    `<meta property="og:url" content="${urlOf(lang, file)}" />`,
    `<meta property="og:title" content="${escAttr(title)}" />`,
    `<meta property="og:description" content="${escAttr(desc)}" />`,
    `<meta property="og:image" content="${img}" />`,
    `<meta property="og:image:width" content="1050" />`,
    `<meta property="og:image:height" content="700" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escAttr(title)}" />`,
    `<meta name="twitter:description" content="${escAttr(desc)}" />`,
    `<meta name="twitter:image" content="${img}" />`,
    ...ld.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`),
  ];
  return `<!-- SEO:start (généré par tools/build-en.mjs) -->\n  ${L.join('\n  ')}\n  <!-- SEO:end -->`;
}

// ---------------------------------------------------------------- page française (modifiée sur place)
const SEO_RE = /[ \t]*<!-- SEO:start[\s\S]*?<!-- SEO:end -->\n?/;
const OLD_META_RE = /[ \t]*<meta (?:property="og:[^"]+"|name="twitter:[^"]+"|name="robots")[^>]*>\n?/g;
const FR_SWITCH = '<span class="lang" data-no-i18n><b>FR</b> / <a href="en/__FILE__" hreflang="en" lang="en" data-lang-switch title="English version">EN</a></span>';
const RUNTIME_FR = '<script src="i18n/runtime.js?v=20261211a" defer></script>';

function updateFrench(file) {
  const p = path.join(ROOT, file);
  let src = fs.readFileSync(p, 'utf8');
  src = src.replace(SEO_RE, '').replace(OLD_META_RE, '');
  src = src.replace(/<span class="lang"[^>]*>[\s\S]*?<\/span>(?=\s*<a)/, FR_SWITCH.replace('__FILE__', file));
  // choix de la langue dans le menu mobile
  src = src.replace(/\n?[ \t]*<div class="m-lang"[\s\S]*?<\/div>/, '');
  src = src.replace(/(<nav class="m-menu"[\s\S]*?)(\n[ \t]*<\/nav>)/, `$1\n    <div class="m-lang" data-no-i18n><b>Français</b><a href="en/${file}" hreflang="en" lang="en" data-lang-switch>English</a></div>$2`);
  if (!src.includes('i18n/runtime.js')) src = src.replace(/(\n[ \t]*)(<script[^>]*src=)/, `$1${RUNTIME_FR}$1$2`);
  const { document } = parseHTML(src);
  src = src.replace(/(<title>[\s\S]*?<\/title>[^\n]*\n)/, `$1  ${seoBlock(document, 'fr', file)}\n`);
  fs.writeFileSync(p, src);
  return src;
}

// ---------------------------------------------------------------- page anglaise
const misses = new Map();
const IDENTICAL = /^(REVA|VEFA|WhatsApp|Facebook|Instagram|LinkedIn|Email|Mobile|Message|Type|Budget|Contact|Diaspora|CEO|Villa|France|Canada|Côte d'Ivoire|Meet \/ Zoom|F CFA|budget|[A-ZÀ-Ü][\wÀ-ÿ'’.-]+(?: [A-ZÀ-Ü][\wÀ-ÿ'’.-]+)*|[\w.+-]+@[\w.-]+|[+\d ·()]+|.*\+221.*)$/;

function rewritePath(v) {
  if (!v || /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#|\.\.\/)/i.test(v)) return v;
  const base = v.split(/[?#]/)[0];
  if (PAGE_SET.has(base)) return v; // page qui existe aussi en anglais
  return '../' + v;
}

function buildEnglish(file, frSrc) {
  const { document } = parseHTML(frSrc);
  // listes déroulantes : la valeur envoyée reste le texte français (filtres, estimation, demandes)
  for (const o of document.querySelectorAll('option:not([value])')) o.setAttribute('value', o.textContent.replace(/\s+/g, ' ').trim());
  const T = I18N.make(DICT);
  const tr0 = T.tr;
  // repère les textes non traduits
  const T2 = I18N.make({ phrases: {}, patterns: [] });
  T2.walk(document, (k) => {
    const plain = k.replace(/<[^>]+>/g, '').trim();
    if (tr0(k) == null && !IDENTICAL.test(plain) && !/^[A-ZÀ-Ü][\wÀ-ÿ ]*(, [A-ZÀ-Ü][\wÀ-ÿ ]*)+…$/.test(plain) && !/^(situation|WhatsApp \(international\)|—F CFA)$/.test(plain)) misses.set(k, (misses.get(k) || new Set()).add(file));
  });
  T.walk(document);

  document.documentElement.setAttribute('lang', 'en');
  // chemins des ressources
  for (const el of document.querySelectorAll('[src],[href],[poster],[srcset]')) {
    if (el.tagName === 'A' && el.hasAttribute('data-lang-switch')) continue;
    for (const a of ['src', 'href', 'poster']) if (el.hasAttribute(a)) el.setAttribute(a, rewritePath(el.getAttribute(a)));
    if (el.hasAttribute('srcset')) el.setAttribute('srcset', el.getAttribute('srcset').split(',').map((s) => s.trim().replace(/^(\S+)/, (m) => rewritePath(m))).join(', '));
  }
  // ressources chargées par le JavaScript (data-src, data-src-mobile…)
  for (const el of document.querySelectorAll('*')) {
    for (const at of [...el.attributes]) {
      if (at.name.startsWith('data-') && /^(assets|vendor|data)\/|\.(mp4|webm|jpe?g|png|webp|svg|gif)(\?|$)/i.test(at.value)) el.setAttribute(at.name, rewritePath(at.value));
    }
  }
  for (const el of document.querySelectorAll('[style*="url("]')) {
    el.setAttribute('style', el.getAttribute('style').replace(/url\((['"]?)(?!data:|https?:|\/)([^'")]+)\1\)/g, 'url($1../$2$1)'));
  }
  // lien FR / EN
  const ml = document.querySelector('.m-lang');
  if (ml) ml.innerHTML = `<a href="../${file}" hreflang="fr" lang="fr" data-lang-switch>Français</a><b>English</b>`;
  const sw = document.querySelector('span.lang');
  if (sw) sw.innerHTML = `<a href="../${file}" hreflang="fr" lang="fr" data-lang-switch title="Version française">FR</a> / <b>EN</b>`;
  // scripts de traduction, avant les scripts du site
  const first = document.querySelector('body script[src]');
  for (const s of ['../i18n/translate.js?v=20261211a', '../i18n/en.js?v=20261211a']) {
    const sc = document.createElement('script'); sc.setAttribute('src', s); sc.setAttribute('defer', '');
    first.parentNode.insertBefore(sc, first); first.parentNode.insertBefore(document.createTextNode('\n  '), first);
  }
  let out = '<!DOCTYPE html>\n' + document.documentElement.outerHTML + '\n';
  // bloc SEO anglais (le bloc français a été traduit/réécrit : on le remplace)
  const { document: d2 } = parseHTML(out);
  out = out.replace(/<!-- SEO:start[\s\S]*?<!-- SEO:end -->/, seoBlock(d2, 'en', file));
  fs.mkdirSync(path.join(ROOT, 'en'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'en', file), out);
}

// ---------------------------------------------------------------- sitemap + robots
function writeSitemap() {
  const today = new Date().toISOString().slice(0, 10);
  const alt = (file) => ['fr', 'en'].map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${urlOf(l, file)}"/>`).join('\n') +
    `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${urlOf('fr', file)}"/>`;
  const urls = PAGES.flatMap((p) => ['fr', 'en'].map((l) => `  <url>\n    <loc>${urlOf(l, p.file)}</loc>\n${alt(p.file)}\n    <lastmod>${today}</lastmod>\n    <changefreq>${p.freq}</changefreq>\n    <priority>${l === 'fr' ? p.priority : (Number(p.priority) - 0.1).toFixed(1)}</priority>\n  </url>`));
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`);
  fs.writeFileSync(path.join(ROOT, 'robots.txt'),
    `# REVA Immobilier\nUser-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /supabase/\nDisallow: /tools/\n\nSitemap: ${SITE_URL}sitemap.xml\n`);
}

// ---------------------------------------------------------------- go
for (const { file } of PAGES) buildEnglish(file, updateFrench(file));
writeSitemap();
console.log(`✔ ${PAGES.length} pages anglaises générées dans /en/ — site : ${SITE_URL}`);
if (misses.size) {
  console.log(`\n⚠ ${misses.size} texte(s) sans traduction (ajoutez-les dans i18n/en.js) :`);
  for (const [k, f] of misses) console.log(`  - [${[...f].join(', ')}] ${k.slice(0, 140)}`);
}
