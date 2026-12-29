// ============================================================================
// NYX IMMUNITÉ — CONTRATS D'EXPORTS, SYNTAXE, DÉPENDANCES & INTÉGRITÉ COEUR
// ============================================================================
// Empêche tout déploiement cassé (ex: calculerModulationSomatique is not a function)
// Fonctionne au boot, via /immunite sur Telegram, ou en CLI : node nyx_immunite.js
// ============================================================================
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CONTRATS_MODULES = {
  'nyx_coeur.js': {
    critique: true,
    exports: [
      'normaliserSeuilsCapteurs',
      'normaliserPoidsHormonaux',
      'normaliserEtatCoeur',
      'pulserCoeur',
      'construireBlocCoeurPourPrompt',
      'genererSvgEcgCoeur',
      'calculerModulationSomatique'
    ]
  },
  'nyx_llm.js': {
    critique: true,
    exports: [
      'appelerGroq',
      'appelerOpenRouter',
      'appelerMistral',
      'appelerGoogleGeminiTexte',
      'appelerGoogleGeminiVision',
      'appelerVeniceMultiTour',
      'genererImageVenice',
      'appelerCascadeDiscussion',
      'appelerCascadeCode',
      'estTacheComplexe',
      'resoudreAvecDoubleVerification',
      'encapsulerContenuExterne',
      'setEpisodesEngine',
      'setGenomeEngine'
    ]
  },
  'nyx_project_manager.js': {
    critique: true,
    exports: ['ProjectManager']
  },
  'reve.js': {
    critique: true,
    exports: ['createReveEngine', 'normaliserObjetReve', 'epurerTextePourReve', 'traduireClimatSensoriel']
  },
  'lecture.js': {
    critique: false,
    exports: ['createLectureEngine', 'nettoyerTexteLivreBrut', 'decouperEnChapitres']
  },
  'nyx_perception.js': {
    critique: false,
    exports: ['DEFAULT_SOURCES_LIBRES', 'normaliserSourcesPerception', 'createPerceptionEngine']
  },
  'nyx_terminal.js': {
    critique: false,
    exports: ['WORKSPACE_ROOT', 'assurerWorkspace', 'resoudreCheminWorkspace', 'ecrireFichierWorkspace', 'lireFichierWorkspace', 'listerWorkspace', 'executerCommandeTerminal', 'monterRoutesTerminal']
  },
  'nyx_cao_formats.js': {
    critique: false,
    exports: ['lireEntreesZipBuffer', 'creerArchiveZipBuffer', 'compresserDossierEnZipBuffer', 'genererPiece3DAvancee']
  },
  'atelier.js': {
    critique: false,
    exports: ['archiverArtefactAtelier', 'nettoyerSvgSecurise', 'extraireTextePdfBuffer', 'createAtelierOutputs']
  },
  'nyx_commandes.js': {
    critique: false,
    exports: ['createCommandesHandler']
  },
  'nyx_disponibilite.js': {
    critique: false,
    exports: ['detecterDisponibiliteDoc']
  },
  'nyx_episodes.js': {
    critique: false,
    exports: ['createEpisodesEngine']
  },
  'nyx_genome.js': {
    critique: false,
    exports: ['createGenomeEngine']
  },
  'nyx_neuro.js': {
    critique: false,
    exports: ['createNeuroEngine']
  },
  'nyx_config.js': {
    critique: true,
    exports: ['PORT', 'assainirParametre', 'comparerTokenSecurise', 'obtenirHorodatageParis', 'obtenirCleJourParis', 'axiosGetHttpsPublic', 'scraperPageWeb']
  },
  'nyx_etat.js': {
    critique: true,
    exports: ['getEtatProfond', 'getMemoireCourte', 'initialiserCache', 'synchroniserCarnetDepuisWorker', 'getResumeQuotaGemini']
  },
  'nyx_github.js': {
    critique: false,
    exports: ['preparerPushGitHub', 'executerPushValide', 'annulerPushEnAttente', 'verifierExplicationClaireGitHub', 'formaterDemandeValidationTelegram', 'construireClavierValidationGitHub', 'monterRoutesGitHub']
  },
  'nyx_godot.js': {
    critique: false,
    exports: ['monterRoutesGodot', 'genererProjetGodotBase', 'collecterProjetGodotWorkspace', 'validerStatiqueProjetGodot']
  },
  'nyx_mesh.js': {
    critique: false,
    exports: ['createMeshEngine']
  },
  'nyx_selfheal.js': {
    critique: false,
    exports: ['createSelfHealEngine']
  },
  'nyx_counterfactual.js': {
    critique: false,
    exports: ['createCounterfactualEngine']
  },
  'nyx_livre_pdf.js': {
    critique: false,
    exports: ['estBufferImagePdfCompatible', 'obtenirDimensionsImage', 'nettoyerTextePourPdf', 'decouperParagraphesChapitre', 'nomFichierPdfLivre', 'compterIllustrationsLivre', 'sauvegarderIllustrationLivre', 'chargerBufferIllustration', 'compilerPdfLivreNyx']
  }
};

