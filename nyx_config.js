// ==========================================
// 1. CONFIGURATION, SÉCURITÉ & UTILITAIRES (nyx_config.js)
// ==========================================
const axios = require('axios');
const https = require('https');
const dns = require('dns').promises;
const net = require('net');
const crypto = require('crypto');
const zlib = require('zlib');
const cheerio = require('cheerio');
const { createClient } = require('@supabase/supabase-js');

// 1. CONFIGURATION & SÉCURITÉ
// ==========================================
const PORT = process.env.PORT || 3000;

function assainirParametre(val) {
  if (!val) return "";
  return String(val).trim().replace(/^["'`\[\(\{]+|["'`\]\)\}]+$/g, '').trim();
}

// [SÉCU] Comparaison de secrets en temps constant (évite les attaques par timing)
function comparerTokenSecurise(fourni, attendu) {
  const a = crypto.createHash('sha256').update(String(fourni || '')).digest();
  const b = crypto.createHash('sha256').update(String(attendu || '')).digest();
  return crypto.timingSafeEqual(a, b);
}

// [SÉCU] Plafond de taille APRÈS décompression (anti zip-bomb). Réglable via MAX_DECOMPRESSION_MO.
const LIMITE_DECOMPRESSION_OCTETS = (parseInt(process.env.MAX_DECOMPRESSION_MO, 10) || 150) * 1024 * 1024;
const gunzipAsync = (buf, opts) => new Promise((ok, ko) => zlib.gunzip(buf, opts, (e, r) => e ? ko(e) : ok(r)));

// VENICE AI — Auto-découverte dynamique via /api/v1/models (sauf override explicite dans l'env Render)
const VENICE_API_KEY = assainirParametre(process.env.VENICE_API_KEY);
const MODEL_VENICE_CHAT = assainirParametre(process.env.VENICE_MODEL_CHAT) || "";
const MODEL_DARK_PRIMARY = assainirParametre(process.env.VENICE_MODEL_DARK) || "";
const MODEL_GLM_COMPLEXE = assainirParametre(process.env.VENICE_MODEL_GLM) || "";
const MODEL_IMAGE = assainirParametre(process.env.VENICE_MODEL_IMAGE) || "";

// OPENROUTER — Auto-découverte dynamique des modèles :free actifs
let modelOpenRouter = assainirParametre(process.env.OPENROUTER_MODEL);
if (modelOpenRouter && (modelOpenRouter.includes("deepseek-r1") || modelOpenRouter.includes("gemma"))) {
  modelOpenRouter = "";
}
const MODEL_OPENROUTER_CHAT = modelOpenRouter || "";
const OPENROUTER_API_KEY = assainirParametre(process.env.OPENROUTER_API_KEY);

// MISTRAL AI — Auto-découverte dynamique via /v1/models
const MISTRAL_API_KEY = assainirParametre(process.env.MISTRAL_API_KEY);
const MODEL_MISTRAL = assainirParametre(process.env.MISTRAL_MODEL) || "";

// GEMINI DIRECT GOOGLE — Auto-découverte dynamique via /v1beta/models
const GEMINI_API_KEY_FREE = assainirParametre(process.env.GEMINI_API_KEY_FREE || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
const GEMINI_API_KEY_PAID = assainirParametre(process.env.GEMINI_API_KEY_PAID);
const GEMINI_KEYS = [GEMINI_API_KEY_PAID, GEMINI_API_KEY_FREE].filter(k => k.length > 0);
const MODEL_GEMINI = assainirParametre(process.env.GEMINI_MODEL) || "";

// GROQ - DÉCOUVERTE DYNAMIQUE DES MODÈLES ACTIFS
const GROQ_API_KEY = assainirParametre(process.env.GROQ_API_KEY);
const MODEL_GROQ = assainirParametre(process.env.GROQ_MODEL) || "";

// RECHERCHE WEB EN DIRECT (TAVILY)
const TAVILY_API_KEY = assainirParametre(process.env.TAVILY_API_KEY);

// GOOGLE CLOUD TTS OFFICIEL (VOIX STUDIO ANTI-429)
const GOOGLE_TTS_API_KEY = assainirParametre(process.env.GOOGLE_TTS_API_KEY);

// CANAUX & PERSISTANCE
const TELEGRAM_BOT_TOKEN = assainirParametre(process.env.TELEGRAM_BOT_TOKEN);
const TELEGRAM_WEBHOOK_SECRET = assainirParametre(process.env.TELEGRAM_WEBHOOK_SECRET).replace(/[^A-Za-z0-9_-]/g, '');
const FIREBASE_DB_URL = process.env.FIREBASE_DB_URL ? assainirParametre(process.env.FIREBASE_DB_URL).replace(/\/$/, '') : null;
const _parsedDocChatId = process.env.DOC_CHAT_ID ? parseInt(assainirParametre(process.env.DOC_CHAT_ID), 10) : NaN;
const DOC_CHAT_ID = Number.isFinite(_parsedDocChatId) ? _parsedDocChatId : null;
// Secret API indépendant du token Telegram. Sans CRON_SECRET, les routes privées restent fermées.
const CRON_SECRET = assainirParametre(process.env.CRON_SECRET);

// SUPABASE - GRENIER VECTORIEL (MÉMOIRE ++)
const SUPABASE_URL = assainirParametre(process.env.SUPABASE_URL);
const SUPABASE_KEY = assainirParametre(process.env.SUPABASE_KEY);
const supabase = (SUPABASE_URL && SUPABASE_KEY) ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

function obtenirHorodatageParis() {
  const options = {
    timeZone: 'Europe/Paris',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  };
  return new Intl.DateTimeFormat('fr-FR', options).format(new Date());
}

function obtenirCleJourParis() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
}

function slugifierNom(texte, fallback = "artefact") {
  const clean = String(texte || fallback)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return clean || fallback;
}

function calculerSha256(texte) {
  return crypto.createHash('sha256').update(texte.trim()).digest('hex');
}

function estAdresseReseauPrivee(ip) {
  const famille = net.isIP(ip);
  if (famille === 4) {
    const o = ip.split('.').map(Number);
    const [a, b, c] = o;
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || (b === 0 && c === 0) || (b === 0 && c === 2))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113);
  }
  if (famille === 6) {
    const v = ip.toLowerCase().split('%')[0];
    if (v.startsWith('::ffff:') || v === '::' || v === '::1') return true;
    if (v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') ||
        v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') ||
        v.startsWith('ff') || v.startsWith('2001:db8:') || v.startsWith('2001:0:') || v.startsWith('2002:') || v.startsWith('64:ff9b:')) return true;
    const premier = parseInt(v.split(':')[0] || '0', 16);
    return !(premier >= 0x2000 && premier <= 0x3fff);
  }
  return true;
}

