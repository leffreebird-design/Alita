// ============================================================================
// NYX CI CHECK — SUITE DE TESTS AUTOMATIQUES SANS APPEL API EXTERNE (0 €)
// Vérifie à chaque push GitHub : syntaxe, 21 contrats d'exports, 0 cycle,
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
  console.log('🧪 [NYX CI] 1/15 — Vérification syntaxique vm.Script de tous les fichiers .js...');
  const jsFiles = fs.readdirSync(rootDir).filter(f => f.endsWith('.js')).sort();
  assert(jsFiles.length >= 25, `Attendu >= 25 modules .js à la racine, trouvé ${jsFiles.length}`);
  for (const f of jsFiles) {
    const code = fs.readFileSync(path.join(rootDir, f), 'utf8');
    new vm.Script(code, { filename: f });
  }

  console.log("🧪 [NYX CI] 2/15 — Contrats d'exports, chargement runtime & absence de cycles (nyx_immunite)...");
  const imm = require('../nyx_immunite');
  const { pulserCoeur } = require('../nyx_coeur');
  const etatMock = { emotions: { affection: 80, curiosite: 75, energie: 85, colere: 0 }, coeur: null };
  const pulse = pulserCoeur(etatMock, { source: 'ci_boot' });
  assert.strictEqual(pulse.bloque, false, 'pulserCoeur initial ne doit pas bloquer');
  const rap = imm.verifierSysteme({ rootDir, etat: etatMock, inclureLoadTest: true });
  assert.strictEqual(rap.ok, true, `Erreurs critiques immunité : ${rap.erreursCritiques.join(' | ')}`);
  assert.strictEqual(rap.cycles.length, 0, `Cycles détectés : ${rap.cycles.join(' | ')}`);
  assert(rap.score >= 94, `Score immunité insuffisant : ${rap.score}/100`);

  console.log('🧪 [NYX CI] 3/15 — Isolation du terminal Linux & liste blanche env (nyx_terminal)...');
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

  console.log('🧪 [NYX CI] 4/15 — Masquage anti-fuite de clés API (nyx_config)...');
  const { masquerSecretsDansTexte } = require('../nyx_config');
  const leakSample = 'Voici sk-or-v1-abcdefghijklmnopqrstuvwxyz1234567890 et gsk_abcdefghijklmnopqrstuvwxyz123456';
  const masked = masquerSecretsDansTexte(leakSample);
  assert(!masked.includes('sk-or-v1-'), 'Clé sk-or-v1 non masquée');
  assert(!masked.includes('gsk_'), 'Clé gsk_ non masquée');

  console.log('🧪 [NYX CI] 5/15 — Verrouillage HITL GitHub par bouton & explication claire (nyx_github)...');
  const gh = require('../nyx_github');
  assert.strictEqual(gh.verifierExplicationClaireGitHub('fix').valide, false, 'Explication vague doit être rejetée');
  assert.strictEqual(
    gh.verifierExplicationClaireGitHub('Ajout du connecteur de sauvegarde automatique avant commit pour permettre un retour arrière sûr.').valide,
    true
  );
  await assert.rejects(() => gh.executerPushValide(''), /bouton/i, 'executerPushValide sans ID bouton doit refuser');

  console.log('🧪 [NYX CI] 6/15 — Commandes Telegram /aide, /immunite et /diag (nyx_commandes)...');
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

  console.log('🧪 [NYX CI] 7/15 — Continuité mémoire, nettoyage timers/télémétrie & Markdown Telegram...');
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

  console.log('🧪 [NYX CI] 8/15 — Rythme anti-pavé non destructif, réserve de suite (/suite) & condensation slice(10)...');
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

  console.log('🧪 [NYX CI] 9/15 — Cœur qualitatif, anti-spam [ECG_COEUR], /coeur reset & audit 0/100 rejeté...');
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

  console.log('🧪 [NYX CI] 10/15 — Génération d\'images Venice (no-400-ban, no moderation:low, MIME auto, zéro rigidité)...');
  const { detecterFormatImageBuffer } = require('../atelier');
  const { encapsulerContenuExterne } = require('../nyx_llm');
  assert(encapsulerContenuExterne('hello', 'web').includes('<donnees_externes source="web">'), 'encapsulerContenuExterne doit fonctionner');
  assert.deepStrictEqual(detecterFormatImageBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), { ext: 'png', mimeType: 'image/png' });
  assert.deepStrictEqual(detecterFormatImageBuffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), { ext: 'jpg', mimeType: 'image/jpeg' });
  assert(!llmSrc.includes('moderation: "low"') && llmSrc.includes('candidats.slice(0, 5)') && llmSrc.includes('estRaisonRetraitDefinitive'));
    assert(!llmSrc.includes('LOI DE PRIMAUTÉ ABSOLUE') && !llmSrc.includes('detecterRefusCorpoLlm') && !ecSrc.includes('detecterRefusCorpoLlm'));

  console.log('🧪 [NYX CI] 11/15 — Priorité n°1 Gemini de chez Venice AI (auto-discovery, chat, SAS & code)...');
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

  console.log('🧪 [NYX CI] 12/15 — Livre de Nyx au-delà de 15 chapitres (fin du bug Chapitre 16 figé & restauration Markdown)...');
  const {
    extraireChapitresMarkdownLivre,
    normaliserChapitresLivreNyx,
    prochainNumeroChapitreLivre
  } = require('../nyx_config');
  assert(!subSrc.includes('chapObj].slice(-15)'), 'Le plafond destructif .slice(-15) sur livre.chapitres doit être supprimé');
  assert(subSrc.includes('prochainNumeroChapitreLivre(livre)'), 'ecrireChapitreLivreNyx doit utiliser prochainNumeroChapitreLivre');

  const mdSnap15 = '# La géométrie des décombres\n_roman_\n\n' + Array.from({ length: 15 }, (_, k) =>
    `## Chapitre ${k + 1} : Acte ${k + 1}\n*25/12/2026*\n\nTexte intégral et distinct du chapitre numéro ${k + 1} avec assez de longueur pour être valide.`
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

  console.log('🧪 [NYX CI] 13/15 — Réflexion éditoriale libre sur la longueur du livre (zéro plafond/délai codé en dur)...');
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

  console.log('🧪 [NYX CI] 14/15 — Aucune notification Telegram par chapitre (envoi uniquement une fois le livre achevé)...');
  assert(!subSrc.includes("`J'ai écrit le chapitre ${numChapitre} de mon livre"), 'Aucun besoin de communiquer ne doit être émis pour un chapitre intermédiaire');
  assert(!subSrc.includes('J\'ai écrit et envoyé mon livre "${titreLivre}" sur Telegram'), 'Un chapitre intermédiaire ne doit plus être annoncé comme envoyé sur Telegram');
  assert(subSrc.includes('if (livre.statut !== "termine")'), 'La livraison différée doit ignorer/nettoyer les livres non terminés');
  assert(subSrc.includes('etatLocal.livreNyx.statut === "termine"') && subSrc.includes('dernierLivreNotifieAt'), 'La volition ne doit plus notifier chaque chapitre en cours');
    assert(subSrc.includes('🏁 Livre achevé :'), 'La livraison finale de l\'œuvre achevée doit rester active');

  console.log('🧪 [NYX CI] 15/15 — Prévision de fin logique, arcs suivis, fils ouverts & ancrage de l\'intention d\'origine...');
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

  console.log(`✅ [NYX CI] TOUS LES TESTS SONT AU VERT (${jsFiles.length} modules racine vérifiés, score immunité ${rap.score}/100).`);
}

run().catch((err) => {
  console.error('❌ [NYX CI ÉCHEC] :', err);
  process.exit(1);
});
