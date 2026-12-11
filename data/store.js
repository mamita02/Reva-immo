
/* =====================================================================
   REVA IMMOBILIER — Source des biens du site public.

   - Supabase configuré : source officielle du catalogue.
   - Aucun bien publié : catalogue vide.
   - Supabase indisponible : aucun ancien bien réaffiché.
   - Sans configuration Supabase : données locales de démonstration.
   ===================================================================== */

import { BIENS as LOCAL } from './biens.js?v=20261206c';

import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL
} from '../supabase-config.js?v=20261207a';

import { EN, asset, autoTitleEN } from '../i18n.js?v=20261211a';

export const CATS = ['ventes', 'vefa', 'terrains'];

/** Structure vide du catalogue */
function emptyCatalogue() {
  return {
    ventes: [],
    vefa: [],
    terrains: []
  };
}

/** Conversion d'une ligne Supabase en objet bien */
export function fromRow(r) {
  const b = {
    id: r.ref,
    titre: EN ? (r.titre_en || autoTitleEN(r.titre)) : r.titre,
    quartier: r.quartier,
    adresse: r.adresse || r.quartier,
    type: r.type,
    prix: r.prix,
    surface: r.surface,
    chambres: r.chambres,
    sdb: r.sdb,
    statut: r.statut || 'Disponible',
    imgs: (r.imgs || []).map(asset),
    equip: r.equip,
    extrait: EN ? (r.extrait_en || r.extrait) : r.extrait,
    lien: r.lien,
    lot: r.lot || undefined,
    etape: r.etape,
    prixM2: r.prix_m2
  };

  for (const k of Object.keys(b)) {
    const v = b[k];

    if (
      v === null ||
      v === undefined ||
      v === '' ||
      (Array.isArray(v) && !v.length && k !== 'imgs')
    ) {
      delete b[k];
    }
  }

  if (typeof b.surface === 'string') {
    b.surface = Number(b.surface);
  }

  return b;
}

/** Chargement du catalogue */
async function load() {

  // Mode local uniquement en l'absence de configuration
  if (!SUPABASE_URL && !SUPABASE_ANON_KEY) {
    console.info('REVA : mode démonstration locale.');
    const out = emptyCatalogue();
    for (const cat of CATS) {
      out[cat] = (LOCAL[cat] || []).map((b) => ({
        ...b,
        titre: EN ? (b.titre_en || autoTitleEN(b.titre)) : b.titre,
        extrait: EN ? (b.extrait_en || b.extrait) : b.extrait,
        imgs: (b.imgs || []).map(asset)
      }));
    }
    return out;
  }

  // Configuration incomplète
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.error('REVA : configuration Supabase incomplète.');
    return emptyCatalogue();
  }

  const ctrl = new AbortController();

  const timeout = setTimeout(() => {
    ctrl.abort();
  }, 10000);

  try {

    const url =
      `${SUPABASE_URL}/rest/v1/biens` +
      '?select=*' +
      '&publie=eq.true' +
      '&order=ordre.asc,ref.desc';

    const response = await fetch(url, {
      headers: {
        apikey: SUPABASE_ANON_KEY
      },
      cache: 'no-store',
      signal: ctrl.signal
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const rows = await response.json();

    if (!Array.isArray(rows)) {
      throw new Error('Réponse Supabase invalide.');
    }

    const out = emptyCatalogue();

    rows.sort((a, b) =>
      (a.ordre ?? 0) - (b.ordre ?? 0) ||
      String(b.ref).localeCompare(
        String(a.ref),
        'fr',
        { numeric: true }
      )
    );

    rows.forEach((row) => {

      if (row.publie !== true) return;

      const bien = fromRow(row);

      (row.categories || []).forEach((cat) => {
        if (CATS.includes(cat)) {
          out[cat].push(bien);
        }
      });

    });

    console.info(
      `REVA : ${rows.length} biens chargés depuis Supabase.`
    );

    return out;

  } catch (error) {

    console.error(
      'REVA : catalogue Supabase indisponible.',
      error
    );

    // Ne jamais réafficher les anciennes annonces
    // lorsque Supabase est configuré.
    return emptyCatalogue();

  } finally {
    clearTimeout(timeout);
  }
}

export const BIENS = await load();
