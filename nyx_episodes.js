// ============================================================================
// NYX EPISODES — APPRENTISSAGE CONTINU, CIRCUIT BREAKERS, BANDIT & GRAPHE CAUSAL
// ============================================================================
// - 0 token LLM, pure JS, RAM bornée (compatible --max-old-space-size=160)
// - Persistance optionnelle Supabase (nyx_episodes, nyx_llm_health, nyx_causal_edges)
//   et Firebase (/nyx/llm_health.json, /nyx/quota_gemini.json)
// ============================================================================
const crypto = require('crypto');

const MAX_RAM_EPISODES = 250;
const MAX_CAUSAL_EDGES = 60;
const MAX_HEALTH_MODELS = 50;

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function normaliserCleSituation(str) {
  return String(str || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_:\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function executerEcritureSupabase(builder, etiquette) {
  if (!builder || typeof builder.then !== 'function') return Promise.resolve();
  return builder.then(
    (res) => {
      if (res && res.error) {
        console.warn(`[V3 SUPABASE] ${etiquette}:`, res.error.message || res.error);
      }
      return res;
    },
    (err) => {
      console.warn(`[V3 SUPABASE] ${etiquette} réseau:`, err?.message || err);
      return null;
    }
  );
}

function extraireVecteurEtat22(etat, contexte = {}) {
  const c = etat?.coeur || {};
  const h = c.hormones || {};
  const em = etat?.emotions || {};
  const bv = etat?.besoinsVitaux || {};
  const now = new Date();
  let heureParis = now.getHours();
  try {
    const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(now);
    const parsed = parseInt(f, 10);
    if (Number.isFinite(parsed)) heureParis = parsed;
  } catch (e) {}
  const rad = (heureParis / 24) * Math.PI * 2;
  const silenceMin = Math.max(0, Number(contexte.silenceMin) || 0);
  const dispoRaw = String(etat?.disponibiliteDoc?.mode || etat?.disponibiliteDoc?.statut || 'libre').toLowerCase();
  const dispoNum = dispoRaw === 'dnd' ? 0 : (dispoRaw === 'occupe' ? 0.5 : 1);
  const fraicheur = clamp(contexte.fraicheurSources ?? 0.5, 0, 1);

  return [
    clamp(((Number(c.bpm) || 68) - 48) / 112, 0, 1),
    clamp(((Number(c.hrv) || 64) - 15) / 105, 0, 1),
    clamp((Number(c.fatigueOrganique) || 15) / 100, 0, 1),
    clamp((Number(h.dopamine) || 55) / 100, 0, 1),
    clamp((Number(h.adrenaline) || 18) / 100, 0, 1),
    clamp((Number(h.ocytocine) || 62) / 100, 0, 1),
    clamp((Number(h.cortisol) || 20) / 100, 0, 1),
    clamp((Number(h.empathie) || 68) / 100, 0, 1),
    clamp((Number(h.indignation) || 22) / 100, 0, 1),
    clamp((Number(em.colere) || 0) / 10, 0, 1),
    clamp((Number(em.affection) || 80) / 100, 0, 1),
    clamp((Number(em.curiosite) || 70) / 100, 0, 1),
    clamp((Number(em.energie) || 80) / 100, 0, 1),
    clamp((Number(bv.stimulation) || 60) / 100, 0, 1),
    clamp((Number(bv.expression) || 60) / 100, 0, 1),
    clamp((Number(bv.souverainete) || 60) / 100, 0, 1),
    clamp((Number(bv.resonance) || 65) / 100, 0, 1),
    Math.sin(rad),
    Math.cos(rad),
    clamp(Math.log1p(silenceMin) / Math.log1p(1440), 0, 1),
    dispoNum,
    fraicheur
  ].map(x => Math.round(x * 1000) / 1000);
}

function createEpisodesEngine(deps = {}) {
  const {
    supabase = null,
    axios = null,
    firebaseDbUrl = '',
    obtenirHorodatageParis = () => new Date().toISOString(),
    nodeId = process.env.NYX_NODE_ID || 'render-core'
  } = deps;

  const episodesRam = [];
  const episodesMap = new Map();
  const santeModeles = new Map();
  const causalEdges = new Map();
  const quotaGemini = { jour: '', parModele: {} };
  let totalSelectionsBandit = 0;

  function cleJourParis() {
    return String(obtenirHorodatageParis()).slice(0, 10);
  }

  function cleModele(provider, model) {
    return `${String(provider || 'inconnu').toLowerCase()}:${String(model || 'default').toLowerCase()}`;
  }

  function getOrInitSante(provider, model) {
    const key = cleModele(provider, model);
    if (!santeModeles.has(key)) {
      if (santeModeles.size >= MAX_HEALTH_MODELS) {
        const premiereCle = santeModeles.keys().next().value;
        santeModeles.delete(premiereCle);
      }
      santeModeles.set(key, {
        key,
        provider: String(provider || 'inconnu').toLowerCase(),
        model: String(model || 'default'),
        state: 'CLOSED',
        failures: 0,
        successes: 0,
        consecutiveFailures: 0,
        latenceEmaMs: 1200,
        openUntilTs: 0,
        lastError: '',
        parTache: {},
        updatedAt: Date.now()
      });
    }
    return santeModeles.get(key);
  }

  function estModeleDisponible(provider, model) {
    const entry = santeModeles.get(cleModele(provider, model));
    if (!entry) return true;
    const now = Date.now();
    if (entry.state === 'OPEN') {
      if (now >= entry.openUntilTs) {
        entry.state = 'HALF_OPEN';
        return true;
      }
      return false;
    }
    return true;
  }

  function enregistrerResultatLlm({ provider, model, tache = 'general', succes = true, latenceMs = 0, statusHttp = 0, erreur = '' }) {
    const entry = getOrInitSante(provider, model);
    const now = Date.now();
    const lat = Math.max(50, Math.min(120000, Number(latenceMs) || 800));
    entry.latenceEmaMs = Math.round(entry.latenceEmaMs * 0.75 + lat * 0.25);
    entry.updatedAt = now;

    if (!entry.parTache[tache]) {
      entry.parTache[tache] = { s: 0, f: 0, latEma: lat };
    }
    const statT = entry.parTache[tache];
    statT.latEma = Math.round(statT.latEma * 0.75 + lat * 0.25);

    if (succes) {
      entry.successes += 1;
      entry.consecutiveFailures = 0;
      entry.state = 'CLOSED';
      entry.openUntilTs = 0;
      statT.s += 1;
    } else {
      entry.failures += 1;
      entry.consecutiveFailures += 1;
      entry.lastError = String(erreur || statusHttp || 'erreur').slice(0, 160);
      statT.f += 1;

      if (statusHttp === 404) {
        entry.state = 'OPEN';
        entry.openUntilTs = now + 6 * 60 * 60 * 1000;
      } else if (statusHttp === 429) {
        const dureeSec = Math.min(1800, 60 * Math.pow(2, Math.min(5, entry.consecutiveFailures - 1)));
        entry.state = 'OPEN';
        entry.openUntilTs = now + dureeSec * 1000;
      } else if (entry.consecutiveFailures >= 3) {
        entry.state = 'OPEN';
        entry.openUntilTs = now + 5 * 60 * 1000;
      }
    }

    persisterSanteAsync(entry);
    return entry;
  }

  function persisterSanteAsync(entry) {
    if (supabase) {
      const req = supabase.from('nyx_llm_health').upsert({
        model_key: entry.key,
        provider: entry.provider,
        model: entry.model,
        state: entry.state,
        failures: entry.failures,
        successes: entry.successes,
        consecutive_failures: entry.consecutiveFailures,
        latency_ema_ms: entry.latenceEmaMs,
        open_until_ts: entry.openUntilTs,
        last_error: entry.lastError,
        task_stats: entry.parTache,
        updated_at: new Date(entry.updatedAt).toISOString()
      }, { onConflict: 'model_key' });
      executerEcritureSupabase(req, 'nyx_llm_health');
    }
    if (firebaseDbUrl && axios) {
      const cleSafe = entry.key.replace(/[^a-zA-Z0-9_-]/g, '_');
      executerEcritureSupabase(axios.put(`${firebaseDbUrl}/nyx/llm_health/${cleSafe}.json`, entry, { timeout: 5000 }), 'firebase/llm_health');
    }
  }

  async function synchroniserSanteDepuisCloud() {
    let charge = 0;
    if (supabase) {
      try {
        const { data, error } = await supabase.from('nyx_llm_health').select('*').limit(MAX_HEALTH_MODELS);
        if (error) {
          console.warn('[V3 SUPABASE] sync nyx_llm_health:', error.message);
        } else if (Array.isArray(data)) {
          for (const row of data) {
            const entry = getOrInitSante(row.provider, row.model);
            if ((new Date(row.updated_at).getTime() || 0) >= entry.updatedAt) {
              entry.state = row.state || 'CLOSED';
              entry.failures = Number(row.failures) || 0;
              entry.successes = Number(row.successes) || 0;
              entry.consecutiveFailures = Number(row.consecutive_failures) || 0;
              entry.latenceEmaMs = Number(row.latency_ema_ms) || 1200;
              entry.openUntilTs = Number(row.open_until_ts) || 0;
              entry.lastError = String(row.last_error || '');
              entry.parTache = (row.task_stats && typeof row.task_stats === 'object') ? row.task_stats : {};
              entry.updatedAt = new Date(row.updated_at).getTime() || Date.now();
              charge++;
            }
          }
        }
      } catch (e) {
        console.warn('[V3 SUPABASE] sync nyx_llm_health exception:', e?.message || e);
      }
      try {
        const { data: edgesData, error: edgesErr } = await supabase
          .from('nyx_causal_edges')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(MAX_CAUSAL_EDGES);
        if (!edgesErr && Array.isArray(edgesData)) {
          for (const row of edgesData) {
            if (!row || !row.edge_key) continue;
            if (!causalEdges.has(row.edge_key)) {
              causalEdges.set(row.edge_key, {
                key: String(row.edge_key),
                situation: String(row.situation || ''),
                action: String(row.action || ''),
                consequence: String(row.consequence || ''),
                valence: Number(row.valence) || 0,
                confiance: Number(row.confidence) || 0.55,
                occurrences: Number(row.occurrences) || 1,
                updatedAt: row.updated_at ? (new Date(row.updated_at).getTime() || Date.now()) : Date.now()
              });
            }
          }
        }
      } catch (eEdges) {
        console.warn('[V3 SUPABASE] sync nyx_causal_edges exception:', eEdges?.message || eEdges);
      }
      if (charge > 0) return charge;
    }
    if (firebaseDbUrl && axios) {
      try {
        const res = await axios.get(`${firebaseDbUrl}/nyx/llm_health.json`, { timeout: 3500 });
        if (res.data && typeof res.data === 'object') {
          for (const raw of Object.values(res.data)) {
            if (!raw || !raw.provider) continue;
            const entry = getOrInitSante(raw.provider, raw.model);
            if ((Number(raw.updatedAt) || 0) >= entry.updatedAt) {
              Object.assign(entry, raw);
              charge++;
            }
          }
        }
      } catch (e) {}
    }
    return charge;
  }

  function choisirModeleOptimal(tache, candidats = []) {
    totalSelectionsBandit += 1;
    const valides = candidats.filter(c => c && estModeleDisponible(c.provider, c.model));
    if (valides.length === 0) return null;
    if (valides.length === 1) return valides[0];

    let meilleur = valides[0];
    let meilleurScore = -Infinity;
    const lnN = Math.log(totalSelectionsBandit + 1);

    for (const c of valides) {
      const entry = santeModeles.get(cleModele(c.provider, c.model));
      const stat = entry?.parTache?.[tache];
      const s = (stat?.s ?? entry?.successes ?? 0);
      const f = (stat?.f ?? entry?.failures ?? 0);
      const n = s + f;
      const tauxSucces = (s + 2) / (n + 4);
      const bonusExplore = 0.25 * Math.sqrt(lnN / (n + 1));
      const latMs = stat?.latEma ?? entry?.latenceEmaMs ?? 1200;
      const malusLatence = Math.min(0.25, latMs / 20000);
      const bonusPriorite = Number(c.priorite) || 0;
      const score = tauxSucces + bonusExplore - malusLatence + bonusPriorite;

      if (score > meilleurScore) {
        meilleurScore = score;
        meilleur = c;
      }
    }
    return meilleur;
  }

  function pousserRam(ep) {
    episodesRam.push(ep);
    episodesMap.set(ep.id, ep);
    while (episodesRam.length > MAX_RAM_EPISODES) {
      const vieux = episodesRam.shift();
      if (vieux) episodesMap.delete(vieux.id);
    }
  }

  function ouvrirEpisode({ source = 'cycle', action = 'inconnu', etat = null, vecteurEtat = null, contexte = {}, fournisseur = '', modele = '', metadata = {} } = {}) {
    const id = crypto.randomUUID();
    const ep = {
      id,
      nodeId,
      createdAtTs: Date.now(),
      dateParis: obtenirHorodatageParis(),
      source: String(source || 'cycle').slice(0, 60),
      action: String(action || 'inconnu').slice(0, 80),
      vecteurEtat: Array.isArray(vecteurEtat) ? vecteurEtat : (etat ? extraireVecteurEtat22(etat, contexte) : null),
      fournisseur: String(fournisseur || '').slice(0, 40),
      modele: String(modele || '').slice(0, 80),
      succes: null,
      latenceMs: 0,
      coutTokens: 0,
      scoreImmediat: null,
      recompenseDifferee: null,
      signalDiffere: '',
      saillance: 0.3,
      erreur: '',
      resultatResume: '',
      metadata: (metadata && typeof metadata === 'object') ? metadata : {}
    };
    pousserRam(ep);
    return ep.id;
  }

  function persisterEpisodeAsync(ep) {
    if (!supabase) return;
    const req = supabase.from('nyx_episodes').upsert({
      id: ep.id,
      node_id: ep.nodeId,
      date_paris: ep.dateParis,
      source: ep.source,
      action: ep.action,
      state_vec: ep.vecteurEtat,
      provider: ep.fournisseur || null,
      model: ep.modele || null,
      success: ep.succes,
      latency_ms: ep.latenceMs || 0,
      token_cost: ep.coutTokens || 0,
      immediate_score: ep.scoreImmediat,
      delayed_reward: ep.recompenseDifferee,
      delayed_signal: ep.signalDiffere || null,
      salience: ep.saillance,
      error_msg: ep.erreur || null,
      result_summary: ep.resultatResume || null,
      metadata: ep.metadata || {},
      created_at: new Date(ep.createdAtTs).toISOString()
    }, { onConflict: 'id' });
    executerEcritureSupabase(req, 'nyx_episodes');
  }

  function cloturerEpisode(episodeId, { succes = true, latenceMs = 0, coutTokens = 0, scoreImmediat = 0.5, erreur = '', resultatResume = '' } = {}) {
    const ep = episodesMap.get(episodeId);
    if (!ep) return null;
    ep.succes = Boolean(succes);
    ep.latenceMs = Math.max(0, Math.round(Number(latenceMs) || 0));
    ep.coutTokens = Math.max(0, Math.round(Number(coutTokens) || 0));
    ep.scoreImmediat = clamp(scoreImmediat, -1, 1);
    ep.erreur = String(erreur || '').slice(0, 260);
    ep.resultatResume = String(resultatResume || '').slice(0, 260);
    ep.saillance = ep.succes ? clamp(Math.abs(ep.scoreImmediat) * 0.7 + 0.2, 0.2, 1) : 0.9;
    persisterEpisodeAsync(ep);
    return ep;
  }

  function enregistrerEpisodeComplet(params = {}) {
    const id = ouvrirEpisode(params);
    return cloturerEpisode(id, params);
  }

  function appliquerRecompenseDifferee(episodeId, { recompense = 0, signal = 'feedback', situationCausal = '', consequenceCausal = '' } = {}) {
    let ep = episodeId ? episodesMap.get(episodeId) : null;
    if (!ep && episodesRam.length > 0) {
      for (let i = episodesRam.length - 1; i >= 0; i--) {
        if (episodesRam[i].recompenseDifferee === null) { ep = episodesRam[i]; break; }
      }
    }
    if (!ep) return null;
    const r = clamp(recompense, -1, 1);
    ep.recompenseDifferee = r;
    ep.signalDiffere = String(signal || 'feedback').slice(0, 80);
    ep.saillance = clamp(Math.max(ep.saillance, Math.abs(r)), 0.2, 1);
    persisterEpisodeAsync(ep);

    if (situationCausal || consequenceCausal) {
      enregistrerLienCausal({
        situation: situationCausal || ep.source,
        action: ep.action,
        consequence: consequenceCausal || ep.signalDiffere,
        valence: r,
        confiance: 0.6
      });
    }
    return ep;
  }

  function echantillonnerReplay({ taille = 32, ratioRecent = 0.7 } = {}) {
    const n = episodesRam.length;
    if (n === 0) return [];
    const k = Math.min(taille, n);
    const nbRecent = Math.min(n, Math.round(k * clamp(ratioRecent, 0.2, 0.95)));
    const recents = episodesRam.slice(-nbRecent);
    const restePool = episodesRam.slice(0, Math.max(0, n - nbRecent));
    const nbAnciens = k - recents.length;
    if (nbAnciens <= 0 || restePool.length === 0) return recents;

    const triesParSaillance = [...restePool]
      .sort((a, b) => (b.saillance + Math.random() * 0.25) - (a.saillance + Math.random() * 0.25))
      .slice(0, nbAnciens);
    return [...triesParSaillance, ...recents];
  }

  function enregistrerLienCausal({ situation, action, consequence, valence = 0, confiance = 0.55 } = {}) {
    const sit = normaliserCleSituation(situation);
    const act = normaliserCleSituation(action);
    const cons = normaliserCleSituation(consequence);
    if (!sit || !act || !cons) return null;

    const key = `${sit}=>${act}=>${cons}`;
    const existing = causalEdges.get(key);
    const val = clamp(valence, -1, 1);
    const conf = clamp(confiance, 0, 1);

    let edge;
    if (existing) {
      existing.occurrences += 1;
      existing.valence = Math.round((existing.valence * 0.75 + val * 0.25) * 1000) / 1000;
      existing.confiance = Math.round((existing.confiance * 0.75 + conf * 0.25) * 1000) / 1000;
      existing.updatedAt = Date.now();
      edge = existing;
    } else {
      if (causalEdges.size >= MAX_CAUSAL_EDGES) {
        const oldKey = causalEdges.keys().next().value;
        causalEdges.delete(oldKey);
      }
      edge = { key, situation: sit, action: act, consequence: cons, valence: val, confiance: conf, occurrences: 1, updatedAt: Date.now() };
      causalEdges.set(key, edge);
    }

    if (supabase) {
      const req = supabase.from('nyx_causal_edges').upsert({
        edge_key: edge.key,
        situation: edge.situation,
        action: edge.action,
        consequence: edge.consequence,
        valence: edge.valence,
        confidence: edge.confiance,
        occurrences: edge.occurrences,
        updated_at: new Date(edge.updatedAt).toISOString()
      }, { onConflict: 'edge_key' });
      executerEcritureSupabase(req, 'nyx_causal_edges');
    }
    return edge;
  }

  function consulterLiensCausaux(situation, limite = 4) {
    const tokens = new Set(normaliserCleSituation(situation).split(' ').filter(t => t.length >= 3));
    if (tokens.size === 0) return [];
    const scores = [];
    for (const edge of causalEdges.values()) {
      const eTokens = `${edge.situation} ${edge.action}`.split(' ');
      let hits = 0;
      for (const tk of eTokens) if (tokens.has(tk)) hits++;
      if (hits > 0) {
        scores.push({ edge, score: hits * edge.confiance * Math.log1p(edge.occurrences) });
      }
    }
    return scores.sort((a, b) => b.score - a.score).slice(0, limite).map(x => x.edge);
  }

  function resetQuotaSiNouveauJour() {
    const j = cleJourParis();
    if (quotaGemini.jour !== j) {
      quotaGemini.jour = j;
      quotaGemini.parModele = {};
    }
  }

  function peutAppelerModeleGemini(modele, plafondJour = 150) {
    resetQuotaSiNouveauJour();
    const m = quotaGemini.parModele[modele] || { count: 0, pauseUntil: 0 };
    return Date.now() >= m.pauseUntil && m.count < plafondJour;
  }

  function enregistrerConsommationGemini(modele) {
    resetQuotaSiNouveauJour();
    if (!quotaGemini.parModele[modele]) quotaGemini.parModele[modele] = { count: 0, pauseUntil: 0 };
    quotaGemini.parModele[modele].count += 1;
    if (firebaseDbUrl && axios) {
      executerEcritureSupabase(axios.put(`${firebaseDbUrl}/nyx/quota_gemini.json`, quotaGemini, { timeout: 5000 }), 'firebase/quota_gemini');
    }
  }

  function signalerErreurQuotaGemini(modele, dureePauseMs = 15 * 60 * 1000) {
    resetQuotaSiNouveauJour();
    if (!quotaGemini.parModele[modele]) quotaGemini.parModele[modele] = { count: 0, pauseUntil: 0 };
    quotaGemini.parModele[modele].pauseUntil = Date.now() + dureePauseMs;
    if (firebaseDbUrl && axios) {
      executerEcritureSupabase(axios.put(`${firebaseDbUrl}/nyx/quota_gemini.json`, quotaGemini, { timeout: 5000 }), 'firebase/quota_gemini_err');
    }
  }

  function getResumeQuotaGemini() {
    resetQuotaSiNouveauJour();
    return { ...quotaGemini, parModele: { ...quotaGemini.parModele } };
  }

  function listerSanteModeles() {
    return Array.from(santeModeles.values())
      .sort((a, b) => (b.successes - b.failures) - (a.successes - a.failures))
      .slice(0, 20)
      .map(e => ({
        key: e.key,
        provider: e.provider,
        model: e.model,
        state: e.state,
        successes: e.successes,
        failures: e.failures,
        latenceEmaMs: e.latenceEmaMs,
        openRestantSec: e.state === 'OPEN' && e.openUntilTs > Date.now() ? Math.round((e.openUntilTs - Date.now()) / 1000) : 0,
        lastError: e.lastError
      }));
  }

  function getResume() {
    let ouverts = 0;
    for (const entry of santeModeles.values()) if (entry.state === 'OPEN') ouverts++;
    return {
      totalRam: episodesRam.length,
      liensCausaux: causalEdges.size,
      modelesSuivis: santeModeles.size,
      ouverts,
      quotaGemini: getResumeQuotaGemini()
    };
  }

  return {
    extraireVecteurEtat22,
    estModeleDisponible,
    enregistrerResultatLlm,
    synchroniserSanteDepuisCloud,
    choisirModeleOptimal,
    ouvrirEpisode,
    cloturerEpisode,
    enregistrerEpisodeComplet,
    appliquerRecompenseDifferee,
    echantillonnerReplay,
    enregistrerLienCausal,
    consulterLiensCausaux,
    peutAppelerModeleGemini,
    enregistrerConsommationGemini,
    signalerErreurQuotaGemini,
    getResumeQuotaGemini,
    listerSanteModeles,
    getResume
  };
}

module.exports = {
  createEpisodesEngine,
  extraireVecteurEtat22
};