function extraireExportsStatiques(code) {
  const trouves = new Set();
  for (const matchObj of code.matchAll(/module\.exports\s*=\s*\{([\s\S]*?)\}\s*;?/g)) {
    const corps = matchObj[1]
      .replace(/\/\/.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    for (const part of corps.split(',')) {
      const nom = part.trim().split(':')[0].trim();
      if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(nom)) trouves.add(nom);
    }
  }
  for (const matchCls of code.matchAll(/module\.exports\s*=\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*;?/g)) {
    trouves.add(matchCls[1]);
  }
  return trouves;
}

function verifierSyntaxeFichier(filePath) {
  const code = fs.readFileSync(filePath, 'utf8');
  try {
    // Parse sans exécuter le module ni déclencher ses effets de bord
    new vm.Script(code, { filename: path.basename(filePath) });
    return { ok: true, erreur: '', code };
  } catch (err) {
    return { ok: false, erreur: err.message || String(err), code };
  }
}

function verifierContratsModules(rootDir = __dirname, inclureLoadTest = false) {
  const erreursCritiques = [];
  const avertissements = [];
  const details = {};

  for (const [fichier, spec] of Object.entries(CONTRATS_MODULES)) {
    const chemin = path.join(rootDir, fichier);
    if (!fs.existsSync(chemin)) {
      details[fichier] = { present: false, ok: !spec.critique, manquants: [] };
      if (spec.critique) {
        erreursCritiques.push(`Module critique absent : ${fichier}`);
      }
      continue;
    }

    const syn = verifierSyntaxeFichier(chemin);
    if (!syn.ok) {
      details[fichier] = { present: true, ok: false, erreurSyntaxe: syn.erreur, manquants: [] };
      const msg = `Erreur de syntaxe dans ${fichier} : ${syn.erreur}`;
      if (spec.critique) erreursCritiques.push(msg);
      else avertissements.push(msg);
      continue;
    }

    // Détection rapide d'inversion de fichiers (ex: reve.js copié dans nyx_coeur.js)
    const exportsStatiques = extraireExportsStatiques(syn.code);
    const manquants = spec.exports.filter(exp => !exportsStatiques.has(exp));

    if (inclureLoadTest && manquants.length === 0) {
      try {
        const mod = require(chemin);
        for (const exp of spec.exports) {
          const estClasseDirecte = (typeof mod === 'function' && (mod.name === exp || spec.exports.length === 1));
          if (!estClasseDirecte && mod[exp] === undefined) manquants.push(`${exp}(runtime)`);
        }
      } catch (eLoad) {
        avertissements.push(`Chargement runtime impossible pour ${fichier} : ${eLoad.message}`);
      }
    }

    const ok = manquants.length === 0;
    details[fichier] = { present: true, ok, manquants };
    if (!ok) {
      const msg = `Contrat rompu dans ${fichier} — export(s) manquant(s) : ${manquants.join(', ')}`;
      if (spec.critique) erreursCritiques.push(msg);
      else avertissements.push(msg);
    }
  }

  return { erreursCritiques, avertissements, details };
}

