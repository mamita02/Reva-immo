/* Conversion des données { ventes, vefa, terrains } en lignes de la table "biens" (une ligne par bien,
   un bien présent dans plusieurs catégories est fusionné). Utilisé pour l'import initial et le mode démo de l'admin. */
export function toRows(BIENS) {
  const byRef = new Map();
  let n = 0;
  for (const cat of ['ventes', 'vefa', 'terrains']) {
    (BIENS[cat] || []).forEach((b, i) => {
      const prev = byRef.get(b.id);
      if (prev) {
        prev.categories.push(cat);
        for (const [k, v] of Object.entries(rowOf(b, cat, i))) if (prev[k] == null && v != null) prev[k] = v;
        return;
      }
      const row = rowOf(b, cat, i);
      row._n = n++;
      byRef.set(b.id, row);
    });
  }
  return [...byRef.values()].map(({ _n, ...r }) => r);
}

function rowOf(b, cat, i) {
  return {
    ref: String(b.id), categories: [cat], titre: b.titre, quartier: b.quartier ?? null, adresse: b.adresse ?? null, type: b.type ?? null,
    prix: b.prix ?? null, lot: !!b.lot, prix_m2: b.prixM2 ?? null, surface: b.surface ?? null, chambres: b.chambres ?? null, sdb: b.sdb ?? null,
    statut: b.statut || 'Disponible', etape: b.etape ?? null, imgs: b.imgs || [], equip: b.equip || [], extrait: b.extrait ?? null, lien: b.lien ?? null,
    ordre: (i + 1) * 10, publie: true,
  };
}
