// REVA — raccordement de tous les formulaires au trigger Supabase existant.
// Depuis la racine du projet : node chemin/REVA_raccordement_formulaires.cjs --check
// Puis : node chemin/REVA_raccordement_formulaires.cjs --apply
// Aucun secret, aucun appel réseau, aucune modification distante.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const VERSION = '20261209i';
const B = {
  "qa_tail": "export function openAsk(b, url, lead = null) {\n  if (!b && !lead) return;\n  if (!root) build();\n  const f = root.querySelector('form');\n  const btn = f.querySelector('.qa-send');\n  if (btn.disabled) return;\n  current = { b, url, lead };\n  lastFocus = document.activeElement;\n  f.reset();\n  // Ne plus conserver les coordonnées sur un navigateur partagé.\n  try { localStorage.removeItem('reva-contact'); } catch {}\n  f.hidden = false;\n  root.querySelector('.qa-done').hidden = true;\n  f.querySelector('.qa-err').textContent = '';\n  f.querySelectorAll('.bad').forEach(el => el.classList.remove('bad'));\n  const title = root.querySelector('#askTitle');\n  const intro = root.querySelector('.qa-lead');\n  const topics = root.querySelector('.qa-chips');\n  const bien = root.querySelector('.qa-bien');\n  if (lead) {\n    title.innerHTML = 'Transmettre <em>ma simulation.</em>';\n    intro.textContent = 'Vos résultats et vos coordonnées seront transmis à un conseiller REVA.';\n    topics.hidden = true;\n    bien.innerHTML = `<div style=\"width:100%\"><small>REVA — FINANCEMENT</small><b>${esc(lead.type)}</b><span style=\"white-space:pre-line;max-height:160px;overflow:auto;overflow-wrap:anywhere\">${esc(lead.summary)}</span></div>`;\n    f.elements.message.placeholder = 'Informations complémentaires sur votre projet…';\n    btn.innerHTML = MSG_ICON + ' Envoyer ma simulation';\n  } else {\n    title.innerHTML = 'Réserver <em>ce bien.</em>';\n    intro.textContent = 'Un conseiller REVA vous contactera pour confirmer la disponibilité et les modalités de réservation.';\n    topics.hidden = false;\n    const price = b.prix ? `${b.lot ? 'dès ' : ''}${nf.format(b.prix)} F CFA` : b.prixM2 ? `dès ${nf.format(b.prixM2)} F CFA / m²` : 'Prix sur demande';\n    bien.innerHTML = `${b.imgs?.[0] ? `<img src=\"${esc(b.imgs[0])}\" alt=\"\" />` : ''}<div><small>Réf. ${esc(b.id)} · ${esc(b.quartier || '')}</small><b>${esc(b.titre)}</b><span>${price}</span></div>`;\n    f.elements.message.placeholder = 'Précisez votre demande de réservation…';\n    btn.innerHTML = MSG_ICON + ' Envoyer ma demande de réservation';\n  }\n  root.hidden = false;\n  root.querySelector('.qa-box').scrollTop = 0;\n  document.documentElement.classList.add('qa-lock');\n  setTimeout(() => { if (!root.hidden) f.elements.nom.focus(); }, 60);\n}\n\nexport function openSimulation(type, summary) {\n  openAsk(null, location.href, { type, summary });\n}\n\nfunction close() {\n  if (!root || root.hidden || root.querySelector('.qa-send').disabled) return;\n  root.hidden = true;\n  root.querySelector('form').reset();\n  document.documentElement.classList.remove('qa-lock');\n  current = null;\n  lastFocus?.focus?.();\n}\n\nasync function submit(e) {\n  e.preventDefault();\n  const f = e.currentTarget, err = f.querySelector('.qa-err');\n  const btn = f.querySelector('.qa-send');\n  if (btn.disabled || !current) return;\n  if (f.elements.site_web.value) return close();\n  const v = n => f.elements.namedItem(n).value.trim();\n  const { b, url, lead } = current;\n  const message = lead ? [lead.summary, v('message') ? 'Message complémentaire :\\n' + v('message') : ''].filter(Boolean).join('\\n\\n') : v('message') || null;\n  const d = {\n    bien_ref: b ? String(b.id) : null,\n    bien_titre: b ? b.titre : null,\n    bien_url: url || null,\n    nom: v('nom'), telephone: v('telephone') || null, email: v('email') || null,\n    contact_pref: f.querySelector('input[name=pref]:checked')?.value || null,\n    sujets: lead ? [lead.type] : ['Demande de réservation', ...[...f.querySelectorAll('input[name=sujet]:checked')].map(c => c.value)],\n    message, traite: false\n  };\n  f.querySelectorAll('.bad').forEach(el => el.classList.remove('bad'));\n  const bad = (n, m) => { const el = f.elements.namedItem(n); el.classList.add('bad'); el.focus(); err.textContent = m; };\n  if (d.nom.length < 2 || d.nom.length > 120) return bad('nom', 'Indiquez votre nom complet.');\n  if (!d.telephone && !d.email) return bad('telephone', 'Indiquez un téléphone ou un e-mail.');\n  if (d.telephone && (d.telephone.replace(/\\D/g, '').length < 8 || d.telephone.length > 40)) return bad('telephone', 'Numéro de téléphone invalide.');\n  if (d.email && (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(d.email) || d.email.length > 160)) return bad('email', 'Adresse e-mail invalide.');\n  if (['Appel', 'WhatsApp'].includes(d.contact_pref) && !d.telephone) return bad('telephone', 'Indiquez un téléphone ou choisissez E-mail.');\n  if (d.contact_pref === 'E-mail' && !d.email) return bad('email', 'Indiquez votre adresse e-mail.');\n  if ((d.message || '').length > 3000) return bad('message', 'Votre message est trop long.');\n  err.textContent = '';\n  const label = btn.innerHTML;\n  btn.disabled = true;\n  btn.textContent = 'Transmission en cours…';\n  try {\n    await sendDemande(d);\n    f.hidden = true;\n    f.reset();\n    const done = root.querySelector('.qa-done');\n    done.querySelector('h2').textContent = 'Demande enregistrée';\n    done.querySelector('p').textContent = lead ? 'Merci ! Votre simulation a bien été enregistrée. Un conseiller REVA vous contactera.' : `Merci ! Votre demande de réservation concernant « ${b.titre} » a bien été enregistrée. Un conseiller vous contactera pour la confirmer.`;\n    done.hidden = false;\n    done.querySelector('button').focus();\n  } catch {\n    err.textContent = 'Impossible de confirmer la transmission. Veuillez réessayer ou contacter REVA.';\n  } finally {\n    btn.disabled = false;\n    btn.innerHTML = label;\n  }\n}\n",
  "home": "$('#form').addEventListener('submit', async (e) => {\n  e.preventDefault();\n  const form = e.currentTarget, status = $('#formOk');\n  const button = form.querySelector('button[type=\"submit\"]');\n  if (button.disabled) return;\n  const d = Object.fromEntries(new FormData(form));\n  const nom = String(d.nom || '').trim(), telephone = String(d.tel || '').trim(), email = String(d.email || '').trim();\n  const message = [`Projet : ${d.projet || '—'}`, `Budget : ${d.budget || '—'}`, '', String(d.message || '').trim()].join('\\n');\n  const show = (msg, ok) => {\n    status.textContent = msg;\n    status.style.color = ok ? 'var(--green)' : '#9f2d25';\n    status.classList.add('show');\n  };\n  status.setAttribute('role', 'status');\n  if (nom.length < 2 || nom.length > 120) return show('Veuillez vérifier votre nom.', false);\n  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(email) || email.length > 160) return show('Adresse e-mail invalide.', false);\n  if (telephone && (telephone.replace(/\\D/g, '').length < 8 || telephone.length > 40)) return show('Téléphone invalide.', false);\n  if (message.length > 3000) return show('Votre message est trop long.', false);\n  const demande = {\n    bien_ref: null, bien_titre: null, bien_url: location.href,\n    nom, telephone: telephone || null, email, contact_pref: telephone ? 'Appel' : 'E-mail',\n    sujets: ['Contact depuis l’accueil', d.projet || 'Projet immobilier'], message, traite: false\n  };\n  const label = button.textContent;\n  button.disabled = true;\n  button.textContent = 'Envoi en cours…';\n  status.classList.remove('show');\n  try {\n    await sendDemande(demande);\n    form.reset();\n    show('Merci ! Votre demande a bien été enregistrée. Un conseiller REVA vous contactera.', true);\n  } catch {\n    show('Impossible de confirmer la transmission. Veuillez réessayer ou contacter REVA.', false);\n  } finally {\n    button.disabled = false;\n    button.textContent = label;\n  }\n});",
  "diaspora": "      const demande = {\n        bien_ref: null, bien_titre: null, bien_url: location.href,\n        nom: String(d.nom || '').trim(), telephone: String(d.tel || '').trim(),\n        email: String(d.email || '').trim() || null,\n        contact_pref: d.canal === 'Appel vidéo WhatsApp' ? 'WhatsApp' : d.canal === 'Google Meet / Zoom' && d.email ? 'E-mail' : 'Appel',\n        sujets: ['Rendez-vous Diaspora'], message: msg, traite: false\n      };\n      if (demande.nom.length < 2 || demande.nom.length > 120 ||\n          demande.telephone.replace(/\\D/g, '').length < 8 || demande.telephone.length > 40 ||\n          (demande.email && (demande.email.length > 160 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(demande.email))) ||\n          demande.message.length > 3000) {\n        toast('Veuillez vérifier vos coordonnées et la longueur de votre message.');\n        return;\n      }\n      await sendDemande(demande);\n      doneScreen(form, {\n        title: 'Rendez-vous demandé',\n        text: `Merci ${esc(demande.nom.split(' ')[0])} ! Votre demande a bien été enregistrée. Un conseiller REVA vous contactera pour confirmer votre rendez-vous.`\n      });",
  "loan": "  $('#send-mens').addEventListener('click', () => {\n    const d = last.mens;\n    if (!d || ![d.prix,d.apport,d.fraisP,d.emp,d.taux,d.ans,d.m,d.tot].every(Number.isFinite)) return;\n    openSimulation('Simulation de prêt immobilier', [\n      `Prix du bien : ${pf(d.prix)}`, `Apport personnel : ${pf(d.apport)}`,\n      `Frais d’acquisition estimés : ${pf(d.prix * d.fraisP / 100)}`,\n      `Capital emprunté : ${pf(d.emp)}`, `Taux annuel : ${pctTxt(d.taux)}`, `Durée : ${d.ans} ans`,\n      `Mensualité estimée : ${pf(d.m)} / mois`, `Coût des intérêts : ${pf(Math.max(0, d.tot - d.emp))}`,\n      `Total remboursé : ${pf(d.tot)}`, '', 'Simulation indicative, sous réserve de validation bancaire.'\n    ].join('\\n'));\n  });\n  $('#send-cap').addEventListener('click', () => {\n    const d = last.cap;\n    if (!d || ![d.rev,d.ch,d.apport,d.end,d.taux,d.ans,d.mMax,d.cap,d.budget].every(Number.isFinite)) return;\n    openSimulation('Simulation de capacité d’emprunt', [\n      `Revenus nets mensuels : ${pf(d.rev)}`, `Crédits en cours : ${pf(d.ch)} / mois`,\n      `Apport personnel : ${pf(d.apport)}`, `Taux d’endettement : ${d.end} %`, `Taux du prêt : ${pctTxt(d.taux)}`,\n      `Durée : ${d.ans} ans`, `Mensualité maximale : ${pf(d.mMax)}`, `Capacité d’emprunt : ${pf(d.cap)}`,\n      `Budget d’achat estimé : ${pf(d.budget)}`, '', 'Simulation indicative, sous réserve de validation bancaire.'\n    ].join('\\n'));\n  });",
  "cofi": "  $('#co-send').addEventListener('click', () => {\n    const prix = +$('#k-prix').value, sum = people.reduce((a, p) => a + p.apport, 0);\n    if (!Number.isFinite(prix) || !Number.isFinite(sum)) return;\n    openSimulation('Simulation de co-financement', [\n      `Budget du projet : ${pf(prix)}`, `Nombre de co-acquéreurs : ${people.length}`,\n      `Total des apports : ${pf(sum)}`, `Reste à financer : ${pf(Math.max(0, prix - sum))}`,\n      '', 'Répartition des apports :',\n      ...people.map((p, i) => `Co-acquéreur ${i + 1} — ${p.lieu} — Apport : ${pf(p.apport)} — Part des apports : ${sum ? Math.round(p.apport / sum * 1000) / 10 : 0} %`),\n      '', 'Répartition indicative à confirmer avec les parties et le notaire.'\n    ].join('\\n'));\n  });"
};

