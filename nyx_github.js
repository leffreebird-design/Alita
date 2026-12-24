// ============================================================================
// NYX GITHUB — CONNECTEUR GITHUB API AVEC VALIDATION HUMAINE OBLIGATOIRE (HITL)
// File d'attente multi-commits + rafraîchissement SHA anti-409 + PUSH DOSSIER ATOMIQUE
// ============================================================================
const axios = require('axios');
const crypto = require('crypto');
const {
  FIREBASE_DB_URL,
  CRON_SECRET,
  comparerTokenSecurise,
  assainirParametre,
  obtenirHorodatageParis,
  masquerSecretsDansTexte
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
let dernierBackupRevert = null;

function verifierAbsenceSecretDansCode(texte, nomCible = 'fichier') {
  const str = String(texte || '');
  if (!str) return;
  if (masquerSecretsDansTexte(str) !== str) {
    throw new Error(`Sécurité anti-fuite : une clé API ou un jeton secret a été détecté dans "${nomCible}". Push bloqué.`);
  }
}

function estGitHubConfigure() {
  return Boolean(GITHUB_TOKEN && GITHUB_TOKEN.length >= 10);
}

function normaliserRepo(repoBrut) {
  const candidat = String(repoBrut || "").trim() || String(GITHUB_DEFAULT_REPO || "").trim();
  const brut = candidat
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(brut)) {
    throw new Error(`Dépôt GitHub invalide ("${brut || 'vide'}"). Format attendu : owner/repo (ou configure GITHUB_DEFAULT_REPO).`);
  }
  return brut;
}

