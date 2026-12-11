/* REVA — Demandes et simulations : stockage Supabase, notification automatique côté serveur. */
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js?v=20261207a';
import { EN, t } from './i18n.js?v=20261211a';

// e-mail de l'agence qui reçoit les demandes (adresse de test pour l'instant)
export const AGENCY_EMAIL = 'contact@reva.sn';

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

export function openAsk(b, url, lead = null) {
  if (!b && !lead) return;
  if (!root) build();
  const f = root.querySelector('form');
  const btn = f.querySelector('.qa-send');
  if (btn.disabled) return;
  current = { b, url, lead };
  lastFocus = document.activeElement;
  f.reset();
  // Ne plus conserver les coordonnées sur un navigateur partagé.
  try { localStorage.removeItem('reva-contact'); } catch {}
  f.hidden = false;
  root.querySelector('.qa-done').hidden = true;
  f.querySelector('.qa-err').textContent = '';
  f.querySelectorAll('.bad').forEach(el => el.classList.remove('bad'));
  const title = root.querySelector('#askTitle');
  const intro = root.querySelector('.qa-lead');
  const topics = root.querySelector('.qa-chips');
  const bien = root.querySelector('.qa-bien');
  if (lead) {
    title.innerHTML = 'Transmettre <em>ma simulation.</em>';
    intro.textContent = 'Vos résultats et vos coordonnées seront transmis à un conseiller REVA.';
    topics.hidden = true;
    bien.innerHTML = `<div style="width:100%"><small>REVA — FINANCEMENT</small><b>${esc(lead.type)}</b><span data-no-i18n style="white-space:pre-line;max-height:160px;overflow:auto;overflow-wrap:anywhere">${esc(EN ? lead.summary.split('\n').map((l) => t(l)).join('\n') : lead.summary)}</span></div>`;
    f.elements.message.placeholder = 'Informations complémentaires sur votre projet…';
    btn.innerHTML = MSG_ICON + ' Envoyer ma simulation';
  } else {
    title.innerHTML = 'Réserver <em>ce bien.</em>';
    intro.textContent = 'Un conseiller REVA vous contactera pour confirmer la disponibilité et les modalités de réservation.';
    topics.hidden = false;
    const price = b.prix ? `${b.lot ? 'dès ' : ''}${nf.format(b.prix)} F CFA` : b.prixM2 ? `dès ${nf.format(b.prixM2)} F CFA / m²` : 'Prix sur demande';
    bien.innerHTML = `${b.imgs?.[0] ? `<img src="${esc(b.imgs[0])}" alt="" />` : ''}<div><small>Réf. ${esc(b.id)} · ${esc(b.quartier || '')}</small><b>${esc(b.titre)}</b><span>${price}</span></div>`;
    f.elements.message.placeholder = 'Précisez votre demande de réservation…';
    btn.innerHTML = MSG_ICON + ' Envoyer ma demande de réservation';
  }
  root.hidden = false;
  root.querySelector('.qa-box').scrollTop = 0;
  document.documentElement.classList.add('qa-lock');
  setTimeout(() => { if (!root.hidden) f.elements.nom.focus(); }, 60);
}

export function openSimulation(type, summary) {
  openAsk(null, location.href, { type, summary });
}

function close() {
  if (!root || root.hidden || root.querySelector('.qa-send').disabled) return;
  root.hidden = true;
  root.querySelector('form').reset();
  document.documentElement.classList.remove('qa-lock');
  current = null;
  lastFocus?.focus?.();
}

async function submit(e) {
  e.preventDefault();
  const f = e.currentTarget, err = f.querySelector('.qa-err');
  const btn = f.querySelector('.qa-send');
  if (btn.disabled || !current) return;
  if (f.elements.site_web.value) return close();
  const v = n => f.elements.namedItem(n).value.trim();
  const { b, url, lead } = current;
  const message = lead ? [lead.summary, v('message') ? 'Message complémentaire :\n' + v('message') : ''].filter(Boolean).join('\n\n') : v('message') || null;
  const d = {
    bien_ref: b ? String(b.id) : null,
    bien_titre: b ? b.titre : null,
    bien_url: url || null,
    nom: v('nom'), telephone: v('telephone') || null, email: v('email') || null,
    contact_pref: f.querySelector('input[name=pref]:checked')?.value || null,
    sujets: lead ? [lead.type] : ['Demande de réservation', ...[...f.querySelectorAll('input[name=sujet]:checked')].map(c => c.value)],
    message, traite: false
  };
  f.querySelectorAll('.bad').forEach(el => el.classList.remove('bad'));
  const bad = (n, m) => { const el = f.elements.namedItem(n); el.classList.add('bad'); el.focus(); err.textContent = m; };
  if (d.nom.length < 2 || d.nom.length > 120) return bad('nom', 'Indiquez votre nom complet.');
  if (!d.telephone && !d.email) return bad('telephone', 'Indiquez un téléphone ou un e-mail.');
  if (d.telephone && (d.telephone.replace(/\D/g, '').length < 8 || d.telephone.length > 40)) return bad('telephone', 'Numéro de téléphone invalide.');
  if (d.email && (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email) || d.email.length > 160)) return bad('email', 'Adresse e-mail invalide.');
  if (['Appel', 'WhatsApp'].includes(d.contact_pref) && !d.telephone) return bad('telephone', 'Indiquez un téléphone ou choisissez E-mail.');
  if (d.contact_pref === 'E-mail' && !d.email) return bad('email', 'Indiquez votre adresse e-mail.');
  if ((d.message || '').length > 3000) return bad('message', 'Votre message est trop long.');
  err.textContent = '';
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = 'Transmission en cours…';
  try {
    await sendDemande(d);
    f.hidden = true;
    f.reset();
    const done = root.querySelector('.qa-done');
    done.querySelector('h2').textContent = 'Demande enregistrée';
    done.querySelector('p').textContent = lead ? 'Merci ! Votre simulation a bien été enregistrée. Un conseiller REVA vous contactera.' : `Merci ! Votre demande de réservation concernant « ${b.titre} » a bien été enregistrée. Un conseiller vous contactera pour la confirmer.`;
    done.hidden = false;
    done.querySelector('button').focus();
  } catch {
    err.textContent = 'Impossible de confirmer la transmission. Veuillez réessayer ou contacter REVA.';
  } finally {
    btn.disabled = false;
    btn.innerHTML = label;
  }
}
