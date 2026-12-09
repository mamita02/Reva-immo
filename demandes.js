/* =====================================================================
   « Une question sur ce bien ? » — formulaire de demande d'informations.
   La demande est enregistrée dans Supabase (table "demandes", visible dans /admin).
   Si Supabase n'est pas disponible, un e-mail pré-rempli s'ouvre vers l'agence (aucune demande perdue).
   ===================================================================== */
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js?v=20261207a';

// e-mail de l'agence qui reçoit les demandes (adresse de test pour l'instant)
export const AGENCY_EMAIL = 'mamefaatu@gmail.com';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('fr-FR');
const SUJETS = ['Toujours disponible ?', 'Organiser une visite', 'Visite vidéo (diaspora)', 'Prix négociable ?', 'Documents (titre foncier…)', 'Financement / paiement échelonné', 'Charges et frais'];
const CONTACTS = ['Appel', 'WhatsApp', 'E-mail'];

export const MSG_ICON = '<svg class="i" viewBox="0 0 24 24"><path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M8 10h8M8 13h5"/></svg>';

/** enregistre la demande ; renvoie 'db' (enregistrée) ou lève une erreur */
export async function sendDemande(d) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('Supabase non configuré');
  const r = await fetch(`${SUPABASE_URL}/rest/v1/demandes`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(d),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${await r.text().catch(() => '')}`);
  return 'db';
}

function mailtoOf(d) {
  const body = [
    `Bien : ${d.bien_titre} (réf. ${d.bien_ref})`, d.bien_url, '',
    d.sujets.length ? `Je souhaite savoir : ${d.sujets.join(', ')}` : '', d.message || '', '',
    `Nom : ${d.nom}`, d.telephone ? `Téléphone : ${d.telephone}` : '', d.email ? `E-mail : ${d.email}` : '', d.contact_pref ? `Préférence de contact : ${d.contact_pref}` : '',
  ].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
  return `mailto:${AGENCY_EMAIL}?subject=${encodeURIComponent(`Demande d'information — ${d.bien_titre} (réf. ${d.bien_ref})`)}&body=${encodeURIComponent(body)}`;
}

let root = null, current = null, lastFocus = null;

function build() {
  root = document.createElement('div');
  root.className = 'qa';
  root.hidden = true;
  root.innerHTML = `
    <div class="qa-bg" data-close></div>
    <div class="qa-box" role="dialog" aria-modal="true" aria-labelledby="askTitle">
      <button class="qa-x" type="button" data-close aria-label="Fermer"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="qa-bien"></div>
      <form class="qa-form" novalidate>
        <h2 id="askTitle">Réserver <em>ce bien.</em></h2>

<p class="qa-lead">
  Envoyez votre demande de réservation.
  Un conseiller REVA vous contactera pour confirmer
  la disponibilité du bien et les modalités de réservation.
</p>
        <fieldset class="qa-chips"><legend>Ce que vous souhaitez savoir</legend>
          ${SUJETS.map((s) => `<label><input type="checkbox" name="sujet" value="${esc(s)}" /><span>${esc(s)}</span></label>`).join('')}
        </fieldset>
        <label class="qa-fld"><span>Votre message</span><textarea name="message" rows="3" maxlength="2000" placeholder="Posez toutes vos questions : surface exacte, étage, voisinage, délais…"></textarea></label>
        <div class="qa-row">
          <label class="qa-fld"><span>Nom *</span><input name="nom" autocomplete="name" maxlength="120" required /></label>
          <label class="qa-fld"><span>Téléphone / WhatsApp</span><input name="telephone" type="tel" autocomplete="tel" maxlength="40" placeholder="+221 …" /></label>
        </div>
        <label class="qa-fld"><span>E-mail</span><input name="email" type="email" autocomplete="email" maxlength="160" placeholder="vous@exemple.com" /></label>
        <fieldset class="qa-pref"><legend>Être recontacté par</legend>
          ${CONTACTS.map((c, i) => `<label><input type="radio" name="pref" value="${c}"${i ? '' : ' checked'} /><span>${c}</span></label>`).join('')}
        </fieldset>
        <input class="qa-hp" name="site_web" tabindex="-1" autocomplete="off" aria-hidden="true" />
        <p class="qa-err" role="alert"></p>
       <button class="btn btn-green qa-send" type="submit">
  ${MSG_ICON} Envoyer ma demande de réservation
</button>
        <p class="qa-note">Vos coordonnées servent uniquement à répondre à votre demande.</p>
      </form>
      <div class="qa-done" hidden>
        <span class="qa-ok"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
        <h2>Demande envoyée</h2>
        <p></p>
        <button class="btn btn-green" type="button" data-close>Fermer</button>
      </div>
    </div>`;
  document.body.append(root);
  root.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden) { e.stopImmediatePropagation(); close(); } }, true);
  root.querySelector('form').addEventListener('submit', submit);
}

export function openAsk(b, url) {
  if (!root) build();
  current = { b, url };
  lastFocus = document.activeElement;
  const f = root.querySelector('form');
  f.hidden = false;
  root.querySelector('.qa-done').hidden = true;
  f.querySelector('.qa-err').textContent = '';
  f.querySelectorAll('input[name=sujet]').forEach((c) => (c.checked = false));
  f.message.value = '';
  // on garde nom / téléphone / e-mail déjà saisis (plusieurs biens d'affilée)
  try { const me = JSON.parse(localStorage.getItem('reva-contact') || '{}'); ['nom', 'telephone', 'email'].forEach((k) => { if (!f[k].value && me[k]) f[k].value = me[k]; }); } catch { /* ignoré */ }
  const price = b.prix ? `${b.lot ? 'dès ' : ''}${nf.format(b.prix)} F CFA` : b.prixM2 ? `dès ${nf.format(b.prixM2)} F CFA / m²` : 'Prix sur demande';
  root.querySelector('.qa-bien').innerHTML = `${b.imgs?.[0] ? `<img src="${esc(b.imgs[0])}" alt="" />` : ''}<div><small>Réf. ${esc(b.id)} · ${esc(b.quartier || '')}</small><b>${esc(b.titre)}</b><span>${price}</span></div>`;
  root.hidden = false;
  document.documentElement.classList.add('qa-lock');
  setTimeout(() => f.querySelector('input[name=sujet]').focus(), 60);
}

function close() {
  if (!root || root.hidden) return;
  root.hidden = true;
  document.documentElement.classList.remove('qa-lock');
  lastFocus?.focus?.();
}

async function submit(e) {
  e.preventDefault();
  const f = e.currentTarget, err = f.querySelector('.qa-err');
  if (f.site_web.value) return close(); // robot
  const v = (n) => f[n].value.trim();
  const d = {
    bien_ref: String(current.b.id), bien_titre: current.b.titre, bien_url: current.url,
    nom: v('nom'), telephone: v('telephone') || null, email: v('email') || null,
    contact_pref: f.querySelector('input[name=pref]:checked')?.value || null,
    sujets: [
  'Demande de réservation',
  ...[...f.querySelectorAll('input[name=sujet]:checked')]
    .map((c) => c.value)
],
    message: v('message') || null,
  };
  f.querySelectorAll('.bad').forEach((x) => x.classList.remove('bad'));
  const bad = (n, m) => { f[n].classList.add('bad'); f[n].focus(); err.textContent = m; };
  if (d.nom.length < 2) return bad('nom', 'Indiquez votre nom.');
  if (!d.telephone && !d.email) return bad('telephone', 'Indiquez un téléphone ou un e-mail pour que nous puissions vous répondre.');
  if (d.telephone && d.telephone.replace(/\D/g, '').length < 8) return bad('telephone', 'Numéro de téléphone incomplet.');
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) return bad('email', 'Adresse e-mail invalide.');
  err.textContent = '';
  localStorage.setItem('reva-contact', JSON.stringify({ nom: d.nom, telephone: d.telephone || '', email: d.email || '' }));
  const btn = f.querySelector('.qa-send'), label = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = 'Envoi…';
  let viaMail = false;
  try { await sendDemande(d); } catch (ex) {
    console.warn('REVA : demande non enregistrée, envoi par e-mail.', ex);
    viaMail = true;
    location.href = mailtoOf(d);
  }
  btn.disabled = false;
  btn.innerHTML = label;
  f.hidden = true;
  const done = root.querySelector('.qa-done');
  done.querySelector('p').textContent = viaMail
    ? 'Votre messagerie s\'est ouverte avec votre demande pré-remplie : il vous reste à cliquer sur « Envoyer ».'
    : `Merci ${d.nom.split(' ')[0]} ! Un conseiller REVA vous recontacte${d.contact_pref ? ` par ${{ Appel: 'téléphone', WhatsApp: 'WhatsApp', 'E-mail': 'e-mail' }[d.contact_pref]}` : ''} au sujet de « ${current.b.titre} ».`;
  done.hidden = false;
  done.querySelector('button').focus();
}
