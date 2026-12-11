/* REVA — Mise à jour ciblée de l'administration. Node.js >= 18.
 * A lancer à la racine du projet : node REVA_securite_compte_admin.cjs --check | --apply
 * Prérequis : migration UUID / public.is_admin() déjà exécutée, SMTP et URLs Auth configurés.
 * Aucun accès réseau, aucun secret, aucune modification du backend ni des pages publiques.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const root = process.cwd();
const mode = process.argv[2];
const VERSION = '20261211auth1';
const marker = 'REVA_AUTH_UUID_V1';
function once(s, old, next, desc) {
  const n = s.split(old).length - 1;
  if (n !== 1) throw Error(`${desc} : attendu 1 bloc, trouvé ${n}.`);
  return s.replace(old, () => next);
}
function read(p) { return fs.readFileSync(path.join(root,p), 'utf8'); }
function checkJS(s) {
  const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:s,encoding:'utf8'});
  if(r.status!==0) throw Error('Syntaxe admin.js invalide : '+(r.stderr||r.error||''));
}
try {
  if (!['--check','--apply'].includes(mode)) throw Error('Utiliser --check ou --apply.');
  const original = {'admin/admin.js':read('admin/admin.js'),'admin/index.html':read('admin/index.html')};
  let js=original['admin/admin.js'].replace(/\r\n/g,'\n');
  let html=original['admin/index.html'].replace(/\r\n/g,'\n');
  if(js.includes(marker)||html.includes(marker)) {
    if(!js.includes(marker)||!html.includes(marker)) throw Error('Installation partielle détectée : vérifier les fichiers avant de continuer.');
    checkJS(js);
    console.log('OK : mise à jour déjà présente ; syntaxe vérifiée. Aucune écriture.');
    process.exit(0);
  }
  js=once(js,"const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;",`const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;
// ${marker}
const AUTH_REDIRECT = 'https://www.reva.sn/admin/';
const initialAuthHash = new URLSearchParams(location.hash.slice(1));
const initialAuthQuery = new URLSearchParams(location.search);
const authLinkFailed = initialAuthHash.has('error') || initialAuthHash.has('error_code') || initialAuthQuery.has('error') || initialAuthQuery.has('error_code');`, 'Configuration Auth');
  js=once(js,"    async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },\n    async updatePassword(password) { ok(await sb.auth.updateUser({ password })); },\n    onRecovery(cb) { sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') cb(); }); },\n    async isAdmin(email) { return !!ok(await sb.from('admin_users').select('email').eq('email', email.toLowerCase()).maybeSingle()); },",`    async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: AUTH_REDIRECT })); },
    async currentUser() { return ok(await sb.auth.getUser()).user; },
    async verifyCurrentPassword(password) {
      const user = await this.currentUser();
      if (!user?.id || !user.email || !(await this.isAdmin())) throw Error('Session administrateur non valide.');
      const verified = ok(await sb.auth.signInWithPassword({ email: user.email, password }));
      if (verified.user?.id !== user.id) throw Error('Session différente : reconnectez-vous.');
      return verified.user;
    },
    async updateEmail(email, currentPassword) {
      const user = await this.verifyCurrentPassword(currentPassword);
      if (user.email.toLowerCase() === email.toLowerCase()) throw Error('Choisissez une adresse différente de votre adresse actuelle.');
      ok(await sb.auth.updateUser({ email }, { emailRedirectTo: AUTH_REDIRECT }));
    },
    async updatePassword(password, currentPassword = null) {
      if (currentPassword !== null) await this.verifyCurrentPassword(currentPassword);
      else if (!(await this.isAdmin())) throw Error('Session de récupération non valide.');
      ok(await sb.auth.updateUser({ password }));
    },
    onRecovery(cb) { sb.auth.onAuthStateChange((ev, session) => { if (ev === 'PASSWORD_RECOVERY' && session) cb(); }); },
    async isAdmin() { return ok(await sb.rpc('is_admin')) === true; },`, 'API Auth');
  js=once(js,"    async updatePassword() { await wait(); },\n    onRecovery() {},",`    async currentUser() { return { email: 'demo@reva.sn' }; },
    async updateEmail() { throw Error('Changement d’adresse indisponible en mode démonstration.'); },
    async updatePassword() { throw Error('Changement de mot de passe indisponible en mode démonstration.'); },
    onRecovery() {},`, 'API demo');
  js=once(js,"function pwSubmit(form, after) {",`$('#emailForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const next = f.elements.namedItem('newEmail').value.trim().toLowerCase();
  const pw = f.elements.namedItem('currentPassword');
  const info = $('#emailChangeInfo');
  info.textContent = '';
  formErr(f);
  if (DEMO) return formErr(f, 'Cette action est indisponible en mode démonstration.');
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(next)) return formErr(f, 'Renseignez une adresse e-mail valide.');
  if (next === f.elements.namedItem('currentEmail').value.toLowerCase()) return formErr(f, 'Choisissez une autre adresse e-mail.');
  if (!pw.value) return formErr(f, 'Renseignez votre mot de passe actuel.');
  await busy($('button[type=submit]', f), async () => {
    try {
      await api.updateEmail(next, pw.value);
      f.elements.namedItem('newEmail').value = '';
      info.textContent = 'Demande enregistrée. Consultez votre ancienne et votre nouvelle boîte e-mail et confirmez les liens reçus. Après confirmation, reconnectez-vous avec votre nouvelle adresse. Les droits administrateur restent inchangés.';
      toast('Demande de changement d’adresse envoyée.');
    } catch (err) { formErr(f, frError(err)); }
    finally { pw.value = ''; }
  });
});
function pwSubmit(form, after) {`, 'Formulaire changement email');
  js=once(js,"    formErr(f);\n    await busy($('button[type=submit]', f), async () => {\n      try { await api.updatePassword(f.password.value); f.reset(); toast('Mot de passe enregistré.'); await after?.(); } catch (err) { formErr(f, frError(err)); }\n    });",`    const current = f.elements.namedItem('currentPassword');
    if (current && !current.value) return formErr(f, 'Renseignez votre mot de passe actuel.');
    if (!current && !recovering) return formErr(f, 'Lien de récupération non valide. Demandez un nouveau lien.');
    formErr(f);
    await busy($('button[type=submit]', f), async () => {
      try {
        await api.updatePassword(f.password.value, current ? current.value : null);
        f.reset();
        toast('Mot de passe enregistré.');
        await after?.();
      } catch (err) { formErr(f, frError(err)); }
      finally { if (current) current.value = ''; }
    });`, 'Validation mot de passe');
  js=once(js,"pwSubmit($('#newPwForm'), async () => enter(await api.session()));\npwSubmit($('#pwForm'));\nlet recovering = false;\napi.onRecovery(() => { recovering = true; showAuth('newPwForm'); });",`let recovering = false;
pwSubmit($('#newPwForm'), async () => {
  recovering = false;
  await api.signOut();
  history.replaceState(null, '', location.pathname);
  showAuth('loginForm');
  toast('Mot de passe enregistré. Connectez-vous avec votre nouveau mot de passe.');
});
pwSubmit($('#pwForm'));
api.onRecovery(() => { recovering = true; showAuth('newPwForm'); });`, 'Retour de récupération');
  js=once(js,"  const email = session.user?.email || '';\n  if (!(await api.isAdmin(email).catch(() => false))) {",`  const user = await api.currentUser();
  const email = user?.email || '';
  if (!(await api.isAdmin().catch(() => false))) {`, 'Contrôle admin UUID');
  js=once(js,"  $('#userEmail').textContent = $('#userEmail2').textContent = email;",`  $('#userEmail').textContent = $('#userEmail2').textContent = email;
  $('#emailForm').reset();
  $('#emailForm').elements.namedItem('currentEmail').value = email;
  $('#emailChangeInfo').textContent = '';`, 'Affichage adresse actuelle');
  js=once(js,"    if (/type=recovery/.test(location.hash) || recovering) showAuth('newPwForm');\n    else await enter(await api.session());",`    const session = await api.session();
    if (authLinkFailed) {
      history.replaceState(null, '', location.pathname);
      showAuth('loginForm');
      formErr($('#loginForm'), 'Lien expiré ou invalide. Demandez un nouveau lien ou reconnectez-vous.');
    } else if (recovering) {
      if (!session || !(await api.isAdmin())) {
        recovering = false;
        showAuth('loginForm');
        formErr($('#loginForm'), 'Session de récupération non valide. Demandez un nouveau lien.');
      } else showAuth('newPwForm');
    } else if (initialAuthHash.get('type') === 'recovery') {
      // Ne pas accepter un simple fragment URL comme preuve de récupération.
      showAuth('loginForm');
      formErr($('#loginForm'), 'Lien de récupération non valide. Demandez un nouveau lien.');
    } else await enter(session);`, 'Démarrage Auth');
  html=once(html,'        <form id="pwForm" class="card stack narrow" novalidate>',`        <!-- ${marker} -->
        <form id="emailForm" class="card stack narrow" novalidate>
          <h2>Changer d’adresse e-mail</h2>
          <label class="fld"><span>Adresse actuelle</span><input type="email" name="currentEmail" readonly autocomplete="username" /></label>
          <label class="fld"><span>Nouvelle adresse e-mail</span><input type="email" name="newEmail" required autocomplete="email" /></label>
          <label class="fld"><span>Mot de passe actuel</span><input type="password" name="currentPassword" required autocomplete="current-password" /></label>
          <p class="muted">Confirmez le changement via les liens de sécurité envoyés à vos adresses e-mail. L’adresse des notifications immobilières reste inchangée.</p>
          <p class="form-err" role="alert"></p>
          <p class="muted" id="emailChangeInfo" role="status" aria-live="polite"></p>
          <button class="btn btn-gold" type="submit">Modifier mon adresse e-mail</button>
        </form>
        <form id="pwForm" class="card stack narrow" style="margin-top:16px" novalidate>`, 'Interface changement email');
  html=once(html,'          <h2>Changer de mot de passe</h2>',`          <h2>Changer de mot de passe</h2>
          <label class="fld"><span>Mot de passe actuel</span><input type="password" name="currentPassword" required autocomplete="current-password" /></label>`, 'Interface mot de passe');
  const ver=/<script type="module" src="admin\.js(?:\?v=[^"\s]+)?"><\/script>/g;
  if((html.match(ver)||[]).length!==1) throw Error('Impossible de détecter le script admin.js.');
  html=html.replace(ver,`<script type="module" src="admin.js?v=${VERSION}"></script>`);
  if(!html.includes('id="emailForm"')||!js.includes("sb.rpc('is_admin')")||!html.includes(VERSION)) throw Error('Contrôle final incomplet.');
  checkJS(js);
  const out={'admin/admin.js':js,'admin/index.html':html};
  console.log('OK : 2 fichiers préparés ; syntaxe JavaScript vérifiée.');
  Object.keys(out).forEach(f=>console.log('  '+f));
  if(mode==='--check') {console.log('Mode vérification : aucune écriture.');process.exit(0);}
  const backup=fs.mkdtempSync(path.join(os.tmpdir(),'reva-admin-auth-'));
  for(const p of Object.keys(original)) {const target=path.join(backup,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,original[p],'utf8');}
  try { for(const p of Object.keys(out)) fs.writeFileSync(path.join(root,p),out[p],'utf8'); }
  catch(e) {for(const p of Object.keys(original)) fs.writeFileSync(path.join(root,p),original[p],'utf8');throw e;}
  console.log('OK : modifications appliquées. Sauvegarde : '+backup);
  console.log('Aucun push / transfert effectué. Ne pas envoyer ce script sur OVH.');
} catch(e) { console.error('ARRÊT : '+e.message);process.exitCode=1; }
