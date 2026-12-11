#!/usr/bin/env node
'use strict';
/* REVA — URL propres FR/EN, SEO et compatibilité Apache OVH.
 * node REVA_urls_propres.cjs --check | --apply
 * Exécuter à la racine du projet. Ne jamais envoyer ce script sur OVH.
 * Aucun appel réseau, aucune modification Supabase, aucun push.
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const ROOT = process.cwd();
const SLUGS = ['ventes-directes','biens-en-vefa','terrains','vendez','diaspora','pret-immobilier','co-financement','qui-sommes-nous'];
const GROUP = SLUGS.join('|');
const ORIGIN = 'https://www.reva.sn';
const VERSION = '20261211-urls1';
const MARK = '# REVA URL PROPRES — v1';
const names = ['index', ...SLUGS];
const publicPages = ['', 'en/'].flatMap(prefix => names.map(n => prefix + n + '.html'));
const files = [...publicPages, '.htaccess','sitemap.xml','main.js','pages.js','chatbot.js','i18n/en.js','admin/index.html','admin/admin.js'];
const mode = process.argv.slice(2);
const fail = msg => { throw new Error(msg); };
function read(p) { return fs.readFileSync(path.join(ROOT,p),'utf8'); }
function one(s, re, replacement, label) {
  const matches = [...s.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags+'g'))];
  if (matches.length !== 1) fail(`${label}: attendu 1 bloc, trouvé ${matches.length}`);
  return s.replace(re,replacement);
}
// Only exact known public filenames, not arbitrary .html assets or URLs.
function clean(s) {
  return s.replace(/https:\/\/(?:www\.)?reva\.sn\/(en\/)?index\.html(?=$|[^\w.-])/gi, (_,en) => ORIGIN + '/' + (en || ''))
    .replace(/(^|[^\w.\/-])((?:\.\.\/|\.\/|\/)?(?:en\/)?)index\.html(?=$|[^\w.-])/g, (_,before,prefix) => before+(prefix || './'))
    .replace(new RegExp(`(^|[^\\w.-])(${GROUP})\\.html(?=$|[^\\w.-])`,'g'), '$1$2');
}
function cache(s, list) {
  for(const file of list) {
    const esc = file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    s=s.replace(new RegExp(`(${esc}\\?v=)[A-Za-z0-9_.-]+`,'g'),`$1${VERSION}`);
  }
  return s;
}
function apache(s) {
  if (s.includes(MARK)) return s;
  // Retain existing 410 rules, security, compression and cache. Replace the
  // original routing section (including the previous temporary 302 test).
  const begin = s.search(/^Options\s+-Indexes[^\r\n]*$/m);
  const end = s.indexOf('# Pages de démonstration du thème WordPress');
  if(begin < 0 || end <= begin || !s.includes('RewriteEngine On') || !s.includes('# Dossiers et fichiers internes')) fail('.htaccess : structure différente du dépôt REVA ; aucune écriture.');
  const old=s.slice(begin,end);
  // Refuse unknown directives in the section being replaced.
  for(const line of old.split(/\r?\n/)) {
    if(!line.trim() || /^\s*#/.test(line)) continue;
    if(!/^(?:Options\s+-Indexes(?:\s+-MultiViews)?|DirectoryIndex index\.html|AddDefaultCharset UTF-8|AddType (?:text\/javascript \.js|video\/mp4 \.mp4|image\/webp \.webp|image\/avif \.avif)|RewriteEngine On|RewriteCond |RewriteRule |RedirectMatch )/.test(line)) fail('.htaccess : directive non prévue : '+line);
  }
  const block = String.raw`Options -Indexes -MultiViews
DirectoryIndex index.html
AddDefaultCharset UTF-8
AddType text/javascript .js
AddType video/mp4 .mp4
AddType image/webp .webp
AddType image/avif .avif

${MARK}
RewriteEngine On

# Canonicalisation des anciennes URL HTML. THE_REQUEST distingue une
# demande du navigateur de la réécriture interne et évite les boucles.
RewriteCond %{THE_REQUEST} "\s/+((en/)?index)\.html[?\s]" [NC]
RewriteRule ^(en/)?index\.html$ ${ORIGIN}/$1 [R=301,L]
RewriteCond %{THE_REQUEST} "\s/+(en/)?(${GROUP})\.html[?\s]" [NC]
RewriteRule ^(en/)?(${GROUP})\.html$ ${ORIGIN}/$1$2 [R=301,L]

# Les pages utilisent des URL sans slash final (sauf les deux accueils).
RewriteRule ^(en/)?(${GROUP})/$ ${ORIGIN}/$1$2 [R=301,L]
RewriteRule ^en$ ${ORIGIN}/en/ [R=301,L]

# Anciennes adresses WordPress conservées sans extension .html.
RewriteRule ^financement/?$ ${ORIGIN}/pret-immobilier [R=301,L]
RewriteRule ^achetez/?$ ${ORIGIN}/ventes-directes [R=301,L]
RewriteRule ^(bien-en-vefa|projets-encours|projets-en-finition|projets-sur-plan)/?$ ${ORIGIN}/biens-en-vefa [R=301,L]
RewriteRule ^residence-[a-z0-9-]+/?$ ${ORIGIN}/biens-en-vefa [R=301,L]
RewriteRule ^vendez-2/?$ ${ORIGIN}/vendez [R=301,L]
RewriteRule ^(accueil|home)/?$ ${ORIGIN}/ [R=301,L]

# Domaine canonique. Le forçage HTTPS sur www reste à vérifier sur OVH
# séparément (le proxy peut terminer TLS en amont d'Apache).
RewriteCond %{HTTP_HOST} ^reva\.sn$ [NC]
RewriteRule ^(.*)$ ${ORIGIN}/$1 [R=301,L]

# Réécriture interne, uniquement pour les pages réellement présentes.
# END arrête également les nouvelles passes de mod_rewrite en .htaccess.
RewriteRule ^(en/)?(${GROUP})$ $1$2.html [END]

`;
  return s.slice(0,begin)+block+s.slice(end);
}
function validatePage(p,s) {
  const en=p.startsWith('en/'); const slug=path.posix.basename(p,'.html');
  const suffix=(en?'en/':'')+(slug==='index'?'':slug);
  const expected=ORIGIN+'/'+suffix;
  const match=s.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i);
  if(!match || match[1]!==expected) fail(`${p}: canonical attendu ${expected}, obtenu ${match?.[1]||'absent'}`);
  for(const lang of ['fr','en','x-default']) {
    const target=ORIGIN+'/'+(lang==='en'?'en/':'')+(slug==='index'?'':slug);
    const tags=s.match(/<link\b[^>]*>/gi)||[];
    if(!tags.some(t=>t.includes(`hreflang="${lang}"`)&&t.includes(`href="${target}"`))) fail(`${p}: hreflang ${lang} manquant ou incorrect`);
  }
  if(/<base\b/i.test(s)) fail(`${p}: balise base inattendue, chemins relatifs à vérifier`);
}
function chatbot(s) {
  s=clean(s);
  if(!s.includes('// REVA URL PROPRES : liens IA compatibles')) {
    const re=/    const ok = [^\r\n]+\r?\n    return ok \? [^\r\n]+/;
    // Existing Edge Function can continue emitting page.html. Normalize only
    // allowlisted internal destinations; never trust arbitrary model URLs.
    const replacement=String.raw`    // REVA URL PROPRES : liens IA compatibles (anciens et nouveaux).
    const local = url.match(/^(${['index',...SLUGS].join('|')})(?:\.html)?(\?[\w%=|.&;+\-]*)?(#[\w-]+)?$/i);
    if (local) {
      const slug = local[1].toLowerCase();
      const href = (slug === 'index' ? './' : slug) + (local[2] || '') + (local[3] || '');
      return `+'`<a href="${href}">${label}</a>`'+String.raw`;
    }
    return /^https:\/\/wa\.me\/\d+(?:\?[\w%=|.&;+\-]*)?$/.test(url) ? `+'`<a href="${url}" target="_blank" rel="noopener">${label}</a>`'+` : label;`;
    s=one(s,re,()=>replacement,'chatbot.js : validation des liens');
  }
  return s;
}
function admin(s) {
  // PAGES and data-page values are identifiers used by the text editor.
  // Keep filenames in those identifiers; only change the visible preview URL.
  const old='fr.src = `../${this.lang === \'en\' ? \'en/\' : \'\'}${file}`;';
  const next='fr.src = `../${this.lang === \'en\' ? \'en/\' : \'\'}${file === \'index.html\' ? \'\' : file.replace(/\\.html$/, \'\')}`;';
  if(!s.includes(next)) {
    if(s.split(old).length!==2) fail('admin/admin.js : aperçu non reconnu');
    s=s.replace(old,()=>next);
  }
  return s;
}
function syntax(p,s) {
  const classic=p==='i18n/en.js';
  const r=spawnSync(process.execPath,['--input-type='+ (classic?'commonjs':'module'),'--check'],{input:s,encoding:'utf8'});
  if(r.status!==0) fail(`Syntaxe ${p}: ${r.stderr||r.error||'échec'}`);
}
function main() {
  if(mode.length!==1 || !['--check','--apply'].includes(mode[0])) fail('Usage : node REVA_urls_propres.cjs --check OU --apply');
  for(const p of files) if(!fs.existsSync(path.join(ROOT,p)) || !fs.statSync(path.join(ROOT,p)).isFile()) fail(`Fichier manquant : ${p} (ouvrir la racine du projet bilingue).`);
  const edits=[];
  for(const p of files) {
    const before=read(p); let after=before;
    if(p==='.htaccess') after=apache(before);
    else if(p==='chatbot.js') after=chatbot(before);
    else if(p==='admin/admin.js') after=admin(before);
    else after=clean(before);
    if(publicPages.includes(p)) {
      after=cache(after,['main.js','pages.js','chatbot.js','i18n/en.js']);
      validatePage(p,after);
    }
    if(p==='admin/index.html') after=cache(after,['admin.js']);
    if(p==='sitemap.xml') {
      const locs=[...after.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
      const want=['','en/'].flatMap(prefix=>names.map(n=>ORIGIN+'/'+prefix+(n==='index'?'':n)));
      if(locs.length!==18 || new Set(locs).size!==18 || want.some(u=>!locs.includes(u))) fail('Sitemap : les 18 URL canoniques attendues ne sont pas présentes.');
      if(/https:\/\/(?:www\.)?reva\.sn\/[^"<\s]*\.html\b/.test(after)) fail('Sitemap : ancienne URL .html restante');
    }
    if(p.endsWith('.js')) syntax(p,after);
    if(before.includes('\r\n')) after=after.replace(/\r?\n/g,'\r\n');
    if(before!==after) edits.push({p,before,after});
  }
  console.log(`OK : ${publicPages.length} pages FR/EN et sitemap vérifiés ; 5 fichiers JS contrôlés.`);
  console.log(`${edits.length} fichier(s) à modifier :`);
  for(const e of edits) console.log('  '+e.p);
  if(mode[0]==='--check') { console.log('Mode vérification : aucune écriture.'); return; }
  if(!edits.length) { console.log('Déjà à jour.'); return; }
  const backup=fs.mkdtempSync(path.join(os.tmpdir(),'reva-urls-'));
  for(const e of edits) { const b=path.join(backup,e.p); fs.mkdirSync(path.dirname(b),{recursive:true}); fs.writeFileSync(b,e.before,'utf8'); }
  const written=[];
  try { for(const e of edits) { written.push(e); fs.writeFileSync(path.join(ROOT,e.p),e.after,'utf8'); } }
  catch(err) { for(const e of written) { try { fs.writeFileSync(path.join(ROOT,e.p),e.before,'utf8'); } catch(_) {} } throw err; }
  console.log('OK : modifications appliquées. Sauvegarde des originaux : '+backup);
  console.log('Aucun push / transfert effectué. Déployer .htaccess en premier, puis les autres fichiers modifiés.');
  console.log('Ne pas envoyer ce script sur OVH.');
}
try { main(); } catch(err) { console.error('ARRÊT : '+err.message); process.exitCode=1; }
