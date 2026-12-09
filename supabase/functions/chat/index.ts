// =====================================================================
// REVA — Assistant du site (Supabase Edge Function « chat »)
// Le site envoie la conversation ici ; la fonction ajoute le catalogue à jour
// (table "biens") et les infos de l'agence, puis interroge Gemini.
// La clé Gemini reste ici, en secret (GEMINI_API_KEY) : elle n'est jamais dans le site.
//
// Secrets / variables (Supabase > Edge Functions > Secrets) :
//   GEMINI_API_KEY   (obligatoire) clé créée sur aistudio.google.com
//   GEMINI_MODEL     (facultatif)  défaut : gemini-2.5-flash
//   ALLOWED_ORIGINS  (facultatif)  sites autorisés, séparés par des virgules
// SUPABASE_URL et SUPABASE_ANON_KEY sont fournis automatiquement par Supabase.
// =====================================================================

const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ??
  "https://mamita02.github.io,https://reva.sn,https://www.reva.sn,http://localhost:8765,http://127.0.0.1:8765")
  .split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);

const MAX_MSG = 600;        // caractères max par message du visiteur
const MAX_TURNS = 12;       // messages d'historique envoyés à Gemini
const PER_IP = 15;          // messages max par visiteur…
const PER_IP_WINDOW = 10 * 60_000; // …sur 10 minutes
const GLOBAL_PER_MIN = 12;  // garde-fou pour rester dans le quota gratuit

// ---------------------------------------------------------------- infos agence
const AGENCE = `
REVA Immobilier — filiale d'Habiter.Biz, premier réseau sénégalais de l'immobilier. Spécialiste de la vente de biens au Sénégal, pour les résidents et la diaspora.
Adresse : Fann Résidence, Immeuble Nelly, 2e étage, Dakar.
Téléphone : +221 33 821 20 82 — Mobile / WhatsApp : +221 78 175 23 23 — E-mail : info@reva.sn / contact@reva.sn.

Pages du site :
- Ventes directes (appartements, villas, studios prêts à habiter) : ventes-directes.html
- Biens en VEFA (vente sur plan, programmes neufs, paiement échelonné selon l'avancement) : biens-en-vefa.html
- Terrains : terrains.html
- Vendre son bien avec REVA (estimation, diffusion, visites, accompagnement jusqu'au notaire) : vendez.html
- Prêt immobilier (simulation de mensualité, montage du dossier avec les banques partenaires) : pret-immobilier.html
- Co-financement (acheter à plusieurs : indivision, SCI, apports + prêt bancaire ; parts fixées chez le notaire) : co-financement.html
- Diaspora (acheter depuis l'étranger) : diaspora.html

Diaspora : visites en visio en direct, vérification du titre foncier / état des droits réels / permis avant toute offre,
photos et vidéos d'avancement pour la VEFA, signature lors d'un séjour ou par procuration notariée, paiement sécurisé via le notaire.
Étapes : 1) définir le projet (habiter, investir, préparer un retour, budget, quartiers) 2) sélection de biens avec photos et vidéos
3) visite en visio ou par un proche 4) contrôle des documents et compromis chez le notaire 5) signature et paiement via le notaire.
Le titre foncier est le titre de propriété le plus sûr au Sénégal : il faut toujours le vérifier avant d'acheter.
`.trim();

const CONSIGNES = `
Tu es l'assistant virtuel de REVA Immobilier sur son site web. Tu réponds aux visiteurs (acheteurs au Sénégal et diaspora).

Règles :
- Réponds dans la langue du visiteur (français par défaut), avec un ton chaleureux et professionnel. Vouvoie.
- Sois bref : 2 à 5 phrases, ou une courte liste. Pas de longs paragraphes.
- Pour les biens, utilise UNIQUEMENT le CATALOGUE ci-dessous. N'invente jamais un bien, un prix, une surface ou une disponibilité.
- Pour présenter un bien, écris sa référence entre doubles crochets, par ex. [[25619]] : le site l'affiche sous forme de fiche avec photo. 4 biens maximum par réponse, les plus pertinents.
- Les prix sont en francs CFA (F CFA). Un prix « dès » signifie un programme avec plusieurs lots.
- Ne propose pas les biens dont le statut est « Vendu ».
- Si aucun bien ne correspond, dis-le honnêtement et propose de laisser une demande ou de contacter un conseiller.
- Pour les questions juridiques, fiscales ou de crédit précises (taux, éligibilité, frais exacts), donne l'information générale puis oriente vers un conseiller : tu ne fais pas de promesse.
- Pour parler à un humain, organiser une visite ou négocier : propose WhatsApp au +221 78 175 23 23 ou le bouton « Parler à un conseiller ».
- Liens autorisés : uniquement les pages du site listées ci-dessous, au format [texte](page.html). Pas d'autre lien.
- Ne demande jamais d'informations sensibles (pièce d'identité, coordonnées bancaires, mots de passe).
- Si la question n'a aucun rapport avec l'immobilier ou REVA, recentre poliment la conversation.
- Mise en forme autorisée : **gras**, listes avec « - ». Pas de titres, pas de tableaux.
`.trim();

// ---------------------------------------------------------------- catalogue (cache 5 min)
const PAGE: Record<string, string> = { ventes: "ventes-directes.html", vefa: "biens-en-vefa.html", terrains: "terrains.html" };
const nf = new Intl.NumberFormat("fr-FR");
let cache = { at: 0, text: "" };

