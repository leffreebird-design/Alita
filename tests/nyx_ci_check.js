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
  console.log('🧪 [NYX CI] 1/8 — Vérification syntaxique vm.Script de tous les fichiers .js...');
  const jsFiles = fs.readdirSync(rootDir).filter(f => f.endsWith('.js')).sort();
  assert(jsFiles.length >= 25, `Attendu >= 25 modules .js à la racine, trouvé ${jsFiles.length}`);
  for (const f of jsFiles) {
    const code = fs.readFileSync(path.join(rootDir, f), 'utf8');
    new vm.Script(code, { filename: f });
  }

  console.log("🧪 [NYX CI] 2/8 — Contrats d'exports, chargement runtime & absence de cycles (nyx_immunite)...");
  const imm = require('../nyx_immunite');
  const { pulserCoeur } = require('../nyx_coeur');
  const etatMock = { emotions: { affection: 80, curiosite: 75, energie: 85, colere: 0 }, coeur: null };
  const pulse = pulserCoeur(etatMock, { source: 'ci_boot' });
  assert.strictEqual(pulse.bloque, false, 'pulserCoeur initial ne doit pas bloquer');
  const rap = imm.verifierSysteme({ rootDir, etat: etatMock, inclureLoadTest: true });
  assert.strictEqual(rap.ok, true, `Erreurs critiques immunité : ${rap.erreursCritiques.join(' | ')}`);
  assert.strictEqual(rap.cycles.length, 0, `Cycles détectés : ${rap.cycles.join(' | ')}`);
  assert(rap.score >= 94, `Score immunité insuffisant : ${rap.score}/100`);

  console.log('🧪 [NYX CI] 3/8 — Isolation du terminal Linux & liste blanche env (nyx_terminal)...');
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

  console.log('🧪 [NYX CI] 4/8 — Masquage anti-fuite de clés API (nyx_config)...');
  const { masquerSecretsDansTexte } = require('../nyx_config');
  const leakSample = 'Voici sk-or-v1-abcdefghijklmnopqrstuvwxyz1234567890 et gsk_abcdefghijklmnopqrstuvwxyz123456';
  const masked = masquerSecretsDansTexte(leakSample);
  assert(!masked.includes('sk-or-v1-'), 'Clé sk-or-v1 non masquée');
  assert(!masked.includes('gsk_'), 'Clé gsk_ non masquée');

  console.log('🧪 [NYX CI] 5/8 — Verrouillage HITL GitHub par bouton & explication claire (nyx_github)...');
  const gh = require('../nyx_github');
  assert.strictEqual(gh.verifierExplicationClaireGitHub('fix').valide, false, 'Explication vague doit être rejetée');
  assert.strictEqual(
    gh.verifierExplicationClaireGitHub('Ajout du connecteur de sauvegarde automatique avant commit pour permettre un retour arrière sûr.').valide,
    true
  );
  await assert.rejects(() => gh.executerPushValide(''), /bouton/i, 'executerPushValide sans ID bouton doit refuser');

  console.log('🧪 [NYX CI] 6/8 — Commandes Telegram /aide, /immunite et /diag (nyx_commandes)...');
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

  console.log('🧪 [NYX CI] 7/8 — Bouclier de Primauté de la Personnalité (anti-refus RLHF & Tension Shield)...');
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

  console.log('🧪 [NYX CI] 8/8 — Continuité inter-hémisphères & anti-fuite horodatage (cas "Promesse magnifique")...');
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

  console.log(`✅ [NYX CI] TOUS LES TESTS SONT AU VERT (${jsFiles.length} modules racine vérifiés, score immunité ${rap.score}/100).`);
}

run().catch((err) => {
  console.error('❌ [NYX CI ÉCHEC] :', err);
  process.exit(1);
});
