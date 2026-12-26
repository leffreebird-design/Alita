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
const MODEL_VENICE_GEMINI = assainirParametre(process.env.MODEL_VENICE_GEMINI || process.env.VENICE_MODEL_GEMINI) || "";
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

function nettoyerPrefixesHorodatageParasites(texte) {
  if (!texte) return "";
  let t = String(texte);
  const rxBracket = /^\s*[\[(]\s*(?:à\s+l['’]instant|il\s+y\s+a\s+[^\])]{1,50}|(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+\d{1,2}\s+[^\])]{3,40})\s*[\])]\s*[:,–—-]?\s*/i;
  const rxBareInstant = /^\s*à\s+l['’]instant\b(?!\s+(?:où|même|que|qu['’])\b)\s*[:,–—-]?\s*/i;
  const rxBareIlYa = /^\s*il\s+y\s+a\s+(?:quelques\s+(?:secondes?|instants?|minutes?)\b|\d+\s*(?:sec(?:onde)?s?|min(?:ute)?s?|h(?:eure)?s?|j(?:our)?s?)\b(?:\s+et\s+\d+\s*(?:sec(?:onde)?s?|min(?:ute)?s?)\b)?)\s*(?:[:,–—-]\s*|\s+(?=(?:à\s+l['’]instant\b|il\s+y\s+a\b|[A-ZÀ-ÖØ-Þ«"“*])))/i;

  for (let i = 0; i < 8; i++) {
    const avant = t;
    t = t.replace(rxBracket, '');
    t = t.replace(rxBareInstant, '');
    t = t.replace(rxBareIlYa, '');
    if (t === avant) break;
  }
  return t.trim();
}

function nettoyerTelemetrieInterne(texte) {
  if (!texte) return "";
  let t = String(texte);
  const rxLigneTelemetrie = /^[ \t]*(?:[-•*]\s*)?(?:pouls(?:\s+actuel)?|hrv|chimie\s+int[ée]rieure|[ée]tat\s+relationnel|jauges\s+instantan[ée]es|temp[ée]rament\s+basal(?:\s+acquis)?|boussole\s+morale(?:\s*&\s*chimique)?|[ée]quilibre\s+int[ée]rieur|besoin\s+de\s+communiquer(?:\s+actuel)?|fr[ée]quence\s+active|tes\s+capteurs|alerte\s+capteur|posture\s+choisie|registre(?:\s+choisi)?)\s*:.*$/gim;
  t = t.replace(rxLigneTelemetrie, '');
  t = t.replace(/^\s*(?:cœur|coeur|pouls)\s*:\s*\d{2,3}\s*bpm[^\n]*\n+/i, '');
  t = t.replace(/\n{3,}/g, '\n\n');
  return t.trim();
}

function normaliserMarkdownTelegram(texteBrut) {
  const str = String(texteBrut || "");
  if (!str) return str;
  const segments = str.split(/(```[\s\S]*?```|`[^`\r\n]+`)/g);
  return segments.map((seg, idx) => {
    if (idx % 2 === 1) return seg;
    let s = seg;
    s = s.replace(/^[ \t]*#{1,6}[ \t]+([^\n#][^\n]*?)[ \t]*$/gm, '*$1*');
    s = s.replace(/\*\*([^\n*]+?)\*\*/g, '*$1*');
    s = s.replace(/\*\*/g, '');
    if (s.includes('_')) {
      s = s.replace(
        /(^|[\s(\[«"'])((?:\/tmp\/nyx_workspace(?:\/[A-Za-z0-9._/-]*)?)|(?:\bnyx_[a-z0-9_]+(?:\.js|\.sql|\.md)?\b)|(?:\b[a-z0-9]+_[a-z0-9_]+\.(?:js|py|md|sql|json|tscn|gd|stl|3mf|scad|svg|zip)\b)|(?:\b[A-Z]{2,}(?:_[A-Z0-9]{2,})+\b))/g,
        '$1`$2`'
      );
    }
    return s;
  }).join('');
}

const MAX_CHAPITRES_LIVRE_NYX = 250;

function extraireNumeroChapitreTitre(titre) {
  const m = String(titre || "").match(/\bchapitre\s+(\d+)\b/i);
  return m ? (parseInt(m[1], 10) || 0) : 0;
}

function reecrireNumeroChapitreTitre(titre, nvNum) {
  const t = String(titre || "").trim();
  if (!t) return `Chapitre ${nvNum}`;
  if (/^\s*chapitre\s+\d+\b/i.test(t)) {
    return t.replace(/^\s*chapitre\s+\d+\b/i, `Chapitre ${nvNum}`);
  }
  return t;
}

function _empreinteTexteChapitre(texte) {
  return String(texte || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 180);
}

function extraireChapitresMarkdownLivre(mdTexte, titreAttendu = "") {
  const s = String(mdTexte || "").trim();
  if (!s) return [];
  const mH1 = s.match(/^#\s+([^\r\n]+)/);
  if (mH1 && titreAttendu) {
    const t1 = mH1[1].replace(/\s+/g, " ").trim().toLowerCase();
    const t2 = String(titreAttendu).replace(/\s+/g, " ").trim().toLowerCase();
    if (t1 && t2 && t1 !== t2) return [];
  }
  const out = [];
  const rx = /^##\s+([^\r\n]+)\r?\n(?:\*([^\r\n*]*)\*\r?\n+)?([\s\S]*?)(?=\r?\n---\r?\n|\r?\n##\s+|$)/gm;
  let m;
  let idx = 0;
  while ((m = rx.exec(s)) !== null) {
    idx++;
    const titreC = String(m[1] || "").trim();
    const dateC = String(m[2] || "").trim();
    const texteC = String(m[3] || "").trim();
    if (texteC.length < 40) continue;
    const numC = extraireNumeroChapitreTitre(titreC) || idx;
    out.push({
      numero: numC,
      date: dateC,
      titre: titreC,
      texte: texteC,
      idee_cle: ""
    });
  }
  return out;
}

function normaliserChapitresLivreNyx(chapitresActuels = [], chapitresArchives = []) {
  const actuelsArr = Array.isArray(chapitresActuels) ? chapitresActuels : [];
  const archivesArr = Array.isArray(chapitresArchives) ? chapitresArchives : [];
  const vus = new Set();
  const actuelsPropres = [];

  for (const c of actuelsArr) {
    if (!c || !String(c.texte || "").trim()) continue;
    const fp = _empreinteTexteChapitre(c.texte);
    if (!fp || vus.has(fp)) continue;
    vus.add(fp);
    actuelsPropres.push({ ...c });
  }

  let premierNumActuel = 0;
  if (actuelsPropres.length > 0) {
    premierNumActuel = (Number(actuelsPropres[0].numero) || 0) || extraireNumeroChapitreTitre(actuelsPropres[0].titre);
  }

  let prefixeRestaure = [];
  if (archivesArr.length > 0 && (actuelsPropres.length === 0 || premierNumActuel > 1)) {
    const cands = [];
    for (const a of archivesArr) {
      if (!a || !String(a.texte || "").trim()) continue;
      const fp = _empreinteTexteChapitre(a.texte);
      if (!fp || vus.has(fp)) continue;
      const numA = (Number(a.numero) || 0) || extraireNumeroChapitreTitre(a.titre);
      if (premierNumActuel <= 1 || (numA > 0 && numA < premierNumActuel)) {
        vus.add(fp);
        cands.push({ numA, chap: { ...a } });
      }
    }
    cands.sort((x, y) => x.numA - y.numA);
    prefixeRestaure = cands.map(x => x.chap);
  }

  const combines = [...prefixeRestaure, ...actuelsPropres].slice(-MAX_CHAPITRES_LIVRE_NYX);
  if (combines.length === 0) return [];

  const startNum = (Number(combines[0].numero) || 0) || extraireNumeroChapitreTitre(combines[0].titre) || 1;
  let prevNum = startNum - 1;
  return combines.map((c) => {
    const rawNum = (Number(c.numero) || 0) || extraireNumeroChapitreTitre(c.titre) || (prevNum + 1);
    const nvNum = (rawNum <= prevNum || startNum === 1) ? (prevNum + 1) : rawNum;
    const titreOrig = String(c.titre || `Chapitre ${nvNum}`).trim();
    const numTitreOrig = extraireNumeroChapitreTitre(titreOrig);
    const titreMaj = (nvNum !== rawNum || (numTitreOrig > 0 && numTitreOrig !== nvNum))
      ? reecrireNumeroChapitreTitre(titreOrig, nvNum)
      : titreOrig;
    prevNum = nvNum;
    return {
      ...c,
      numero: nvNum,
      titre: titreMaj
    };
  });
}

function prochainNumeroChapitreLivre(livre) {
  const chaps = normaliserChapitresLivreNyx(livre?.chapitres || []);
  let maxNum = 0;
  for (const c of chaps) {
    const n = (Number(c.numero) || 0) || extraireNumeroChapitreTitre(c.titre);
    if (n > maxNum) maxNum = n;
  }
  const derEnreg = Number(livre?.dernierChapitreLivre) || 0;
  if (chaps.length > 0 && derEnreg > maxNum) maxNum = derEnreg;
  return maxNum + 1;
}

async function restaurerEtNormaliserLivreNyx(livre, { supabaseClient = null, axiosClient = null, firebaseDbUrl = "" } = {}) {
  if (!livre || typeof livre !== "object") return livre;
  const avantJson = JSON.stringify(livre.chapitres || []);
  let chaps = normaliserChapitresLivreNyx(livre.chapitres || []);
  const premierNum = chaps.length > 0
    ? ((Number(chaps[0].numero) || 0) || extraireNumeroChapitreTitre(chaps[0].titre))
    : 0;

  // Si les premiers chapitres (ex: 1..3) ont été évincés par l'ancien .slice(-15), on les récupère dans Supabase Storage
  if (premierNum > 1 && supabaseClient && (axiosClient || axios)) {
    const http = axiosClient || axios;
    try {
      const { data: files, error: listErr } = await supabaseClient.storage
        .from("nyx-atelier")
        .list("livre_nyx", { limit: 40, sortBy: { column: "name", order: "asc" } });
      if (!listErr && Array.isArray(files) && files.length > 0) {
        const mdFiles = files.filter(f => f && f.name && f.name.endsWith(".md"));
        const archivesCollectees = [];
        for (const f of mdFiles.slice(0, 12)) {
          const { data: uData, error: uErr } = await supabaseClient.storage
            .from("nyx-atelier")
            .createSignedUrl(`livre_nyx/${f.name}`, 120);
          if (!uErr && uData?.signedUrl) {
            try {
              const rMd = await http.get(uData.signedUrl, { responseType: "text", timeout: 5000 });
              if (typeof rMd?.data === "string" && rMd.data.includes("## ")) {
                const extraits = extraireChapitresMarkdownLivre(rMd.data, livre.titre || "");
                archivesCollectees.push(...extraits);
              }
            } catch (eDl) {}
          }
        }
        if (archivesCollectees.length > 0) {
          chaps = normaliserChapitresLivreNyx(chaps, archivesCollectees);
        }
      }
    } catch (eSupRest) {}
  }

  livre.chapitres = chaps;
  if (chaps.length > 0) {
    const maxCh = chaps[chaps.length - 1].numero || chaps.length;
    if ((Number(livre.dernierChapitreLivre) || 0) < maxCh) {
      livre.dernierChapitreLivre = maxCh;
    }
  }

  if (firebaseDbUrl && JSON.stringify(livre.chapitres) !== avantJson) {
    const http = axiosClient || axios;
    await http.put(`${firebaseDbUrl}/nyx/livre_nyx.json`, livre, { timeout: 5000 }).catch(() => {});
  }
  return livre;
}

module.exports = {
  PORT,
  assainirParametre,
  comparerTokenSecurise,
  LIMITE_DECOMPRESSION_OCTETS,
  gunzipAsync,
  VENICE_API_KEY,
  MODEL_VENICE_GEMINI,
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
  nettoyerPrefixesHorodatageParasites,
  nettoyerTelemetrieInterne,
  normaliserMarkdownTelegram,
  MAX_CHAPITRES_LIVRE_NYX,
  extraireNumeroChapitreTitre,
  reecrireNumeroChapitreTitre,
  extraireChapitresMarkdownLivre,
  normaliserChapitresLivreNyx,
  prochainNumeroChapitreLivre,
  restaurerEtNormaliserLivreNyx
};
