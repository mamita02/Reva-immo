/* =====================================================================
   REVA — Espace administration
   - Connexion (Supabase Auth), mot de passe oublié, changement de mot de passe
   - Biens : liste, ajout, modification, suppression, photos (redimensionnées en WebP)
   - Textes du site : modification en direct dans l'aperçu des pages
   Sans clé Supabase (supabase-config.js), l'admin tourne en mode démonstration (données locales au navigateur).
   ===================================================================== */
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../supabase-config.js?v=20261207a';
import { BIENS as LOCAL } from '../data/biens.js?v=20261206c';
import { toRows } from '../data/rows.js?v=20261206g';
import { autoTitleEN } from '../i18n.js?v=20261211a';
import { fromHTML, applyText } from '../site-texts.js?v=20261211a';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('fr-FR');
const fmt = (n) => nf.format(n).replace(/ | /g, ' ');
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const CAT_LABEL = { ventes: 'Ventes directes', vefa: 'VEFA', terrains: 'Terrains' };
const PAGES = [
  ['index.html', 'Accueil'], ['ventes-directes.html', 'Ventes directes'], ['biens-en-vefa.html', 'Biens en VEFA'], ['terrains.html', 'Terrains'],
  ['vendez.html', 'Vendez'], ['pret-immobilier.html', 'Prêt immobilier'], ['co-financement.html', 'Co-financement'], ['diaspora.html', 'Diaspora'],
];
const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;
// REVA_AUTH_UUID_V1
const AUTH_REDIRECT = 'https://www.reva.sn/admin/';
const initialAuthHash = new URLSearchParams(location.hash.slice(1));
const initialAuthQuery = new URLSearchParams(location.search);
const authLinkFailed = initialAuthHash.has('error') || initialAuthHash.has('error_code') || initialAuthQuery.has('error') || initialAuthQuery.has('error_code');
/** chemin d'image utilisable depuis /admin/ (les photos d'origine sont en chemin relatif "assets/…") */
const imgSrc = (u) => (/^(https?:|data:|blob:)/.test(u) ? u : `../${u}`);

/* =====================================================================
   COUCHE DE DONNÉES
   ===================================================================== */
function frError(e) {
  const m = String(e?.message || e || '');
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/Email not confirmed/i.test(m)) return "Cet e-mail n'est pas encore confirmé.";
  if (/row-level security|permission denied|not authorized|JWT/i.test(m)) return "Action refusée : ce compte n'a pas les droits d'administration, ou la session a expiré (reconnectez-vous).";
  if (/duplicate key|already exists/i.test(m)) return 'Cette référence existe déjà : choisissez-en une autre.';
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Connexion impossible : vérifiez votre accès à Internet.';
  if (/rate limit|too many/i.test(m)) return 'Trop de tentatives : patientez quelques minutes.';
  if (/Password should be/i.test(m)) return 'Mot de passe trop faible (8 caractères minimum).';
  if (/same.*password|different from the old/i.test(m)) return "Le nouveau mot de passe doit être différent de l'ancien.";
  return m || 'Une erreur est survenue.';
}

function supabaseApi() {
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  const BUCKET = 'biens';
  const PUBLIC_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;
  return {
    async session() { return ok(await sb.auth.getSession()).session; },
    async signIn(email, password) { return ok(await sb.auth.signInWithPassword({ email, password })).session; },
    async signOut() { await sb.auth.signOut(); },
    async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: AUTH_REDIRECT })); },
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
    async isAdmin() { return ok(await sb.rpc('is_admin')) === true; },
    async listBiens() { return ok(await sb.from('biens').select('*').order('ordre', { ascending: true }).order('ref', { ascending: false })); },
    async createBien(row) { return ok(await sb.from('biens').insert(row).select().single()); },
    async updateBien(ref, row) { return ok(await sb.from('biens').update(row).eq('ref', ref).select().single()); },
    async deleteBien(ref) { ok(await sb.from('biens').delete().eq('ref', ref)); },
    async listDemandes() { return ok(await sb.from('demandes').select('*').order('created_at', { ascending: false }).limit(500)); },
    async updateDemande(id, patch) { ok(await sb.from('demandes').update(patch).eq('id', id)); },
    async deleteDemande(id) { ok(await sb.from('demandes').delete().eq('id', id)); },
    async listTexts() { return Object.fromEntries(ok(await sb.from('site_texts').select('key,value')).map((r) => [r.key, r.value])); },
    async saveTexts(upserts, deletes) {
      if (upserts.length) ok(await sb.from('site_texts').upsert(upserts, { onConflict: 'key' }));
      if (deletes.length) ok(await sb.from('site_texts').delete().in('key', deletes));
    },
    async upload(blob, ref) {
      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${ref}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      ok(await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false }));
      return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    },
    async removeFiles(urls) {
      const paths = urls.filter((u) => u.startsWith(PUBLIC_PREFIX)).map((u) => decodeURIComponent(u.slice(PUBLIC_PREFIX.length)));
      if (paths.length) await sb.storage.from(BUCKET).remove(paths); // au mieux : un fichier orphelin n'est pas bloquant
    },
  };
}

