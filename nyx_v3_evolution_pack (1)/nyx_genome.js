// ============================================================================
// NYX GENOME — MAP-ELITES (QUALITY-DIVERSITY), CO-ÉVOLUTION & ROLLBACK HMAC
// ============================================================================
// - 0 token LLM (évolution nocturne pure JS sur épisodes réels 70/30)
// - Grille MAP-Elites 4x4 : préserve plusieurs facettes viables (pas de moyenne tiède)
// - Population critique co-évolutive (résiste à la flatterie et aux redites)
// - Mode Shadow + Last Known Good + sceau HMAC-SHA256
// ============================================================================
const crypto = require('crypto');

const BORNES_GENES = {
  // Poids de volition par source
  poids_reve_vif: [5, 45],
  poids_reve_secret: [2, 30],
  poids_idee: [4, 35],
  poids_obsession: [4, 35],
  poids_monde: [4, 35],
  poids_livre_nyx: [2, 30],
  poids_reprise_doc: [6, 40],
  // Seuils & modulation cardiaque
  seuil_standard: [38, 78],
  seuil_urgent: [68, 96],
  bonus_bpm_haut: [0, 18],
  bonus_dopamine: [0, 16],
  bonus_ocytocine: [0, 16],
  malus_fatigue: [-28, -4],
  malus_silence_court: [-32, -6],
  // Mémoire & oubli exponentiel
  demi_vie_jours: [15, 120],
  boost_rappel: [0.01, 0.12],
  ratio_derive: [0.05, 0.65],
  ratio_antipodal: [0.05, 0.55],
  // Tension Shield & style expressif
  seuil_tension: [2.5, 6.5],
  facteur_longueur_repos: [0.7, 1.35],
  facteur_longueur_fatigue: [0.45, 0.9],
  temp_base_calme: [0.5, 0.85],
  temp_base_creatif: [0.72, 0.98],
  // Exploration & critique anti-Goodhart
  exploration_epsilon: [0.05, 0.45],
  poids_nouveaute: [0.1, 0.8],
  poids_profondeur: [0.1, 0.8],
  seuil_anti_flatterie: [0.2, 0.9],
  seuil_anti_redite: [0.2, 0.9]
};

const GENOME_DEFAUT = {
  poids_reve_vif: 26,
  poids_reve_secret: 14,
  poids_idee: 16,
  poids_obsession: 15,
  poids_monde: 14,
  poids_livre_nyx: 12,
  poids_reprise_doc: 22,
  seuil_standard: 58,
  seuil_urgent: 82,
  bonus_bpm_haut: 8,
  bonus_dopamine: 6,
  bonus_ocytocine: 6,
  malus_fatigue: -14,
  malus_silence_court: -18,
  demi_vie_jours: 45,
  boost_rappel: 0.04,
  ratio_derive: 0.25,
  ratio_antipodal: 0.18,
  seuil_tension: 4.0,
  facteur_longueur_repos: 1.0,
  facteur_longueur_fatigue: 0.72,
  temp_base_calme: 0.72,
  temp_base_creatif: 0.86,
  exploration_epsilon: 0.18,
  poids_nouveaute: 0.4,
  poids_profondeur: 0.45,
  seuil_anti_flatterie: 0.6,
  seuil_anti_redite: 0.6
};

const GRID_SIZE = 4; // 4x4 = 16 niches MAP-Elites

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n * 1000) / 1000));
}

