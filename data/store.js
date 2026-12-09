/* =====================================================================
   Source des biens du site public.
   - Supabase configuré : les biens publiés viennent de la table "biens" (gérée dans /admin).
   - Sinon, ou si Supabase ne répond pas : données de secours de data/biens.js.
   Exporte BIENS = { ventes: [...], vefa: [...], terrains: [...] }, comme data/biens.js.
   ===================================================================== */
import { BIENS as LOCAL } from './biens.js?v=20261206c';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../supabase-config.js?v=20261207a';

export const CATS = ['ventes', 'vefa', 'terrains'];

/** ligne Supabase -> objet bien utilisé par les pages */
export function fromRow(r) {
  const b = {
    id: r.ref, titre: r.titre, quartier: r.quartier, adresse: r.adresse || r.quartier, type: r.type,
    prix: r.prix, surface: r.surface, chambres: r.chambres, sdb: r.sdb, statut: r.statut || 'Disponible',
    imgs: r.imgs || [], equip: r.equip, extrait: r.extrait, lien: r.lien, lot: r.lot || undefined, etape: r.etape, prixM2: r.prix_m2,
  };
  for (const k of Object.keys(b)) {
    const v = b[k];
    if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length && k !== 'imgs')) delete b[k];
  }
  if (typeof b.surface === 'string') b.surface = +b.surface;
  return b;
}

async function load() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return LOCAL;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/biens?select=*&publie=eq.true&order=ordre.asc,ref.desc`, { headers: { apikey: SUPABASE_ANON_KEY }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const rows = await r.json();
    if (!rows.length) return LOCAL; // table pas encore remplie
    rows.sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0) || String(b.ref).localeCompare(String(a.ref), 'fr', { numeric: true }));
    const out = { ventes: [], vefa: [], terrains: [] };
    rows.forEach((row) => (row.categories || []).forEach((c) => out[c]?.push(fromRow(row))));
    return out;
  } catch (e) {
    console.warn('REVA : biens Supabase indisponibles, données locales utilisées.', e);
    return LOCAL;
  } finally {
    clearTimeout(t);
  }
}

export const BIENS = await load();