function demoApi() {
  const KB = 'reva-demo-biens', KT = 'reva-demo-texts';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  if (!localStorage.getItem(KB)) write(KB, toRows(LOCAL));
  const wait = () => new Promise((r) => setTimeout(r, 150));
  return {
    async session() { return { user: { email: 'demo@reva.sn' } }; },
    async signIn() { return this.session(); },
    async signOut() {},
    async resetPassword() {},
    async currentUser() { return { email: 'demo@reva.sn' }; },
    async updateEmail() { throw Error('Changement d’adresse indisponible en mode démonstration.'); },
    async updatePassword() { throw Error('Changement de mot de passe indisponible en mode démonstration.'); },
    onRecovery() {},
    async isAdmin() { return true; },
    async listBiens() { await wait(); return read(KB, []).sort((a, b) => a.ordre - b.ordre || String(b.ref).localeCompare(String(a.ref))); },
    async createBien(row) { const all = read(KB, []); if (all.some((b) => b.ref === row.ref)) throw new Error('duplicate key'); all.push(row); write(KB, all); await wait(); return row; },
    async updateBien(ref, row) { const all = read(KB, []); const i = all.findIndex((b) => b.ref === ref); all[i] = { ...all[i], ...row }; write(KB, all); await wait(); return all[i]; },
    async deleteBien(ref) { write(KB, read(KB, []).filter((b) => b.ref !== ref)); await wait(); },
    async listDemandes() {
      if (!localStorage.getItem('reva-demo-demandes')) write('reva-demo-demandes', [{ id: 1, created_at: new Date(Date.now() - 36e5).toISOString(), bien_ref: '25619', bien_titre: 'Appartement F4 – Mermoz', bien_url: '../ventes-directes.html#bien-25619', nom: 'Awa Diop (exemple)', telephone: '+221 77 123 45 67', email: 'awa.diop@exemple.com', contact_pref: 'WhatsApp', sujets: ['Toujours disponible ?', 'Organiser une visite'], message: 'Bonjour, est-il possible de visiter samedi matin ? Le parking est-il inclus ?', traite: false }]);
      await wait(); return read('reva-demo-demandes', []);
    },
    async updateDemande(id, patch) { write('reva-demo-demandes', read('reva-demo-demandes', []).map((d) => (d.id === id ? { ...d, ...patch } : d))); await wait(); },
    async deleteDemande(id) { write('reva-demo-demandes', read('reva-demo-demandes', []).filter((d) => d.id !== id)); await wait(); },
    async listTexts() { return read(KT, {}); },
    async saveTexts(upserts, deletes) { const t = read(KT, {}); upserts.forEach((u) => (t[u.key] = u.value)); deletes.forEach((k) => delete t[k]); write(KT, t); await wait(); },
    async upload(blob) { return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); }); },
    async removeFiles() {},
  };
}

const api = DEMO ? demoApi() : supabaseApi();

/* =====================================================================
   OUTILS D'INTERFACE
   ===================================================================== */
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('err', err);
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), err ? 5000 : 2800);
}
function confirmBox(title, text, yes = 'Confirmer') {
  const box = $('#confirm');
  $('#cTitle').textContent = title;
  $('#cText').textContent = text;
  $('[data-yes]', box).textContent = yes;
  box.hidden = false;
  $('[data-no]', box).focus();
  return new Promise((resolve) => {
    const done = (v) => { box.hidden = true; box.onclick = null; document.removeEventListener('keydown', key); resolve(v); };
    const key = (e) => { if (e.key === 'Escape') done(false); };
    document.addEventListener('keydown', key);
    box.onclick = (e) => { if (e.target.closest('[data-yes]')) done(true); else if (e.target.closest('[data-no]') || e.target === box) done(false); };
  });
}
async function busy(btn, fn) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Patientez…';
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = label; }
}
const parseNum = (s, dec = false) => {
  const t = String(s ?? '').replace(/[\s  ]/g, '').replace(',', '.');
  if (!t) return null;
  const n = dec ? parseFloat(t) : parseInt(t.replace(/\./g, ''), 10);
  return Number.isFinite(n) ? n : NaN;
};

/* =====================================================================
   CONNEXION
   ===================================================================== */
function showAuth(form = 'loginForm') {
  $('#app').hidden = true;
  $('#auth').hidden = false;
  ['loginForm', 'forgotForm', 'newPwForm'].forEach((id) => ($(`#${id}`).hidden = id !== form));
  $(`#${form} input`)?.focus();
}
function formErr(form, msg) { $('.form-err', form).textContent = msg || ''; }

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget, email = f.email.value.trim(), password = f.password.value;
  if (!email || !password) return formErr(f, 'Renseignez votre e-mail et votre mot de passe.');
  formErr(f);
  await busy($('button[type=submit]', f), async () => {
    try {
      const s = await api.signIn(email, password);
      await enter(s);
    } catch (err) { formErr(f, frError(err)); }
  });
});
$('.pw-eye').addEventListener('click', (e) => {
  const i = e.currentTarget.previousElementSibling;
  i.type = i.type === 'password' ? 'text' : 'password';
  e.currentTarget.textContent = i.type === 'password' ? 'Afficher' : 'Masquer';
});
$('#forgotBtn').addEventListener('click', () => { $('#forgotForm').email.value = $('#loginForm').email.value; showAuth('forgotForm'); });
$$('[data-back]').forEach((b) => b.addEventListener('click', () => showAuth('loginForm')));
$('#forgotForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget, email = f.email.value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return formErr(f, 'E-mail invalide.');
  await busy($('button[type=submit]', f), async () => {
    try {
      await api.resetPassword(email);
      formErr(f);
      showAuth('loginForm');
      toast('Si ce compte existe, un e-mail vient de vous être envoyé.');
    } catch (err) { formErr(f, frError(err)); }
  });
});
$('#emailForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const next = f.elements.namedItem('newEmail').value.trim().toLowerCase();
  const pw = f.elements.namedItem('currentPassword');
  const info = $('#emailChangeInfo');
  info.textContent = '';
  formErr(f);
  if (DEMO) return formErr(f, 'Cette action est indisponible en mode démonstration.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) return formErr(f, 'Renseignez une adresse e-mail valide.');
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
function pwSubmit(form, after) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    if (f.password.value.length < 8) return formErr(f, 'Le mot de passe doit contenir au moins 8 caractères.');
    if (f.password.value !== f.confirm.value) return formErr(f, 'Les deux mots de passe ne correspondent pas.');
    const current = f.elements.namedItem('currentPassword');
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
    });
  });
}
let recovering = false;
pwSubmit($('#newPwForm'), async () => {
  recovering = false;
  await api.signOut();
  history.replaceState(null, '', location.pathname);
  showAuth('loginForm');
  toast('Mot de passe enregistré. Connectez-vous avec votre nouveau mot de passe.');
});
pwSubmit($('#pwForm'));
api.onRecovery(() => { recovering = true; showAuth('newPwForm'); });
const logout = async () => {
  if (T.dirtyCount() && !(await confirmBox('Quitter sans enregistrer ?', 'Des textes modifiés ne sont pas encore enregistrés.', 'Quitter'))) return;
  await api.signOut();
  location.hash = '';
  showAuth();
};
$('#logoutBtn').addEventListener('click', logout);
$('#logoutBtn2').addEventListener('click', logout);

