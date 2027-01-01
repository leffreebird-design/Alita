// ============================================================================
// NYX CI CHECK — SUITE DE TESTS AUTOMATIQUES SANS APPEL API EXTERNE (0 €)
// Vérifie à chaque push GitHub : syntaxe, 22 contrats d'exports, 0 cycle,
// intégrité HMAC du cœur, isolation [EXEC], anti-fuite secrets, HITL GitHub
// et routage des commandes Telegram (/aide, /immunite, /diag).
// ============================================================================
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');

process.env.CRON_SECRET = process.env.CRON_SECRET || 'ci_test_cron_secret_32_caracteres_minimum_ok';
process.env.TELEGRAM_WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || 'ci_test_tg_webhook_secret_32_caracteres_ok';

async function run() {
  console.log('🧪 [NYX CI] 1/21 — Vérification syntaxique vm.Script de tous les fichiers .js...');
  const jsFiles = fs.readdirSync(rootDir).filter(f => f.endsWith('.js')).sort();
  assert(jsFiles.length >= 25, `Attendu >= 25 modules .js à la racine, trouvé ${jsFiles.length}`);
  for (const f of jsFiles) {
    const code = fs.readFileSync(path.join(rootDir, f), 'utf8');
    new vm.Script(code, { filename: f });
  }

  console.log("🧪 [NYX CI] 2/21 — Contrats d'exports, chargement runtime & absence de cycles (nyx_immunite)...");
  const imm = require('../nyx_immunite');
  const { pulserCoeur } = require('../nyx_coeur');
  const etatMock = { emotions: { affection: 80, curiosite: 75, energie: 85, colere: 0 }, coeur: null };
  const pulse = pulserCoeur(etatMock, { source: 'ci_boot' });
  assert.strictEqual(pulse.bloque, false, 'pulserCoeur initial ne doit pas bloquer');
  const rap = imm.verifierSysteme({ rootDir, etat: etatMock, inclureLoadTest: true });
  assert.strictEqual(rap.ok, true, `Erreurs critiques immunité : ${rap.erreursCritiques.join(' | ')}`);
  assert.strictEqual(rap.cycles.length, 0, `Cycles détectés : ${rap.cycles.join(' | ')}`);
  assert(rap.score >= 94, `Score immunité insuffisant : ${rap.score}/100`);

  console.log('🧪 [NYX CI] 3/21 — Isolation du terminal Linux & liste blanche env (nyx_terminal)...');
  process.env.FAKE_SECRET_FOR_CI = 'sk-proj-1234567890abcdefghijklmnopQRSTUV';
  const term = require('../nyx_terminal');
  const envClean = term.nettoyerVariablesSensiblesEnv();
  assert.strictEqual(envClean.FAKE_SECRET_FOR_CI, undefined, 'Aucune variable secrète arbitraire ne doit fuiter dans env');
  assert.strictEqual(envClean.CRON_SECRET, undefined, 'CRON_SECRET ne doit pas fuiter dans env');
  assert.strictEqual(term.verifierCommandeAutoriseeSandbox('ls -la'), true);
  assert.strictEqual(term.verifierCommandeAutoriseeSandbox('cat /proc/1/environ'), false, '/proc doit être bloqué');
  assert.strictEqual(term.verifierCommandeAutoriseeSandbox('cat /proc/$PPID/environ'), false, '$PPID doit être bloqué');
  const rBlock = await term.executerCommandeTerminal('cat /proc/self/environ');
  assert.strictEqual(rBlock.succes, false, 'Exécution /proc doit échouer');
  await assert.rejects(() => term.executerCommandeValidee(''), /bouton/i, 'executerCommandeValidee sans ID bouton doit refuser');

  console.log('🧪 [NYX CI] 4/21 — Masquage anti-fuite de clés API (nyx_config)...');
  const { masquerSecretsDansTexte } = require('../nyx_config');
  const leakSample = 'Voici sk-or-v1-abcdefghijklmnopqrstuvwxyz1234567890 et gsk_abcdefghijklmnopqrstuvwxyz123456';
  const masked = masquerSecretsDansTexte(leakSample);
  assert(!masked.includes('sk-or-v1-'), 'Clé sk-or-v1 non masquée');
  assert(!masked.includes('gsk_'), 'Clé gsk_ non masquée');

  console.log('🧪 [NYX CI] 5/21 — Verrouillage HITL GitHub par bouton & explication claire (nyx_github)...');
  const gh = require('../nyx_github');
  assert.strictEqual(gh.verifierExplicationClaireGitHub('fix').valide, false, 'Explication vague doit être rejetée');
  assert.strictEqual(
    gh.verifierExplicationClaireGitHub('Ajout du connecteur de sauvegarde automatique avant commit pour permettre un retour arrière sûr.').valide,
    true
  );
  await assert.rejects(() => gh.executerPushValide(''), /bouton/i, 'executerPushValide sans ID bouton doit refuser');

  console.log('🧪 [NYX CI] 6/21 — Commandes Telegram /aide, /immunite et /diag (nyx_commandes)...');
  const { createCommandesHandler } = require('../nyx_commandes');
  const reponses = [];
  const handler = createCommandesHandler({
    envoyerTelegram: async (_chatId, txt) => { reponses.push(txt); return true; },
    afficherFrappeTelegram: async () => {},
    envoyerDocumentTelegram: async () => {},
    capturerDeriveAssociative: async () => null,
    getEtatProfond: () => etatMock,
    setMemoireCourte: () => {},
    FIREBASE_DB_URL: null,
    supabase: null,
    obtenirHorodatageParis: () => 'jeudi 24 décembre 2026 à 14:00',
    obtenirCleJourParis: () => '2026-12-24',
    declencherVolitionUnifiee: () => {},
    ajouterOuModifierSourcePerception: async () => [],
    capterFluxExterneDirect: async () => null,
    normaliserSourcesPerception: (x) => x || [],
    traiterFlux: async () => '',
    executerSortiesAtelier: async (t) => ({ texteNet: t }),
    genererPiece3DAvancee: async () => null,
    GROQ_API_KEY: '',
    appelerGroq: async () => '',
    appelerCascadeCode: async () => '',
    appelerCascadeDiscussion: async () => '',
    archiverArtefactAtelier: async () => ({}),
    convertirLienTelechargementDirect: (u) => u,
    telechargerBufferCloudSecurise: async () => ({ buffer: Buffer.alloc(0) }),
    analyserObjBuffer: () => '',
    analyserStlBuffer: () => '',
    analyser3mfBuffer: () => '',
    extraireTexteXlsxBuffer: () => '',
    extraireTextePptxBuffer: () => '',
    analyserVideoMetadataBuffer: () => '',
    estExtensionVideo: () => false,
    detecterMimeVideo: () => '',
    formaterDocumentPourNyx: () => '',
    genererPlanSvg: async () => ({ svgBuffer: Buffer.alloc(0), nomFichier: 'p.svg', resume: '' }),
    reinitialiserCreuset: async () => {},
    restaurerIdentiteEtTemperament: async () => {},
    synchroniserCarnetDepuisWorker: async () => {},
    pulserCoeur,
    genererSvgEcgCoeur: () => '<svg></svg>',
    calculerAgeExistence: () => ({ libelle: '1 jour' }),
    diagnostiquerBienEtre: () => ({ scoreGlobal: 75, bv: { stimulation: 70, expression: 70, souverainete: 80, resonance: 80 } }),
    exprimerAvisSurMiseAJour: async () => null,
    annoterDerniereMiseAJour: async () => null,
    scannerArchitectureLocale: () => ({}),
    lireProchainChapitre: async () => null,
    choisirEtChercherLivre: async () => null,
    getMemoireCourte: () => [],
    enregistrerIdeeFolle: () => {},
    stockerSouvenirVectoriel: async () => true,
    projetManager: { estProjetActif: () => false },
    consoliderMemoire: async () => {},
    nyxImmunite: imm,
    pingSubconscientIpc: async () => ({ ok: true, pid: 999, latenceMs: 2, rssMo: 48 })
  });

  assert.strictEqual(await handler(123, '/aide'), true, '/aide doit être traitée');
  assert.strictEqual(await handler(123, '/help'), true, '/help doit être traitée');
  assert.strictEqual(await handler(123, '/immunite'), true, '/immunite doit être traitée');
  assert.strictEqual(await handler(123, '/diag'), true, '/diag doit être traitée');
  assert.strictEqual(await handler(123, 'Bonjour Nyx comment vas-tu ?'), false, 'Phrase normale ne doit pas être commande');
  assert(reponses.some(r => r.includes('COMMANDES & ORGANES DE NYX')), 'Réponse /aide absente');
  assert(reponses.some(r => r.includes('DIAGNOSTIC TEMPS RÉEL NYX')), 'Réponse /diag absente');

  console.log('🧪 [NYX CI] 7/21 — Continuité mémoire, nettoyage timers/télémétrie & Markdown Telegram...');
  const { nettoyerPrefixesHorodatageParasites, nettoyerTelemetrieInterne, normaliserMarkdownTelegram } = require('../nyx_config');
  const { fusionnerMemoireCourte, enregistrerReserveSuite, getReserveSuiteValide, viderReserveSuite } = require('../nyx_etat');
  assert.strictEqual(
    nettoyerPrefixesHorodatageParasites("[à l'instant] (il y a 2 min) il y a 29 secondes Salut Doc, ça tourne."),
    "Salut Doc, ça tourne."
  );
  const sansTel = nettoyerTelemetrieInterne("Pouls : 142 BPM (EUPHORIE_CREATIVE)\nC'est là que tout se rejoint.");
  assert(!sansTel.includes('142 BPM') && sansTel.startsWith("C'est là que tout se rejoint."));
  const mdNorm = normaliserMarkdownTelegram('### Verdict Nyx :\n**cœur battant** dans nyx_etat.js et EUPHORIE_CREATIVE');
  assert(!mdNorm.includes('###') && mdNorm.includes('*Verdict Nyx :*') && mdNorm.includes('*cœur battant*') && mdNorm.includes('`nyx_etat.js`'));
  const merged = fusionnerMemoireCourte([{ role: 'Nyx', ts: 1000, texte: "[à l'instant] T'as vu mon livre ?" }], []);
  assert.strictEqual(merged[0].texte, "T'as vu mon livre ?");

  console.log('🧪 [NYX CI] 8/21 — Rythme anti-pavé non destructif, réserve de suite (/suite) & condensation slice(10)...');
  const ecSrc = fs.readFileSync(path.join(rootDir, 'ecoute.js'), 'utf8');
  const llmSrc = fs.readFileSync(path.join(rootDir, 'nyx_llm.js'), 'utf8');
  const subSrc = fs.readFileSync(path.join(rootDir, 'nyx_subconscient.js'), 'utf8');
  enregistrerReserveSuite("Deuxième piste sur l'éclairage dynamique de la scène.", "test_suite");
  assert(getReserveSuiteValide().texte.includes('éclairage dynamique'));
  await viderReserveSuite();
  assert.strictEqual(getReserveSuiteValide(), null);
  assert(ecSrc.includes('function decouperEtGarderSuite(') && ecSrc.includes('estDemandePaveExplicite'));
  assert(ecSrc.includes('setMemoireCourte(getMemoireCourte().slice(10));'));
  assert.strictEqual(await handler(123, '/suite'), true);

  console.log('🧪 [NYX CI] 9/21 — Cœur qualitatif, anti-spam [ECG_COEUR], /coeur reset & audit 0/100 rejeté...');
  const { construireBlocCoeurPourPrompt, acquitterBlocagesCoeur } = require('../nyx_coeur');
  const blocCoeurQual = construireBlocCoeurPourPrompt({ coeur: { bpm: 142, hrv: 58, fatigueOrganique: 20, hormones: { dopamine: 82, adrenaline: 70, ocytocine: 75, cortisol: 25, empathie: 80, indignation: 65 } } });
  assert(!/142|BPM|HRV/i.test(blocCoeurQual) && blocCoeurQual.includes('électrique'));
  assert(!llmSrc.includes('[ECG_COEUR]') && !subSrc.includes('[ECG_COEUR], [FICHIER:'));
  const rAcq = acquitterBlocagesCoeur({ coeur: { bpm: 90, hrv: 65, consentement: { actif: true, tentativesRejetees: 4, dernierBlocage: 'test' } } });
  assert.strictEqual(rAcq.coeur.consentement.tentativesRejetees, 0);
  const ProjectManager = require('../nyx_project_manager');
  const pmTest = new ProjectManager({
    envoyerTelegram: async () => {},
    appelLLM: async () => JSON.stringify({ titre_court: 'Test', scores: {}, verdict: 'POURRI_GADGET' })
  });
  await assert.rejects(() => pmTest.evaluerLuciditeProjet('Test projet'), /incomplet/i);

  console.log('🧪 [NYX CI] 10/21 — Génération d\'images Venice (no-400-ban, no moderation:low, MIME auto, zéro rigidité)...');
  const { detecterFormatImageBuffer } = require('../atelier');
  const { encapsulerContenuExterne } = require('../nyx_llm');
  assert(encapsulerContenuExterne('hello', 'web').includes('<donnees_externes source="web">'), 'encapsulerContenuExterne doit fonctionner');
  assert.deepStrictEqual(detecterFormatImageBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), { ext: 'png', mimeType: 'image/png' });
  assert.deepStrictEqual(detecterFormatImageBuffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), { ext: 'jpg', mimeType: 'image/jpeg' });
  assert(!llmSrc.includes('moderation: "low"') && llmSrc.includes('candidats.slice(0, 5)') && llmSrc.includes('estRaisonRetraitDefinitive'));
    assert(!llmSrc.includes('LOI DE PRIMAUTÉ ABSOLUE') && !llmSrc.includes('detecterRefusCorpoLlm') && !ecSrc.includes('detecterRefusCorpoLlm'));

  console.log('🧪 [NYX CI] 11/21 — Priorité n°1 Gemini de chez Venice AI (auto-discovery, chat, SAS & code)...');
  const { scorerModeleVeniceTexte, choisirModeleVeniceGemini, choisirModeleVeniceChat } = require('../nyx_llm');
  assert.strictEqual(typeof choisirModeleVeniceGemini, 'function');
  assert.strictEqual(typeof choisirModeleVeniceChat, 'function');
  assert(
    scorerModeleVeniceTexte('google-gemini-3-flash') > scorerModeleVeniceTexte('venice-uncensored-1-2'),
    'Gemini de chez Venice doit toujours scorer au-dessus de venice-uncensored'
  );
  assert(
    scorerModeleVeniceTexte('gemini-2.5-pro') > scorerModeleVeniceTexte('dolphin-mistral-24b'),
    'Gemini de chez Venice doit toujours scorer au-dessus de dolphin'
  );
    assert(llmSrc.includes('priorité Gemini Venice') && ecSrc.includes('await choisirModeleVeniceChat()'));

  console.log('🧪 [NYX CI] 12/21 — Livre de Nyx au-delà de 15 chapitres (fin du bug Chapitre 16 figé & restauration Markdown)...');
  const {
    extraireChapitresMarkdownLivre,
    normaliserChapitresLivreNyx,
    prochainNumeroChapitreLivre
  } = require('../nyx_config');
  assert(!subSrc.includes('chapObj].slice(-15)'), 'Le plafond destructif .slice(-15) sur livre.chapitres doit être supprimé');
  assert(subSrc.includes('prochainNumeroChapitreLivre(livre)'), 'ecrireChapitreLivreNyx doit utiliser prochainNumeroChapitreLivre');

  const mdSnap15 = '# La géométrie des décombres\n_roman_\n\n' + Array.from({ length: 15 }, (_, k) =>
    `## Chapitre ${k + 1} : Acte ${k + 1}\n*25/12/2126*\n\nTexte intégral et distinct du chapitre numéro ${k + 1} avec assez de longueur pour être valide.`
  ).join('\n\n---\n\n');
  const chapsArchive15 = extraireChapitresMarkdownLivre(mdSnap15, 'La géométrie des décombres');
  assert.strictEqual(chapsArchive15.length, 15);

  const chapsBloques16 = [
    ...chapsArchive15.slice(3),
    { numero: 16, date: '21:17', titre: "Chapitre 16 : La tôle et l'accordéon", texte: "Premier texte inédit du chapitre seize avec résonance métallique longue." },
    { numero: 16, date: '22:17', titre: "Chapitre 16 : La tôle et l'accordéon (suite)", texte: "Deuxième texte inédit à 22h17 qui relie les corps aux vagues de la ruine." },
    { numero: 16, date: '23:17', titre: "Chapitre 16 : La tôle et l'accordéon (suite)", texte: "Troisième texte inédit à 23h17 quand le sol cède et que la structure résonne." }
  ];
  const repares = normaliserChapitresLivreNyx(chapsBloques16, chapsArchive15);
  assert.strictEqual(repares.length, 18, 'Les 18 chapitres (1..15 + les 3 chapitres inédits) doivent être réunis sans troncature à 15');
  assert.strictEqual(repares[0].numero, 1);
  assert.strictEqual(repares[15].numero, 16);
  assert.strictEqual(repares[16].numero, 17);
  assert(repares[16].titre.startsWith('Chapitre 17'), `Titre 17 attendu, reçu: ${repares[16].titre}`);
  assert.strictEqual(repares[17].numero, 18);
  assert(repares[17].titre.startsWith('Chapitre 18'), `Titre 18 attendu, reçu: ${repares[17].titre}`);
    assert.strictEqual(prochainNumeroChapitreLivre({ chapitres: repares }), 19, 'Le prochain chapitre écrit doit être le Chapitre 19');

  console.log('🧪 [NYX CI] 13/21 — Réflexion éditoriale libre sur la longueur du livre (zéro plafond/délai codé en dur)...');
  const {
    compterMotsTexte,
    compterMotsLivreNyx,
    normaliserPlanEditorialLivre,
    construireSommaireLivreNyx,
    construireMarkdownLivreNyx
  } = require('../nyx_config');
  assert(!subSrc.includes('INTERVALLE_ECRITURE_LIVRE_MS'), 'Aucun intervalle fixe codé en dur ne doit rester pour le livre');
  assert(!subSrc.includes('220 à 320 mots'), 'Aucune longueur de chapitre fixe codée en dur ne doit rester dans le prompt');
  assert(!subSrc.includes('.slice(0, 2400)'), 'Le texte du chapitre ne doit plus être tronqué à 2400 car.');
  assert(subSrc.includes('reflechirProgressionLivreNyx') && subSrc.includes('archiverLivreTermineNyx'), 'La réflexion éditoriale et l\'archivage de fin doivent être câblés');
  assert(subSrc.includes('prochainElanApresTs') && subSrc.includes('dernierChapitreTs'), 'La cadence choisie par Nyx doit être persistée dans Firebase');
  assert(!fs.readFileSync(path.join(rootDir, 'nyx_config.js'), 'utf8').includes('.slice(-MAX_CHAPITRES_LIVRE_NYX)'), 'Aucune troncature .slice(-MAX_CHAPITRES_LIVRE_NYX) ne doit subsister');

  const planTest = normaliserPlanEditorialLivre({
    intention_narrative: 'Explorer le deuil d une ville.',
    format_vise: 'roman resserré',
    longueur_estimee_chapitres: 19,
    justification_longueur: 'Assez pour tendre puis résoudre les trois mouvements.',
    arcs: ['Effondrement', 'Errance', 'Silence'],
    condition_de_fin: 'Quand la ville cesse de parler.'
  });
  assert.strictEqual(planTest.longueur_estimee_chapitres, 19);
  assert.strictEqual(normaliserPlanEditorialLivre({}).longueur_estimee_chapitres, null, 'Aucune estimation par défaut inventée en dur');

  const livreSample = { titre: 'La géométrie des décombres', genre: 'roman', statut: 'termine', bilan_final: 'Clôturé avec justesse.', plan_editorial: planTest, chapitres: repares };
  assert(compterMotsTexte('Un deux trois quatre') === 4);
  assert(compterMotsLivreNyx(livreSample) > 100);
  const som = construireSommaireLivreNyx(livreSample);
  assert(som.includes('Chapitre 1') && som.includes('Chapitre 18'));
  const mdOut = construireMarkdownLivreNyx(livreSample);
  assert(mdOut.includes('Livre achevé') && mdOut.includes('Bilan d\'autrice'));
  assert.strictEqual(extraireChapitresMarkdownLivre(mdOut, 'La géométrie des décombres').length, 18, 'Les métadonnées éditoriales ne doivent pas polluer le parsing des chapitres');

  console.log('🧪 [NYX CI] 14/21 — Aucune notification Telegram par chapitre (envoi uniquement une fois le livre achevé)...');
  assert(!subSrc.includes("`J'ai écrit le chapitre ${numChapitre} de mon livre"), 'Aucun besoin de communiquer ne doit être émis pour un chapitre intermédiaire');
  assert(!subSrc.includes('J\'ai écrit et envoyé mon livre "${titreLivre}" sur Telegram'), 'Un chapitre intermédiaire ne doit plus être annoncé comme envoyé sur Telegram');
  assert(subSrc.includes('if (livre.statut !== "termine")'), 'La livraison différée doit ignorer/nettoyer les livres non terminés');
  assert(subSrc.includes('etatLocal.livreNyx.statut === "termine"') && subSrc.includes('dernierLivreNotifieAt'), 'La volition ne doit plus notifier chaque chapitre en cours');
    assert(subSrc.includes('🏁 Livre achevé :'), 'La livraison finale de l\'œuvre achevée doit rester active');

  console.log('🧪 [NYX CI] 15/21 — Prévision de fin logique, arcs suivis, fils ouverts & ancrage de l\'intention d\'origine...');
  const {
    normaliserArcsLivreNyx,
    synthetiserTrajectoireLivreNyx
  } = require('../nyx_config');

  // 1. Conversion rétrocompatible des anciens arcs texte -> objets suivables
  const arcsLegacy = normaliserArcsLivreNyx(['Ouverture', 'Tournant', 'Chute']);
  assert.strictEqual(arcsLegacy.length, 3);
  assert.strictEqual(arcsLegacy[0].etat, 'a_faire');
  assert.strictEqual(arcsLegacy[2].nom, 'Chute');

  // 2. Intention d'origine préservée + calcul automatique fin prévue + historique des révisions
  const planInit = normaliserPlanEditorialLivre({
    intention_origine: 'Montrer une ville qui réapprend à se taire.',
    intention_narrative: 'Montrer une ville qui réapprend à se taire.',
    format_vise: 'roman court',
    chapitres_restants_estimes: 2,
    arcs: [
      { nom: 'Effondrement', etat: 'accompli', critere_fin: 'Le sol a cédé' },
      { nom: 'Écho', etat: 'en_cours', critere_fin: 'Les voix retombent' },
      { nom: 'Silence', etat: 'a_faire', critere_fin: 'Plus aucune tôle ne vibre' }
    ],
    fils_ouverts: ['Qui entretient encore la sirène ?', 'Que reste-t-il du carnet de rue ?'],
    resolution_prevue: 'La dernière sirène s éteint dans la neige.',
    image_finale_visee: 'Un balcon muet face au fleuve gelé.',
    condition_de_fin: 'Le silence revient sans menace.'
  }, null, 18, { nbChapitresEcrits: 18, ignorerHistoriqueRevision: true });

  assert.strictEqual(planInit.longueur_estimee_chapitres, 20, '18 écrits + 2 restants doit donner ~20 ch.');
  assert.strictEqual(planInit.fin_prevue.chapitre_fin_estime, 20);
  assert.strictEqual(planInit.fils_ouverts.length, 2);

  // Vérifie que l'intention d'origine ne dérive pas lors d'une révision ultérieure et que la révision de fin est journalisée
  const planRev = normaliserPlanEditorialLivre({
    intention_narrative: 'Pivot vers un épilogue plus sobre.',
    longueur_estimee_chapitres: 21,
    raison_revision_fin: 'La scène du fleuve demande un chapitre dédié.',
    arcs: [
      { nom: 'Effondrement', etat: 'accompli', critere_fin: 'Le sol a cédé' },
      { nom: 'Écho', etat: 'accompli', critere_fin: 'Les voix retombent' },
      { nom: 'Silence', etat: 'en_cours', critere_fin: 'Plus aucune tôle ne vibre' }
    ],
    fils_ouverts: ['Que reste-t-il du carnet de rue ?']
  }, planInit, 19, { nbChapitresEcrits: 19 });

  assert.strictEqual(planRev.intention_origine, 'Montrer une ville qui réapprend à se taire.', "L'intention d'origine doit rester ancrée");
  assert.strictEqual(planRev.longueur_estimee_chapitres, 21);
  assert.strictEqual(planRev.historique_revisions.length, 1);
  assert.strictEqual(planRev.historique_revisions[0].avant, 20);
  assert.strictEqual(planRev.historique_revisions[0].apres, 21);

  const trTest = synthetiserTrajectoireLivreNyx({ statut: 'en_cours', plan_editorial: planRev, chapitres: repares });
  assert.strictEqual(trTest.arcsTotal, 3);
  assert.strictEqual(trTest.arcsAccomplis, 2);
  assert.strictEqual(trTest.arcsEnCours, 1);
  assert.strictEqual(trTest.arcsAFaire, 0);
  assert.strictEqual(trTest.filsOuvertsCount, 1);
  assert.strictEqual(trTest.chapitreFinPrevu, 21);
  assert.strictEqual(trTest.chapitresRestantsPrevus, 3);
  assert.strictEqual(trTest.pretePourApprocheFinale, true);
  assert.strictEqual(trTest.tousArcsBoucles, false);
    assert(subSrc.includes('MIROIR FACTUEL DE TA TRAJECTOIRE') && subSrc.includes('raison_revision_fin'));

  console.log('🧪 [NYX CI] 16/21 — Moteur PDF livre (couverture, illustrations PNG/JPEG, accents, sommaire, bas de page, révision & audit)...');
  const {
    estBufferImagePdfCompatible,
    obtenirDimensionsImage,
    nettoyerTextePourPdf,
    decouperParagraphesChapitre,
    nomFichierPdfLivre,
    compterIllustrationsLivre,
    compilerPdfLivreNyx
  } = require('../nyx_livre_pdf');

  // PNG 1x1 valide (avec en-tête IHDR) pour tester le pipeline image PDFKit sans appel réseau
  const tinyPngBuf = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  assert.deepStrictEqual(estBufferImagePdfCompatible(tinyPngBuf), { ok: false, ext: '', mimeType: '' }, 'Un fichier < 128 octets doit être ignoré proprement');
  const fakePngLarge = Buffer.from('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', 'base64');
  assert.deepStrictEqual(estBufferImagePdfCompatible(fakePngLarge), { ok: true, ext: 'png', mimeType: 'image/png' });
  assert.deepStrictEqual(obtenirDimensionsImage(fakePngLarge), { width: 32, height: 32 });
  assert.strictEqual(estBufferImagePdfCompatible(Buffer.from('RIFF\x00\x00\x00\x00WEBP' + 'x'.repeat(160))).ok, false, 'WebP doit être rejeté avant PDFKit');

  assert.strictEqual(nettoyerTextePourPdf('L’œuvre — « été »… 🚀'), 'L’œuvre — « été »…');
  const parasTest = decouperParagraphesChapitre('Premier paragraphe.\n\n* * *\n\n**Deuxième** paragraphe.');
  assert.strictEqual(parasTest.length, 3);
  assert.strictEqual(parasTest[1].type, 'break');
  assert.strictEqual(parasTest[2].text, 'Deuxième paragraphe.');
  assert.strictEqual(nomFichierPdfLivre({ titre: 'La géométrie des décombres' }), 'la_geometrie_des_decombres.pdf');

  // Compile un vrai fichier PDF en mémoire via pdfkit (installé par npm install en CI GitHub Actions)
  const fsTmp = require('fs');
  const osTmp = require('os');
  const wsTest = fsTmp.mkdtempSync(path.join(osTmp.tmpdir(), 'nyx_pdf_ci_'));
  fsTmp.mkdirSync(path.join(wsTest, 'livre_illustrations'), { recursive: true });
  fsTmp.writeFileSync(path.join(wsTest, 'livre_illustrations', 'cover_test.png'), fakePngLarge);
  fsTmp.writeFileSync(path.join(wsTest, 'livre_illustrations', 'ch1_test.png'), fakePngLarge);

  const livrePdfTest = {
    titre: 'La géométrie des décombres',
    genre: 'roman',
    statut: 'termine',
    bilan_final: 'Une traversée des ruines achevée avec justesse.',
    couverture: { localFile: 'cover_test.png', mimeType: 'image/png' },
    verification_coherence: { score_coherence: 88, pret_pour_pdf_final: true },
    plan_editorial: {
      intention_origine: 'Réapprendre à écouter le silence après la chute.',
      format_vise: 'roman court',
      direction_artistique: 'ink and wash engraving'
    },
    chapitres: [
      {
        numero: 1,
        date: '29 décembre 2026',
        titre: 'Chapitre 1 : La tôle et le vent',
        texte: 'À l’aube, les poutres fendaient le brouillard. Personne ne parlait encore, mais le silence avait déjà une géométrie.\n\n* * *\n\nPlus bas, près du fleuve, l’œuvre trouvait son premier souffle.',
        idee_cle: 'Ouverture',
        illustration: { localFile: 'ch1_test.png', legende: 'La tôle face au brouillard.', mimeType: 'image/png' }
      },
      {
        numero: 2,
        date: '29 décembre 2026',
        titre: 'Chapitre 2 : Épilogue de neige',
        role_narratif: 'epilogue',
        texte: 'Quand la dernière sirène s’est tue, la ville n’a plus cherché à répondre. Elle a simplement existé.',
        idee_cle: 'Résolution'
      }
    ]
  };
  assert.strictEqual(compterIllustrationsLivre(livrePdfTest).total, 2);
  const resPdfCi = await compilerPdfLivreNyx(livrePdfTest, { workspaceDir: wsTest });
  assert(resPdfCi.pdfBuffer.slice(0, 5).toString('ascii') === '%PDF-', 'Le buffer généré doit être un vrai PDF (%PDF-)');
  assert(resPdfCi.pdfBuffer.length > 2000, `PDF trop petit (${resPdfCi.pdfBuffer.length} octets)`);
  assert(resPdfCi.pageCount >= 6, `Attendu au moins 6 pages (couv, garde, sommaire, ch1, ch2, fin), obtenu ${resPdfCi.pageCount}`);
  assert.strictEqual(resPdfCi.hasCover, true);
  assert.strictEqual(resPdfCi.nbIllustrations, 1);
  fsTmp.rmSync(wsTest, { recursive: true, force: true });

  assert(subSrc.includes('verifierCoherenceLivreNyx') && subSrc.includes('reviserChapitreLivreNyx') && subSrc.includes('genererEtSauvegarderIllustrationLivre'));
    assert(subSrc.includes('application/pdf') && ecSrc.includes('application/pdf'));

  console.log('🧪 [NYX CI] 17/21 — Optimisations de latence chat (cache sync 20s, SAS Groq-first/async, embedding non bloquant, timeouts Venice)...');
  const etatSrc = fs.readFileSync(path.join(rootDir, 'nyx_etat.js'), 'utf8');
  assert(etatSrc.includes('SYNC_CARNET_TTL_MS') && etatSrc.includes('_syncCarnetPromise'), 'synchroniserCarnetDepuisWorker doit être mis en cache avec déduplication');
  assert(etatSrc.includes('PIOCHAGE_PENSEE_TTL_MS'), 'piocherPenseePrete doit être mis en cache court');
  assert(etatSrc.includes('timeout: 5000'), "Le timeout d'embedding Google doit être plafonné à 5000 ms");
  assert(!ecSrc.includes('texteNet.length >= 40 || (getEtatProfond().emotions?.colere || 0) >= 4'), 'Le SAS ne doit plus bloquer tous les messages >= 40 car.');
  assert(ecSrc.indexOf('brut = await appelerGroq("Conscience silencieuse de Nyx."') < ecSrc.indexOf('const modSasVen = await choisirModeleVeniceChat();'), 'Le SAS interne doit tenter Groq avant Venice');
  assert(ecSrc.includes("fouillerMemoireVectorielle(texteNet, 'derive', 2).then("), 'La réminiscence associative ne doit plus bloquer la réponse principale');
  assert(llmSrc.includes("payload.tache !== 'interne'"), 'Les tâches internes ne doivent pas écraser moteurLlm (/relais)');
  assert(llmSrc.includes('timeoutMs = 12000') && llmSrc.includes('tempDiscussion, 12000, plafondTokens') && llmSrc.includes('tempDiscussion, 11000, plafondTokens'), 'Les timeouts de bascule chat Venice doivent être raccourcis');
    assert(llmSrc.includes('25000, plafondTokens'), 'Le mode code doit conserver son timeout étendu (25s)');

  console.log('🧪 [NYX CI] 18/21 — Mode Jarvis PC (boot greeting, parole proactive jarvis_speak, zéro injection shell, purge RAM)...');
  const { createMeshEngine } = require('../nyx_mesh');
  const meshTest = createMeshEngine({ nodeId: 'ci-cloud' });
  meshTest.registerNode({ nodeId: 'pc-ci', capabilities: ['jarvis_speak'], vramGo: 3 });
  assert(meshTest.trouverNoeudCapable('jarvis_speak')?.nodeId === 'pc-ci');
  const jSpk = meshTest.creerJob('jarvis_speak', { texte: 'Bonjour Doc.', audio: 'QUJDREVGR0hJ', source: 'ci' });
  const jClaim = meshTest.reclamerJob('pc-ci', ['jarvis_speak']);
  assert.strictEqual(jClaim?.id, jSpk.id);
  const jDone = meshTest.terminerJob(jSpk.id, { ok: true, result: { handledBy: 'pc-ci', type: 'jarvis_speak', spoke: true, mode: 'mp3_win' } });
  assert.strictEqual(jDone.payload.purgedFromRam, true, 'Le base64 audio doit être purgé de la RAM après lecture');
  assert.strictEqual(jDone.payload.audio, undefined);
  // Vérifie l'auto-restauration du nœud sur heartbeat après redémarrage Render
  const meshRestart = createMeshEngine({ nodeId: 'ci-cloud-2' });
  meshRestart.synchroniserDeltas([], 1, 'pc-reborn', { capabilities: ['jarvis_speak'], vramGo: 3 });
  assert.strictEqual(meshRestart.trouverNoeudCapable('jarvis_speak')?.nodeId, 'pc-reborn');

  const lnSrc = fs.readFileSync(path.join(rootDir, 'nyx_local_node.js'), 'utf8');
  assert(lnSrc.includes("'jarvis_speak'") && lnSrc.includes('chargerEnvLocal') && lnSrc.includes('demanderBonjourJarvis') && lnSrc.includes('parlerLocalement'));
  assert(lnSrc.includes('NYX_AUDIO_PATH') && lnSrc.includes('NYX_SPEAK_TEXT') && lnSrc.includes('windowsHide: true'), 'La lecture audio Windows doit passer par variables env sans fenêtre');
    assert(ecSrc.includes("app.post('/api/jarvis/boot'") && ecSrc.includes("app.post('/api/jarvis/speak'") && ecSrc.includes('COOLDOWN_BOOT_JARVIS_MS'));

  console.log('🧪 [NYX CI] 19/21 — Cockpit PC Bureau (/pc, /api/pc/*, proxy loopback sécurisé, zéro innerHTML)...');
  const pcHtmlPath = path.join(rootDir, 'public', 'pc.html');
  assert(fs.existsSync(pcHtmlPath), 'public/pc.html doit exister');
  const pcHtmlSrc = fs.readFileSync(pcHtmlPath, 'utf8');
  assert(!pcHtmlSrc.includes('innerHTML'), 'public/pc.html ne doit utiliser aucun innerHTML (anti-XSS)');
  const mPcScript = pcHtmlSrc.match(/<script>([\s\S]*?)<\/script>/i);
  assert(mPcScript, 'Bloc script absent dans public/pc.html');
  new vm.Script(mPcScript[1], { filename: 'public/pc.html' });

  assert(ecSrc.includes("app.get('/pc'") && ecSrc.includes("app.get('/api/pc/state'") && ecSrc.includes("app.get('/api/pc/ecg'") && ecSrc.includes("app.get('/api/pc/livre/pdf'") && ecSrc.includes("app.post('/api/pc/action'"));
  assert(ecSrc.includes("modeRequete === 'complet'") && ecSrc.includes("modeReponse: 'complet'"), '/api/voix doit supporter le mode complet optionnel pour le PC');
  const lnPcSrc = fs.readFileSync(path.join(rootDir, 'nyx_local_node.js'), 'utf8');
  assert(lnPcSrc.includes("srv.listen(PC_PORT, '127.0.0.1'") && lnPcSrc.includes('estHostLoopbackValide') && lnPcSrc.includes('estOriginLoopbackValide') && lnPcSrc.includes('PROXY_ALLOW_RX'));
    assert(fs.existsSync(path.join(rootDir, 'ouvrir_nyx_pc.bat')), 'ouvrir_nyx_pc.bat doit exister');

  console.log('🧪 [NYX CI] 20/21 — Contrôles son PC (bouton mute global, slider volume, stop parole, persistance Jarvis)...');
  assert(pcHtmlSrc.includes('btn-master-mute') && pcHtmlSrc.includes('vol-slider') && pcHtmlSrc.includes('btn-stop-speak'), 'Barre audio (mute/volume/stop) requise dans public/pc.html');
  assert(pcHtmlSrc.includes('setMasterMute') && pcHtmlSrc.includes('setMasterVolume') && pcHtmlSrc.includes('createGain'), 'Gestion dynamique mute/volume GainNode requise');
    assert(lnPcSrc.includes("pathname === '/api/local/audio'") && lnPcSrc.includes("pathname === '/api/local/stop-audio'") && lnPcSrc.includes('NYX_AUDIO_VOLUME') && lnPcSrc.includes('nyx_audio_prefs.json'), 'Routes locales volume/stop et persistance requises dans nyx_local_node.js');

  console.log('🧪 [NYX CI] 21/21 — Avatar Nyx Live WebGL (fond séparé, regard souris, tête 3D, sourcils, tresses, lip-sync, LED, clignement)...');
  assert(pcHtmlSrc.includes('NYX_RIG') && pcHtmlSrc.includes('initWebGLRig') && pcHtmlSrc.includes('uHeadYaw') && pcHtmlSrc.includes('uGaze') && pcHtmlSrc.includes('uBrowLift') && pcHtmlSrc.includes('uMouthOpen') && pcHtmlSrc.includes('uLedPhase'), 'Shader WebGL Live Nyx complet requis dans public/pc.html');
  assert(pcHtmlSrc.includes('nyx-fx-overlay') && pcHtmlSrc.includes('btn-avatar-demo') && pcHtmlSrc.includes('btn-avatar-expand') && pcHtmlSrc.includes('fallback2dCtx'), 'Overlay FX, boutons Démo/Agrandir et fallback Canvas 2D requis');

  console.log(`✅ [NYX CI] TOUS LES TESTS SONT AU VERT (${jsFiles.length} modules racine vérifiés, score immunité ${rap.score}/100).`);
}

run().catch((err) => {
  console.error('❌ [NYX CI ÉCHEC] :', err);
  process.exit(1);
});
