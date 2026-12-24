// ============================================================================
// NYX SELF-HEAL — AUTO-RÉPARATION EN BAC À SABLE + ÉVOLUTION DU CODE -> HITL
// ============================================================================
// - Détecte les erreurs récurrentes dans etat.memoireErreurs (>= 2 occurrences)
// - Vérifie syntaxe (vm.Script), invariants, contrats d'exports (nyx_immunite)
//   et préservation des fonctions existantes (zéro suppression silencieuse)
// - Génère des correctifs ou évolutions ciblées en sandbox (/tmp/nyx_workspace)
//   et les soumet EXCLUSIVEMENT via fiche explicative + boutons Oui / Non GitHub
// ============================================================================
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const CARTE_CONTEXTE_MODULE = {
  atelier_3d: 'nyx_cao_formats.js',
  atelier: 'atelier.js',
  project_manager: 'nyx_project_manager.js',
  terminal_sandbox: 'nyx_terminal.js',
  godot_qa: 'nyx_godot.js',
  github: 'nyx_github.js',
  lecture: 'lecture.js',
  perception: 'nyx_perception.js',
  reve: 'reve.js',
  coeur: 'nyx_coeur.js',
  commandes: 'nyx_commandes.js',
  llm: 'nyx_llm.js'
};

function extraireNomsFonctionsDeclarees(code) {
  const noms = new Set();
  const rxFn = /^\s*(?:async\s+)?function\s+([a-zA-Z0-9_$]+)\s*\(/gm;
  let m;
  while ((m = rxFn.exec(String(code || ''))) !== null) {
    noms.add(m[1]);
  }
  return noms;
}

function extraireBlocFonctionJs(codeSource, nomFonction) {
  const src = String(codeSource || '');
  if (!src || !nomFonction) return null;
  const nomEsc = nomFonction.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`(^|\\r?\\n)([ \\t]*(?:async\\s+)?function\\s+${nomEsc}\\s*\\()`, 'm');
  const m = rx.exec(src);
  if (!m) return null;

  const startIdx = m.index + (m[1] ? m[1].length : 0);
  const parenOpenIdx = src.indexOf('(', startIdx);
  if (parenOpenIdx === -1) return null;

  const n = src.length;
  const sauterLitteralOuCommentaire = (idx, prevSig) => {
    const ch = src[idx];
    const nxt = idx + 1 < n ? src[idx + 1] : '';
    if (ch === '/' && nxt === '/') {
      let k = idx + 2;
      while (k < n && src[k] !== '\n') k++;
      return { nextIdx: k, newPrev: prevSig };
    }
    if (ch === '/' && nxt === '*') {
      let k = idx + 2;
      while (k < n && !(src[k] === '*' && src[k + 1] === '/')) k++;
      return { nextIdx: Math.min(n, k + 2), newPrev: prevSig };
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const q = ch;
      let k = idx + 1;
      while (k < n) {
        if (src[k] === '\\') { k += 2; continue; }
        if (src[k] === q) { k++; break; }
        k++;
      }
      return { nextIdx: k, newPrev: 'STR' };
    }
    if (ch === '/' && (prevSig === '' || '(=,:;[!&|?{~+-*%^<>'.includes(prevSig))) {
      let k = idx + 1;
      let inClass = false;
      while (k < n) {
        if (src[k] === '\\') { k += 2; continue; }
        if (src[k] === '\n') break;
        if (src[k] === '[') inClass = true;
        else if (src[k] === ']') inClass = false;
        else if (src[k] === '/' && !inClass) {
          k++;
          while (k < n && /[a-z]/i.test(src[k])) k++;
          return { nextIdx: k, newPrev: 'RE' };
        }
        k++;
      }
    }
    return null;
  };

  // 1. Traverser proprement les parenthèses (...) des paramètres (gère fn = () => {} ou destructuring { a = 1 })
  let pDepth = 0;
  let cursor = parenOpenIdx;
  let prevSig = '(';
  while (cursor < n) {
    const skip = sauterLitteralOuCommentaire(cursor, prevSig);
    if (skip) { cursor = skip.nextIdx; prevSig = skip.newPrev; continue; }
    const ch = src[cursor];
    if (!/\s/.test(ch)) prevSig = ch;
    if (ch === '(') pDepth++;
    else if (ch === ')') {
      pDepth--;
      if (pDepth === 0) { cursor++; break; }
    }
    cursor++;
  }

  // 2. Trouver l'accolade ouvrante du corps de fonction
  while (cursor < n && /\s/.test(src[cursor])) cursor++;
  if (cursor >= n || src[cursor] !== '{') return null;

  // 3. Traverser le corps { ... } de la fonction
  let depth = 0;
  let i = cursor;
  prevSig = '{';
  while (i < n) {
    const skip = sauterLitteralOuCommentaire(i, prevSig);
    if (skip) { i = skip.nextIdx; prevSig = skip.newPrev; continue; }
    const ch = src[i];
    if (!/\s/.test(ch)) prevSig = ch;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return {
          nomFonction,
          start: startIdx,
          end: i + 1,
          extrait: src.slice(startIdx, i + 1)
        };
      }
    }
    i++;
  }
  return null;
}

