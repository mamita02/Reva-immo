# Espace admin REVA — mise en service (une seule fois, ~10 minutes)

L'espace admin est à l'adresse **https://mamita02.github.io/Reva-immo/admin/**.
Aucun lien du site n'y mène et la page n'est pas indexée par Google.

## 1. Créer les tables (Supabase → SQL Editor)
1. Ouvrir le projet Supabase → menu **SQL Editor** → **New query**.
2. Coller tout le contenu de `supabase/schema.sql`, puis cliquer **Run**.
3. Nouvelle requête : coller `supabase/seed.sql`, puis **Run**. Cette étape importe les 117 biens actuels du site.

Les deux fichiers peuvent être relancés sans risque.

## 2. Créer le compte du client
1. Menu **Authentication → Users → Add user → Create new user**.
2. Saisir l'e-mail et un mot de passe, cocher **Auto Confirm User**, puis valider.
3. Dans **SQL Editor**, autoriser ce compte à modifier le site (remplacer l'adresse, en minuscules) :
   ```sql
   insert into public.admin_users (email) values ('adresse.du.client@exemple.com');
   ```
   Seuls les e-mails de cette liste peuvent modifier le site.

## 3. Fermer les inscriptions
Menu **Authentication → Sign In / Providers** : désactiver **Allow new users to sign up**.
Personne d'autre ne pourra alors se créer un compte.

## 4. Lien « mot de passe oublié »
Menu **Authentication → URL Configuration** :
- **Site URL** : `https://mamita02.github.io/Reva-immo/admin/`
- **Redirect URLs** : ajouter la même adresse.

## 5. Brancher le site
1. Menu **Project Settings → API Keys** : copier la clé **anon public** (ou **publishable**).
2. La coller dans `supabase-config.js`, entre les guillemets de `SUPABASE_ANON_KEY`.
3. Mettre le site à jour sur GitHub.

> Cette clé est publique par conception : elle ne permet que ce qu'autorisent les règles de sécurité.
> Ne jamais mettre dans le site la clé **service_role** / **secret**.

## Fonctionnement
- **Biens** : ajouter, modifier, masquer, dupliquer ou supprimer un bien, et gérer ses photos (glisser-déposer, ordre, photo principale). Les photos sont redimensionnées automatiquement et stockées dans Supabase (bucket `biens`).
- **Textes du site** : cliquer sur un texte dans l'aperçu de la page, le modifier, puis **Enregistrer**.
  - `*texte*` = italique doré
  - `**texte**` = gras
  - Entrée = retour à la ligne

  Les textes du pied de page sont communs à toutes les pages.
- **Mon compte** : changer de mot de passe.
- Si Supabase ne répond pas, le site affiche automatiquement les biens de secours (`data/biens.js`).