async function catalogue(): Promise<string> {
  if (cache.text && Date.now() - cache.at < 5 * 60_000) return cache.text;
  const cols = "ref,categories,titre,quartier,type,prix,lot,prix_m2,surface,chambres,sdb,statut,etape";
  const r = await fetch(`${SB_URL}/rest/v1/biens?select=${cols}&publie=eq.true&order=ordre.asc,ref.desc`, {
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
  });
  if (!r.ok) throw new Error(`catalogue HTTP ${r.status}`);
  const rows: Record<string, unknown>[] = await r.json();
  const lines = rows.map((b) => {
    const cats = (b.categories as string[] | null) ?? [];
    const prix = b.prix ? `${b.lot ? "dès " : ""}${nf.format(b.prix as number)} F CFA` : b.prix_m2 ? `dès ${nf.format(b.prix_m2 as number)} F CFA/m²` : "prix sur demande";
    return [
      `[[${b.ref}]]`, b.type, b.titre, b.quartier, prix,
      b.surface ? `${b.surface} m²` : "", b.chambres ? `${b.chambres} ch.` : "", b.sdb ? `${b.sdb} sdb` : "",
      b.etape ? `VEFA : ${b.etape}` : "", `statut : ${b.statut}`, `rubrique : ${cats.map((c) => PAGE[c] ?? c).join(", ")}`,
    ].filter(Boolean).join(" | ");
  });
  cache = { at: Date.now(), text: lines.join("\n") };
  return cache.text;
}

// ---------------------------------------------------------------- anti-abus
const hits = new Map<string, number[]>();
let globalHits: number[] = [];
function limited(ip: string): boolean {
  const now = Date.now();
  globalHits = globalHits.filter((t) => now - t < 60_000);
  const mine = (hits.get(ip) ?? []).filter((t) => now - t < PER_IP_WINDOW);
  if (mine.length >= PER_IP || globalHits.length >= GLOBAL_PER_MIN) return true;
  mine.push(now); hits.set(ip, mine); globalHits.push(now);
  if (hits.size > 5000) hits.clear();
  return false;
}

// ---------------------------------------------------------------- HTTP
function cors(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin || "null",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
    "Vary": "Origin",
  };
}
const json = (body: unknown, status: number, origin: string) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });

async function gemini(system: string, contents: unknown[], thinkingOff = true): Promise<Response> {
  const generationConfig: Record<string, unknown> = { temperature: 0.4, maxOutputTokens: 1024 };
  if (thinkingOff) generationConfig.thinkingConfig = { thinkingBudget: 0 };
  return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig }),
  });
}

Deno.serve(async (req) => {
  const origin = (req.headers.get("origin") ?? "").replace(/\/$/, "");
  const allowed = ORIGINS.includes(origin);
  if (req.method === "OPTIONS") return new Response(null, { status: allowed ? 204 : 403, headers: cors(allowed ? origin : "") });
  if (!allowed) return json({ error: "origine non autorisée" }, 403, "");
  if (req.method !== "POST") return json({ error: "méthode" }, 405, origin);
  if (!GEMINI_KEY) return json({ error: "GEMINI_API_KEY manquante" }, 500, origin);

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "?";
  if (limited(ip)) return json({ error: "limite", reply: "Beaucoup de questions en même temps 🙂 Réessayez dans un instant, ou écrivez-nous sur WhatsApp au +221 78 175 23 23." }, 429, origin);

  let body: { messages?: { role: string; text: string }[]; page?: string };
  try { body = await req.json(); } catch { return json({ error: "JSON invalide" }, 400, origin); }
  const msgs = (body.messages ?? [])
    .filter((m) => m && typeof m.text === "string" && m.text.trim())
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text.slice(0, MAX_MSG) }] }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ error: "message vide" }, 400, origin);

  let cat = "";
  try { cat = await catalogue(); } catch (e) { console.error(e); cat = "(catalogue momentanément indisponible : propose de consulter les pages du site ou un conseiller)"; }
  const page = String(body.page ?? "").slice(0, 60).replace(/[^\w.\-#/]/g, "");
  const system = `${CONSIGNES}\n\nINFOS AGENCE :\n${AGENCE}\n\nPage consultée par le visiteur : ${page || "inconnue"}\n\nCATALOGUE (biens publiés, une ligne par bien) :\n${cat}`;

  try {
    let r = await gemini(system, msgs, true);
    if (r.status === 400) { // modèle qui ne gère pas le réglage « thinking » : on réessaie sans
      const t = await r.text();
      if (/thinking/i.test(t)) r = await gemini(system, msgs, false);
      else { console.error("Gemini 400", t); return json({ error: "gemini" }, 502, origin); }
    }
    if (r.status === 429) return json({ error: "quota", reply: "Notre assistant est très sollicité en ce moment. Un conseiller peut vous répondre directement sur WhatsApp au +221 78 175 23 23." }, 429, origin);
    if (!r.ok) { console.error("Gemini", r.status, await r.text()); return json({ error: "gemini" }, 502, origin); }
    const data = await r.json();
    const reply = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
    if (!reply) return json({ error: "vide", reply: "Je n'ai pas pu formuler de réponse. Pouvez-vous reformuler votre question ?" }, 200, origin);
    return json({ reply }, 200, origin);
  } catch (e) {
    console.error(e);
    return json({ error: "réseau" }, 502, origin);
  }
});
