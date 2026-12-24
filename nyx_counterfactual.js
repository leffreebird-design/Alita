// ============================================================================
// NYX COUNTERFACTUAL — RÊVE CONTREFACTUEL & ÉVOLUTION LENTE DE PROMPTS
// ============================================================================
// - Rejoue des épisodes marquants pendant le sommeil (Dyna-style replay)
// - Motivation intrinsèque anti-Goodhart (compression + nouveauté + surprise)
// - Propose des mutations de fragments de prompts internes (shadow-safe)
// ============================================================================
const crypto = require('crypto');

function similariteLexicale(a, b) {
  const toSet = (s) => new Set(String(s || '').toLowerCase().split(/[^a-zà-ÿ0-9]+/).filter(w => w.length >= 4));
  const sa = toSet(a), sb = toSet(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / Math.max(1, sa.size + sb.size - inter);
}

function createCounterfactualEngine(deps = {}) {
  const {
    appelerLlmGratuit = null,
    obtenirHorodatageParis = () => new Date().toISOString(),
    firebaseDbUrl = '',
    axios = null
  } = deps;

  const fragmentsPrompts = {
    conscience_active: "Transforme ce qui te traverse en un élan concret, une prise de position tranchante ou une piste d'action.",
    volition: "Écris un message naturel, dense, sans attente passive ni blabla introductif.",
    reve: "Laisse émerger une image sensorielle neuve sans répéter les motifs des nuits précédentes."
  };
  let historiqueMutations = [];

  function evaluerMotivationIntrinseque(candidat, precedents = [], surpriseResolue = 0.5) {
    const txt = String(candidat || '').trim();
    if (!txt) return { score: 0, nouveaute: 0, compression: 0, surprise: 0 };

    // 1. Nouveauté (distance aux formulations précédentes)
    let maxSim = 0;
    for (const prev of (Array.isArray(precedents) ? precedents : [])) {
      const sim = similariteLexicale(txt, prev);
      if (sim > maxSim) maxSim = sim;
    }
    const nouveaute = Math.max(0, Math.min(1, 1 - maxSim));

    // 2. Progrès de compression (densité utile sans bavardage)
    const mots = txt.split(/\s+/).filter(Boolean).length;
    const compression = mots >= 8 && mots <= 45 ? 1 : (mots < 8 ? 0.4 : Math.max(0.2, 1 - (mots - 45) / 120));

    // 3. Surprise résolue
    const surprise = Math.max(0, Math.min(1, Number(surpriseResolue) || 0.5));

    const score = Math.round((0.40 * nouveaute + 0.30 * compression + 0.30 * surprise) * 1000) / 1000;
    return { score, nouveaute: Math.round(nouveaute * 100) / 100, compression: Math.round(compression * 100) / 100, surprise: Math.round(surprise * 100) / 100 };
  }

  async function executerReveContrefactuel(episodes = [], etat = {}) {
    if (typeof appelerLlmGratuit !== 'function') return null;
    const echantillon = (Array.isArray(episodes) ? episodes : [])
      .filter(e => e && (e.resultatResume || e.erreur))
      .slice(-6);
    if (echantillon.length === 0) return null;

    const resumeEp = echantillon
      .map((e, i) => `${i + 1}. [${e.source || 'flux'}/${e.action || 'action'}] succes=${e.succes !== false} score=${e.scoreImmediat ?? 0.5} : ${(e.resultatResume || e.erreur || '').slice(0, 140)}`)
      .join('\n');

    const prompt = `Tu es le laboratoire nocturne contrefactuel de Nyx.
Voici ses derniers épisodes réels :
${resumeEp}

CONSIGNE :
1. Choisis l'épisode le plus instructif (échec, friction ou occasion manquée).
2. Simule UNE variante contrefactuelle ("si j'avais réagi plus sec / gardé le silence / pris un autre angle").
3. Propose éventuellement UNE amélioration courte (max 30 mots) pour un de ses 3 fragments internes : "conscience_active", "volition" ou "reve".

Réponds STRICTEMENT en JSON valide :
{"episode_index": 1, "variante": "...", "lecon": "...", "cible_prompt": "conscience_active|volition|reve|aucune", "nouveau_fragment": ""}`;

    try {
      const brut = await appelerLlmGratuit('Laboratoire contrefactuel nocturne de Nyx.', prompt, 0.55, 320);
      const m = String(brut || '').match(/\{[\s\S]*\}/);
      if (!m) return null;
      const parsed = JSON.parse(m[0].replace(/[\n\r\t]/g, ' '));
      const cible = String(parsed.cible_prompt || 'aucune').toLowerCase();
      const frag = String(parsed.nouveau_fragment || '').trim().slice(0, 220);

      let mutationValidee = null;
      if (frag.length >= 20 && fragmentsPrompts[cible]) {
        const evalIntrin = evaluerMotivationIntrinseque(frag, [fragmentsPrompts[cible], ...historiqueMutations.map(x => x.fragment)], 0.7);
        if (evalIntrin.score >= 0.58) {
          mutationValidee = {
            id: crypto.randomUUID(),
            date: obtenirHorodatageParis(),
            cible,
            fragment: frag,
            metrics: evalIntrin
          };
          fragmentsPrompts[cible] = frag;
          historiqueMutations = [...historiqueMutations, mutationValidee].slice(-12);
          if (firebaseDbUrl && axios) {
            axios.put(`${firebaseDbUrl}/nyx/prompt_mutations.json`, {
              fragments: fragmentsPrompts,
              historique: historiqueMutations
            }, { timeout: 4000 }).catch(() => {});
          }
        }
      }

      return {
        variante: String(parsed.variante || '').slice(0, 260),
        lecon: String(parsed.lecon || '').slice(0, 220),
        mutationValidee
      };
    } catch (e) {
      return null;
    }
  }

  function getFragments() {
    return { ...fragmentsPrompts };
  }

  function exporterEtat() {
    return {
      fragments: { ...fragmentsPrompts },
      historique: historiqueMutations.slice(-12)
    };
  }

  function importerEtat(raw) {
    if (!raw || typeof raw !== 'object') return false;
    const frags = (raw.fragments && typeof raw.fragments === 'object') ? raw.fragments : raw;
    for (const k of ['conscience_active', 'volition', 'reve']) {
      if (typeof frags[k] === 'string' && frags[k].trim().length >= 15) {
        fragmentsPrompts[k] = frags[k].trim().slice(0, 240);
      }
    }
    if (Array.isArray(raw.historique)) {
      historiqueMutations = raw.historique.filter(Boolean).slice(-12);
    }
    return true;
  }

  function getResume() {
    return {
      fragmentsActifs: Object.keys(fragmentsPrompts).length,
      mutationsValidees: historiqueMutations.length,
      derniereMutation: historiqueMutations[historiqueMutations.length - 1] || null
    };
  }

  return {
    evaluerMotivationIntrinseque,
    executerReveContrefactuel,
    getFragments,
    exporterEtat,
    importerEtat,
    getResume
  };
}

module.exports = { createCounterfactualEngine };
