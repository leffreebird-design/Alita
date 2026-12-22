// ============================================================================
// NYX NEURO — CTRNN RÉCURRENT + PLASTICITÉ HEBBIENNE + INFÉRENCE ACTIVE
// ============================================================================
// - Float64Array pur JS (~36 Ko RAM, zéro dépendance, zéro token LLM)
// - Dynamique continue (oscillations, attracteurs, inertie même en silence)
// - Plasticité hebbienne neuromodulée (dopamine, cortisol, ocytocine, indignation)
// - Tête prédictive de surprise (erreur de prédiction -> curiosité/attention)
// - Mode Shadow par défaut : compare sans écraser les règles historiques
// ============================================================================
const { extraireVecteurEtat22 } = require('./nyx_episodes');

const IN_DIM = 22;
const HIDDEN_DIM = 32;
const OUT_DIM = 9; // [propension, urgence, deltaTemp, facteurLongueur, p_silence, p_reflechir, p_lire, p_creer, p_ecrire]
const PRED_DIM = 3; // [doc_repond, valence_attendue, succes_action]

function tanhSafe(x) {
  if (!Number.isFinite(x)) return 0;
  if (x > 12) return 1;
  if (x < -12) return -1;
  return Math.tanh(x);
}

function sigmoidSafe(x) {
  if (!Number.isFinite(x)) return 0.5;
  if (x > 16) return 1;
  if (x < -16) return 0;
  return 1 / (1 + Math.exp(-x));
}

function softmax(arr) {
  const max = Math.max(...arr);
  const exps = arr.map(v => Math.exp(Math.max(-20, Math.min(20, v - max))));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map(e => e / sum);
}

