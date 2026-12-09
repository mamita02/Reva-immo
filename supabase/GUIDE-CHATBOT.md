# Assistant REVA (chatbot Gemini) — installation

L'assistant remplace la bulle WhatsApp sur toutes les pages. WhatsApp reste accessible
dans l'en-tête de l'assistant, et s'affiche automatiquement si l'assistant est en panne.

```
Visiteur → bulle du site (chatbot.js) → fonction Supabase « chat » (clé secrète) → Gemini
```

La clé Gemini n'est **jamais** dans le site : elle est stockée comme secret dans Supabase.
L'assistant connaît le catalogue à jour (table `biens`, biens publiés) : rien à maintenir.

Comptez environ 10 minutes. 3 étapes.

---

## Étape 1 — Créer la clé Gemini (gratuite)

1. Allez sur **https://aistudio.google.com** et connectez-vous avec le compte Google de l'agence.
2. Cliquez sur **Get API key** (« Obtenir une clé API »), puis **Create API key**.
3. Copiez la clé (elle commence par `AIza…`).
   ⚠️ Ne la collez nulle part ailleurs que dans Supabase (étape 3) : ni dans le code, ni dans un message.

## Étape 2 — Créer la fonction dans Supabase

1. Ouvrez votre projet Supabase → menu de gauche **Edge Functions**.
2. Cliquez sur **Deploy a new function** → **Via Editor**.
3. Nom de la fonction : **`chat`** (exactement, en minuscules).
4. Effacez le code d'exemple, puis collez tout le contenu du fichier
   **`supabase/functions/chat/index.ts`**.
5. Cliquez sur **Deploy function**.
6. Ouvrez la fonction **chat** → onglet **Details** (ou **Settings**) →
   **désactivez « Enforce JWT verification »** (ou « Verify JWT »), puis enregistrez.
   C'est nécessaire, car le site utilise la clé publique `sb_publishable_…`.
   La fonction se protège elle-même : seuls vos sites peuvent l'appeler, avec une limite de messages par visiteur.

## Étape 3 — Ajouter la clé Gemini comme secret

1. **Edge Functions** → **Secrets** (ou *Manage secrets*).
2. Ajoutez :
   - Name : **`GEMINI_API_KEY`**
   - Value : la clé copiée à l'étape 1
3. Enregistrez. C'est tout : pas besoin de redéployer.

## Tester

Ouvrez le site → bulle en bas à droite → cliquez sur « Appartements disponibles à Dakar ».
Une réponse avec des fiches de biens doit s'afficher en quelques secondes.

Si le message « l'assistant est momentanément indisponible » s'affiche :

| Où regarder | Ce que cela veut dire |
|---|---|
| Console du navigateur (F12) : `404` sur `/functions/v1/chat` | La fonction n'est pas déployée ou ne s'appelle pas `chat` |
| `401` | « Enforce JWT verification » est encore activé (étape 2.6) |
| `403` | Le site est ouvert depuis une adresse non autorisée (voir « Options ») |
| `500` avec `GEMINI_API_KEY manquante` | Le secret de l'étape 3 est absent ou mal nommé |
| Supabase → Edge Functions → chat → **Logs** | Le détail de l'erreur Gemini (clé invalide, modèle inconnu…) |

## Options (secrets facultatifs)

| Secret | Valeur par défaut | À quoi ça sert |
|---|---|---|
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Changer de modèle Gemini (ex. un modèle plus récent proposé par AI Studio) |
| `ALLOWED_ORIGINS` | `https://mamita02.github.io,https://reva.sn,https://www.reva.sn` (+ localhost, tous ports, pour les tests) | Adresses autorisées à utiliser l'assistant. **À compléter si le site change de domaine.** |

## Bon à savoir

- **Gratuit, avec des limites.** L'offre gratuite de Gemini a un quota de requêtes par minute et par jour
  (voir AI Studio). Au-delà, l'assistant affiche un message et propose WhatsApp. La fonction limite aussi
  chaque visiteur à 15 messages par 10 minutes, et l'ensemble à 12 messages par minute.
- **Confidentialité.** Avec l'offre gratuite, Google peut utiliser les conversations pour améliorer ses modèles.
  L'assistant le rappelle aux visiteurs (« ne partagez pas de données sensibles »). Pour l'éviter, il suffit
  d'activer la facturation du projet dans AI Studio : aucun changement de code.
- **Modifier ce que l'assistant sait de l'agence** (adresse, services, consignes) : dans
  `supabase/functions/chat/index.ts`, blocs `AGENCE` et `CONSIGNES`, puis redéployez la fonction
  (Edge Functions → chat → Code → coller → Deploy).
- **Les biens** sont lus automatiquement dans la table `biens` (biens publiés), avec un rafraîchissement
  toutes les 5 minutes : un bien ajouté dans /admin est connu de l'assistant sans rien faire.

## Assistant de secours (sans IA)

Quand Gemini est surchargé (erreur 503), a atteint son quota (429) ou ne répond pas, le site répond
**tout seul**, sans Google ni Supabase, grâce à `chatbot-local.js` :

- **recherche de biens** : type (appartement, villa, terrain, studio…), quartier, budget (en F CFA ou en €),
  nombre de chambres (« F4 », « 3 chambres »), VEFA / sur plan → fiches des biens + lien vers le catalogue filtré ;
- **questions fréquentes** : diaspora, financement, achat à plusieurs, vendre son bien, titre foncier / notaire,
  visite, adresse et contact ;
- WhatsApp n'est proposé qu'en dernier recours (demande non comprise, aucun bien trouvé, organiser une visite).

Après une surcharge, l'IA est mise en pause 1 minute (le secours répond directement, sans attente),
puis le site réessaie Gemini. Les réponses de secours se modifient dans `chatbot-local.js` (bloc `FAQ`).
