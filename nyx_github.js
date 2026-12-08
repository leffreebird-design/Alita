// ============================================================================
// NYX GITHUB — CONNECTEUR GITHUB API AVEC VALIDATION HUMAINE OBLIGATOIRE (HITL)
// File d'attente multi-commits + rafraîchissement SHA anti-409
// ============================================================================
const axios = require('axios');
const crypto = require('crypto');
const {
  FIREBASE_DB_URL,
  CRON_SECRET,
  comparerTokenSecurise,
  assainirParametre,
  obtenirHorodatageParis
} = require('./nyx_config');
const {
  ecrireFichierWorkspace,
  lireFichierWorkspace,
  listerWorkspace
} = require('./nyx_terminal');

const GITHUB_TOKEN = assainirParametre(process.env.GITHUB_TOKEN);
const GITHUB_DEFAULT_REPO = assainirParametre(process.env.GITHUB_DEFAULT_REPO);
const GITHUB_DEFAULT_BRANCH = assainirParametre(process.env.GITHUB_DEFAULT_BRANCH) || 'main';

let pendingQueue = [];

function estGitHubConfigure() {
  return Boolean(GITHUB_TOKEN && GITHUB_TOKEN.length >= 10);
}

function normaliserRepo(repoBrut) {
  const brut = String(repoBrut || GITHUB_DEFAULT_REPO || "").trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(brut)) {
    throw new Error(`Dépôt GitHub invalide ("${brut || 'vide'}"). Format attendu : owner/repo (ou configure GITHUB_DEFAULT_REPO).`);
  }
  return brut;
}

function normaliserCheminRepo(cheminBrut) {
  const propre = String(cheminBrut || "").trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!propre || propre.includes('..')) {
    throw new Error(`Chemin de fichier dépôt invalide : "${cheminBrut}"`);
  }
  return propre;
}