const root = process.cwd();
const apply = process.argv.includes('--apply');
const pending = new Map();
function read(name) {
  return fs.readFileSync(path.join(root,name),'utf8');
}
function replaceOne(s, from, to, label) {
  const matches = typeof from === 'string' ? s.split(from).length - 1 : [...s.matchAll(new RegExp(from.source, from.flags.includes('g') ? from.flags : from.flags+'g'))].length;
  if (matches !== 1) throw new Error(label + ' : attendu 1 bloc, trouvé '+matches+'. Aucune écriture effectuée.');
  return s.replace(from, () => to);
}
function change(name, transform) {
  const old = read(name), normalized = old.replace(/\r\n/g,'\n');
  let next = transform(normalized);
  if (old.includes('\r\n')) next = next.replace(/\n/g,'\r\n');
  if (old === next) throw new Error(name+' : aucune modification détectée.');
  pending.set(name,{old,next});
}
function version(s, file, name) {
  const re = new RegExp('src="'+file.replace('.','\\.')+'(?:\\?v=[^" ]+)?"');
  return replaceOne(s,re,'src="'+file+'?v='+VERSION+'"',name+' : version '+file);
}
try {
  change('demandes.js',s=>{
    if (!s.includes('export async function sendDemande(d)') || !s.includes('function build()') || !s.includes('Demande de réservation')) throw new Error('demandes.js : version inattendue.');
    s=replaceOne(s,/^\/\*[\s\S]*?\*\//,'/* REVA — Demandes et simulations : stockage Supabase, notification automatique côté serveur. */','demandes.js : commentaire');
    // Le destinataire de test reste exclusivement dans les secrets serveur.
    s=replaceOne(s,/export const AGENCY_EMAIL = '[^']+';/,"export const AGENCY_EMAIL = 'contact@reva.sn';",'demandes.js : adresse publique');
    s=replaceOne(s,/function mailtoOf\(d\) \{[^]*?\n\}\n/,'','demandes.js : ancien fallback mailto');
    s=replaceOne(s,/export function openAsk\(b, url\) \{[^]*$/m,B.qa_tail,'demandes.js : formulaire commun');
    return s;
  });
  change('main.js',s=>{
    if (s.includes('import { sendDemande }')) throw new Error('main.js : import déjà présent.');
    s="import { sendDemande } from './demandes.js?v="+VERSION+"';\n"+s;
    return replaceOne(s,"$('#form').addEventListener('submit', (e) => { e.preventDefault(); $('#formOk').classList.add('show'); e.target.reset(); });",B.home,'main.js : contact accueil');
  });
  change('pages.js',s=>{
    s=replaceOne(s,"import { sendDemande } from './demandes.js';","import { sendDemande, openSimulation } from './demandes.js?v="+VERSION+"';",'pages.js : import');
    s=replaceOne(s,'const doneScreen = (form, { title, text, mail }) => {','const doneScreen = (form, { title, text }) => {','pages.js : confirmation');
    s=replaceOne(s,'      <a class="btn btn-outline" href="${mail}">Envoyer aussi par e-mail</a>\n','','pages.js : ancien bouton e-mail');
    s=replaceOne(s,/^\s*mail: mailto\(`Estimation[^\n]*\n/m,'','pages.js : ancien mail estimation');
    // Estimation : conservation des calculs, du stockage et du bouton WhatsApp facultatif.
    s=replaceOne(s,"    onSubmit: (d) => {\n      const msg = [","    onSubmit: async (d) => {\n      const msg = [",'pages.js : rendez-vous async');
    s=replaceOne(s,/      openWA\(msg\);\n      doneScreen\(form, \{[^]*?\n      \}\);/,B.diaspora,'pages.js : rendez-vous diaspora');
    s=replaceOne(s,/  \$\('#send-mens'\)\.addEventListener\('click', \(\) => \{[^]*?\n  \}\);\n  \$\('#send-cap'\)\.addEventListener\('click', \(\) => \{[^]*?\n  \}\);/,B.loan,'pages.js : simulateurs prêt');
    s=replaceOne(s,/  \$\('#co-send'\)\.addEventListener\('click', \(\) => \{[^]*?\n  \}\);/,B.cofi,'pages.js : simulateur co-financement');
    // Mise à jour des commentaires et suppression des helpers devenus inutiles.
    s=s.replace('Diaspora : demandes par WhatsApp ou e-mail (inchangé).','Toutes les demandes et simulations validées sont enregistrées dans Supabase.');
    if (!/\bopenWA\(/.test(s)) s=s.replace(/^const openWA = [^\n]*\n/m,'');
    if (!/\bmailto\(/.test(s)) s=s.replace(/^const mailto = [^\n]*\n/m,'');
    if (!/\bMAIL\b/.test(s.replace(/^const MAIL = [^\n]*\n/m,''))) s=s.replace(/^const MAIL = [^\n]*\n/m,'');
    return s;
  });
  change('catalogue.js',s=>{
    if (!s.includes('Réservation') || !s.includes('openAsk(b, shareUrl(b))')) throw new Error('catalogue.js : boutons Réservation introuvables.');
    return replaceOne(s,/from '\.\/demandes\.js(?:\?v=[^']+)?';/,"from './demandes.js?v="+VERSION+"';",'catalogue.js : import');
  });
  change('index.html',s=>version(s,'main.js','index.html'));
  for (const name of ['vendez.html','diaspora.html','pret-immobilier.html','co-financement.html']) change(name,s=>{
    if (!/href="catalogue\.css(?:\?v=[^"]+)?"/.test(s)) throw new Error(name+' : CSS du formulaire absent.');
    return version(s,'pages.js',name);
  });
  for (const name of ['ventes-directes.html','biens-en-vefa.html','terrains.html']) change(name,s=>version(s,'catalogue.js',name));
  // Contrôler chaque module JavaScript modifié avant de toucher aux fichiers.
  for (const [name,{next}] of pending) {
    if (!name.endsWith('.js')) continue;
    const check = spawnSync(process.execPath,['--input-type=module','--check'],{input:next,encoding:'utf8'});
    if (check.status !== 0) throw new Error(name+' : syntaxe invalide.\n'+(check.stderr || check.error || ''));
  }
  console.log('OK : '+pending.size+' fichiers préparés ; syntaxe des 4 modules JavaScript vérifiée.');
  for (const name of pending.keys()) console.log('  '+name);
  if (!apply) { console.log('Mode vérification : aucun fichier modifié. Relancer avec --apply pour appliquer.'); process.exit(0); }
  const backup = fs.mkdtempSync(path.join(os.tmpdir(),'reva-formulaires-'));
  for (const [name,{old}] of pending) fs.writeFileSync(path.join(backup,name),old,'utf8');
  try {
    for (const [name,{next}] of pending) fs.writeFileSync(path.join(root,name),next,'utf8');
  } catch (err) {
    for (const [name,{old}] of pending) fs.writeFileSync(path.join(root,name),old,'utf8');
    throw err;
  }
  console.log('OK : modifications appliquées. Sauvegarde des originaux : '+backup);
  console.log('Contrôler avec git diff puis tester les formulaires localement. Aucun push effectué.');
} catch (err) {
  console.error('ARRÊT : '+err.message);
  process.exitCode=1;
}