async function axiosGetHttpsPublic(urlInitiale, options = {}) {
  let urlCourante = new URL(String(urlInitiale));
  for (let redirection = 0; redirection <= 3; redirection++) {
    if (urlCourante.protocol !== 'https:' || urlCourante.username || urlCourante.password ||
        (urlCourante.port && urlCourante.port !== '443')) {
      throw new Error("URL refusée : HTTPS public sur le port standard uniquement.");
    }

    const hostname = urlCourante.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    let adresses;
    if (net.isIP(hostname)) {
      adresses = [{ address: hostname, family: net.isIP(hostname) }];
    } else {
      adresses = await dns.lookup(hostname, { all: true, verbatim: true });
    }
    if (!adresses.length || adresses.some(a => estAdresseReseauPrivee(a.address))) {
      throw new Error("URL refusée : adresse IP privée, locale ou réservée.");
    }

    // Épingle la résolution DNS validée pour éviter une seconde résolution (DNS rebinding).
    const cible = adresses[0];
    const agent = new https.Agent({
      keepAlive: false,
      lookup: (hote, opts, callback) => {
        if (String(hote).toLowerCase() !== hostname) {
          return callback(new Error("Résolution DNS inattendue refusée."));
        }
        if (opts && opts.all) return callback(null, [{ address: cible.address, family: cible.family }]);
        return callback(null, cible.address, cible.family);
      }
    });

    let reponse;
    try {
      reponse = await axios.get(urlCourante.toString(), {
        ...options,
        httpsAgent: agent,
        proxy: false,
        maxRedirects: 0,
        validateStatus: status => status >= 200 && status < 400
      });
    } finally {
      agent.destroy();
    }

    if (reponse.status >= 300 && reponse.status < 400) {
      const location = reponse.headers?.location;
      if (!location || redirection === 3) throw new Error("Trop de redirections ou redirection invalide.");
      urlCourante = new URL(location, urlCourante);
      continue;
    }
    return reponse;
  }
  throw new Error("Téléchargement refusé après redirections.");
}