function headersGitHub() {
  if (!estGitHubConfigure()) {
    throw new Error("GITHUB_TOKEN absent dans l'environnement Render.");
  }
  return {
    'Authorization': `Bearer ${GITHUB_TOKEN}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Nyx-Core-Git-Agent'
  };
}

async function lireFichierGitHub(repoBrut, cheminBrut, branche = GITHUB_DEFAULT_BRANCH) {
  const repo = normaliserRepo(repoBrut);
  const chemin = normaliserCheminRepo(cheminBrut);
  const url = `https://api.github.com/repos/${repo}/contents/${chemin.split('/').map(encodeURIComponent).join('/')}`;

  const res = await axios.get(url, {
    headers: headersGitHub(),
    params: { ref: branche || GITHUB_DEFAULT_BRANCH },
    timeout: 12000
  });

  if (Array.isArray(res.data)) {
    const liste = res.data.map(item => `${item.type === 'dir' ? '📁' : '📄'} ${item.path}`).join('\n');
    return {
      type: 'dir',
      repo,
      chemin,
      branche: branche || GITHUB_DEFAULT_BRANCH,
      contenu: liste
    };
  }

  const b64 = String(res.data?.content || "").replace(/\n/g, '');
  const contenu = Buffer.from(b64, 'base64').toString('utf8');
  return {
    type: 'file',
    repo,
    chemin,
    branche: branche || GITHUB_DEFAULT_BRANCH,
    sha: res.data?.sha || "",
    size: res.data?.size || contenu.length,
    contenu
  };
}

async function chargerFilePendingFirebase() {
  if (FIREBASE_DB_URL) {
    try {
      const res = await axios.get(`${FIREBASE_DB_URL}/nyx/git_queue.json`, { timeout: 3500 });
      if (res.data) {
        const arr = Array.isArray(res.data) ? res.data : Object.values(res.data);
        const valides = arr.filter(item => item && item.id && item.statut === 'en_attente');
        if (valides.length > 0) {
          pendingQueue = valides;
          return pendingQueue;
        }
      }
      // Rétrocompatibilité avec l'ancien nœud unique /nyx/git_pending.json
      const resLegacy = await axios.get(`${FIREBASE_DB_URL}/nyx/git_pending.json`, { timeout: 3000 }).catch(() => ({ data: null }));
      if (resLegacy.data && resLegacy.data.id && resLegacy.data.statut === 'en_attente') {
        pendingQueue = [resLegacy.data];
        await sauvegarderFilePending(pendingQueue);
        await axios.delete(`${FIREBASE_DB_URL}/nyx/git_pending.json`).catch(() => {});
        return pendingQueue;
      }
      pendingQueue = [];
    } catch (e) {}
  }
  return pendingQueue.filter(item => item && item.id && item.statut === 'en_attente');
}

async function sauvegarderFilePending(liste) {
  pendingQueue = (Array.isArray(liste) ? liste : []).filter(Boolean).slice(-15);
  if (FIREBASE_DB_URL) {
    if (pendingQueue.length > 0) {
      await axios.put(`${FIREBASE_DB_URL}/nyx/git_queue.json`, pendingQueue, { timeout: 4000 }).catch(() => {});
    } else {
      await axios.delete(`${FIREBASE_DB_URL}/nyx/git_queue.json`, { timeout: 4000 }).catch(() => {});
      await axios.delete(`${FIREBASE_DB_URL}/nyx/git_pending.json`, { timeout: 4000 }).catch(() => {});
    }
  }
}

async function chargerPendingPushFirebase(idCible = "") {
  const file = await chargerFilePendingFirebase();
  if (file.length === 0) return null;
  if (idCible) {
    return file.find(item => item.id === idCible) || null;
  }
  return file[file.length - 1];
}

function construireApercuDiff(ancienContenu, nouveauContenu) {
  const nv = String(nouveauContenu || "");
  if (ancienContenu === null || ancienContenu === undefined) {
    return `[NOUVEAU FICHIER — ${nv.split(/\r?\n/).length} lignes, ${Buffer.byteLength(nv, 'utf8')} octets]\n` + nv.slice(0, 900);
  }
  const ancLignes = String(ancienContenu).split(/\r?\n/);
  const nvLignes = nv.split(/\r?\n/);
  if (ancienContenu === nv) {
    return "[IDENTIQUE — Aucune différence détectée avec le dépôt]";
  }
  const setAnc = new Set(ancLignes);
  const setNv = new Set(nvLignes);
  const ajouts = nvLignes.filter(l => l.trim() && !setAnc.has(l)).slice(0, 12).map(l => `+ ${l}`);
  const retraits = ancLignes.filter(l => l.trim() && !setNv.has(l)).slice(0, 8).map(l => `- ${l}`);
  const resume = [`[MODIFICATION : ${ancLignes.length} -> ${nvLignes.length} lignes]`];
  if (retraits.length > 0) resume.push(...retraits);
  if (ajouts.length > 0) resume.push(...ajouts);
  return resume.join('\n').slice(0, 1100);
}

/**
 * Étape 1 (HITL) : Prépare le commit et l'ajoute à la file d'attente de validation humaine.
 * Si un commit en attente existe déjà pour le même repo/branche/chemin, il est remplacé proprement.
 */
async function preparerPushGitHub({ repo, cheminRepo, fichierWorkspace, contenuDirect, messageCommit, branche, explicationNyx }) {
  const repoNorm = normaliserRepo(repo);
  const cheminNorm = normaliserCheminRepo(cheminRepo || fichierWorkspace);
  const brancheCible = String(branche || GITHUB_DEFAULT_BRANCH).trim() || 'main';
  const msgCommit = String(messageCommit || `Update ${cheminNorm} via Nyx`).trim().slice(0, 180);

  let contenuFinal = "";
  if (contenuDirect !== undefined && contenuDirect !== null && String(contenuDirect).length > 0) {
    contenuFinal = String(contenuDirect);
    ecrireFichierWorkspace(cheminNorm, contenuFinal);
  } else {
    const cibleWs = fichierWorkspace || cheminNorm;
    try {
      const lu = lireFichierWorkspace(cibleWs);
      contenuFinal = lu.contenu;
    } catch (eWsRead) {
      const dispos = listerWorkspace().filter(f => f.type === 'file').map(f => f.path);
      const listeDispo = dispos.length > 0 ? dispos.join(', ') : '(workspace vide)';
      throw new Error(`Fichier "${cibleWs}" absent du workspace. Fichiers présents : ${listeDispo}. Écris-le d'abord avec [FICHIER: ${cibleWs}]...[/FICHIER].`);
    }
  }

  let ancienContenu = null;
  let shaExistant = null;
  if (estGitHubConfigure()) {
    try {
      const existant = await lireFichierGitHub(repoNorm, cheminNorm, brancheCible);
      if (existant.type === 'file') {
        ancienContenu = existant.contenu;
        shaExistant = existant.sha;
      }
    } catch (eNotFound) {
      if (eNotFound?.response?.status && eNotFound.response.status !== 404) {
        throw new Error(`Erreur lecture GitHub avant push : ${eNotFound.response?.data?.message || eNotFound.message}`);
      }
    }
  }

  const apercuDiff = construireApercuDiff(ancienContenu, contenuFinal);
  const demande = {
    id: crypto.randomUUID().slice(0, 8),
    statut: 'en_attente',
    date: obtenirHorodatageParis(),
    repo: repoNorm,
    branche: brancheCible,
    chemin: cheminNorm,
    messageCommit: msgCommit,
    explicationNyx: String(explicationNyx || "").trim().slice(0, 400),
    shaExistant: shaExistant || "",
    nouveauFichier: !shaExistant,
    octets: Buffer.byteLength(contenuFinal, 'utf8'),
    contenu: contenuFinal,
    apercuDiff
  };

  const fileActuelle = await chargerFilePendingFirebase();
  const sansDoublonCible = fileActuelle.filter(
    item => !(item.repo === repoNorm && item.branche === brancheCible && item.chemin === cheminNorm)
  );
  sansDoublonCible.push(demande);
  await sauvegarderFilePending(sansDoublonCible);
  return demande;
}

/**
 * Étape 2 (HITL) : Exécute réellement le commit sur GitHub APRÈS validation explicite de Doc.
 * Rafraîchit automatiquement le SHA distant juste avant le PUT pour éviter tout 409 Conflict.
 */
async function executerPushValide(idAttendu = "") {
  const file = await chargerFilePendingFirebase();
  if (file.length === 0) {
    throw new Error("Aucun push GitHub en attente de validation.");
  }

  const demande = idAttendu
    ? file.find(item => item.id === idAttendu)
    : file[file.length - 1];

  if (!demande || demande.statut !== 'en_attente') {
    throw new Error(idAttendu
      ? `Demande "${idAttendu}" introuvable ou déjà traitée.`
      : "Aucun push GitHub en attente de validation.");
  }

  // Rafraîchissement live du SHA distant pour éviter un 409 Conflict si le fichier a bougé entre-temps
  let shaActuel = demande.shaExistant || "";
  try {
    const distant = await lireFichierGitHub(demande.repo, demande.chemin, demande.branche);
    if (distant && distant.type === 'file' && distant.sha) {
      shaActuel = distant.sha;
    }
  } catch (eCheck) {
    if (eCheck?.response?.status === 404) {
      shaActuel = "";
    }
  }

  const url = `https://api.github.com/repos/${demande.repo}/contents/${demande.chemin.split('/').map(encodeURIComponent).join('/')}`;
  const payload = {
    message: demande.messageCommit,
    content: Buffer.from(demande.contenu, 'utf8').toString('base64'),
    branch: demande.branche
  };
  if (shaActuel) {
    payload.sha = shaActuel;
  }

  const res = await axios.put(url, payload, {
    headers: headersGitHub(),
    timeout: 15000
  });

  const commitSha = res.data?.commit?.sha?.slice(0, 7) || "ok";
  const htmlUrl = res.data?.content?.html_url || `https://github.com/${demande.repo}/blob/${demande.branche}/${demande.chemin}`;

  const restante = file.filter(item => item.id !== demande.id);
  await sauvegarderFilePending(restante);

  return {
    id: demande.id,
    repo: demande.repo,
    branche: demande.branche,
    chemin: demande.chemin,
    messageCommit: demande.messageCommit,
    commitSha,
    htmlUrl,
    restants: restante.length
  };
}

async function annulerPushEnAttente(idCible = "") {
  const file = await chargerFilePendingFirebase();
  if (file.length === 0) return null;
  const cible = idCible
    ? file.find(item => item.id === idCible)
    : file[file.length - 1];
  if (!cible) return null;
  const restante = file.filter(item => item.id !== cible.id);
  await sauvegarderFilePending(restante);
  return cible;
}

function formaterDemandeValidationTelegram(demande) {
  const actionType = demande.nouveauFichier ? "CRÉATION" : "MODIFICATION";
  return [
    `🛑 *PUSH GITHUB EN ATTENTE (${demande.id})*`,
    `• *Dépôt :* \`${demande.repo}\` _(${demande.branche})_`,
    `• *Fichier (${actionType}) :* \`${demande.chemin}\` _(${demande.octets} octets)_`,
    `• *Commit :* "${demande.messageCommit}"`,
    demande.explicationNyx ? `• *Pourquoi :* _${demande.explicationNyx}_` : "",
    `\n*Aperçu :*\n\`\`\`\n${demande.apercuDiff.slice(0, 1400)}\n\`\`\``,
    `👉 Clique ci-dessous ou réponds simplement *ok* / *non*.`
  ].filter(Boolean).join('\n');
}

function construireClavierValidationGitHub(demande) {
  return {
    inline_keyboard: [[
      { text: `✅ Push ${demande.chemin.split('/').pop()}`, callback_data: `git_ok:${demande.id}` },
      { text: "❌ Annuler", callback_data: `git_non:${demande.id}` }
    ]]
  };
}

function verifierAuthGitHub(req, res, next) {
  const tokenHeader = assainirParametre(req.headers['authorization']).replace(/^Bearer\s+/i, '');
  const fourni = tokenHeader || assainirParametre(req.query?.token);
  if (CRON_SECRET.length < 32 || !comparerTokenSecurise(fourni, CRON_SECRET)) {
    return res.status(401).json({ erreur: "Accès refusé. Token CRON_SECRET invalide." });
  }
  next();
}

function monterRoutesGitHub(app, notifierTelegram = null) {
  app.get('/api/github/pending', verifierAuthGitHub, async (req, res) => {
    const file = await chargerFilePendingFirebase();
    if (!file || file.length === 0) return res.json({ pending: null, queue: [] });
    const resumeListe = file.map(({ contenu, ...rest }) => rest);
    return res.json({
      pending: resumeListe[resumeListe.length - 1],
      queue: resumeListe
    });
  });

  app.post('/api/github/approve', verifierAuthGitHub, async (req, res) => {
    try {
      const resultat = await executerPushValide(req.body?.id || "");
      if (typeof notifierTelegram === 'function') {
        const suiteMsg = resultat.restants > 0 ? ` _(${resultat.restants} autre(s) en attente)_` : "";
        await notifierTelegram(`✅ *Push GitHub validé & envoyé :* \`${resultat.repo}/${resultat.chemin}\` (${resultat.commitSha})${suiteMsg}\n${resultat.htmlUrl}`).catch(() => {});
      }
      return res.json({ succes: true, ...resultat });
    } catch (e) {
      return res.status(400).json({ erreur: e.message });
    }
  });

  app.post('/api/github/reject', verifierAuthGitHub, async (req, res) => {
    const annule = await annulerPushEnAttente(req.body?.id || "");
    return res.json({ succes: true, annule: annule ? annule.chemin : null });
  });
}

module.exports = {
  estGitHubConfigure,
  lireFichierGitHub,
  preparerPushGitHub,
  executerPushValide,
  annulerPushEnAttente,
  chargerPendingPushFirebase,
  chargerFilePendingFirebase,
  formaterDemandeValidationTelegram,
  construireClavierValidationGitHub,
  monterRoutesGitHub
};