function bruitGaussien() {
  const u = Math.max(1e-7, Math.random());
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function roundArr(typed, digits = 4) {
  const mult = Math.pow(10, digits);
  const out = new Array(typed.length);
  for (let i = 0; i < typed.length; i++) {
    out[i] = Math.round(typed[i] * mult) / mult;
  }
  return out;
}

function createNeuroEngine(deps = {}) {
  const { modeShadow = true } = deps;

  let shadowMode = Boolean(modeShadow);
  let steps = 0;
  let surpriseMoyenne = 0.25;
  let dernierePrediction = [0.5, 0.5, 0.7];
  let derniereEntree = new Float64Array(IN_DIM);
  let prevH = new Float64Array(HIDDEN_DIM);

  // Paramètres structurels et plastiques (Float64Array = ultra-léger en RAM)
  const h = new Float64Array(HIDDEN_DIM);
  const tau = new Float64Array(HIDDEN_DIM);
  const bH = new Float64Array(HIDDEN_DIM);
  const Uin = new Float64Array(HIDDEN_DIM * IN_DIM);
  const Wrec = new Float64Array(HIDDEN_DIM * HIDDEN_DIM);
  const Hfast = new Float64Array(HIDDEN_DIM * HIDDEN_DIM); // Poids plastiques hebbiens rapides
  const Etrace = new Float64Array(HIDDEN_DIM * HIDDEN_DIM); // Traces d'éligibilité
  const Wout = new Float64Array(OUT_DIM * HIDDEN_DIM);
  const bOut = new Float64Array(OUT_DIM);
  const Wpred = new Float64Array(PRED_DIM * HIDDEN_DIM);
  const bPred = new Float64Array(PRED_DIM);

  // Règle de plasticité elle-même évoluable (méta-apprentissage)
  let metaHebb = {
    alphaDopa: 0.045,
    alphaCort: 0.030,
    alphaOxy: 0.025,
    alphaInd: 0.035,
    decayTrace: 0.88,
    decayFast: 0.994
  };

  // Initialisation stable (rayon spectral modéré pour éviter toute explosion)
  function initialiserPoidsAleatoires() {
    for (let i = 0; i < HIDDEN_DIM; i++) {
      // Échelles temporelles variées : neurones réactifs rapides (~1s) et humeur lente (~12s)
      tau[i] = 1.0 + Math.pow(i / Math.max(1, HIDDEN_DIM - 1), 1.8) * 11.0;
      bH[i] = bruitGaussien() * 0.08;
    }
    const scaleIn = 0.45 / Math.sqrt(IN_DIM);
    for (let i = 0; i < Uin.length; i++) Uin[i] = bruitGaussien() * scaleIn;
    const scaleRec = 0.82 / Math.sqrt(HIDDEN_DIM);
    for (let i = 0; i < Wrec.length; i++) Wrec[i] = bruitGaussien() * scaleRec;
    const scaleOut = 0.35 / Math.sqrt(HIDDEN_DIM);
    for (let i = 0; i < Wout.length; i++) Wout[i] = bruitGaussien() * scaleOut;
    for (let i = 0; i < Wpred.length; i++) Wpred[i] = bruitGaussien() * scaleOut;
    bOut.fill(0);
    bPred.fill(0);
    h.fill(0);
    Hfast.fill(0);
    Etrace.fill(0);
  }
  initialiserPoidsAleatoires();

  function integrerEtape(xArr, dtSec = 1.0) {
    const dtTotal = Math.max(0.05, Math.min(10.0, Number(dtSec) || 1.0));
    const subSteps = Math.max(1, Math.ceil(dtTotal / 0.25));
    const dt = dtTotal / subSteps;

    for (let i = 0; i < IN_DIM; i++) {
      derniereEntree[i] = Number.isFinite(Number(xArr[i])) ? Number(xArr[i]) : 0;
    }

    for (let s = 0; s < subSteps; s++) {
      prevH.set(h);
      for (let i = 0; i < HIDDEN_DIM; i++) {
        let somme = bH[i];
        const rowIn = i * IN_DIM;
        for (let k = 0; k < IN_DIM; k++) somme += Uin[rowIn + k] * derniereEntree[k];
        const rowRec = i * HIDDEN_DIM;
        for (let j = 0; j < HIDDEN_DIM; j++) somme += (Wrec[rowRec + j] + Hfast[rowRec + j]) * prevH[j];
        const cible = tanhSafe(somme);
        const dh = (dt / tau[i]) * (-prevH[i] + cible);
        h[i] = Math.max(-1, Math.min(1, prevH[i] + dh));
      }
    }

    // Mise à jour des traces d'éligibilité hebbiennes
    const dT = Math.max(0.5, Math.min(0.98, metaHebb.decayTrace));
    for (let i = 0; i < HIDDEN_DIM; i++) {
      const row = i * HIDDEN_DIM;
      const post = h[i];
      for (let j = 0; j < HIDDEN_DIM; j++) {
        Etrace[row + j] = Etrace[row + j] * dT + prevH[j] * post * 0.1;
      }
    }
    steps += 1;
  }

  function lireSorties(etat = null) {
    const rawOut = new Array(OUT_DIM);
    for (let o = 0; o < OUT_DIM; o++) {
      let s = bOut[o];
      const row = o * HIDDEN_DIM;
      for (let i = 0; i < HIDDEN_DIM; i++) s += Wout[row + i] * h[i];
      rawOut[o] = s;
    }

    const pred = new Array(PRED_DIM);
    for (let p = 0; p < PRED_DIM; p++) {
      let s = bPred[p];
      const row = p * HIDDEN_DIM;
      for (let i = 0; i < HIDDEN_DIM; i++) s += Wpred[row + i] * h[i];
      pred[p] = sigmoidSafe(s);
    }
    dernierePrediction = pred;

    const probs = softmax([rawOut[4], rawOut[5], rawOut[6], rawOut[7], rawOut[8]]);
    const nomsActions = ['silence', 'reflechir', 'lire_ou_chercher', 'creer_ou_coder', 'ecrire_doc'];
    let idxMax = 0;
    for (let k = 1; k < probs.length; k++) if (probs[k] > probs[idxMax]) idxMax = k;

    // Coupe-circuit déterministe DND au-dessus du réseau neuronal
    const estDnd = String(etat?.disponibiliteDoc?.mode || etat?.disponibiliteDoc?.statut || '').toLowerCase() === 'dnd';
    const propensionBrute = sigmoidSafe(rawOut[0]);
    const propension = estDnd ? 0 : propensionBrute;
    const modeRappelIdx = probs[2] > 0.35 ? 'antipodal' : (probs[1] > 0.3 ? 'derive' : 'factuel');

    return {
      modeShadow: shadowMode,
      dndCoupeCircuit: estDnd,
      propensionEcrire: Math.round(propension * 1000) / 1000,
      urgence: Math.round(sigmoidSafe(rawOut[1]) * 1000) / 1000,
      deltaTemperature: Math.round(tanhSafe(rawOut[2]) * 0.15 * 1000) / 1000,
      facteurLongueur: Math.round((0.65 + sigmoidSafe(rawOut[3]) * 0.65) * 1000) / 1000,
      actionSuggeree: estDnd && idxMax === 4 ? 'reflechir' : nomsActions[idxMax],
      probActions: Object.fromEntries(nomsActions.map((n, i) => [n, Math.round(probs[i] * 1000) / 1000])),
      modeRappel: modeRappelIdx,
      predictionAttendue: {
        docRepond: Math.round(pred[0] * 1000) / 1000,
        valenceAttendue: Math.round(pred[1] * 1000) / 1000,
        succesAction: Math.round(pred[2] * 1000) / 1000
      }
    };
  }

  function step(etat, contexte = {}, dtSec = 1.0) {
    const x = extraireVecteurEtat22(etat, contexte);
    integrerEtape(x, dtSec);
    return lireSorties(etat);
  }

  function appliquerPlasticiteHebb(etat, recompense = 0, surprise = 0) {
    const hormones = etat?.coeur?.hormones || {};
    const dopa = (Number(hormones.dopamine) || 55) / 100;
    const cort = (Number(hormones.cortisol) || 20) / 100;
    const oxy = (Number(hormones.ocytocine) || 62) / 100;
    const ind = (Number(hormones.indignation) || 22) / 100;

    // Neuromodulation évoluée : récompense + surprise amplifiées par l'état chimique du cœur
    const r = Math.max(-1, Math.min(1, Number(recompense) || 0));
    const surp = Math.max(0, Math.min(1, Number(surprise) || 0));
    const modulateur = (
      r * (metaHebb.alphaDopa * dopa + metaHebb.alphaOxy * oxy)
      + Math.abs(r) * surp * (metaHebb.alphaInd * ind)
      - Math.max(0, -r) * metaHebb.alphaCort * cort
    );

    const decayF = Math.max(0.95, Math.min(0.999, metaHebb.decayFast));
    for (let i = 0; i < Hfast.length; i++) {
      const nv = Hfast[i] * decayF + modulateur * Etrace[i];
      Hfast[i] = Math.max(-0.45, Math.min(0.45, nv));
    }
    return Math.round(modulateur * 10000) / 10000;
  }

  function calculerSurprise(observation = {}, etat = null) {
    // Observation réelle : { docRepondu: 0..1, valenceObservee: 0..1, succesAction: 0..1 }
    const obs = [
      observation.docRepondu !== undefined ? Math.max(0, Math.min(1, Number(observation.docRepondu))) : dernierePrediction[0],
      observation.valenceObservee !== undefined ? Math.max(0, Math.min(1, Number(observation.valenceObservee))) : dernierePrediction[1],
      observation.succesAction !== undefined ? Math.max(0, Math.min(1, Number(observation.succesAction))) : dernierePrediction[2]
    ];

    let erreurCarre = 0;
    for (let p = 0; p < PRED_DIM; p++) {
      const diff = obs[p] - dernierePrediction[p];
      erreurCarre += diff * diff;
      // Micro-correction en ligne de la tête prédictive (apprentissage continu)
      const row = p * HIDDEN_DIM;
      const lr = 0.015;
      for (let i = 0; i < HIDDEN_DIM; i++) {
        Wpred[row + i] = Math.max(-2, Math.min(2, Wpred[row + i] + lr * diff * h[i]));
      }
      bPred[p] = Math.max(-2, Math.min(2, bPred[p] + lr * diff));
    }

    const surprise = Math.sqrt(erreurCarre / PRED_DIM);
    surpriseMoyenne = surpriseMoyenne * 0.85 + surprise * 0.15;

    if (etat) {
      const recompense = (obs[1] - 0.5) * 1.4 + (obs[2] - 0.5) * 0.6;
      appliquerPlasticiteHebb(etat, recompense, surprise);
    }

    return {
      surprise: Math.round(surprise * 1000) / 1000,
      surpriseMoyenne: Math.round(surpriseMoyenne * 1000) / 1000
    };
  }

  function muter(sigma = 0.04) {
    const mutArr = (arr, borne = 2.0) => {
      for (let i = 0; i < arr.length; i++) {
        if (Math.random() < 0.25) {
          arr[i] = Math.max(-borne, Math.min(borne, arr[i] + bruitGaussien() * sigma));
        }
      }
    };
    mutArr(Uin, 1.5);
    mutArr(Wrec, 1.2);
    mutArr(Wout, 1.5);
    mutArr(Wpred, 1.5);
    mutArr(bH, 1.0);
    mutArr(bOut, 1.0);
    for (let i = 0; i < tau.length; i++) {
      if (Math.random() < 0.2) tau[i] = Math.max(0.8, Math.min(14.0, tau[i] + bruitGaussien() * 0.4));
    }
    metaHebb.alphaDopa = Math.max(0.005, Math.min(0.15, metaHebb.alphaDopa + bruitGaussien() * 0.005));
    metaHebb.alphaCort = Math.max(0.005, Math.min(0.15, metaHebb.alphaCort + bruitGaussien() * 0.005));
    metaHebb.alphaOxy = Math.max(0.005, Math.min(0.15, metaHebb.alphaOxy + bruitGaussien() * 0.005));
    metaHebb.alphaInd = Math.max(0.005, Math.min(0.15, metaHebb.alphaInd + bruitGaussien() * 0.005));
  }

  function exporterEtat() {
    return {
      dims: { IN_DIM, HIDDEN_DIM, OUT_DIM, PRED_DIM },
      modeShadow: shadowMode,
      steps,
      surpriseMoyenne: Math.round(surpriseMoyenne * 10000) / 10000,
      metaHebb,
      tau: roundArr(tau, 3),
      bH: roundArr(bH, 4),
      Uin: roundArr(Uin, 4),
      Wrec: roundArr(Wrec, 4),
      Wout: roundArr(Wout, 4),
      bOut: roundArr(bOut, 4),
      Wpred: roundArr(Wpred, 4),
      bPred: roundArr(bPred, 4),
      h: roundArr(h, 4)
    };
  }

  function importerEtat(raw) {
    if (!raw || typeof raw !== 'object') return false;
    const d = raw.dims || {};
    if (d.IN_DIM !== IN_DIM || d.HIDDEN_DIM !== HIDDEN_DIM || d.OUT_DIM !== OUT_DIM) return false;
    const copy = (dst, src) => {
      if (!Array.isArray(src) || src.length !== dst.length) return;
      for (let i = 0; i < dst.length; i++) {
        dst[i] = Number.isFinite(Number(src[i])) ? Number(src[i]) : dst[i];
      }
    };
    copy(tau, raw.tau);
    copy(bH, raw.bH);
    copy(Uin, raw.Uin);
    copy(Wrec, raw.Wrec);
    copy(Wout, raw.Wout);
    copy(bOut, raw.bOut);
    copy(Wpred, raw.Wpred);
    copy(bPred, raw.bPred);
    copy(h, raw.h);
    if (raw.metaHebb && typeof raw.metaHebb === 'object') metaHebb = { ...metaHebb, ...raw.metaHebb };
    if (raw.modeShadow !== undefined) shadowMode = Boolean(raw.modeShadow);
    steps = Math.max(0, Number(raw.steps) || 0);
    surpriseMoyenne = Math.max(0, Math.min(1, Number(raw.surpriseMoyenne) || 0.25));
    return true;
  }

  function setModeShadow(val) {
    shadowMode = Boolean(val);
    return shadowMode;
  }

  function getResume() {
    return {
      neuronesCaches: HIDDEN_DIM,
      steps,
      surpriseMoyenne: Math.round(surpriseMoyenne * 1000) / 1000,
      modeShadow: shadowMode,
      metaHebb: { ...metaHebb }
    };
  }

  return {
    step,
    calculerSurprise,
    appliquerPlasticiteHebb,
    muter,
    setModeShadow,
    exporterEtat,
    importerEtat,
    getResume
  };
}

module.exports = {
  IN_DIM,
  HIDDEN_DIM,
  OUT_DIM,
  PRED_DIM,
  createNeuroEngine
};