async function enter(session) {
  if (!session) return showAuth();
  const user = await api.currentUser();
  const email = user?.email || '';
  if (!(await api.isAdmin().catch(() => false))) {
    await api.signOut();
    showAuth();
    formErr($('#loginForm'), "Ce compte n'a pas accès à l'administration.");
    return;
  }
  $('#userEmail').textContent = $('#userEmail2').textContent = email;
  $('#emailForm').reset();
  $('#emailForm').elements.namedItem('currentEmail').value = email;
  $('#emailChangeInfo').textContent = '';
  $('#auth').hidden = true;
  $('#app').hidden = false;
  await B.load();
  Q.load(true);
  route();
}

/* =====================================================================
   NAVIGATION
   ===================================================================== */
function route() {
  if ($('#app').hidden) return;
  const view = ['biens', 'demandes', 'textes', 'compte'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'biens';
  $$('.view').forEach((v) => (v.hidden = v.id !== `view-${view}`));
  $$('.side-nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === view));
  if (view === 'textes') T.open();
  if (view === 'demandes') Q.load();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
addEventListener('beforeunload', (e) => { if (T.dirtyCount() || E.dirty) { e.preventDefault(); e.returnValue = ''; } });

/* =====================================================================
   BIENS — LISTE
   ===================================================================== */
const ICON = {
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.3 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/></svg>',
  top: '<svg viewBox="0 0 24 24"><path d="M5 4h14M12 20V8m-5 5 5-5 5 5"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
};
/** photos qui ne sont plus utilisées par aucun bien (un bien dupliqué partage les photos de l'original) */
const unused = (urls) => urls.filter((u) => !B.all.some((b) => (b.imgs || []).includes(u)));
const B = {
  all: [],
  shown: 60,
  async load() {
    try { this.all = await api.listBiens(); } catch (err) { this.all = []; toast(frError(err), true); }
    this.fillLists();
    this.render();
  },
  fillLists() {
    const uniq = (f) => [...new Set(this.all.flatMap(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    $('#typesList').innerHTML = uniq((b) => [b.type]).map((v) => `<option value="${esc(v)}">`).join('');
    $('#quartiersList').innerHTML = uniq((b) => [b.quartier]).map((v) => `<option value="${esc(v)}">`).join('');
    $('#equipList').innerHTML = uniq((b) => b.equip || []).map((v) => `<option value="${esc(v)}">`).join('');
  },
  filtered() {
    const q = fold($('#bSearch').value.trim()), cat = $('#bCat').value, st = $('#bStatut').value;
    return this.all.filter((b) =>
      (!q || fold(`${b.titre} ${b.quartier} ${b.adresse} ${b.type} ${b.ref}`).includes(q)) &&
      (!cat || (b.categories || []).includes(cat)) &&
      (!st || (st === '__hidden' ? !b.publie : b.statut === st)));
  },
  render() {
    const list = this.filtered();
    $('#bCount').textContent = `${list.length}${list.length !== this.all.length ? ' / ' + this.all.length : ''}`;
    const el = $('#bList');
    if (!list.length) { el.innerHTML = `<div class="empty">${this.all.length ? 'Aucun bien ne correspond à cette recherche.' : 'Aucun bien pour le moment. Cliquez sur « Ajouter un bien ».'}</div>`; return; }
    el.innerHTML = list.slice(0, this.shown).map((b) => {
      const price = b.prix ? `${fmt(b.prix)} F` : b.prix_m2 ? `dès ${fmt(b.prix_m2)} F/m²` : 'Sur demande';
      const st = b.statut === 'Vendu' ? 'vendu' : b.statut === 'En attente' ? 'attente' : '';
      return `<article class="b-row${b.publie ? '' : ' off'}" data-ref="${esc(b.ref)}">
        <div class="b-thumb">${b.imgs?.[0] ? `<img src="${esc(imgSrc(b.imgs[0]))}" alt="" loading="lazy" />` : 'Sans photo'}</div>
        <div class="b-main"><h3>${esc(b.titre)}</h3>
          <p>Réf. ${esc(b.ref)} · ${esc(b.type || '—')} · ${esc(b.quartier || '—')}${b.surface ? ` · ${fmt(b.surface)} m²` : ''}</p>
          <div class="tags">${(b.categories || []).map((c) => `<span class="tag${c === 'vefa' ? ' gold' : ''}">${CAT_LABEL[c]}</span>`).join('')}${b.publie ? '' : '<span class="tag grey">Non publié</span>'}${b.imgs?.length ? `<span class="tag grey">${b.imgs.length} photo${b.imgs.length > 1 ? 's' : ''}</span>` : ''}</div></div>
        <div class="b-price">${b.lot && b.prix ? '<small>dès</small>' : ''}${price}</div>
        <div class="b-st"><span class="statut ${st}">${esc(b.statut)}</span></div>
        <div class="b-act">
          <button class="ic" data-act="edit" title="Modifier" aria-label="Modifier">${ICON.edit}</button>
          <button class="ic opt" data-act="pub" title="${b.publie ? 'Masquer du site' : 'Publier sur le site'}" aria-label="${b.publie ? 'Masquer' : 'Publier'}">${b.publie ? ICON.eye : ICON.eyeOff}</button>
          <button class="ic opt" data-act="top" title="Afficher en premier" aria-label="Afficher en premier">${ICON.top}</button>
          <button class="ic opt" data-act="dup" title="Dupliquer" aria-label="Dupliquer">${ICON.copy}</button>
          <button class="ic danger" data-act="del" title="Supprimer" aria-label="Supprimer">${ICON.trash}</button>
        </div></article>`;
    }).join('') + (list.length > this.shown ? `<button class="btn btn-line more" id="bMore" type="button">Afficher plus (${list.length - this.shown})</button>` : '');
  },
  minOrdre() { return this.all.reduce((m, b) => Math.min(m, b.ordre ?? 0), 0); },
  nextRef() {
    const n = this.all.map((b) => parseInt(b.ref, 10)).filter(Number.isFinite);
    return String(n.length ? Math.max(...n) + 1 : 1000);
  },
  replace(row) {
    const i = this.all.findIndex((b) => b.ref === row.ref);
    if (i >= 0) this.all[i] = row; else this.all.push(row);
    this.all.sort((a, b) => a.ordre - b.ordre || String(b.ref).localeCompare(String(a.ref)));
    this.fillLists();
    this.render();
  },
  async remove(b) {
    if (!(await confirmBox('Supprimer ce bien ?', `« ${b.titre} » (réf. ${b.ref}) sera retiré définitivement du site.`, 'Supprimer'))) return false;
    try {
      await api.deleteBien(b.ref);
      this.all = this.all.filter((x) => x.ref !== b.ref);
      api.removeFiles(unused(b.imgs || [])).catch(() => {});
      this.render();
      toast('Bien supprimé.');
      return true;
    } catch (err) { toast(frError(err), true); return false; }
  },
};
['input', 'change'].forEach((ev) => ['#bSearch', '#bCat', '#bStatut'].forEach((s) => $(s).addEventListener(ev, () => { B.shown = 60; B.render(); })));
$('#bList').addEventListener('click', async (e) => {
  if (e.target.id === 'bMore') { B.shown += 60; B.render(); return; }
  const btn = e.target.closest('[data-act]'), row = e.target.closest('.b-row');
  if (!row) return;
  const b = B.all.find((x) => x.ref === row.dataset.ref);
  const act = btn?.dataset.act || 'edit';
  if (act === 'edit') return E.open(b);
  if (act === 'del') return B.remove(b);
  if (act === 'dup') {
    const copy = { ...structuredClone(b), ref: B.nextRef(), titre: `${b.titre} (copie)`, publie: false, ordre: B.minOrdre() - 10 };
    delete copy.created_at; delete copy.updated_at;
    return E.open(copy, true);
  }
  btn.disabled = true;
  try {
    const patch = act === 'pub' ? { publie: !b.publie } : { ordre: B.minOrdre() - 10 };
    B.replace(await api.updateBien(b.ref, patch));
    toast(act === 'pub' ? (patch.publie ? 'Bien publié sur le site.' : 'Bien masqué du site.') : 'Bien affiché en premier.');
  } catch (err) { toast(frError(err), true); btn.disabled = false; }
});
$('#addBien').addEventListener('click', () => E.open(null));

/* =====================================================================
   BIENS — ÉDITEUR
   ===================================================================== */
const form = $('#bienForm');
const E = {
  cur: null,     // bien d'origine (null = nouveau)
  isNew: true,
  imgs: [],
  equip: [],
  uploads: 0,
  dirty: false,
  added: [],     // photos envoyées pendant cette session (supprimées si on annule)
  removed: [],   // photos retirées (supprimées du stockage à l'enregistrement)
  open(b, forceNew = false) {
    this.isNew = !b || forceNew;
    this.cur = b;
    const d = b || { ref: B.nextRef(), categories: [], statut: 'Disponible', publie: true, imgs: [], equip: [], ordre: B.minOrdre() - 10 };
    form.reset();
    formErr(form);
    $$('.is-bad', form).forEach((x) => x.classList.remove('is-bad'));
    const set = (n, v) => { if (form[n]) form[n].value = v ?? ''; };
    ['titre', 'type', 'quartier', 'adresse', 'extrait', 'ref', 'titre_en', 'extrait_en'].forEach((n) => set(n, d[n]));
    form.titre_en.placeholder = d.titre ? `Vide = « ${autoTitleEN(d.titre)} »` : 'Vide = traduction automatique du titre';
    set('statut', d.statut || 'Disponible');
    set('etape', d.etape || '');
    ['prix', 'prix_m2', 'chambres', 'sdb', 'ordre'].forEach((n) => set(n, d[n] == null ? '' : fmt(d[n])));
    set('surface', d.surface == null ? '' : String(d.surface).replace('.', ','));
    $$('input[name=cat]', form).forEach((c) => (c.checked = (d.categories || []).includes(c.value)));
    form.lot.checked = !!d.lot;
    form.publie.checked = d.publie !== false;
    form.ref.readOnly = !this.isNew;
    form.ref.title = this.isNew ? '' : 'La référence ne peut pas être modifiée.';
    this.imgs = [...(d.imgs || [])];
    this.equip = [...(d.equip || [])];
    this.added = [];
    this.removed = [];
    this.renderPhotos();
    this.renderEquip();
    this.toggleEtape();
    $('#dKicker').textContent = this.isNew ? (b ? 'Copie' : 'Nouveau bien') : `Réf. ${d.ref}`;
    $('#dTitle').textContent = this.isNew ? 'Ajouter un bien' : 'Modifier le bien';
    $('#dDelete').hidden = this.isNew;
    $('#dSave').textContent = this.isNew ? 'Ajouter le bien' : 'Enregistrer';
    $('#drawer').hidden = false;
    document.body.style.overflow = 'hidden';
    $('.d-body').scrollTop = 0;
    this.dirty = this.isNew && !!b;
    setTimeout(() => form.titre.focus(), 60);
  },
  async close(force = false) {
    if (!force && this.uploads) return toast('Patientez : envoi des photos en cours…');
    if (!force && this.dirty && !(await confirmBox('Fermer sans enregistrer ?', 'Les modifications de ce bien seront perdues.', 'Fermer'))) return;
    if (!force && this.added.length) api.removeFiles(this.added).catch(() => {});
    $('#drawer').hidden = true;
    document.body.style.overflow = '';
    this.dirty = false;
  },
  toggleEtape() { $('#etapeFld').style.visibility = form.querySelector('input[value=vefa]').checked ? 'visible' : 'hidden'; },
  renderPhotos() {
    const el = $('#photos');
    el.innerHTML = this.imgs.map((u, i) => `<div class="ph" draggable="true" data-i="${i}">
        <img src="${esc(imgSrc(u))}" alt="Photo ${i + 1}" />
        <button type="button" class="ph-x" data-ph="del" aria-label="Retirer la photo ${i + 1}">✕</button>
        ${i ? `<button type="button" class="ph-l" data-ph="left" aria-label="Avancer la photo">←</button>` : ''}
        ${i < this.imgs.length - 1 ? `<button type="button" class="ph-r" data-ph="right" aria-label="Reculer la photo">→</button>` : ''}
      </div>`).join('') + Array.from({ length: this.uploads }, () => '<div class="ph up"><span></span></div>').join('');
  },
  renderEquip() {
    $('#equip').innerHTML = this.equip.map((v, i) => `<span class="chip">${esc(v)}<button type="button" data-eq="${i}" aria-label="Retirer ${esc(v)}">✕</button></span>`).join('');
  },
  addEquip() {
    const i = $('#equipIn'), v = i.value.trim();
    if (v && !this.equip.some((x) => fold(x) === fold(v))) { this.equip.push(v); this.renderEquip(); this.dirty = true; }
    i.value = '';
    i.focus();
  },
  async addFiles(files) {
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    const ref = (form.ref.value || 'nouveau').trim();
    this.uploads += list.length;
    this.renderPhotos();
    for (const f of list) {
      try {
        const blob = await toWebp(f);
        const url = await api.upload(blob, ref);
        this.imgs.push(url);
        this.added.push(url);
        this.dirty = true;
      } catch (err) { toast(`Photo « ${f.name} » : ${frError(err)}`, true); }
      this.uploads--;
      this.renderPhotos();
    }
  },
  read() {
    const v = (n) => form[n].value.trim();
    const errs = [];
    const bad = (n, msg) => { form[n]?.classList.add('is-bad'); errs.push(msg); };
    $$('.is-bad', form).forEach((x) => x.classList.remove('is-bad'));
    const row = {
      ref: v('ref'), titre: v('titre'), categories: $$('input[name=cat]:checked', form).map((c) => c.value),
      type: v('type') || null, statut: v('statut'), etape: v('etape') || null, quartier: v('quartier') || null, adresse: v('adresse') || null,
      extrait: v('extrait') || null, lot: form.lot.checked, publie: form.publie.checked, imgs: this.imgs, equip: this.equip,
    };
    // version anglaise : envoyée seulement si la base a les colonnes (script SQL traduction-anglais.sql)
    for (const n of ['titre_en', 'extrait_en']) { const x = v(n); if (x || (this.cur && n in this.cur)) row[n] = x || null; }
    if (!row.categories.includes('vefa')) row.etape = null;
    if (!row.titre) bad('titre', 'Le titre est obligatoire.');
    if (!row.categories.length) errs.push('Choisissez au moins une catégorie (Ventes directes, VEFA ou Terrains).');
    if (!/^[A-Za-z0-9-]{1,20}$/.test(row.ref)) bad('ref', 'Référence invalide (chiffres, lettres et tirets uniquement).');
    else if (this.isNew && B.all.some((b) => b.ref === row.ref)) bad('ref', 'Cette référence existe déjà.');
    for (const [n, label, dec] of [['prix', 'Prix'], ['prix_m2', 'Prix au m²'], ['surface', 'Surface', true], ['chambres', 'Chambres'], ['sdb', 'Salles de bain'], ['ordre', "Ordre d'affichage"]]) {
      const x = parseNum(v(n), dec);
      if (Number.isNaN(x) || (x !== null && x < 0 && n !== 'ordre')) bad(n, `${label} : nombre invalide.`);
      else row[n] = x;
    }
    if (row.ordre === null) row.ordre = this.cur?.ordre ?? B.minOrdre() - 10;
    return { row, errs };
  },
  async save() {
    if (this.uploads) return toast('Patientez : envoi des photos en cours…');
    const { row, errs } = this.read();
    if (errs.length) { formErr(form, errs.join(' ')); form.querySelector('.is-bad')?.focus(); return; }
    formErr(form);
    await busy($('#dSave'), async () => {
      try {
        const saved = this.isNew ? await api.createBien(row) : await api.updateBien(this.cur.ref, row);
        B.replace(saved);
        if (this.removed.length) api.removeFiles(unused(this.removed)).catch(() => {});
        toast(this.isNew ? 'Bien ajouté : il est en ligne.' : 'Modifications enregistrées.');
        this.close(true);
      } catch (err) { formErr(form, frError(err)); }
    });
  },
};
form.addEventListener('input', () => (E.dirty = true));
form.addEventListener('change', (e) => { E.dirty = true; if (e.target.name === 'cat') E.toggleEtape(); });
form.addEventListener('submit', (e) => { e.preventDefault(); E.save(); });
$$('[data-close]', $('#drawer')).forEach((b) => b.addEventListener('click', () => E.close()));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#drawer').hidden && $('#confirm').hidden) E.close(); });
$('#dDelete').addEventListener('click', async () => { if (await B.remove(E.cur)) E.close(true); });
$$('[data-num]', form).forEach((i) => i.addEventListener('blur', () => {
  const n = parseNum(i.value, i.dataset.num === 'dec');
  if (n !== null && !Number.isNaN(n)) i.value = i.dataset.num === 'dec' ? String(n).replace('.', ',') : fmt(n);
}));
$('#equipAdd').addEventListener('click', () => E.addEquip());
$('#equipIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); E.addEquip(); } });
$('#equip').addEventListener('click', (e) => { const b = e.target.closest('[data-eq]'); if (b) { E.equip.splice(+b.dataset.eq, 1); E.renderEquip(); E.dirty = true; } });

// photos : ajout, suppression, déplacement (boutons et glisser-déposer)
$('#fileIn').addEventListener('change', (e) => { E.addFiles(e.target.files); e.target.value = ''; });
const drop = $('#drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); drop.classList.add('over'); } }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
drop.addEventListener('drop', (e) => { e.preventDefault(); E.addFiles(e.dataTransfer.files); });
const photos = $('#photos');
photos.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-ph]');
  if (!b) return;
  const i = +b.closest('.ph').dataset.i;
  if (b.dataset.ph === 'del') {
    const [u] = E.imgs.splice(i, 1);
    if (E.added.includes(u)) { E.added = E.added.filter((x) => x !== u); api.removeFiles([u]).catch(() => {}); } else E.removed.push(u);
  } else {
    const j = b.dataset.ph === 'left' ? i - 1 : i + 1;
    [E.imgs[i], E.imgs[j]] = [E.imgs[j], E.imgs[i]];
  }
  E.dirty = true;
  E.renderPhotos();
});
let dragI = null;
photos.addEventListener('dragstart', (e) => { const p = e.target.closest('.ph'); if (!p) return; dragI = +p.dataset.i; p.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragI)); });
photos.addEventListener('dragend', () => { dragI = null; $$('.ph', photos).forEach((p) => p.classList.remove('dragging', 'over')); });
photos.addEventListener('dragover', (e) => { const p = e.target.closest('.ph'); if (dragI === null || !p) return; e.preventDefault(); $$('.ph', photos).forEach((x) => x.classList.toggle('over', x === p)); });
photos.addEventListener('drop', (e) => {
  const p = e.target.closest('.ph');
  if (dragI === null || !p) return;
  e.preventDefault();
  const j = +p.dataset.i;
  const [u] = E.imgs.splice(dragI, 1);
  E.imgs.splice(j, 0, u);
  E.dirty = true;
  E.renderPhotos();
});

/** redimensionne une image (1600 px max) et la convertit en WebP (JPEG si le navigateur ne sait pas faire de WebP) */
async function toWebp(file) {
  const MAX = 1600;
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
    src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Image illisible.')); im.src = URL.createObjectURL(file); });
  }
  const w0 = src.width, h0 = src.height, k = Math.min(1, MAX / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k);
  c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const enc = (type, q) => new Promise((res) => c.toBlob(res, type, q));
  let blob = await enc('image/webp', 0.82);
  if (!blob || blob.type !== 'image/webp') blob = await enc('image/jpeg', 0.85);
  if (!blob) throw new Error('Conversion de la photo impossible.');
  return blob;
}

/* =====================================================================
   DEMANDES (bouton « Poser une question » des fiches)
   ===================================================================== */
const Q = {
  all: [],
  async load(quiet = false) {
    if (!quiet) $('#qList').innerHTML = '<p class="muted">Chargement…</p>';
    try { this.all = await api.listDemandes(); } catch (err) { this.all = []; if (!quiet) toast(frError(err), true); }
    this.render();
  },
  render() {
    const todo = this.all.filter((d) => !d.traite).length;
    $('#dNb').hidden = !todo;
    $('#dNb').textContent = todo;
    const f = $('#qFilter').value, q = fold($('#qSearch').value.trim());
    const list = this.all.filter((d) => (f === 'todo' ? !d.traite : f === 'done' ? d.traite : true) &&
      (!q || fold(`${d.nom} ${d.bien_titre} ${d.bien_ref} ${d.telephone} ${d.email} ${d.message} ${(d.sujets || []).join(' ')}`).includes(q)));
    $('#qCount').textContent = list.length;
    if (!list.length) { $('#qList').innerHTML = `<div class="empty">${f === 'todo' && !q ? 'Aucune demande à traiter. 🎉' : 'Aucune demande.'}</div>`; return; }
    const dt = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
    const digits = (t) => String(t || '').replace(/\D/g, '');
    const site = (u) => (u && /^https?:/.test(u) ? u : u ? `../${u.replace(/^(\.\.\/)+/, '')}` : '');
    $('#qList').innerHTML = list.map((d) => `<article class="q-card${d.traite ? ' done' : ''}" data-id="${d.id}">
        <header><div><b>${esc(d.nom)}</b><small>${dt.format(new Date(d.created_at))}${d.contact_pref ? ` · préfère : ${esc(d.contact_pref)}` : ''}</small></div>
          <span class="tag ${d.traite ? 'grey' : 'gold'}">${d.traite ? 'Traitée' : 'À traiter'}</span></header>
        ${d.bien_titre ? `<a class="q-bien" href="${esc(site(d.bien_url))}" target="_blank" rel="noopener">${esc(d.bien_titre)} <small>réf. ${esc(d.bien_ref)}</small> ↗</a>` : ''}
        ${d.sujets?.length ? `<div class="tags">${d.sujets.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>` : ''}
        ${d.message ? `<p class="q-msg">${esc(d.message)}</p>` : ''}
        <div class="q-contact">
          ${d.telephone ? `<a class="btn btn-line btn-sm" href="tel:+${digits(d.telephone)}">Appeler ${esc(d.telephone)}</a><a class="btn btn-line btn-sm" href="https://wa.me/${digits(d.telephone)}?text=${encodeURIComponent(`Bonjour ${d.nom}, ici REVA Immobilier, au sujet de « ${d.bien_titre} ».`)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
          ${d.email ? `<a class="btn btn-line btn-sm" href="mailto:${esc(d.email)}?subject=${encodeURIComponent(`REVA Immobilier — ${d.bien_titre || 'votre demande'}`)}">E-mail ${esc(d.email)}</a>` : ''}
          <span class="spacer"></span>
          <button class="btn btn-sm ${d.traite ? 'btn-line' : 'btn-gold'}" data-q="toggle" type="button">${d.traite ? 'Remettre à traiter' : 'Marquer comme traitée'}</button>
          <button class="ic danger" data-q="del" type="button" title="Supprimer" aria-label="Supprimer la demande">${ICON.trash}</button>
        </div></article>`).join('');
  },
};
['input', 'change'].forEach((ev) => ['#qSearch', '#qFilter'].forEach((s) => $(s).addEventListener(ev, () => Q.render())));
$('#qReload').addEventListener('click', () => Q.load());
$('#qList').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-q]');
  if (!b) return;
  const d = Q.all.find((x) => String(x.id) === b.closest('.q-card').dataset.id);
  if (b.dataset.q === 'del' && !(await confirmBox('Supprimer cette demande ?', `La demande de ${d.nom} sera effacée définitivement.`, 'Supprimer'))) return;
  b.disabled = true;
  try {
    if (b.dataset.q === 'del') { await api.deleteDemande(d.id); Q.all = Q.all.filter((x) => x !== d); toast('Demande supprimée.'); }
    else { await api.updateDemande(d.id, { traite: !d.traite }); d.traite = !d.traite; toast(d.traite ? 'Demande marquée comme traitée.' : 'Demande remise à traiter.'); }
  } catch (err) { toast(frError(err), true); }
  Q.render();
});

/* =====================================================================
   TEXTES DU SITE
   ===================================================================== */
const T = {
  saved: {},        // valeurs enregistrées (clé -> texte)
  draft: {},        // modifications en cours (clé -> texte)
  defaults: {},     // textes d'origine du HTML (clé -> texte)
  page: PAGES[0][0],
  lang: 'fr',       // 'en' : textes de la version anglaise, enregistrés sous « en:<clé> »
  get pfx() { return this.lang === 'en' ? 'en:' : ''; },
  loaded: false,
  dirtyCount() { return Object.keys(this.draft).length; },
  value(k) { return k in this.draft ? this.draft[k] : k in this.saved ? this.saved[k] : this.defaults[k]; },
  async open() {
    if (!this.loaded) {
      try { this.saved = await api.listTexts(); } catch (err) { toast(frError(err), true); }
      this.loaded = true;
      $('#tPages').innerHTML = PAGES.map(([f, l]) => `<button type="button" role="tab" data-page="${f}">${l}</button>`).join('');
      this.load(this.page);
    }
    this.badges();
  },
  badges() {
    const n = this.dirtyCount();
    $('#tSave').disabled = $('#tCancel').disabled = !n;
    $('#tSave').textContent = n ? `Enregistrer (${n})` : 'Enregistrer';
    const per = {};
    Object.keys(this.draft).forEach((k) => {
      if (k.startsWith('en:') !== (this.lang === 'en')) return;
      k = k.replace(/^en:/, '');
      const p = k.startsWith('footer.') ? '*' : k.split('.')[0]; per[p] = (per[p] || 0) + 1;
    });
    $$('#tPages button').forEach((b) => {
      const p = b.dataset.page.replace('.html', '');
      b.classList.toggle('on', b.dataset.page === this.page);
      b.innerHTML = `${PAGES.find(([f]) => f === b.dataset.page)[1]}${per[p] ? `<i>${per[p]}</i>` : ''}`;
    });
  },
  load(file) {
    this.page = file;
    this.badges();
    $('#tPageName').textContent = `Aperçu — ${PAGES.find(([f]) => f === file)[1]}${this.lang === 'en' ? ' (anglais)' : ''}`;
    $('#tList').innerHTML = '<p class="muted">Chargement de la page…</p>';
    const fr = $('#tFrame');
    fr.onload = () => this.bind(fr);
    fr.src = `../${this.lang === 'en' ? 'en/' : ''}${file === 'index.html' ? '' : file.replace(/\.html$/, '')}`;
  },
  els: {},
  bind(fr) {
    const doc = fr.contentDocument;
    if (!doc) return;
    // aperçu : pas de navigation, tout le contenu visible, textes modifiables repérables
    const st = doc.createElement('style');
    st.textContent = `.reveal,.rv,[class*="reveal"]{opacity:1!important;transform:none!important}
      [data-edit]{cursor:text;outline:1.5px dashed transparent;outline-offset:3px;border-radius:3px;transition:outline-color .2s}
      [data-edit]:hover{outline-color:rgba(200,167,106,.9)}
      [data-edit].adm-on{outline:2px solid #c8a76a!important;background:rgba(200,167,106,.12)}
      .wa-fab{display:none!important}`;
    doc.head.append(st);
    doc.addEventListener('click', (e) => {
      const t = e.target.closest('[data-edit]');
      if (e.target.closest('a,button,[data-edit]')) { e.preventDefault(); e.stopPropagation(); }
      if (t) this.focus(this.pfx + t.dataset.edit, false);
    }, true);
    doc.addEventListener('submit', (e) => e.preventDefault(), true);
    this.els = {};
    const groups = [];
    $$('[data-edit]', doc).forEach((el) => {
      const k = this.pfx + el.dataset.edit;
      if (!(k in this.defaults)) this.defaults[k] = fromHTML(el.innerHTML);
      (this.els[k] = this.els[k] || []).push(el);
      if (this.els[k].length > 1) return;
      const sec = el.closest('footer') ? 'footer' : el.closest('section') || doc.body;
      let g = groups.find((x) => x.sec === sec);
      if (!g) groups.push((g = { sec, items: [] }));
      g.items.push(el);
      const v = this.value(k);
      if (v !== this.defaults[k]) applyText(el, v);
    });
    const label = (el) => {
      const t = el.tagName.toLowerCase(), c = el.classList, href = el.getAttribute('href') || '';
      if (t === 'a') return href.startsWith('tel:') ? 'Téléphone' : href.startsWith('mailto:') ? 'E-mail' : 'Bouton';
      if (c.contains('eyebrow') || /kicker/.test(el.className)) return 'Surtitre';
      return { h1: 'Grand titre', h2: 'Titre', h3: 'Sous-titre', h4: 'Petit titre', p: 'Paragraphe', li: 'Ligne', small: 'Petit texte', summary: 'Question', div: 'Réponse', dt: 'Libellé', dd: 'Détail', span: c.contains('addr') ? 'Adresse' : 'Texte' }[t] || 'Texte';
    };
    const secName = (g, i) => {
      if (g.sec === 'footer') return 'Pied de page <small>(commun à toutes les pages)</small>';
      const h = g.items.find((el) => /^H[12]$/.test(el.tagName)) || g.sec.querySelector?.('h1,h2');
      return h ? esc(fromHTML(h.innerHTML).replace(/\*/g, '').replace(/\n/g, ' ')) : `Section ${i + 1}`;
    };
    $('#tList').innerHTML = groups.map((g, i) => `<h3 class="t-sec">${secName(g, i)}</h3>` + g.items.map((el) => {
      const k = this.pfx + el.dataset.edit;
      return `<div class="t-item" data-k="${esc(k)}"><div class="t-lab"><span>${label(el)}</span><button type="button" class="link" data-reset hidden>Rétablir l'original</button></div><textarea rows="1" spellcheck="true">${esc(this.value(k))}</textarea></div>`;
    }).join('')).join('');
    $$('#tList .t-item').forEach((it) => { this.state(it); this.fit($('textarea', it)); });
    $('#tSearch').value = '';
  },
  fit(ta) { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight + 2}px`; },
  state(it) {
    const k = it.dataset.k, v = this.value(k);
    it.classList.toggle('dirty', k in this.draft);
    it.classList.toggle('custom', v !== this.defaults[k]);
    $('[data-reset]', it).hidden = v === this.defaults[k];
  },
  set(k, v) {
    const base = k in this.saved ? this.saved[k] : this.defaults[k];
    if (v === base) delete this.draft[k]; else this.draft[k] = v;
    (this.els[k] || []).forEach((el) => applyText(el, v.trim() ? v : this.defaults[k]));
    const it = $(`#tList .t-item[data-k="${CSS.escape(k)}"]`);
    if (it) this.state(it);
    this.badges();
  },
  focus(k, fromList) {
    const doc = $('#tFrame').contentDocument;
    $$('[data-edit].adm-on', doc).forEach((x) => x.classList.remove('adm-on'));
    const el = this.els[k]?.[0];
    el?.classList.add('adm-on');
    if (fromList && el) {
      // défile uniquement l'aperçu (scrollIntoView ferait aussi défiler la page d'administration)
      const win = doc.defaultView, r = el.getBoundingClientRect();
      if (r.top < 70 || r.bottom > win.innerHeight - 20) win.scrollTo({ top: r.top + win.scrollY - win.innerHeight / 2 + r.height / 2, behavior: 'smooth' });
    }
    $$('#tList .t-item.focus').forEach((x) => x.classList.remove('focus'));
    const it = $(`#tList .t-item[data-k="${CSS.escape(k)}"]`);
    if (it) {
      it.classList.add('focus');
      if (!fromList) {
        const list = $('#tList');
        list.scrollTo({ top: it.offsetTop - list.offsetTop - 60, behavior: 'smooth' });
        $('textarea', it).focus({ preventScroll: true });
      }
    }
  },
  async save() {
    const keys = Object.keys(this.draft);
    const upserts = [], deletes = [];
    keys.forEach((k) => {
      const v = this.draft[k];
      if (!v.trim() || v === this.defaults[k]) deletes.push(k); else upserts.push({ key: k, value: v });
    });
    await busy($('#tSave'), async () => {
      try {
        await api.saveTexts(upserts, deletes);
        upserts.forEach((u) => (this.saved[u.key] = u.value));
        deletes.forEach((k) => delete this.saved[k]);
        this.draft = {};
        $$('#tList .t-item').forEach((it) => this.state(it));
        toast(`${keys.length} texte${keys.length > 1 ? 's' : ''} enregistré${keys.length > 1 ? 's' : ''} : le site est à jour.`);
      } catch (err) { toast(frError(err), true); }
    });
    this.badges();
  },
  cancel() {
    const keys = Object.keys(this.draft);
    this.draft = {};
    keys.forEach((k) => {
      (this.els[k] || []).forEach((el) => applyText(el, this.value(k)));
      const it = $(`#tList .t-item[data-k="${CSS.escape(k)}"]`);
      if (it) { const ta = $('textarea', it); ta.value = this.value(k); this.fit(ta); this.state(it); }
    });
    this.badges();
  },
};
$('#tPages').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b && b.dataset.page !== T.page) T.load(b.dataset.page); });
$('#tList').addEventListener('input', (e) => {
  if (e.target.tagName !== 'TEXTAREA') return;
  T.fit(e.target);
  T.set(e.target.closest('.t-item').dataset.k, e.target.value);
});
$('#tList').addEventListener('focusin', (e) => { const it = e.target.closest('.t-item'); if (it && e.target.tagName === 'TEXTAREA') T.focus(it.dataset.k, true); });
$('#tList').addEventListener('click', (e) => {
  if (!e.target.closest('[data-reset]')) return;
  const it = e.target.closest('.t-item'), k = it.dataset.k, ta = $('textarea', it);
  ta.value = T.defaults[k];
  T.fit(ta);
  T.set(k, T.defaults[k]);
  if (k in T.saved) T.draft[k] = T.defaults[k]; // supprimera la valeur enregistrée
  T.state(it);
  T.badges();
});
$('#tSearch').addEventListener('input', (e) => {
  const q = fold(e.target.value.trim());
  $$('#tList .t-item').forEach((it) => (it.hidden = !!q && !fold($('textarea', it).value).includes(q)));
  $$('#tList .t-sec').forEach((h) => {
    let n = h.nextElementSibling, any = false;
    while (n && !n.classList.contains('t-sec')) { if (!n.hidden) any = true; n = n.nextElementSibling; }
    h.hidden = !any;
  });
});
$('#tSave').addEventListener('click', () => T.save());
$('#tCancel').addEventListener('click', () => T.cancel());
$$('.t-langs button').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.lang === T.lang) return;
  $$('.t-langs button').forEach((x) => x.classList.toggle('on', x === b));
  T.lang = b.dataset.lang;
  T.load(T.page);
}));
$$('.t-sizes button').forEach((b) => b.addEventListener('click', () => {
  $$('.t-sizes button').forEach((x) => x.classList.toggle('on', x === b));
  $('#tFrame').style.width = b.dataset.w;
}));

/* =====================================================================
   DÉMARRAGE
   ===================================================================== */
(async () => {
  $('#demoBanner').hidden = !DEMO;
  document.body.classList.toggle('demo', DEMO);
  try {
    // lien "mot de passe oublié" : Supabase ouvre la page avec #...type=recovery
    const session = await api.session();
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
    } else await enter(session);
  } catch (err) {
    showAuth();
    formErr($('#loginForm'), frError(err));
  }
  $('#loading').classList.add('done');
})();