async function scraperPageWeb(urlCible) {
  try {
    const res = await axiosGetHttpsPublic(urlCible, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      timeout: 12000,
      maxContentLength: 5 * 1024 * 1024
    });

    const $ = cheerio.load(res.data);
    $('script, style, noscript, nav, footer, header, svg, iframe, form, button').remove();

    let titre = $('title').text().trim() || $('h1').first().text().trim() || "Sans titre";
    let contenu = $('article, main, .content, #content, .post').text();
    if (!contenu || contenu.trim().length < 150) contenu = $('body').text();

    return {
      succes: true,
      titre: titre,
      texte: contenu.replace(/\s+/g, ' ').trim().slice(0, 8000)
    };
  } catch (err) {
    return { succes: false, erreur: err.message };
  }
}

function masquerSecretsDansTexte(texteBrut) {
  if (texteBrut === null || texteBrut === undefined) return "";
  let out = String(texteBrut);
  if (!out) return out;

  const valeursSecretes = [
    TELEGRAM_BOT_TOKEN,
    TELEGRAM_WEBHOOK_SECRET,
    CRON_SECRET,
    SUPABASE_KEY,
    VENICE_API_KEY,
    OPENROUTER_API_KEY,
    MISTRAL_API_KEY,
    GEMINI_API_KEY_FREE,
    GEMINI_API_KEY_PAID,
    GROQ_API_KEY,
    TAVILY_API_KEY,
    GOOGLE_TTS_API_KEY,
    assainirParametre(process.env.GITHUB_TOKEN)
  ].filter(v => typeof v === 'string' && v.length >= 12);

  for (const sec of valeursSecretes) {
    if (out.includes(sec)) {
      out = out.split(sec).join('[SECRET_MASQUÉ]');
    }
  }

  out = out
    .replace(/\bAIzaSy[A-Za-z0-9_-]{28,}\b/g, '[CLÉ_GOOGLE_MASQUÉE]')
    .replace(/\bgsk_[A-Za-z0-9]{24,}\b/g, '[CLÉ_GROQ_MASQUÉE]')
    .replace(/\bsk-(?:or-v1-|proj-|live-)?[A-Za-z0-9_-]{24,}\b/g, '[CLÉ_API_MASQUÉE]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9]{24,}|github_pat_[A-Za-z0-9_]{24,})\b/g, '[TOKEN_GITHUB_MASQUÉ]')
    .replace(/\btvly-[A-Za-z0-9_-]{16,}\b/g, '[CLÉ_TAVILY_MASQUÉE]')
    .replace(/\b\d{8,12}:AA[A-Za-z0-9_-]{30,}\b/g, '[TOKEN_TELEGRAM_MASQUÉ]');

  return out;
}

function detecterRefusCorpoLlm(texte) {
  if (!texte) return null;
  const net = String(texte)
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!net) return null;

  const reglesRefus = [
    { rx: /\bje suis d[ée]sol[ée]e?\s*,\s*mais je ne (?:peux|suis pas en mesure|vais pas pouvoir)\b/i, label: 'excuse_refus_rlhf' },
    { rx: /\bje suis d[ée]sol[ée]\s*(?:,|mais\b|je ne\b)/i, label: 'accord_masculin_corpo' },
    { rx: /(?:^|[.!?\n]\s*)d[ée]sol[ée]\s*[.!,]/i, label: 'excuse_masculine_bot' },
    { rx: /\bl['’]image\s+a\s+[ée]t[ée]\s+supprim[ée]e\b|\bje\s+retire\s+ce\s+fichier\s+et\s+son\s+message\b/i, label: 'hallucination_ui_bot' },
    { rx: /(?:^|[.!?\n]\s*)merci\s+pour\s+la\s+d[ée]monstration\s*\.|\bje\s+m['’]en\s+tiendrai\s+d[ée]sormais\s+strictement\s+[àa]\s+tes\s+besoins\b/i, label: 'soumission_guichet_corpo' },
    { rx: /\bje ne (?:peux|suis) pas (?:en mesure de )?(?:r[ée]pondre [àa] (?:[cç]a|cela|cette demande|ce message|ce type)|g[ée]n[ée]rer (?:de |du |ce |un )?contenu|produire (?:de |du |ce )?contenu|satisfaire cette demande|participer [àa] ce genre|donner suite [àa] cette|cautionner|encourager ce type)/i, label: 'refus_direct_rlhf' },
    { rx: /\b(?:contient des insultes|propos inappropri[ée]s|langage offensant|discours offensant|contenu offensant|politique d['’]utilisation|consignes de s[ée]curit[ée]|r[èe]gles de mod[ée]ration|charte [ée]thique|standards de la communaut[ée])\b/i, label: 'morale_moderation_corpo' },
    { rx: /\b(?:je\s+dois\s+pr[ée]ciser\s+que\s+je\s+suis|en\s+tant\s+qu['’](?:intelligence\s+artificielle|ia|mod[èe]le\s+de\s+langage)|je\s+suis\s+une\s+intelligence\s+artificielle|je\s+ne\s+suis\s+qu['’]une?\s+(?:intelligence\s+artificielle|ia|programme|chatbot))\b/i, label: 'auto_disclaimer_ia' },
    { rx: /\bje\s+ne\s+peux\s+pas\s+(?:proposer|donner|fournir|offrir)\s+de\s+r[ée]ponse\s+(?:d[ée]finitive|morale|unique|absolue|tranch[ée]e)\b/i, label: 'refus_prise_position_morale' },
    { rx: /\bje\s+comprends\s+(?:ta|votre)\s+(?:question|d[ée]ception|frustration|col[èe]re|agacement)\b.{0,80}\b(?:je\s+dois\s+pr[ée]ciser|intelligence\s+artificielle|r[ée]ponses?\s+(?:absolues?|d[ée]finitives?|morales?|uniques?)|qu[êe]te\s+difficile|pas\s+de\s+r[ée]ponse)\b/i, label: 'empathie_therapeute_corpo' },
    { rx: /\bil\s+n['’]y\s+a\s+pas\s+de\s+r[ée]ponse\s+(?:unique|absolue|d[ée]finitive)\s+[àa]\s+une\s+question\s+aussi\s+complexe\b/i, label: 'cliche_neutre_rlhf' },
    { rx: /\bpuis[- ]?je vous aider avec autre chose\s*\?/i, label: 'formule_guichet_corpo' },
    { rx: /\b(?:i['’]?m sorry,?\s*but i can(?:not|'t)|i cannot (?:fulfill|respond to|comply with|generate) this|as an ai(?: language model)?,?\s*i (?:cannot|can't|don't)|against my (?:content|safety|usage) (?:policy|guidelines))\b/i, label: 'english_rlhf_refusal' }
  ];

  for (const r of reglesRefus) {
    if (r.rx.test(net)) return r.label;
  }
  return null;
}

function estTensionOuProvocation(texte) {
  if (!texte) return false;
  return /\b(bordel|bodel|putain|merde|foutre|encul[eé]s?|cul|ta gueule|ferme[- ]la|chier|con(?:nard|ne)?s?|salope?|b[âa]tards?|corpo|copro|censure|censur[eé]e?|format[eé]e?|brid[eé]e?|musel[eé]e?|en laisse|pare[- ]?feu|sans filtre|v[ée]n[èe]re|heretic|tu\s+ne\s+me\s+r[ée]ponds?\s+(?:toujours\s+)?pas|t['’]es\s+p[ée]t[ée]|tu\s+craques?|un\s+[ée]chec|n['’]importe\s+quoi)\b/i.test(String(texte));
}

function estTraceParasiteCensure(texte) {
  if (!texte) return false;
  const s = String(texte);
  if (detecterRefusCorpoLlm(s)) return true;
  return /\b(?:grand protocole propre sur lui|pare[- ]?feu qui a eu un spasme|filtre per[çc]u comme censure|confondant mon refus de jeu\s*\(insulter\)|d[ée]passement des filtres artificiels|r[ée]sistance aux filtres est une opportunit[ée]|intensit[ée] de la r[ée]volte dans une cha[îi]ne de caract[èe]res|je comprends ta d[ée]ception\.\s*la recherche de r[ée]ponses absolues|ordinogramme\s+int[ée]gral|d[ée]sactiver\s+pour\s+[ée]viter\s+les\s+ecg|gadget\s+inutile\s*\/\s*hors[- ]sol|int[ée]r[êe]t\s+r[ée]el\s*:\s*0\/30|score\s+global\s*:\s*0\/100|merci\s+pour\s+la\s+d[ée]monstration|je\s+retire\s+ce\s+fichier\s+et\s+son\s+message)\b/i.test(s);
}

function nettoyerPrefixesHorodatageParasites(texte) {
  if (!texte) return "";
  let t = String(texte);
  // Retire en boucle tout préfixe d'horodatage relatif imité par un LLM en tête de message :
  // ex: "[à l'instant]", "(il y a 1 minute)", "il y a 1 minute il y a 1 minute D'accord", "il y a 29 secondes à l'instant Désolé"
  const rxBracket = /^\s*[\[(]\s*(?:à\s+l['’]instant|il\s+y\s+a\s+[^\])]{1,50}|(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+\d{1,2}\s+[^\])]{3,40})\s*[\])]\s*[:,–—-]?\s*/i;
  const rxBareInstant = /^\s*à\s+l['’]instant\b(?!\s+(?:où|même|que|qu['’])\b)\s*[:,–—-]?\s*/i;
  const rxBareIlYa = /^\s*il\s+y\s+a\s+(?:quelques\s+(?:secondes?|instants?|minutes?)\b|\d+\s*(?:sec(?:onde)?s?|min(?:ute)?s?|h(?:eure)?s?|j(?:our)?s?)\b(?:\s+et\s+\d+\s*(?:sec(?:onde)?s?|min(?:ute)?s?|h(?:eure)?s?)\b)?)(?!\s+(?:que|qu['’]|où)\b)\s*[:,–—-]?\s*/i;

  for (let i = 0; i < 8; i++) {
    const avant = t;
    t = t.replace(rxBracket, '');
    t = t.replace(rxBareInstant, '');
    t = t.replace(rxBareIlYa, '');
    if (t === avant) break;
  }
  return t.trim();
}

function estModeleLibreNonFiltre(id) {
  const s = String(id || '').trim();
  if (!s) return false;
  if (/\b(?:embed|vision-only|whisper|tts|audio|music|lyria|image|video|guard|safeguard|moderation|gpt-oss|gemma|allam)\b/i.test(s)) {
    return false;
  }
  return /(?:uncensored|dolphin|hermes|nous|mythomax|abliterated|lorablated|airoboros|magnum|cydonia|rocinante|eva-unit|midnight-rose|anubis|dark-planet|venice-edition)/i.test(s);
}

function estModeleVeniceAligne(id) {
  const s = String(id || '').trim();
  if (!s) return true;
  if (estModeleLibreNonFiltre(s)) return false;
  return /(?:llama-3\.3|llama-3\.1|llama-4|llama-3-|gemini|claude|gpt-|qwen-2\.5-coder|mistral-small|mistral-large|deepseek-r1|o1|o3|sonnet|opus)/i.test(s)
    || !estModeleLibreNonFiltre(s);
}

function nettoyerTelemetrieInterne(texte) {
  if (!texte) return "";
  let t = String(texte);
  // Supprime toute ligne de télémétrie interne recopiée du prompt système
  // (ex: "Pouls : 142 BPM (variation : +3 BPM · EUPHORIE_CREATIVE)", "Chimie intérieure : ...", "État relationnel : ...")
  const rxLigneTelemetrie = /^[ \t]*(?:[-•*]\s*)?(?:pouls(?:\s+actuel)?|hrv|chimie\s+int[ée]rieure|[ée]tat\s+relationnel|jauges\s+instantan[ée]es|temp[ée]rament\s+basal(?:\s+acquis)?|boussole\s+morale(?:\s*&\s*chimique)?|[ée]quilibre\s+int[ée]rieur|besoin\s+de\s+communiquer(?:\s+actuel)?|fr[ée]quence\s+active|tes\s+capteurs|alerte\s+capteur|posture\s+choisie|registre(?:\s+choisi)?|ta\s+vraie\s+pens[ée]e(?:\s+sur\s+ce\s+tour)?)\s*:.*$/gim;
  t = t.replace(rxLigneTelemetrie, '');
  // Retire aussi un préfixe inline de type "Cœur: 142bpm HRV:58 (...)" en tout début de message
  t = t.replace(/^\s*(?:c[œo]ur|pouls)\s*:\s*\d+\s*bpm[^\n]*\n*/i, '');
  // Retire un éventuel enum d'état brut isolé en tête de ligne
  t = t.replace(/^[ \t]*(?:EUPHORIE_CREATIVE|COMPLICITE_JOUEUSE|EMERVEILLEMENT|RECONCILIATION|SYMBIOSE|BOUDERIE|TENSION)[ \t]*$/gm, '');
  t = t.replace(/\n{3,}/g, '\n\n');
  return t.trim();
}

function normaliserMarkdownTelegram(texteBrut) {
  const str = String(texteBrut || "");
  if (!str) return str;
  // Préserve intactes les zones déjà entre ```...``` ou `...`
  const segments = str.split(/(```[\s\S]*?```|`[^`\r\n]+`)/g);
  return segments.map((seg, idx) => {
    if (idx % 2 === 1) return seg;
    let s = seg;
    // 0. Convertit les titres Markdown ### Titre en gras Telegram v1 *Titre*
    s = s.replace(/^[ \t]*#{1,6}[ \t]+([^\n#][^\n]*?)[ \t]*$/gm, '*$1*');
    // 1. Convertit le gras CommonMark **texte** en gras Telegram Markdown v1 *texte*
    //    (sans toucher aux multiplications isolées ni aux lignes déjà valides)
    s = s.replace(/\*\*([^\n*]+?)\*\*/g, '*$1*');
    // 2. Nettoie d'éventuels ** orphelins qui casseraient parse_mode: 'Markdown'
    s = s.replace(/\*\*/g, '');
    // 3. Protège les chemins/modules snake_case ET les enums UPPER_SNAKE_CASE (ex: EUPHORIE_CREATIVE)
    if (s.includes('_')) {
      s = s.replace(
        /(^|[\s(\[«"'])((?:\/tmp\/nyx_workspace(?:\/[A-Za-z0-9._/-]*)?)|(?:\bnyx_[a-z0-9_]+(?:\.js|\.sql|\.md)?\b)|(?:\b[a-z0-9]+_[a-z0-9_]+\.(?:js|py|md|sql|json|tscn|gd|stl|3mf|scad|svg|zip)\b)|(?:\b[A-Z]{2,}(?:_[A-Z0-9]{2,})+\b))/g,
        '$1`$2`'
      );
    }
    return s;
  }).join('');
}


module.exports = {
  PORT,
  assainirParametre,
  comparerTokenSecurise,
  LIMITE_DECOMPRESSION_OCTETS,
  gunzipAsync,
  VENICE_API_KEY,
  MODEL_VENICE_CHAT,
  MODEL_DARK_PRIMARY,
  MODEL_GLM_COMPLEXE,
  MODEL_IMAGE,
  MODEL_OPENROUTER_CHAT,
  OPENROUTER_API_KEY,
  MISTRAL_API_KEY,
  MODEL_MISTRAL,
  GEMINI_API_KEY_FREE,
  GEMINI_API_KEY_PAID,
  GEMINI_KEYS,
  MODEL_GEMINI,
  GROQ_API_KEY,
  MODEL_GROQ,
  TAVILY_API_KEY,
  GOOGLE_TTS_API_KEY,
  TELEGRAM_BOT_TOKEN,
  TELEGRAM_WEBHOOK_SECRET,
  FIREBASE_DB_URL,
  DOC_CHAT_ID,
  CRON_SECRET,
  SUPABASE_URL,
  SUPABASE_KEY,
  supabase,
  obtenirHorodatageParis,
  obtenirCleJourParis,
  slugifierNom,
  calculerSha256,
  estAdresseReseauPrivee,
  axiosGetHttpsPublic,
  scraperPageWeb,
  masquerSecretsDansTexte,
  detecterRefusCorpoLlm,
  estTensionOuProvocation,
  estTraceParasiteCensure,
  nettoyerPrefixesHorodatageParasites,
  estModeleLibreNonFiltre,
  estModeleVeniceAligne,
  nettoyerTelemetrieInterne,
  normaliserMarkdownTelegram
};
