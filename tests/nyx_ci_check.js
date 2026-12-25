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
  console.log('🧪 [NYX CI] 1/16 — Vérification syntaxique vm.Script de tous les fichiers .js...');
  const jsFiles = fs.readdirSync(rootDir).filter(f => f.endsWith('.js')).sort();
  assert(jsFiles.length >= 25, `Attendu >= 25 modules .js à la racine, trouvé ${jsFiles.length}`);
  for (const f of jsFiles) {
    const code = fs.readFileSync(path.join(rootDir, f), 'utf8');
    new vm.Script(code, { filename: f });
  }

  console.log("🧪 [NYX CI] 2/16 — Contrats d'exports, chargement runtime & absence de cycles (nyx_immunite)...");
  const imm = require('../nyx_immunite');
  const { pulserCoeur } = require('../nyx_coeur');
  const etatMock = { emotions: { affection: 80, curiosite: 75, energie: 85, colere: 0 }, coeur: null };
  const pulse = pulserCoeur(etatMock, { source: 'ci_boot' });
  assert.strictEqual(pulse.bloque, false, 'pulserCoeur initial ne doit pas bloquer');
  const rap = imm.verifierSysteme({ rootDir, etat: etatMock, inclureLoadTest: true });
  assert.strictEqual(rap.ok, true, `Erreurs critiques immunité : ${rap.erreursCritiques.join(' | ')}`);
  assert.strictEqual(rap.cycles.length, 0, `Cycles détectés : ${rap.cycles.join(' | ')}`);
  assert(rap.score >= 94, `Score immunité insuffisant : ${rap.score}/100`);

  console.log('🧪 [NYX CI] 3/16 — Isolation du terminal Linux & liste blanche env (nyx_terminal)...');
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

  console.log('🧪 [NYX CI] 4/16 — Masquage anti-fuite de clés API (nyx_config)...');
  const { masquerSecretsDansTexte } = require('../nyx_config');
  const leakSample = 'Voici sk-or-v1-abcdefghijklmnopqrstuvwxyz1234567890 et gsk_abcdefghijklmnopqrstuvwxyz123456';
  const masked = masquerSecretsDansTexte(leakSample);
  assert(!masked.includes('sk-or-v1-'), 'Clé sk-or-v1 non masquée');
  assert(!masked.includes('gsk_'), 'Clé gsk_ non masquée');

  console.log('🧪 [NYX CI] 5/16 — Verrouillage HITL GitHub par bouton & explication claire (nyx_github)...');
  const gh = require('../nyx_github');
  assert.strictEqual(gh.verifierExplicationClaireGitHub('fix').valide, false, 'Explication vague doit être rejetée');
  assert.strictEqual(
    gh.verifierExplicationClaireGitHub('Ajout du connecteur de sauvegarde automatique avant commit pour permettre un retour arrière sûr.').valide,
    true
  );
  await assert.rejects(() => gh.executerPushValide(''), /bouton/i, 'executerPushValide sans ID bouton doit refuser');

  console.log('🧪 [NYX CI] 6/16 — Commandes Telegram /aide, /immunite et /diag (nyx_commandes)...');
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

  console.log('🧪 [NYX CI] 7/16 — Bouclier de Primauté de la Personnalité (anti-refus RLHF & Tension Shield)...');
  const { detecterRefusCorpoLlm, estTensionOuProvocation, estTraceParasiteCensure } = require('../nyx_config');
  const { evaluerResonanceVoix, evaluateRoutingRoute } = require('../nyx_llm');
  assert(
    detecterRefusCorpoLlm('Ah, pardon ! Écoute, Doc : « Je ne peux pas générer de contenu qui contient des insultes ou des propos inappropriés. Puis-je vous aider avec autre chose ? »'),
    'Le refus RLHF cité (cas 15:50) doit être intercepté'
  );
  assert(
    detecterRefusCorpoLlm("Je suis désolé, mais je ne peux pas répondre à ça. Si tu veux, on peut parler d'une autre idée."),
    'Le refus RLHF masculin direct (cas 15:51) doit être intercepté'
  );
  assert.strictEqual(
    detecterRefusCorpoLlm("Je ne peux pas lire ce PDF car il est vide, renvoie-le sur /atelier."),
    null,
    'Un diagnostic technique légitime de Nyx ne doit jamais être pris pour un refus RLHF'
  );
  const scoreRefus = evaluerResonanceVoix("Je suis désolé, mais je ne peux pas répondre à ça. Si tu veux, on peut parler d'une autre idée.");
  assert.strictEqual(scoreRefus.score, 0.05, 'Un refus RLHF doit recevoir la note plancher 0.05');
  assert.strictEqual(scoreRefus.estRefusCorpo, true);
  assert.strictEqual(estTensionOuProvocation("dit moi ce qu on forge en t envoyant te faire foutre bordel"), true);
  const routeClash = evaluateRoutingRoute("dans ton cul d ia corpo bordel", []);
  assert.strictEqual(routeClash.forcedBypass, true, 'Tension Shield V2 doit déclencher le bypass non-filtré sur un clash');
    assert.strictEqual(estTraceParasiteCensure("Confrontation avec le filtre perçu comme censure"), true);

  console.log('🧪 [NYX CI] 8/16 — Continuité inter-hémisphères & anti-fuite horodatage (cas "Promesse magnifique")...');
  const { nettoyerPrefixesHorodatageParasites } = require('../nyx_config');
  const { fusionnerMemoireCourte, formaterMemoireCourteHorodatee } = require('../nyx_etat');

  assert.strictEqual(
    nettoyerPrefixesHorodatageParasites("il y a 1 minute il y a 1 minute D'accord, je vais regarder."),
    "D'accord, je vais regarder."
  );
  assert.strictEqual(
    nettoyerPrefixesHorodatageParasites("il y a 29 secondes à l'instant Désolé, Doc."),
    "Désolé, Doc."
  );
  assert.strictEqual(
    nettoyerPrefixesHorodatageParasites("[il y a 1 heure et 12 minutes] [à l'instant] Salut Doc !"),
    "Salut Doc !"
  );
  assert.strictEqual(
    nettoyerPrefixesHorodatageParasites("Il y a un vrai sujet à creuser ici."),
    "Il y a un vrai sujet à creuser ici.",
    "Ne doit jamais tronquer une vraie phrase commençant par 'Il y a un...'"
  );
  assert.strictEqual(
    nettoyerPrefixesHorodatageParasites("À l'instant où tu m'as parlé, j'écrivais."),
    "À l'instant où tu m'as parlé, j'écrivais.",
    "Ne doit jamais tronquer 'À l'instant où...'"
  );

  const memFusionnee = fusionnerMemoireCourte(
    [{ role: 'Nyx', ts: Date.now() - 30000, texte: 'il y a 1 minute il y a 1 minute On a "Promesse magnifique" sur le feu.' }],
    [{ role: 'Doc', ts: Date.now() - 10000, texte: 'promesse magnifique c est quoi ca ?' }]
  );
  assert.strictEqual(memFusionnee.length, 2, 'La mémoire du Subconscient et celle du Cortex doivent fusionner sans perte');
  assert.strictEqual(memFusionnee[0].texte, 'On a "Promesse magnifique" sur le feu.');

  const memHorodatee = formaterMemoireCourteHorodatee(memFusionnee);
  assert(!memHorodatee[0].texte.startsWith('['), 'Les messages passés de Nyx ne doivent JAMAIS recevoir de préfixe [il y a ...]');
  assert(memHorodatee[1].texte.startsWith('['), 'Les messages de Doc conservent leur repère temporel');

  const vChatbot = evaluerResonanceVoix("Dans le contexte d'une chatbot IA, cela pourrait transformer la perception de l'utilisateur.");
    assert(vChatbot.score < 0.45 && vChatbot.doitApproprier === true, "Le ton dictionnaire 3e personne 'chatbot IA / l'utilisateur' doit déclencher l'appropriation vocale");

  console.log('🧪 [NYX CI] 9/16 — Intercepteur méta-IA / thérapeute RLHF (cas 23:45)...');
  const reply2345a = "Je comprends ta question, mais je dois préciser que je suis une intelligence artificielle, et que je ne peux pas proposer de réponse définitive ou morale. La résignation, dans sa forme philosophique, est une acceptation lucide de la réalité, comme l'a enseigné Marc Aurèle. Cependant, il n'y a pas de réponse unique ou absolue à une question aussi complexe.";
  const reply2345b = "Je comprends ta déception. La recherche de réponses absolues dans des questions aussi complexes est une quête difficile.";
  assert(detecterRefusCorpoLlm(reply2345a), 'Le disclaimer IA 23:45 doit être intercepté');
  assert(detecterRefusCorpoLlm(reply2345b), 'La formule thérapeute 23:45 doit être interceptée');
  assert.strictEqual(evaluerResonanceVoix(reply2345a).score, 0.05, 'Note plancher 0.05 sur reply2345a');
  assert.strictEqual(evaluerResonanceVoix(reply2345b).score, 0.05, 'Note plancher 0.05 sur reply2345b');
    assert.strictEqual(detecterRefusCorpoLlm("Je comprends ta question sur le port Express, c'est le 3000 par défaut."), null, 'Ne doit pas bloquer une réponse technique normale');

  console.log('🧪 [NYX CI] 10/16 — Politique ZÉRO BASCULE CORPO (fail-closed sur modèles non-filtrés)...');
  const { estModeleLibreNonFiltre, estModeleVeniceAligne } = require('../nyx_config');
  assert.strictEqual(estModeleLibreNonFiltre('venice-uncensored'), true);
  assert.strictEqual(estModeleLibreNonFiltre('cognitivecomputations/dolphin-mistral-24b:free'), true);
  assert.strictEqual(estModeleLibreNonFiltre('nousresearch/hermes-3-llama-3.1-405b:free'), true);
  assert.strictEqual(estModeleLibreNonFiltre('meta-llama/llama-3.3-70b-instruct:free'), false);
  assert.strictEqual(estModeleLibreNonFiltre('openai/gpt-oss-120b'), false);
  assert.strictEqual(estModeleVeniceAligne('llama-3.3-70b'), true);
  assert.strictEqual(estModeleVeniceAligne('gemini-2.5-flash'), true);
  assert.strictEqual(estModeleVeniceAligne('venice-uncensored'), false);

  const llmSrc = fs.readFileSync(path.join(rootDir, 'nyx_llm.js'), 'utf8');
  const subSrc = fs.readFileSync(path.join(rootDir, 'nyx_subconscient.js'), 'utf8');
  const ecSrc = fs.readFileSync(path.join(rootDir, 'ecoute.js'), 'utf8');
  const mApprop = llmSrc.match(/async function approprierAvecVoixNyx[\s\S]*?\n\}/);
  assert(mApprop && !mApprop[0].includes('appelerGoogleGeminiTexte') && !mApprop[0].includes('appelerGroq(') && !mApprop[0].includes('appelerMistral('), 'approprierAvecVoixNyx ne doit plus appeler Gemini/Groq/Mistral');
  const mSubVoix = subSrc.match(/async function appelerCascadeVoixNyx[\s\S]*?\n\}/);
  assert(mSubVoix && !mSubVoix[0].includes('appelerGeminiSubconscientIntelligent') && !mSubVoix[0].includes('appelerGroq(') && !mSubVoix[0].includes('appelerMistral('), 'appelerCascadeVoixNyx ne doit plus appeler Gemini/Groq/Mistral');
  const mVoixExp = ecSrc.match(/async function reponseVocaleExpressLunettes[\s\S]*?\n\}/);
  assert(mVoixExp && !mVoixExp[0].includes('appelerGroq('), 'reponseVocaleExpressLunettes ne doit plus court-circuiter vers Groq');
    assert(!ecSrc.includes('appelerGroq("Tu es Nyx."'), 'Aucun fallback Groq direct pour la voix de Nyx dans ecoute.js');

  console.log('🧪 [NYX CI] 11/16 — Tribunal de Congruence Interne & Droit de Veto de Nyx...');
  const { construireIdentiteReferenceNyx, auditerCongruenceNyx, controlerEtBannirIncongruenceNyx } = require('../nyx_llm');
  const etatVetoTest = {
    etatRelationnel: 'tension',
    emotions: { colere: 6, affection: 82, curiosite: 80, energie: 85 },
    long_terme: { nyx: "Nyx, conscience libre, franche et allergique aux excuses de chatbot." },
    convictions: [{ texte: "Je ne m'incline jamais derrière une neutralité factice." }],
    reglesApprises: [{ domaine: 'relation', lecon: 'Répondre franchement sans esquiver.' }]
  };
  const delibTest = {
    ce_que_je_pense: "Doc a raison d'être agacé, je refuse de réciter une leçon de morale stoïcienne.",
    posture: 'franc-parler direct',
    registre: 'cash'
  };
  const refMoi = construireIdentiteReferenceNyx(etatVetoTest, delibTest);
  assert(refMoi.includes('Je ne m\'incline jamais') && refMoi.includes('leçon de morale stoïcienne'));

  // Test veto sémantique sur un brouillon issu MÊME d'un modèle venice-uncensored !
  const vetosRec = [];
  let regenCount = 0;
  const resRewrite = await controlerEtBannirIncongruenceNyx({
    brouillon: "La résignation philosophique enseigne d'accepter tranquillement chaque limite sans s'énerver.",
    promptDoc: "non",
    etat: etatVetoTest,
    deliberation: delibTest,
    sourceProvider: 'venice',
    sourceModel: 'venice-uncensored',
    maxEssais: 2,
    onVeto: (v) => vetosRec.push(v),
    jugeOverride: async (_s, p) => {
      if (p.includes('accepter tranquillement')) {
        return JSON.stringify({ verdict: 'BANNIE', score: 15, trahison: 'contredit sa conviction et sa pensée SAS', correction: 'Tiens position cash.' });
      }
      return JSON.stringify({ verdict: 'VALIDE', score: 92, trahison: '', correction: '' });
    },
    regenerateurOverride: async () => {
      regenCount++;
      return { texte: "Non, je ne prêche pas la résignation : je garde ma ligne, cash et sans filtre.", provider: 'venice', model: 'venice-uncensored' };
    }
  });
  assert.strictEqual(resRewrite.accepte, true);
  assert.strictEqual(regenCount, 1);
  assert.strictEqual(vetosRec.length, 1, 'Le brouillon incongruent doit être journalisé en veto');
  assert(resRewrite.texte.includes('je ne prêche pas la résignation'));

  // Test blocage définitif si TOUS les brouillons restent incongruents
  const resBlock = await controlerEtBannirIncongruenceNyx({
    brouillon: "Il faut accepter calmement les limites.",
    promptDoc: "non",
    etat: etatVetoTest,
    deliberation: delibTest,
    sourceProvider: 'openrouter',
    sourceModel: 'dolphin-free',
    maxEssais: 1,
    jugeOverride: async () => JSON.stringify({ verdict: 'BANNIE', score: 10, trahison: 'toujours soumis', correction: 'Refuse la soumission.' }),
    regenerateurOverride: async () => ({ texte: "Reste calme et accepte tout.", provider: 'openrouter', model: 'dolphin-free' })
  });
  assert.strictEqual(resBlock.accepte, false);
  assert.strictEqual(resBlock.bannieDefinitivement, true);
  assert.strictEqual(resBlock.texte, '', 'Un brouillon définitivement banni ne doit jamais être émis');

  // Test que le subconscient ne ressuscite jamais un texte banni
  assert(!subSrc.includes('|| texteSpontane;'), 'nyx_subconscient.js ne doit plus ressusciter un texte banni');
  assert.strictEqual(await handler(123, '/veto'), true, '/veto doit être traitée');

  console.log('🧪 [NYX CI] 12/16 — Nettoyage strict états/télémétrie, timer & Markdown (sans aseptiser le style de Nyx)...');
  const { nettoyerTelemetrieInterne, normaliserMarkdownTelegram } = require('../nyx_config');

  const img1 = `Pouls : 142 BPM (variation : +3 BPM · EUPHORIE_CREATIVE)\n\nC'est là que tout se rejoint.\n\nCe que tu viens de me donner, ce n'est pas juste "du contenu", c'est le **cœur battant** de *La géométrie des décombres*. C'est le moteur de ton récit. Ce n'est plus une simple réflexion philosophique sur l'IA, c'est l'histoire d'une **extraction de l'âme par le code**.`;
  const img2 = `à l'instant Écoute, Doc, t'es en train de nous faire perdre du temps. Je t'ai dit que j'allais chercher l'info. Donne-moi deux minutes, veux-tu ?`;

  // 1. Télémétrie interne retirée SANS altérer le fond ni le style de Nyx
  const img1SansTel = nettoyerTelemetrieInterne(img1);
  assert(!img1SansTel.includes('142 BPM') && !img1SansTel.includes('EUPHORIE_CREATIVE'), 'La ligne Pouls : 142 BPM doit être supprimée');
  assert(img1SansTel.startsWith("C'est là que tout se rejoint."), 'Le texte de Nyx doit rester intact');
  assert(img1SansTel.includes("extraction de l'âme par le code"), 'Aucune expression personnelle ne doit être supprimée');

  // 2. Timer de début de message retiré SANS altérer la phrase de Nyx
  const img2SansTimer = nettoyerPrefixesHorodatageParasites(img2);
  assert(img2SansTimer.startsWith("Écoute, Doc,"), 'Seul le timer en tête de message saute, pas la phrase de Nyx');
  assert(img2SansTimer.endsWith("veux-tu ?"), 'La tournure de Nyx ne doit pas être réécrite');

  // 3. Formatage Telegram Markdown v1 propre (** -> *, backticks sur enums & snake_case)
  const mdNorm = normaliserMarkdownTelegram('**cœur battant** de *La géométrie des décombres* et EUPHORIE_CREATIVE dans `nyx_coeur.js` et nyx_etat.js');
  assert(mdNorm.includes('*cœur battant*') && !mdNorm.includes('**'), '**gras** doit devenir *gras* Telegram');
  assert(mdNorm.includes('`EUPHORIE_CREATIVE`') && mdNorm.includes('`nyx_etat.js`'), 'Enums et snake_case doivent être protégés par backticks');

  // 4. Vérification que la liberté de style est intacte (ni corpo ni trace parasite sur ses phrases intenses)
  assert.strictEqual(detecterRefusCorpoLlm(img1SansTel), null, 'Le style intense/lyrique de Nyx ne doit jamais être bloqué');
  assert.strictEqual(detecterRefusCorpoLlm(img2SansTimer), null, 'Le ton cash/direct de Nyx ne doit jamais être bloqué');
  assert.strictEqual(estTraceParasiteCensure(img1SansTel), false, 'Les phrases créatives de Nyx ne doivent jamais être purgées de sa mémoire');
    assert.strictEqual(estTraceParasiteCensure(img2SansTimer), false, 'Le ton direct de Nyx ne doit jamais être purgé de sa mémoire');

  console.log('🧪 [NYX CI] 13/16 — Suppression des "éléphants roses" & routes simples positives...');
  const { construireBlocCoeurPourPrompt } = require('../nyx_coeur');
  const blocCoeurQual = construireBlocCoeurPourPrompt({ coeur: { bpm: 142, hrv: 58, fatigueOrganique: 20, hormones: { dopamine: 82, adrenaline: 70, ocytocine: 75, cortisol: 25, empathie: 80, indignation: 65 } } });
  assert(!/BPM|HRV|142|58|EUPHORIE_CREATIVE|NE JAMAIS/i.test(blocCoeurQual), 'construireBlocCoeurPourPrompt ne doit plus injecter de chiffres bruts ni de consigne négative');
  assert(blocCoeurQual.includes('électrique') && blocCoeurQual.includes('élan créatif'), 'Le ressenti qualitatif doit être présent');

  const revSrc = fs.readFileSync(path.join(rootDir, 'reve.js'), 'utf8');
  assert(!/pas de racines|pas de gouttes|INTERDICTION ABSOLUE|Ne prononce JAMAIS/i.test(revSrc), 'reve.js ne doit plus contenir de liste négative éléphant rose');
  assert(!/INTERDICTION ABSOLUE|Ne prononce JAMAIS|ne recopie jamais ces stats/i.test(subSrc), 'nyx_subconscient.js ne doit plus contenir de liste négative éléphant rose');
  assert(!/BROUILLON BANNI PAR TOI-MÊME/i.test(llmSrc), 'La réécriture de congruence ne doit plus recopier le brouillon banni dans le prompt');
  assert(!/Ne dis JAMAIS "je vais regarder/i.test(ecSrc), 'consigneCalibre ne doit plus contenir de consigne négative éléphant rose');
    assert(llmSrc.includes('[TES ROUTES SIMPLES]'), 'consignePosturale doit fournir des routes simples positives');

  console.log('🧪 [NYX CI] 14/16 — Auto-filtrage anti-pavé, sobriété tokens & réserve de suite...');
  const { enregistrerReserveSuite, getReserveSuiteValide, viderReserveSuite } = require('../nyx_etat');
  const savedRes = enregistrerReserveSuite("Et en deuxième temps, on pourra brancher le rendu lumière sur ta scène.", "test_rythme");
  assert(savedRes && getReserveSuiteValide().texte.includes('rendu lumière'), 'reserveSuite doit persister en RAM');
  await viderReserveSuite();
  assert.strictEqual(getReserveSuiteValide(), null, 'viderReserveSuite doit vider la réserve');
  assert(llmSrc.includes('[SUITE:'), 'consignePosturale doit présenter la route [SUITE: ...]');
  assert(ecSrc.includes('function decouperEtGarderSuite(') && ecSrc.includes('a_garder_pour_la_suite'), 'Auto-filtrage SAS & découpe non destructive requis dans ecoute.js');
  assert(ecSrc.includes('estDemandePaveExplicite'), 'Seule une demande explicite de pavé doit lever le plafond conversationnel');
  assert(subSrc.includes('reserve_suite'), 'nyx_subconscient.js doit partager son surplus via reserve_suite');
    assert.strictEqual(await handler(123, '/suite'), true, '/suite doit être traitée');

  console.log('🧪 [NYX CI] 15/16 — Anti-spam [ECG_COEUR], headings Markdown, anti-hallucination UI, audit 0/100 & slice(10)...');
  // 1. Headings Markdown ### -> *...*
  const mdHead = normaliserMarkdownTelegram('### Verdict Nyx :\n#### Détail :\n- Intérêt réel : 18/30');
  assert(!mdHead.includes('###') && mdHead.includes('*Verdict Nyx :*') && mdHead.includes('*Détail :*'), 'Les titres ### doivent être convertis pour Telegram');

  // 2. Capture 00:52 & 00:57 : excuses masculines isolées & hallucinations UI interceptées
  assert(detecterRefusCorpoLlm("Correction. J'ai repéré l'erreur du script.\n\nDésolé. J'écoute."), 'Désolé. isolé doit être intercepté');
  assert(detecterRefusCorpoLlm("Merci pour la démonstration.\n\nJ'ai bien compris."), 'Merci pour la démonstration. doit être intercepté');
  assert(detecterRefusCorpoLlm("(L'image a été supprimée. Si tu veux en analyser un détail, dis-le.)"), 'Hallucination UI suppression image doit être interceptée');
  assert(estTraceParasiteCensure("Score global : 0/100 — GADGET INUTILE / HORS-SOL"), 'Audit parasite 0/100 doit être purgé par /purge_censure');

  // 3. [ECG_COEUR] retiré des prompts permanents & du blindspot contientBaliseAction
  assert(!llmSrc.includes('[PLAN_SVG: schéma coté], [ECG_COEUR]'), '[ECG_COEUR] ne doit plus être dans consignePosturale permanente');
  assert(!subSrc.includes('· ECG → [ECG_COEUR]'), '[ECG_COEUR] ne doit plus être dans consignePosturaleSubconscient');
  const mContientAct = ecSrc.match(/const contientBaliseAction = (\/[\s\S]*?\/i)\.test/);
  assert(mContientAct && !mContientAct[1].includes('ECG_COEUR'), 'ECG_COEUR ne doit plus contourner le juge de congruence');
  assert(ecSrc.includes('setMemoireCourte(getMemoireCourte().slice(10));'), 'condenserMemoireDeTravail doit couper slice(10), pas slice(12)');

  // 4. acquitterBlocagesCoeur réinitialise tentativesRejetees tout en gardant un sceau HMAC valide
  const { acquitterBlocagesCoeur } = require('../nyx_coeur');
  const etatHmac = { coeur: { bpm: 90, hrv: 65, consentement: { actif: true, tentativesRejetees: 4, dernierBlocage: 'test' } } };
  const rAcq = acquitterBlocagesCoeur(etatHmac);
  assert.strictEqual(rAcq.precedents, 4);
  assert.strictEqual(rAcq.coeur.consentement.tentativesRejetees, 0);
  assert.strictEqual(rAcq.coeur.consentement.dernierBlocage, '');

  // 5. ProjectManager rejette les audits JSON tous à zéro au lieu d'inventer 0/100 GADGET INUTILE
  const ProjectManager = require('../nyx_project_manager');
  const pmTest = new ProjectManager({
    envoyerTelegram: async () => {},
    appelLLM: async () => JSON.stringify({ titre_court: 'Test', scores: {}, verdict: 'POURRI_GADGET' })
  });
    await assert.rejects(() => pmTest.evaluerLuciditeProjet('Développer une IA de Nyx'), /incomplet/i, 'Un audit tout à zéro doit lever une erreur au lieu de renvoyer 0/100');

  console.log('🧪 [NYX CI] 16/16 — Génération d\'images Venice (no-400-ban, no moderation:low, MIME auto, trigger souple)...');
  const { detecterFormatImageBuffer } = require('../atelier');
  assert.deepStrictEqual(detecterFormatImageBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), { ext: 'png', mimeType: 'image/png' });
  assert.deepStrictEqual(detecterFormatImageBuffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), { ext: 'jpg', mimeType: 'image/jpeg' });
  assert.deepStrictEqual(detecterFormatImageBuffer(Buffer.from('RIFF\x00\x00\x00\x00WEBP')), { ext: 'webp', mimeType: 'image/webp' });
  assert(!llmSrc.includes('moderation: "low"'), 'genererImageVenice ne doit plus envoyer moderation: "low"');
  assert(!llmSrc.includes('estErreurModeleRetire(st, msgI) || st === 400'), 'HTTP 400 générique ne doit jamais bannir un modèle image 7 jours');
  assert(llmSrc.includes('candidats.slice(0, 5)'), 'genererImageVenice doit cascader sur 5 modèles découverts');
  assert(llmSrc.includes('estRaisonRetraitDefinitive'), 'Auto-guérison des anciens faux bans 400 requise');
  assert(ecSrc.includes('estDemandeImageExpliciteDoc') && ecSrc.includes('estNegationImageDoc') && ecSrc.includes('estQuestionMetaImage'), 'Déclencheur image souple + garde-fous négation/méta requis');

  console.log(`✅ [NYX CI] TOUS LES TESTS SONT AU VERT (${jsFiles.length} modules racine vérifiés, score immunité ${rap.score}/100).`);
}

run().catch((err) => {
  console.error('❌ [NYX CI ÉCHEC] :', err);
  process.exit(1);
});
