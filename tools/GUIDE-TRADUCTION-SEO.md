# REVA — Version anglaise et référencement (SEO)

## Ce qui a été mis en place

| Élément | Où | Rôle |
|---|---|---|
| Pages anglaises | `en/*.html` | Copies traduites des 9 pages, lisibles par Google (texte dans le HTML). |
| Dictionnaire | `i18n/en.js` | Toutes les traductions FR → EN (pages + textes affichés par le JavaScript). |
| Moteur | `i18n/translate.js`, `i18n/runtime.js`, `i18n.js` | Traduit en direct ce que le JavaScript affiche sur les pages `/en/` (fiches, filtres, simulateurs, formulaires). |
| Générateur | `tools/build-en.mjs` | Fabrique `/en/`, met à jour l'en-tête SEO des pages françaises, `sitemap.xml` et `robots.txt`. |
| Base de données | `supabase/traduction-anglais.sql` | Colonnes `titre_en` et `extrait_en` des biens, remplies pour les 117 biens. |
| Admin | rubrique **Textes du site** → bouton **FR / EN** ; fiche d'un bien → **Version anglaise** | Modifier les textes anglais sans toucher au code. |
| Assistant | `chatbot.js`, `chatbot-local.js`, fonction `chat` | Répond en anglais sur les pages `/en/`. |

## À faire une fois

1. **Supabase → SQL Editor** : exécuter `supabase/traduction-anglais.sql` (sans risque si relancé).
2. **Fonction `chat`** : redéployer `supabase/functions/chat/index.ts` (même procédure que dans `GUIDE-CHATBOT.md`) pour que l'IA réponde en anglais sur le site anglais.
3. **Google Search Console** (quand le site est sur reva.sn) : ajouter le domaine et soumettre `https://www.reva.sn/sitemap.xml`.

## Quand une page française change

```
cd tools
npm install        # la première fois seulement
npm run build-en
```

Le script liste à la fin les textes **sans traduction** : ajoutez-les dans `i18n/en.js`
(section `phrases`, au format `"texte français": "English text"`), puis relancez `npm run build-en`.

## Domaine

Les adresses canoniques, le sitemap et les données structurées utilisent `https://www.reva.sn/`.
Pour un autre domaine : modifier `SITE_URL` en haut de `tools/build-en.mjs`, puis relancer `npm run build-en`.

## Textes de l'admin

- Un texte modifié dans l'admin en **FR** ne change que le site français.
- En **EN**, il est enregistré sous la clé `en:<clé>` et ne change que le site anglais.
- Sans texte anglais enregistré, le site anglais garde la traduction du dictionnaire.

## Biens

- **Titre en anglais** vide : le site anglais traduit automatiquement le titre (« Appartement F4 à Mermoz » → « F4 Apartment in Mermoz »).
- **Description en anglais** vide : la description française est affichée.
- Le type, le statut, l'avancement et les équipements sont traduits automatiquement.