function verifierExplicationClaireGitHub(texteBrut) {
  const propre = String(texteBrut || "")
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, " ")
    .replace(/\[FICHIER:\s*[^\]\r\n]+\][\s\S]*?(?:\[\/FICHIER\]|$)/gi, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[(?:GIT_PUSH|GIT_READ|EXEC|INSPECTER_CODE|RECHERCHE_WEB|FOUILLE_MEMOIRE|ARCHIVER_MEMOIRE|3D_STL|3D_3MF|CAO_3D|PLAN_SVG|DESSIN|REVEIL|SONDE_MONDE|LIRE_LIVRE|MON_LIVRE|EXPORT_ZIP|ECG_COEUR|AUDIT_IMMUNITE|AUTO_PATCH|EVOL_V3|GODOT_QA|AUDIT_PROJET|LANCER_PROJET|SUITE)(?:\s*:[^\]]*)?(?:\]|$)/gi, " ")
    .replace(/\[STOP_REVEIL\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 560);

  if (!propre || propre.length < 25) {
    return { valide: false, explication: propre, raison: "explication absente ou trop courte (< 25 caractères)" };
  }
  const nbMots = propre.split(/\s+/).filter(w => /[a-zA-ZÀ-ÿ0-9]{2,}/.test(w)).length;
  if (nbMots < 5) {
    return { valide: false, explication: propre, raison: "explication insuffisamment détaillée (< 5 mots)" };
  }
  if (/^(?:update\s+\S+\s+via\s+nyx|(?:fix|update|commit|push|wip|maj|test)\b.{0,18})$/i.test(propre)) {
    return { valide: false, explication: propre, raison: "message générique sans explication réelle du projet" };
  }
  return { valide: true, explication: propre, raison: "ok" };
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

function formaterErreurGitHub(err, contexte = 'GITHUB') {
  const status = err?.response?.status ? ` [${err.response.status}]` : '';
  const url = err?.config?.url || '';
  const msg = err?.response?.data?.message || err?.response?.data?.error?.message || err?.message || String(err);
  console.error(`[GITHUB PUSH ERROR] [${contexte}]${status}`, url || '(no url)', '|', msg);
  return `${msg}${url ? `\n(${url})` : ''}`;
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
 * Récupère tous les fichiers présents dans un sous-dossier du workspace.
 */
function listerFichiersDansDossierWorkspace(dossierBrut) {
  const prefix = String(dossierBrut || "").trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!prefix) return [];
  const tous = listerWorkspace().filter(f => f.type === 'file');
  return tous
    .map(f => String(f.path || "").replace(/\\/g, '/').replace(/^\/+/, ''))
    .filter(p => p.startsWith(`${prefix}/`) && !p.includes('/.godot/') && !p.endsWith('.tmp'));
}

/**
 * Étape 1 (HITL) : Prépare un commit de fichier OU de dossier complet et l'ajoute à la file d'attente.
 * Si un chemin se termine par "/" ou correspond à un dossier du workspace, il passe automatiquement en mode dossier atomique.
 */
async function preparerPushGitHub({ repo, cheminRepo, fichierWorkspace, contenuDirect, messageCommit, branche, explicationNyx, qaStatus = null }) {
  const verifExpl = verifierExplicationClaireGitHub(explicationNyx || "");
  if (!verifExpl.valide) {
    throw new Error(`Explication claire obligatoire avant toute proposition de push GitHub (${verifExpl.raison}).`);
  }
  const repoNorm = normaliserRepo(repo);
  const cheminBrut = String(cheminRepo || fichierWorkspace || "").trim().replace(/\\/g, '/').replace(/^\/+/, '');
  const cheminSansSlash = cheminBrut.replace(/\/+$/, '');
  const brancheCible = String(branche || GITHUB_DEFAULT_BRANCH).trim() || 'main';
  const msgCommit = String(messageCommit || `Update ${cheminSansSlash || 'workspace'} via Nyx`).trim().slice(0, 180);

  // Détection automatique d'un push de DOSSIER (si pas de contenuDirect)
  if (contenuDirect === undefined || contenuDirect === null || String(contenuDirect).length === 0) {
    const cibleWs = String(fichierWorkspace || cheminBrut).trim().replace(/\\/g, '/').replace(/^\/+/, '');
    const cibleDossier = cibleWs.replace(/\/+$/, '');
    const fichiersDossier = listerFichiersDansDossierWorkspace(cibleDossier);

    if (cibleWs.endsWith('/') || fichiersDossier.length > 0) {
      if (fichiersDossier.length === 0) {
        const dispos = listerWorkspace().filter(f => f.type === 'file').map(f => f.path);
        const listeDispo = dispos.length > 0 ? dispos.join(', ') : '(workspace vide)';
        throw new Error(`Dossier "${cibleDossier}/" vide ou absent du workspace. Fichiers présents : ${listeDispo}.`);
      }

      const items = [];
      let totalOctets = 0;
      for (const relPath of fichiersDossier) {
        const lu = lireFichierWorkspace(relPath, { complet: true });
        verifierAbsenceSecretDansCode(lu.contenu, relPath);
        const oct = Buffer.byteLength(lu.contenu, 'utf8');
        totalOctets += oct;
        items.push({
          chemin: normaliserCheminRepo(relPath),
          contenu: lu.contenu,
          octets: oct
        });
      }

      const apercuDiff = [
        `[PUSH DOSSIER ATOMIQUE — ${items.length} fichier(s), ${totalOctets} octets]`,
        ...items.map(i => `• ${i.chemin} (${i.octets} o)`)
      ].join('\n').slice(0, 1200);

      const demandeDir = {
        id: crypto.randomUUID().slice(0, 8),
        statut: 'en_attente',
        typePush: 'dir',
        date: obtenirHorodatageParis(),
        repo: repoNorm,
        branche: brancheCible,
        chemin: `${cibleDossier}/`,
        messageCommit: msgCommit,
        explicationNyx: verifExpl.explication,
        shaExistant: "",
        nouveauFichier: false,
        octets: totalOctets,
        nbFichiers: items.length,
        fichiers: items,
        qaStatus: qaStatus || null,
        apercuDiff
      };

      const fileActuelle = await chargerFilePendingFirebase();
      const sansDoublonCible = fileActuelle.filter(
        item => !(item.repo === repoNorm && item.branche === brancheCible && item.chemin === demandeDir.chemin)
      );
      sansDoublonCible.push(demandeDir);
      await sauvegarderFilePending(sansDoublonCible);
      return demandeDir;
    }
  }

  // Mode FICHIER UNIQUE (comportement historique)
  const cheminNorm = normaliserCheminRepo(cheminBrut);
  let contenuFinal = "";
  if (contenuDirect !== undefined && contenuDirect !== null && String(contenuDirect).length > 0) {
    contenuFinal = String(contenuDirect);
    ecrireFichierWorkspace(cheminNorm, contenuFinal);
  } else {
    const cibleWs = fichierWorkspace || cheminNorm;
    try {
      const lu = lireFichierWorkspace(cibleWs, { complet: true });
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
        throw new Error(`Erreur lecture GitHub avant push : ${formaterErreurGitHub(eNotFound, 'preflight_read')}`);
      }
    }
  }

  verifierAbsenceSecretDansCode(contenuFinal, cheminNorm);
  const apercuDiff = construireApercuDiff(ancienContenu, contenuFinal);
  const demande = {
    id: crypto.randomUUID().slice(0, 8),
    statut: 'en_attente',
    typePush: 'file',
    date: obtenirHorodatageParis(),
    repo: repoNorm,
    branche: brancheCible,
    chemin: cheminNorm,
    messageCommit: msgCommit,
    explicationNyx: verifExpl.explication,
    shaExistant: shaExistant || "",
    nouveauFichier: !shaExistant,
    octets: Buffer.byteLength(contenuFinal, 'utf8'),
    contenu: contenuFinal,
    qaStatus: qaStatus || null,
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
 * Commit atomique multi-fichiers via Git Data API (ref -> commit -> blobs -> tree -> commit -> patch ref).
 */
async function executerPushDossierAtomique(demande) {
  const baseUrl = `https://api.github.com/repos/${demande.repo}`;
  const headers = headersGitHub();

  try {
    // 1. Dernier commit de la branche
    const refRes = await axios.get(`${baseUrl}/git/ref/heads/${encodeURIComponent(demande.branche)}`, {
      headers,
      timeout: 12000
    });
    const latestCommitSha = refRes.data.object.sha;

    // 2. Tree de base
    const commitRes = await axios.get(`${baseUrl}/git/commits/${latestCommitSha}`, {
      headers,
      timeout: 12000
    });
    const baseTreeSha = commitRes.data.tree.sha;

    // 3. Création des blobs
    const treeItems = [];
    for (const f of demande.fichiers) {
      const blobRes = await axios.post(`${baseUrl}/git/blobs`, {
        content: Buffer.from(f.contenu, 'utf8').toString('base64'),
        encoding: 'base64'
      }, { headers, timeout: 15000 });

      treeItems.push({
        path: f.chemin,
        mode: '100644',
        type: 'blob',
        sha: blobRes.data.sha
      });
    }

    // 4. Création du nouveau tree
    const treeRes = await axios.post(`${baseUrl}/git/trees`, {
      base_tree: baseTreeSha,
      tree: treeItems
    }, { headers, timeout: 15000 });

    // 5. Création du commit unique
    const newCommitRes = await axios.post(`${baseUrl}/git/commits`, {
      message: demande.messageCommit,
      tree: treeRes.data.sha,
      parents: [latestCommitSha]
    }, { headers, timeout: 15000 });

    // 6. Mise à jour du pointeur de branche
    await axios.patch(`${baseUrl}/git/refs/heads/${encodeURIComponent(demande.branche)}`, {
      sha: newCommitRes.data.sha,
      force: false
    }, { headers, timeout: 12000 });

    return {
      commitSha: newCommitRes.data.sha.slice(0, 7),
      htmlUrl: newCommitRes.data.html_url || `https://github.com/${demande.repo}/tree/${demande.branche}/${demande.chemin.replace(/\/+$/, '')}`
    };
  } catch (err) {
    throw new Error(formaterErreurGitHub(err, 'push_dossier_atomique'));
  }
}

/**
 * Étape 2 (HITL) : Exécute réellement le commit sur GitHub APRÈS validation explicite de Doc.
 */
async function executerPushValide(idAttendu = "") {
  const idPropre = String(idAttendu || "").trim();
  if (!idPropre) {
    throw new Error("Validation refusée : seul un clic sur le bouton '✅ Oui — Push' d'un projet identifié peut déclencher le push GitHub.");
  }

  const file = await chargerFilePendingFirebase();
  if (file.length === 0) {
    throw new Error("Aucun push GitHub en attente de validation.");
  }

  const demande = file.find(item => String(item?.id || "") === idPropre);
  if (!demande || demande.statut !== 'en_attente') {
    throw new Error(`Demande "${idPropre}" introuvable ou déjà traitée.`);
  }

  const verifExpl = verifierExplicationClaireGitHub(demande.explicationNyx || demande.explication || "");
  if (!verifExpl.valide) {
    throw new Error(`Push bloqué : cette demande ne comporte pas d'explication claire du projet (${verifExpl.raison}).`);
  }

  let commitSha = "ok";
  let htmlUrl = "";

  try {
    if (demande.typePush === 'dir' && Array.isArray(demande.fichiers)) {
      const resDir = await executerPushDossierAtomique(demande);
      commitSha = resDir.commitSha;
      htmlUrl = resDir.htmlUrl;
    } else {
      // Rafraîchissement live du SHA distant pour éviter un 409 Conflict si le fichier a bougé entre-temps
      let shaActuel = demande.shaExistant || "";
      let ancienContenuLive = null;
      try {
        const distant = await lireFichierGitHub(demande.repo, demande.chemin, demande.branche);
        if (distant && distant.type === 'file' && distant.sha) {
          shaActuel = distant.sha;
          ancienContenuLive = distant.contenu;
        }
      } catch (eCheck) {
        if (eCheck?.response?.status === 404) {
          shaActuel = "";
        }
      }

      if (ancienContenuLive !== null && Buffer.byteLength(ancienContenuLive, 'utf8') <= 300 * 1024) {
        dernierBackupRevert = {
          date: obtenirHorodatageParis(),
          repo: demande.repo,
          branche: demande.branche,
          chemin: demande.chemin,
          commitPousse: demande.messageCommit,
          ancienContenu: ancienContenuLive
        };
        if (FIREBASE_DB_URL) {
          axios.put(`${FIREBASE_DB_URL}/nyx/git_last_backup.json`, dernierBackupRevert, { timeout: 4500 }).catch(() => {});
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

      commitSha = res.data?.commit?.sha?.slice(0, 7) || "ok";
      htmlUrl = res.data?.content?.html_url || `https://github.com/${demande.repo}/blob/${demande.branche}/${demande.chemin}`;
    }
  } catch (err) {
    throw new Error(formaterErreurGitHub(err, 'executer_push_valide'));
  }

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

async function preparerRevertDernierPush() {
  let bak = dernierBackupRevert;
  if (!bak && FIREBASE_DB_URL) {
    try {
      const res = await axios.get(`${FIREBASE_DB_URL}/nyx/git_last_backup.json`, { timeout: 3500 });
      if (res.data && res.data.chemin && typeof res.data.ancienContenu === 'string') {
        bak = res.data;
        dernierBackupRevert = bak;
      }
    } catch (e) {}
  }
  if (!bak || !bak.chemin || typeof bak.ancienContenu !== 'string') {
    throw new Error("Aucune sauvegarde de fichier précédent disponible pour un retour arrière (/git_revert).");
  }
  return await preparerPushGitHub({
    repo: bak.repo,
    cheminRepo: bak.chemin,
    contenuDirect: bak.ancienContenu,
    branche: bak.branche,
    messageCommit: `revert: restauration de ${bak.chemin} (avant "${String(bak.commitPousse || '').slice(0, 60)}")`,
    explicationNyx: `Retour arrière sécurisé sur ${bak.chemin} vers la version sauvegardée automatiquement le ${bak.date} avant le commit "${bak.commitPousse || 'précédent'}".`
  });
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
  const actionType = demande.typePush === 'dir'
    ? `DOSSIER (${demande.nbFichiers} fichiers)`
    : (demande.nouveauFichier ? "CRÉATION" : "MODIFICATION");
  const expl = String(demande.explicationNyx || demande.explication || "").trim();
  const diffPropre = String(demande.apercuDiff || "").replace(/```/g, "'''").slice(0, 1400);
  const explPropre = expl.replace(/[`*_]/g, '');
  return [
    `🛑 *PUSH GITHUB EN ATTENTE (${demande.id})*`,
    `• *Dépôt :* \`${demande.repo}\` _(${demande.branche})_`,
    `• *Cible (${actionType}) :* \`${demande.chemin}\` _(${demande.octets} octets)_`,
    `• *Commit :* "${String(demande.messageCommit || '').replace(/[`*_]/g, '')}"`,
    demande.qaStatus ? (demande.qaStatus.status === 'passed'
      ? `• *QA Godot PC :* ✅ Validé (${demande.qaStatus.resume || 'compilation + rendu OK'})`
      : (demande.qaStatus.status === 'failed'
          ? `• *QA Godot PC :* ⚠️ Échec QA (${demande.qaStatus.resume || 'erreurs détectées'})`
          : `• *QA Godot PC :* ℹ️ Non vérifié (${demande.qaStatus.resume || 'PC local hors ligne'})`)) : "",
    explPropre ? `\n📋 *Explication claire du projet / changement :*\n${explPropre}` : "",
    `\n*Aperçu :*\n\`\`\`\n${diffPropre}\n\`\`\``,
    `\n🔒 _Validation uniquement via le bouton Oui — Push ci-dessous (les "oui / ok" de la conversation ne valident aucun projet)._`
  ].filter(Boolean).join('\n');
}

function construireClavierValidationGitHub(demande) {
  const cibleCourte = demande.typePush === 'dir'
    ? `${demande.chemin} (${demande.nbFichiers})`
    : String(demande.chemin || '').split('/').pop();
  const labelOui = `✅ Oui — Push ${cibleCourte}`.slice(0, 48);
  return {
    inline_keyboard: [[
      { text: labelOui, callback_data: `git_ok:${demande.id}` },
      { text: "🛑 Non — Annuler", callback_data: `git_non:${demande.id}` }
    ]]
  };
}

function verifierAuthGitHub(req, res, next) {
  // En-tête Authorization Bearer uniquement (aucun ?token= en query string pour éviter les fuites en logs HTTP)
  const tokenHeader = assainirParametre(req.headers['authorization']).replace(/^Bearer\s+/i, '');
  if (CRON_SECRET.length < 32 || !comparerTokenSecurise(tokenHeader, CRON_SECRET)) {
    return res.status(401).json({ erreur: "Accès refusé. Header Authorization Bearer CRON_SECRET requis." });
  }
  next();
}

function monterRoutesGitHub(app, notifierTelegram = null) {
  app.get('/api/github/pending', verifierAuthGitHub, async (req, res) => {
    const file = await chargerFilePendingFirebase();
    if (!file || file.length === 0) return res.json({ pending: null, queue: [] });
    const resumeListe = file.map(({ contenu, fichiers, ...rest }) => rest);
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
  verifierExplicationClaireGitHub,
  lireFichierGitHub,
  preparerPushGitHub,
  preparerRevertDernierPush,
  executerPushValide,
  annulerPushEnAttente,
  chargerPendingPushFirebase,
  chargerFilePendingFirebase,
  formaterDemandeValidationTelegram,
  construireClavierValidationGitHub,
  monterRoutesGitHub
};