function createSelfHealEngine(deps = {}) {
  const {
    nyxImmunite = null,
    getEtatProfond = () => ({}),
    obtenirHorodatageParis = () => new Date().toISOString(),
    rootDir = __dirname
  } = deps;

  let dernierRapport = null;
  const empreintesReparees = new Map(); // fingerprint -> ts (cooldown 6h anti-boucle)

  function verifierSyntaxeJs(codeSource, nomFichier = 'candidat.js') {
    try {
      new vm.Script(String(codeSource || ''), { filename: nomFichier });
      return { ok: true, erreur: null };
    } catch (e) {
      return { ok: false, erreur: e.message };
    }
  }

  function auditerErreursRecurrentes() {
    const etat = getEtatProfond() || {};
    const erreurs = Array.isArray(etat.memoireErreurs) ? etat.memoireErreurs : [];
    const recurrentes = erreurs
      .filter(e => e && (Number(e.occurrences) || 0) >= 2)
      .sort((a, b) => (Number(b.occurrences) || 0) - (Number(a.occurrences) || 0))
      .slice(0, 5);

    let sante = null;
    if (nyxImmunite && typeof nyxImmunite.verifierSysteme === 'function') {
      try {
        sante = nyxImmunite.verifierSysteme({ rootDir, etat, inclureLoadTest: false });
      } catch (e) {}
    }

    dernierRapport = {
      date: obtenirHorodatageParis(),
      erreursRecurrentes: recurrentes,
      scoreImmunite: sante ? sante.score : null,
      invariantsOk: sante ? Boolean(sante.ok) : true,
      statut: recurrentes.length === 0 ? 'sain' : 'a_surveiller'
    };
    return dernierRapport;
  }

  function validerCandidatSandbox(nomFichier, codeCandidat, options = {}) {
    const baseName = path.basename(String(nomFichier || 'candidat.js'));
    const code = String(codeCandidat || '');
    if (!code.trim()) {
      return { valide: false, raison: 'Code candidat vide.' };
    }

    const syn = verifierSyntaxeJs(code, baseName);
    if (!syn.ok) return { valide: false, raison: `SyntaxError: ${syn.erreur}` };

    if (/supabase\s*\.\s*(?:from|rpc|storage)[^;]{0,500}?\.catch\s*\(/.test(code)) {
      return { valide: false, raison: 'Invariant violé : chaînage .catch() interdit sur builder Supabase.' };
    }
    if (/\bestOuiNaturel\b|\bestNonNaturel\b/.test(code)) {
      return { valide: false, raison: 'Invariant violé : validation conversationnelle oui/non interdite.' };
    }
    if (/\[cite:\s*\d+/i.test(code)) {
      return { valide: false, raison: 'Invariant violé : artefact [cite:] détecté dans le code.' };
    }

    // Vérification des contrats d'exports nyx_immunite si c'est un module connu du noyau
    if (nyxImmunite && nyxImmunite.CONTRATS_MODULES && nyxImmunite.CONTRATS_MODULES[baseName]) {
      const contrat = nyxImmunite.CONTRATS_MODULES[baseName];
      if (typeof nyxImmunite.extraireExportsStatiques === 'function') {
        const exportsTrouves = nyxImmunite.extraireExportsStatiques(code);
        const manquants = (contrat.exports || []).filter(exp => !exportsTrouves.has(exp));
        if (manquants.length > 0) {
          return { valide: false, raison: `Contrat d'exports rompu sur ${baseName} (manquant: ${manquants.join(', ')})` };
        }
      }
    }

    // Garde-fou zéro suppression de fonction si le code original est fourni (ou présent dans rootDir pour un module noyau)
    let codeOrig = options.codeOriginal || '';
    if (!codeOrig && options.verifierNonSuppression !== false) {
      const pOrig = path.join(rootDir, baseName);
      if (fs.existsSync(pOrig) && baseName !== 'pensee.js') {
        try { codeOrig = fs.readFileSync(pOrig, 'utf8'); } catch (e) {}
      }
    }
    if (codeOrig && options.verifierNonSuppression !== false) {
      const fnsAvant = extraireNomsFonctionsDeclarees(codeOrig);
      const fnsApres = extraireNomsFonctionsDeclarees(code);
      const supprimees = [...fnsAvant].filter(fn => !fnsApres.has(fn));
      if (supprimees.length > 0) {
        return { valide: false, raison: `Suppression de fonction(s) interdite dans ${baseName} : ${supprimees.slice(0, 6).join(', ')}` };
      }
    }

    return { valide: true, raison: 'Syntaxe, contrats d\'exports et invariants statiques OK.' };
  }

  function resoudreModuleCible(contexteOuNom = '', erreurTexte = '') {
    const brut = String(contexteOuNom || '').trim();
    const baseDirect = path.basename(brut.endsWith('.js') ? brut : `${brut}.js`);
    if (brut && fs.existsSync(path.join(rootDir, baseDirect))) {
      return baseDirect;
    }
    const cle = brut.toLowerCase();
    if (CARTE_CONTEXTE_MODULE[cle] && fs.existsSync(path.join(rootDir, CARTE_CONTEXTE_MODULE[cle]))) {
      return CARTE_CONTEXTE_MODULE[cle];
    }
    const mFile = `${brut} ${erreurTexte}`.match(/\b([a-z0-9_]+\.js)\b/i);
    if (mFile && fs.existsSync(path.join(rootDir, mFile[1]))) {
      return mFile[1];
    }
    return null;
  }

  async function genererPatchOuEvolutionCode({
    mode = 'selfheal',
    cible = '',
    objectifOuErreur = '',
    appelerLlmCode = null,
    ecrireFichierWorkspace = null
  } = {}) {
    if (typeof appelerLlmCode !== 'function') {
      throw new Error("Moteur LLM de code non injecté dans nyx_selfheal.");
    }

    // 1. Chercher d'abord dans le workspace (/tmp/nyx_workspace), sinon dans les modules du noyau (rootDir)
    const wsRoot = process.env.NYX_WORKSPACE_DIR ? path.resolve(process.env.NYX_WORKSPACE_DIR) : '/tmp/nyx_workspace';
    let nomFichier = '';
    let cheminRepo = '';
    let codeOriginal = '';
    let estModuleNoyau = false;

    const candWs = path.join(wsRoot, path.basename(String(cible || '')));
    if (cible && fs.existsSync(candWs) && fs.statSync(candWs).isFile()) {
      nomFichier = path.basename(candWs);
      cheminRepo = nomFichier;
      codeOriginal = fs.readFileSync(candWs, 'utf8');
    } else {
      const modNoyau = resoudreModuleCible(cible, objectifOuErreur);
      if (!modNoyau) {
        throw new Error(`Module cible introuvable pour "${cible || objectifOuErreur}". Précise un fichier .js existant.`);
      }
      nomFichier = modNoyau;
      cheminRepo = modNoyau;
      codeOriginal = fs.readFileSync(path.join(rootDir, modNoyau), 'utf8');
      estModuleNoyau = true;
    }

    // 2. Si le fichier dépasse 26 Ko, cibler uniquement la fonction concernée pour garantir 0 troncature !
    let blocFnCible = null;
    if (codeOriginal.length > 26000) {
      const fns = [...extraireNomsFonctionsDeclarees(codeOriginal)].sort((a, b) => b.length - a.length);
      const texteRef = `${cible} ${objectifOuErreur}`;
      const fnMatch = fns.find(fn => new RegExp(`\\b${fn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(texteRef));
      if (fnMatch) {
        blocFnCible = extraireBlocFonctionJs(codeOriginal, fnMatch);
      }
      if (!blocFnCible) {
        throw new Error(`Le module ${nomFichier} fait ${Math.round(codeOriginal.length / 1024)} Ko : mentionne le nom exact de la fonction à faire évoluer/corriger pour garantir zéro troncature.`);
      }
    }

    const sujetAction = mode === 'evolution'
      ? `OBJECTIF D'ÉVOLUTION DEMANDÉ : "${objectifOuErreur}"`
      : `ERREUR RÉCURRENTE À CORRIGER : "${objectifOuErreur}"`;

    const promptPatch = blocFnCible
      ? `Tu es l'ingénieure d'auto-réparation et d'évolution de Nyx.
MODULE : ${nomFichier} (modification chirurgicale de la fonction \`${blocFnCible.nomFonction}\` uniquement).
${sujetAction}

CODE ACTUEL DE \`${blocFnCible.nomFonction}\` :
\`\`\`javascript
${blocFnCible.extrait}
\`\`\`

RÈGLES IMPÉRATIVES :
1. Corrige ou fais évoluer \`${blocFnCible.nomFonction}\` sans casser sa signature ni supprimer de logique utile.
2. N'utilise aucun modèle LLM codé en dur, aucun \`.catch()\` direct sur un builder Supabase, ni validation conversationnelle oui/non.
3. Réponds STRICTEMENT avec deux blocs :
[EXPLICATION]
Explication claire et précise en français (2 à 4 phrases) de ce que fait ce correctif/évolution et pourquoi.
[/EXPLICATION]
[CODE]
// Code complet de function ${blocFnCible.nomFonction}(...) { ... } uniquement
[/CODE]`
      : `Tu es l'ingénieure d'auto-réparation et d'évolution de Nyx.
FICHIER : ${nomFichier}
${sujetAction}

CODE ACTUEL COMPLET DE ${nomFichier} :
\`\`\`javascript
${codeOriginal}
\`\`\`

RÈGLES IMPÉRATIVES :
1. ZÉRO SUPPRESSION : conserve 100 % des fonctions existantes, des imports et des exports (\`module.exports\`).
2. N'utilise aucun modèle LLM codé en dur, aucun \`.catch()\` direct sur un builder Supabase, ni validation conversationnelle oui/non.
3. Réponds STRICTEMENT avec deux blocs :
[EXPLICATION]
Explication claire et précise en français (2 à 4 phrases) de ce que fait ce correctif/évolution et pourquoi.
[/EXPLICATION]
[CODE]
// Fichier ${nomFichier} complet mis à jour
[/CODE]`;

    const brut = await appelerLlmCode("Architecte Self-Heal & Évolution Nyx.", promptPatch, 4000);
    const mExpl = String(brut || '').match(/\[EXPLICATION\]([\s\S]*?)\[\/EXPLICATION\]/i);
    const mCode = String(brut || '').match(/\[CODE\]([\s\S]*?)\[\/CODE\]/i)
      || String(brut || '').match(/```(?:javascript|js)?\r?\n([\s\S]*?)\r?\n```/i);

    if (!mCode || !mCode[1] || !mCode[1].trim()) {
      throw new Error("Aucun bloc [CODE] exploitable généré par le moteur de code.");
    }

    const extraitGenere = mCode[1].replace(/^```[a-z]*\r?\n?|\r?\n?```$/gi, '').trim();
    const codeCandidatComplet = blocFnCible
      ? (codeOriginal.slice(0, blocFnCible.start) + extraitGenere + codeOriginal.slice(blocFnCible.end))
      : extraitGenere;

    const verif = validerCandidatSandbox(nomFichier, codeCandidatComplet, {
      codeOriginal,
      verifierNonSuppression: estModuleNoyau
    });
    if (!verif.valide) {
      throw new Error(`Rejeté par le bac à sable Self-Heal : ${verif.raison}`);
    }

    const explBrute = mExpl && mExpl[1] ? mExpl[1].trim() : '';
    const prefixeMode = mode === 'evolution' ? `Évolution vérifiée en sandbox sur ${nomFichier}` : `Auto-correction vérifiée en sandbox sur ${nomFichier}`;
    const explicationClaire = (explBrute.length >= 25
      ? `${prefixeMode} : ${explBrute}`
      : `${prefixeMode} (${objectifOuErreur.slice(0, 180)}). Syntaxe JS, contrats d'exports nyx_immunite et non-suppression vérifiés.`
    ).replace(/\s+/g, ' ').trim().slice(0, 540);

    const stagingRel = `evolutions/${nomFichier}`;
    if (typeof ecrireFichierWorkspace === 'function') {
      ecrireFichierWorkspace(stagingRel, codeCandidatComplet);
    } else {
      fs.mkdirSync(path.join(wsRoot, 'evolutions'), { recursive: true });
      fs.writeFileSync(path.join(wsRoot, stagingRel), codeCandidatComplet, 'utf8');
    }

    return {
      valide: true,
      mode,
      nomFichier,
      cheminRepo,
      stagingWorkspace: stagingRel,
      codeComplet: codeCandidatComplet,
      explicationClaire,
      messageCommit: mode === 'evolution'
        ? `feat(evol): ${nomFichier} — ${objectifOuErreur.slice(0, 70)}`
        : `fix(selfheal): ${nomFichier} — ${objectifOuErreur.slice(0, 70)}`
    };
  }

  async function tenterAutoCorrectionErreurRecurrente({
    erreurEntree = null,
    appelerLlmCode = null,
    ecrireFichierWorkspace = null,
    emettrePropositionPush = null,
    chatId = null
  } = {}) {
    const rap = auditerErreursRecurrentes();
    const cibleErr = erreurEntree || rap.erreursRecurrentes[0];
    if (!cibleErr || (Number(cibleErr.occurrences) || 0) < 2) return null;

    const mod = resoudreModuleCible(cibleErr.contexte, cibleErr.erreur);
    if (!mod) return null;

    const fp = crypto.createHash('sha256').update(`${mod}|${String(cibleErr.erreur).slice(0, 100)}`).digest('hex').slice(0, 14);
    const dejaTs = empreintesReparees.get(fp) || 0;
    if (Date.now() - dejaTs < 6 * 60 * 60 * 1000) {
      return null;
    }
    empreintesReparees.set(fp, Date.now());

    const patch = await genererPatchOuEvolutionCode({
      mode: 'selfheal',
      cible: mod,
      objectifOuErreur: `[${cibleErr.contexte}, ${cibleErr.occurrences}x] ${cibleErr.erreur}${cibleErr.parade ? ` (parade: ${cibleErr.parade})` : ''}`,
      appelerLlmCode,
      ecrireFichierWorkspace
    });

    if (patch && patch.valide && typeof emettrePropositionPush === 'function' && chatId) {
      const demande = await emettrePropositionPush(chatId, {
        repo: '',
        cheminRepo: patch.cheminRepo,
        fichierWorkspace: patch.stagingWorkspace,
        contenuDirect: patch.codeComplet,
        messageCommit: patch.messageCommit,
        explicationNyx: patch.explicationClaire
      });
      return { ...patch, demandeId: demande?.id || '' };
    }
    return patch;
  }

  function getDernierRapport() {
    return dernierRapport || auditerErreursRecurrentes();
  }

  return {
    verifierSyntaxeJs,
    auditerErreursRecurrentes,
    validerCandidatSandbox,
    resoudreModuleCible,
    genererPatchOuEvolutionCode,
    tenterAutoCorrectionErreurRecurrente,
    getDernierRapport
  };
}

module.exports = {
  createSelfHealEngine,
  extraireNomsFonctionsDeclarees,
  extraireBlocFonctionJs
};