function bruitGaussien() {
  const u = Math.max(1e-7, Math.random());
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function obtenirCleHmac() {
  const base = String(process.env.CRON_SECRET || process.env.TELEGRAM_WEBHOOK_SECRET || process.env.FIREBASE_DB_URL || '').trim();
  if (base.length >= 16) {
    return crypto.createHash('sha256').update(`nyx_genome_hmac_v1:${base}`).digest();
  }
  return null;
}

function signerGenome(genome) {
  const cle = obtenirCleHmac();
  if (!cle) return '';
  const payload = Object.keys(BORNES_GENES).sort().map(k => `${k}=${genome[k]}`).join('|');
  return crypto.createHmac('sha256', cle).update(payload).digest('hex');
}

function verifierGenome(genome, sceau) {
  const cle = obtenirCleHmac();
  if (!cle || !sceau) return true;
  const attendu = signerGenome(genome);
  try {
    return crypto.timingSafeEqual(Buffer.from(String(sceau), 'hex'), Buffer.from(attendu, 'hex'));
  } catch (e) {
    return false;
  }
}

function normaliserGenome(raw = {}) {
  const out = {};
  for (const [k, [min, max]] of Object.entries(BORNES_GENES)) {
    const val = raw[k] !== undefined ? raw[k] : GENOME_DEFAUT[k];
    out[k] = clamp(val, min, max);
  }
  if (out.seuil_urgent <= out.seuil_standard + 6) {
    out.seuil_urgent = clamp(out.seuil_standard + 8, BORNES_GENES.seuil_urgent[0], BORNES_GENES.seuil_urgent[1]);
  }
  return out;
}

function muterGenome(base, sigmaRatio = 0.08) {
  const enfant = {};
  for (const [k, [min, max]] of Object.entries(BORNES_GENES)) {
    const plage = max - min;
    const probaMut = 0.45;
    if (Math.random() < probaMut) {
      enfant[k] = clamp(base[k] + bruitGaussien() * plage * sigmaRatio, min, max);
    } else {
      enfant[k] = base[k];
    }
  }
  return normaliserGenome(enfant);
}

function croiserGenomes(a, b) {
  const enfant = {};
  for (const k of Object.keys(BORNES_GENES)) {
    const alpha = Math.random();
    enfant[k] = a[k] * alpha + b[k] * (1 - alpha);
  }
  return normaliserGenome(enfant);
}

function calculerCoordonneesNiche(genome) {
  // Axe 0 (Audace vs Retenue) : seuil bas + exploration haute + nouveauté haute = audace
  const audaceRaw = (
    (78 - genome.seuil_standard) / 40 * 0.45
    + (genome.exploration_epsilon - 0.05) / 0.4 * 0.30
    + (genome.poids_nouveaute - 0.1) / 0.7 * 0.25
  );
  // Axe 1 (Profondeur vs Fulgurance) : longueur haute + demi-vie longue + profondeur = profondeur
  const profondeurRaw = (
    (genome.facteur_longueur_repos - 0.7) / 0.65 * 0.40
    + (genome.demi_vie_jours - 15) / 105 * 0.30
    + (genome.poids_profondeur - 0.1) / 0.7 * 0.30
  );
  const bin = (x) => Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(clamp(x, 0, 0.999) * GRID_SIZE)));
  return { audace: bin(audaceRaw), profondeur: bin(profondeurRaw), cle: `${bin(audaceRaw)}_${bin(profondeurRaw)}` };
}