function scannerDependancesCirculaires(rootDir = __dirname) {
  const graphe = {};
  const entries = fs.readdirSync(rootDir, { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith('.js'));

  for (const ent of entries) {
    const code = fs.readFileSync(path.join(rootDir, ent.name), 'utf8');
    const deps = new Set();
    const regex = /require\(\s*['"]\.\/([^'"]+)['"]\s*\)/g;
    let m;
    while ((m = regex.exec(code)) !== null) {
      let cible = m[1].trim();
      if (!cible.endsWith('.js')) cible += '.js';
      if (fs.existsSync(path.join(rootDir, cible))) deps.add(cible);
    }
    graphe[ent.name] = Array.from(deps);
  }

  const cycles = [];
  const vus = new Set();

  function dfs(noeud, pile) {
    const idx = pile.indexOf(noeud);
    if (idx !== -1) {
      const cycle = [...pile.slice(idx), noeud].join(' -> ');
      if (!cycles.includes(cycle)) cycles.push(cycle);
      return;
    }
    if (vus.has(noeud)) return;
    const suivants = graphe[noeud] || [];
    for (const next of suivants) {
      dfs(next, [...pile, noeud]);
    }
    vus.add(noeud);
  }

  for (const n of Object.keys(graphe)) dfs(n, []);
  return cycles;
}

function verifierIntegriteCoeur(etat) {
  const alertes = [];
  const coeur = etat?.coeur;
  if (!coeur || typeof coeur !== 'object') {
    return { ok: true, alertes: ['État cardiaque non initialisé en mémoire'] };
  }
  const checkRange = (nom, val, min, max) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < min || n > max) {
      alertes.push(`${nom} hors bornes (${val}, attendu ${min}..${max})`);
    }
  };
  checkRange('bpm', coeur.bpm, 48, 160);
  checkRange('hrv', coeur.hrv, 15, 120);
  checkRange('fatigueOrganique', coeur.fatigueOrganique, 0, 100);
  const h = coeur.hormones || {};
  for (const k of ['dopamine', 'adrenaline', 'ocytocine', 'cortisol', 'empathie', 'indignation']) {
    if (h[k] !== undefined) checkRange(`hormones.${k}`, h[k], 0, 100);
  }
  if (etat?.emotions?.colere !== undefined) checkRange('emotions.colere', etat.emotions.colere, 0, 10);
  const rejets = Number(coeur.consentement?.tentativesRejetees) || 0;
  if (rejets > 0) {
    alertes.push(`${rejets} blocage(s) HMAC/consentement enregistré(s) (${coeur.consentement?.dernierBlocage || 'inconnu'})`);
  }
  return { ok: alertes.filter(a => !a.includes('non initialisé')).length === 0, alertes };
}

function verifierSysteme(options = {}) {
  const rootDir = options.rootDir || __dirname;
  const inclureLoadTest = Boolean(options.inclureLoadTest);
  const contrats = verifierContratsModules(rootDir, inclureLoadTest);
  const cycles = scannerDependancesCirculaires(rootDir);
  const coeur = verifierIntegriteCoeur(options.etat);

  const erreursCritiques = [...contrats.erreursCritiques];
  const avertissements = [...contrats.avertissements];
  if (cycles.length > 0) {
    avertissements.push(`Dépendance(s) circulaire(s) détectée(s) : ${cycles.length}`);
  }
  for (const a of coeur.alertes) avertissements.push(`Cœur : ${a}`);

  const penalite = (erreursCritiques.length * 30) + (avertissements.length * 6);
  const score = Math.max(0, Math.min(100, 100 - penalite));

  return {
    ok: erreursCritiques.length === 0,
    score,
    date: new Date().toISOString(),
    erreursCritiques,
    avertissements,
    cycles,
    contrats: contrats.details,
    coeur
  };
}

function formaterRapportImmunite(rapport) {
  const icone = rapport.ok ? '🛡️' : '🚨';
  const lignes = [
    `${icone} *IMMUNITÉ SYSTÈME NYX — ${rapport.score}/100* _(${rapport.ok ? 'SAIN' : 'ANOMALIE CRITIQUE'})_`
  ];
  if (rapport.erreursCritiques.length > 0) {
    lignes.push('\n*Critiques :*\n' + rapport.erreursCritiques.map(e => `• ❌ ${e}`).join('\n'));
  }
  if (rapport.cycles.length > 0) {
    lignes.push('\n*Cycles détectés :*\n' + rapport.cycles.map(c => `• 🔁 \`${c}\``).join('\n'));
  }
  if (rapport.avertissements.length > 0) {
    lignes.push('\n*Avertissements :*\n' + rapport.avertissements.slice(0, 8).map(w => `• ⚠️ ${w}`).join('\n'));
  }
  const presents = Object.values(rapport.contrats || {}).filter(c => c.present).length;
  const valides = Object.values(rapport.contrats || {}).filter(c => c.present && c.ok).length;
  lignes.push(`\n_Contrats vérifiés : ${valides}/${presents} modules valides._`);
  return lignes.join('\n');
}

if (require.main === module) {
  const r = verifierSysteme({ rootDir: __dirname, inclureLoadTest: false });
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}

module.exports = {
  CONTRATS_MODULES,
  extraireExportsStatiques,
  verifierSyntaxeFichier,
  verifierContratsModules,
  scannerDependancesCirculaires,
  verifierIntegriteCoeur,
  verifierSysteme,
  formaterRapportImmunite
};
