'use strict';
/* REVA : mise à jour locale des réseaux sociaux et du mobile/WhatsApp.
   node REVA_reseaux_sociaux.cjs --check | --apply
   Aucun accès réseau, aucune modification SQL, aucun push. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const root = process.cwd();
const mode = process.argv[2] || '--check';
const pages = ['index.html','qui-sommes-nous.html','ventes-directes.html','biens-en-vefa.html','terrains.html','vendez.html','diaspora.html','pret-immobilier.html','co-financement.html'];
const phone = '221781752323';
const display = '+221 78 175 23 23';
const social = {
  Facebook: 'https://www.facebook.com/share/19FcY6fVL2/?mibextid=wwXIfr',
  Instagram: 'https://www.instagram.com/revasenegal?avpt=NGVqbmoyc3B1anZ2',
  LinkedIn: 'https://www.linkedin.com/company/reva-immobilier/',
  WhatsApp: `https://wa.me/${phone}`,
};
const version = '20261209j';
const pending = new Map();
const oldNumber = /(?:\+?221[ \u00a0\u202f.-]*)?(?:77|78)[ \u00a0\u202f.-]*149[ \u00a0\u202f.-]*82[ \u00a0\u202f.-]*50(?!\d)/g;
function normalize(s) {
  // Les formats compacts (URL et tel:) restent compacts.
  return s.replace(/221(?:77|78)1498250(?!\d)/g, phone)
    .replace(oldNumber, m => /[ \u00a0\u202f.-]/.test(m) ? display : (m.startsWith('+') ? '+' : '') + (m.replace(/\D/g,'').length === 9 ? phone.slice(3) : phone));
}
function load(p) { return fs.readFileSync(path.join(root,p),'utf8'); }
function edit(p, transform) { const before=load(p); const after=transform(before); if (before!==after) pending.set(p,{before,after}); return after; }
function must(b,msg) { if(!b) throw new Error(msg); }
function bump(s, files) {
  for(const f of files) {
    const escaped=f.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    s=s.replace(new RegExp(`(${escaped})(?:\\?v=[^"'\\s<>]+)?(?=["'])`,'g'),`$1?v=${version}`);
  }
  return s;
}
function attr(tag,name,value) {
  const re=new RegExp(`(\\s${name}\\s*=\\s*)(["'])(.*?)\\2`,'i');
  return re.test(tag) ? tag.replace(re,(_m,prefix,q)=>prefix+q+value+q) : tag.replace(/>$/,` ${name}="${value}">`);
}
function pageEdit(s,p) {
  s=normalize(s);
  for(const [network,url] of Object.entries(social)) {
    let count=0;
    s=s.replace(/<a\b[^>]*>/gi,tag=>{
      const match=tag.match(/\saria-label\s*=\s*(["'])(.*?)\1/i);
      if(!match||match[2].toLowerCase()!==network.toLowerCase()) return tag;
      count++;
      return attr(attr(attr(tag,'href',url),'target','_blank'),'rel','noopener noreferrer');
    });
    must(count===1,`${p} : icône ${network}, attendu 1, trouvé ${count}`);
  }
  must(s.includes(`wa.me/${phone}`),`${p} : lien WhatsApp absent`);
  return bump(s,['pages.js','catalogue.js','site-texts.js','chatbot.js']);
}
// Les valeurs anciennes enregistrées en CMS et les réponses du chatbot déjà
// en cache peuvent encore contenir le mobile historique. Normalisation ciblée.
const legacyExpression = "String(value).replace(/(?:\\+?221[ \\u00a0\\u202f.-]*)?(?:77|78)[ \\u00a0\\u202f.-]*149[ \\u00a0\\u202f.-]*82[ \\u00a0\\u202f.-]*50(?!\\d)/g, '+221 78 175 23 23')";
const chatExpression = "String(text).replace(/(?:\\+?221[ \\u00a0\\u202f.-]*)?(?:77|78)[ \\u00a0\\u202f.-]*149[ \\u00a0\\u202f.-]*82[ \\u00a0\\u202f.-]*50(?!\\d)/g, '+221 78 175 23 23')";
function patchMarker(s,marker,statement,p) {
  const line=marker+statement;
  if(s.includes(line) || s.includes(statement.trim())) return s;
  must(s.split(marker).length===2,`${p} : bloc attendu non trouvé ou ambigu`);
  const nl=s.includes('\r\n')?'\r\n':'\n';
  return s.replace(marker,marker+nl+statement);
}
function validateJS(p,source) {
  const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:source,encoding:'utf8'});
  must(r.status===0,`${p} : syntaxe invalide : ${r.stderr||r.error||''}`);
}
function main(){
  must(['--check','--apply'].includes(mode),'Usage : node REVA_reseaux_sociaux.cjs --check ou --apply');
  for(const p of pages) edit(p,s=>pageEdit(s,p));
  for(const p of ['pages.js','catalogue.js','chatbot-local.js']) edit(p,s=>normalize(s));
  edit('chatbot.js',s=>{
    // Normaliser uniquement les réponses affichées par le bot, jamais les messages client.
    s=normalize(s);
    if(!s.includes('// REVA mobile historique')) s=patchMarker(s,"async function addBot(text, { extra = '', chips = null } = {}) {",`    text = ${chatExpression}; // REVA mobile historique`,'chatbot.js');
    return bump(s,['chatbot-local.js']);
  });
  edit('site-texts.js',s=>patchMarker(s,'export function applyText(el, value) {',`  value = ${legacyExpression}; // REVA mobile historique`,'site-texts.js'));
  edit('admin/admin.js',s=>bump(s,['site-texts.js']));
  edit('admin/index.html',s=>bump(s,['admin.js']));
  const edge='supabase/functions/chat/index.ts';
  if(fs.existsSync(path.join(root,edge))) edit(edge,s=>normalize(s));
  else console.log('NOTE : source Edge chat absente localement ; non modifiée.');
  for(const [p,{after}] of pending) if(p.endsWith('.js')) validateJS(p,after);
  console.log(`OK : ${pages.length} pages publiques contrôlées ; ${pending.size} fichier(s) à modifier. Syntaxe des modules JS modifiés vérifiée.`);
  for(const p of pending.keys()) console.log('  '+p);
  if(mode==='--check'){console.log('Mode vérification : aucun fichier modifié.');return;}
  if(!pending.size){console.log('Déjà à jour.');return;}
  const backup=fs.mkdtempSync(path.join(os.tmpdir(),'reva-reseaux-'));
  for(const [p,{before}] of pending){const dest=path.join(backup,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,before,'utf8');}
  const written=[];
  try{for(const [p,{after}] of pending){written.push(p);fs.writeFileSync(path.join(root,p),after,'utf8');}}
  catch(err){for(const p of written)fs.copyFileSync(path.join(backup,p),path.join(root,p));throw err;}
  console.log('OK : modifications appliquées. Sauvegarde : '+backup);
  console.log('Aucun push, aucun déploiement Edge. Vérifier les liens localement.');
}
try{main();}catch(e){console.error('ARRÊT : '+e.message);process.exitCode=1;}