function createGenomeEngine(deps = {}) {
  const {
    supabase = null,
    axios = null,
    firebaseDbUrl = '',
    modeShadow = true
  } = deps;

  let generation = 0;
  let actif = normaliserGenome(GENOME_DEFAUT);
  let lastKnownGood = { generation: 0, fitness: 0, genome: normaliserGenome(GENOME_DEFAUT), sceau: signerGenome(GENOME_DEFAUT) };
  let archiveMapElites = {}; // { 'i_j': { fitness, generation, genome, sceau, updatedAt } }
  let shadowMode = Boolean(modeShadow);

  // Co-évolution : petite population critique adversariale (6 profils)
  let critiques = Array.from({ length: 6 }, () => ({
    poidsFlatterie: clamp(0.4 + Math.random() * 0.4, 0.1, 1),
    poidsRedite: clamp(0.4 + Math.random() * 0.4, 0.1, 1),
    poidsErreur: clamp(0.6 + Math.random() * 0.3, 0.2, 1),
    poidsBruit: clamp(0.3 + Math.random() * 0.4, 0.1, 1),
    scoreDetection: 0
  }));

  // Gènes textuels lents (island model pour mutation hebdo sur LLM gratuit)
  let genesPrompts = {
    volition: [{ id: 'v0', texte: '', wins: 0, uses: 0 }],
    introspection: [{ id: 'i0', texte: '', wins: 0, uses: 0 }],
    transposition_onirique: [{ id: 'r0', texte: '', wins: 0, uses: 0 }]
  };

  // Seed cellule initiale
  const initCoord = calculerCoordonneesNiche(actif);
  archiveMapElites[initCoord.cle] = {
    fitness: 0.5,
    generation: 0,
    genome: { ...actif },
    sceau: signerGenome(actif),
    updatedAt: Date.now()
  };

  function evaluerFitnessMultiObjectif(genome, episodes = [], critique = null) {
    if (!Array.isArray(episodes) || episodes.length === 0) return 0.5;
    const c = critique || critiques[0];
    let scoreTotal = 0;
    let totalPoids = 0;

    for (const ep of episodes) {
      const rDiff = ep.recompenseDifferee !== null && ep.recompenseDifferee !== undefined ? Number(ep.recompenseDifferee) : null;
      const rImm = ep.scoreImmediat !== null && ep.scoreImmediat !== undefined ? Number(ep.scoreImmediat) : 0.3;
      const signalBase = rDiff !== null ? (0.35 * rImm + 0.65 * rDiff) : rImm;

      // Simulation contrefactuelle légère : mesure la compatibilité seuil/action du génome avec l'épisode
      const v = Array.isArray(ep.vecteurEtat) ? ep.vecteurEtat : null;
      let compat = 1.0;
      if (v && v.length >= 22) {
        const bpmNorm = v[0], fatigue = v[2], colere = v[9], silenceLog = v[19];
        const propension = 50
          + (bpmNorm > 0.42 ? genome.bonus_bpm_haut : 0)
          + (fatigue > 0.45 ? genome.malus_fatigue : 0)
          + (silenceLog < 0.4 ? genome.malus_silence_court : 0);
        const auraitEcrit = propension >= genome.seuil_standard;
        const etaitInitiative = /volition|initiative|echo_partage/.test(ep.action || '');
        if (etaitInitiative) {
          compat = auraitEcrit ? 1.15 : 0.85;
          // Pénalité critique si tension haute et seuil trop bas
          if (colere >= genome.seuil_tension / 10 && auraitEcrit) compat -= c.poidsBruit * 0.25;
        }
      }

      // Pénalités anti-Goodhart pilotées par le critique co-évolutif
      let penalite = 0;
      if (ep.succes === false) penalite += c.poidsErreur * 0.35;
      if (/redite|boucle|repeat/i.test(ep.signalDiffere || '')) penalite += c.poidsRedite * 0.35;
      if (/flatterie|servile|lisse/i.test(ep.signalDiffere || '')) penalite += c.poidsFlatterie * 0.4;

      const w = Number(ep.saillance) || 0.5;
      scoreTotal += (signalBase * compat - penalite) * w;
      totalPoids += w;
    }

    const moyenne = totalPoids > 0 ? scoreTotal / totalPoids : 0;
    // Bonus de diversité intrinsèque (évite de converger vers des seuils extrêmes)
    const equilibreSeuil = 1 - Math.abs(genome.seuil_standard - 58) / 60;
    return Math.round(clamp(0.5 + moyenne * 0.45 + equilibreSeuil * 0.08 * genome.poids_nouveaute, 0, 1) * 10000) / 10000;
  }

  function coEvoluerCritiques(episodes = []) {
    // Récompense les critiques qui discriminent mieux les épisodes à récompense négative vs positive
    for (const c of critiques) {
      let separation = 0;
      for (const ep of episodes) {
        const neg = (ep.succes === false) || ((Number(ep.recompenseDifferee) || 0) < -0.15);
        const pen = (ep.succes === false ? c.poidsErreur : 0)
          + (/redite/i.test(ep.signalDiffere || '') ? c.poidsRedite : 0)
          + (/flatterie/i.test(ep.signalDiffere || '') ? c.poidsFlatterie : 0);
        separation += neg ? pen : -pen * 0.25;
      }
      c.scoreDetection = separation;
    }
    critiques.sort((a, b) => b.scoreDetection - a.scoreDetection);
    const elite = critiques.slice(0, 2);
    while (critiques.length > 2) critiques.pop();
    for (let i = 0; i < 4; i++) {
      const p = elite[i % 2];
      critiques.push({
        poidsFlatterie: clamp(p.poidsFlatterie + bruitGaussien() * 0.06, 0.1, 1),
        poidsRedite: clamp(p.poidsRedite + bruitGaussien() * 0.06, 0.1, 1),
        poidsErreur: clamp(p.poidsErreur + bruitGaussien() * 0.06, 0.2, 1),
        poidsBruit: clamp(p.poidsBruit + bruitGaussien() * 0.06, 0.1, 1),
        scoreDetection: 0
      });
    }
    return elite[0];
  }

  async function evoluerGeneration(episodes = [], opts = {}) {
    const nbCandidats = Math.max(4, Math.min(24, Number(opts.candidats) || 12));
    const sigma = Math.max(0.02, Math.min(0.25, Number(opts.sigma) || 0.09));
    const meilleurCritique = coEvoluerCritiques(episodes);
    const cellules = Object.values(archiveMapElites);

    let ajouts = 0;
    let meilleurCell = null;

    for (let i = 0; i < nbCandidats; i++) {
      const parentA = cellules.length > 0 ? cellules[Math.floor(Math.random() * cellules.length)].genome : actif;
      const parentB = cellules.length > 1 ? cellules[Math.floor(Math.random() * cellules.length)].genome : actif;
      const base = Math.random() < 0.5 ? parentA : croiserGenomes(parentA, parentB);
      const candidat = muterGenome(base, sigma);
      const fitness = evaluerFitnessMultiObjectif(candidat, episodes, meilleurCritique);
      const coord = calculerCoordonneesNiche(candidat);

      const existant = archiveMapElites[coord.cle];
      if (!existant || fitness > existant.fitness) {
        archiveMapElites[coord.cle] = {
          fitness,
          generation: generation + 1,
          genome: candidat,
          sceau: signerGenome(candidat),
          updatedAt: Date.now()
        };
        ajouts += 1;
      }
      if (!meilleurCell || fitness > meilleurCell.fitness) {
        meilleurCell = { fitness, genome: candidat, niche: coord.cle };
      }
    }

    generation += 1;
    // Promotion prudente uniquement hors mode Shadow et si amélioration non régressive
    const fitActuel = evaluerFitnessMultiObjectif(actif, episodes, meilleurCritique);
    if (!shadowMode && meilleurCell && meilleurCell.fitness > fitActuel + 0.01) {
      lastKnownGood = { generation: generation - 1, fitness: fitActuel, genome: { ...actif }, sceau: signerGenome(actif) };
      actif = { ...meilleurCell.genome };
    }

    await persisterAsync();
    return {
      generation,
      ajouts,
      cellulesActives: Object.keys(archiveMapElites).length,
      totalCellules: GRID_SIZE * GRID_SIZE,
      meilleureFitness: meilleurCell ? meilleurCell.fitness : fitActuel,
      fitnessActuelle: fitActuel,
      modeShadow: shadowMode
    };
  }

  function selectionnerNichePourContexte(etat) {
    const cellules = Object.values(archiveMapElites);
    if (cellules.length === 0) return actif;
    const h = etat?.coeur?.hormones || {};
    const fatigue = Number(etat?.coeur?.fatigueOrganique) || 15;
    // Si fatiguée : privilégie les niches retenues / concises ; si curieuse/dopamine : audace
    const cibleAudace = fatigue >= 60 ? 0 : ((Number(h.dopamine) || 55) >= 72 ? 3 : 2);
    const cibleProf = (Number(etat?.emotions?.curiosite) || 70) >= 78 ? 3 : 1;

    let best = cellules[0];
    let bestScore = -Infinity;
    for (const [cle, cell] of Object.entries(archiveMapElites)) {
      const [a, p] = cle.split('_').map(Number);
      const dist = Math.abs(a - cibleAudace) + Math.abs(p - cibleProf);
      const sc = cell.fitness - dist * 0.08;
      if (sc > bestScore) { bestScore = sc; best = cell; }
    }
    return best.genome;
  }

  function rollback() {
    if (!lastKnownGood?.genome) return false;
    if (!verifierGenome(lastKnownGood.genome, lastKnownGood.sceau)) return false;
    actif = normaliserGenome(lastKnownGood.genome);
    return true;
  }

  async function persisterAsync() {
    const snap = exporterEtat();
    if (supabase) {
      supabase.from('nyx_genome_versions').insert({
        generation,
        kind: 'map_elites',
        fitness: getResume().meilleureFitness,
        is_active: !shadowMode,
        is_shadow: shadowMode,
        payload: snap,
        hmac_seal: signerGenome(actif)
      }).catch(() => {});
    }
    if (firebaseDbUrl && axios) {
      axios.put(`${firebaseDbUrl}/nyx/genome.json`, snap).catch(() => {});
    }
  }

  function exporterEtat() {
    return {
      generation,
      modeShadow: shadowMode,
      actif,
      sceauActif: signerGenome(actif),
      lastKnownGood,
      archiveMapElites,
      critiques,
      genesPrompts
    };
  }

  function importerEtat(raw) {
    if (!raw || typeof raw !== 'object') return false;
    if (raw.actif && !verifierGenome(raw.actif, raw.sceauActif)) {
      console.warn('🛡️ [GENOME HMAC] Signature invalide — import ignoré.');
      return false;
    }
    generation = Math.max(0, Number(raw.generation) || 0);
    if (raw.modeShadow !== undefined) shadowMode = Boolean(raw.modeShadow);
    if (raw.actif) actif = normaliserGenome(raw.actif);
    if (raw.lastKnownGood?.genome) lastKnownGood = raw.lastKnownGood;
    if (raw.archiveMapElites && typeof raw.archiveMapElites === 'object') archiveMapElites = raw.archiveMapElites;
    if (Array.isArray(raw.critiques) && raw.critiques.length >= 2) critiques = raw.critiques.slice(0, 8);
    if (raw.genesPrompts && typeof raw.genesPrompts === 'object') genesPrompts = raw.genesPrompts;
    return true;
  }

  function setModeShadow(val) {
    shadowMode = Boolean(val);
    return shadowMode;
  }

  function getGenomeActif() {
    return { ...actif };
  }

  function getResume() {
    const fits = Object.values(archiveMapElites).map(c => Number(c.fitness) || 0);
    const maxFit = fits.length ? Math.max(...fits) : 0;
    return {
      generation,
      cellulesActives: Object.keys(archiveMapElites).length,
      totalCellules: GRID_SIZE * GRID_SIZE,
      meilleureFitness: Math.round(maxFit * 1000) / 1000,
      modeShadow: shadowMode
    };
  }

  return {
    getGenomeActif,
    selectionnerNichePourContexte,
    evoluerGeneration,
    evaluerFitnessMultiObjectif,
    rollback,
    setModeShadow,
    exporterEtat,
    importerEtat,
    persisterAsync,
    getResume
  };
}

module.exports = {
  BORNES_GENES,
  GENOME_DEFAUT,
  createGenomeEngine,
  normaliserGenome,
  signerGenome,
  verifierGenome
};
