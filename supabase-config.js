/* Connexion Supabase (base de données de l'espace admin).
   La clé "anon" / "publishable" est PUBLIQUE par conception : elle ne donne que les droits
   définis par les règles de sécurité (RLS) de supabase/schema.sql. Ne jamais mettre ici la clé "service_role" / "secret". */
export const SUPABASE_URL = 'https://sgotsvswcbpcrqmcyhtm.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_UYIrFU5F2GSEPo-abKqPTg_gOC-wCjI'; // à coller : Supabase → Project Settings → API Keys → clé "anon public" (ou "publishable")
