// ============================================================================
// NYX MESH — FÉDÉRATION ASYMÉTRIQUE CLOUD / LOCAL (CRDT + DÉLÉGATION DE JOBS)
// ============================================================================
// - Tronc Cloud (Render) : survie 24/7, Telegram/PWA, arbitrage des deltas
// - Nœuds Locaux (PC 3 Go VRAM / Godot 4 / Docker) : QA Godot + captures rendu,
//   gros calculs MAP-Elites, LoRA/micro-modèle local, tests sandbox isolés
// - Synchronisation par deltas horodatés (LWW-Element-Map + horloge logique)
// ============================================================================
const crypto = require('crypto');

function createMeshEngine(deps = {}) {
  const {
    axios = null,
    firebaseDbUrl = '',
    obtenirHorodatageParis = () => new Date().toISOString(),
    nodeId = process.env.NYX_NODE_ID || 'render-cortex'
  } = deps;

  let lamportClock = 0;
  const nodes = new Map();
  const crdtState = new Map();
  const jobQueue = new Map();
  const completeListeners = [];

  function tick(remoteClock = 0) {
    lamportClock = Math.max(lamportClock, Number(remoteClock) || 0) + 1;
    return lamportClock;
  }

  function onJobComplete(fn) {
    if (typeof fn === 'function') completeListeners.push(fn);
  }

  function registerNode(info = {}) {
    const id = String(info.nodeId || '').trim().slice(0, 64);
    if (!id) throw new Error('nodeId requis');
    const now = Date.now();
    const entry = {
      nodeId: id,
      role: String(info.role || 'local_worker').slice(0, 40),
      capabilities: Array.isArray(info.capabilities) ? info.capabilities.slice(0, 16) : ['map_elites', 'sandbox'],
      vramGo: Number(info.vramGo) || 0,
      meta: (info.meta && typeof info.meta === 'object') ? info.meta : {},
      lastSeenTs: now,
      lastSeenParis: obtenirHorodatageParis(),
      status: 'online'
    };
    nodes.set(id, entry);
    if (firebaseDbUrl && axios) {
      axios.put(`${firebaseDbUrl}/nyx/mesh_nodes/${encodeURIComponent(id)}.json`, entry, { timeout: 4000 }).catch(() => {});
    }
    return entry;
  }

  function listerNoeuds() {
    const now = Date.now();
    const out = [];
    for (const [id, n] of nodes.entries()) {
      const actif = (now - (n.lastSeenTs || 0)) < 120 * 1000;
      out.push({ ...n, status: actif ? 'online' : 'offline', ageSec: Math.round((now - (n.lastSeenTs || 0)) / 1000) });
    }
    return out;
  }

  function trouverNoeudCapable(capability) {
    const cap = String(capability || '').trim();
    const enLigne = listerNoeuds().filter(n => n.status === 'online');
    if (!cap) return enLigne[0] || null;
    return enLigne.find(n => Array.isArray(n.capabilities) && (n.capabilities.includes(cap) || n.capabilities.includes('*'))) || null;
  }

  function appliquerDeltaCRDT(key, value, remoteMeta = {}) {
    const k = String(key || '').trim().slice(0, 120);
    if (!k) return { applied: false };
    const rClock = Number(remoteMeta.clock) || tick();
    const rTs = Number(remoteMeta.ts) || Date.now();
    const rNode = String(remoteMeta.nodeId || nodeId);
    tick(rClock);

    const cur = crdtState.get(k);
    const wins = !cur
      || rClock > cur.clock
      || (rClock === cur.clock && rTs > cur.ts)
      || (rClock === cur.clock && rTs === cur.ts && rNode > cur.nodeId);

    if (wins) {
      const next = { value, ts: rTs, clock: rClock, nodeId: rNode };
      crdtState.set(k, next);
      return { applied: true, entry: next };
    }
    return { applied: false, entry: cur };
  }

  function synchroniserDeltas(remoteDeltas = [], remoteClock = 0, fromNode = 'local', metaUpdate = null) {
    tick(remoteClock);
    if (fromNode) {
      if (!nodes.has(fromNode)) {
        registerNode({
          nodeId: fromNode,
          role: 'local_cortex_gpu',
          capabilities: Array.isArray(metaUpdate?.capabilities) ? metaUpdate.capabilities : ['map_elites_batch', 'sandbox_test', 'jarvis_speak'],
          vramGo: Number(metaUpdate?.vramGo) || 0,
          meta: (metaUpdate && typeof metaUpdate === 'object') ? metaUpdate : {}
        });
      } else {
        const n = nodes.get(fromNode);
        n.lastSeenTs = Date.now();
        n.lastSeenParis = obtenirHorodatageParis();
        if (metaUpdate && typeof metaUpdate === 'object') {
          if (Array.isArray(metaUpdate.capabilities) && metaUpdate.capabilities.length > 0) {
            n.capabilities = metaUpdate.capabilities.slice(0, 16);
          }
          n.meta = { ...(n.meta || {}), ...metaUpdate };
        }
      }
    }
    let appliedCount = 0;
    for (const d of (Array.isArray(remoteDeltas) ? remoteDeltas : [])) {
      if (!d || !d.key) continue;
      const res = appliquerDeltaCRDT(d.key, d.value, { clock: d.clock, ts: d.ts, nodeId: d.nodeId || fromNode });
      if (res.applied) appliedCount++;
    }
    const snapshot = [];
    for (const [k, v] of crdtState.entries()) {
      snapshot.push({ key: k, ...v });
    }
    return {
      nodeId,
      clock: lamportClock,
      appliedCount,
      state: snapshot.slice(-100)
    };
  }

  function creerJob(type, payload = {}) {
    const id = `job_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const job = {
      id,
      type: String(type || 'map_elites_batch').slice(0, 48),
      payload,
      status: 'pending',
      assignedTo: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      result: null,
      error: null
    };
    jobQueue.set(id, job);
    if (jobQueue.size > 40) {
      const firstKey = jobQueue.keys().next().value;
      jobQueue.delete(firstKey);
    }
    return job;
  }

  function getJob(jobId) {
    return jobQueue.get(jobId) || null;
  }

  function reclamerJob(workerNodeId, capabilities = []) {
    const caps = new Set(Array.isArray(capabilities) ? capabilities : []);
    if (workerNodeId && nodes.has(workerNodeId)) {
      const n = nodes.get(workerNodeId);
      n.lastSeenTs = Date.now();
      n.lastSeenParis = obtenirHorodatageParis();
    }
    for (const job of jobQueue.values()) {
      if (job.status === 'pending' && (caps.size === 0 || caps.has(job.type) || caps.has('*'))) {
        job.status = 'running';
        job.assignedTo = workerNodeId;
        job.updatedAt = Date.now();
        return job;
      }
    }
    return null;
  }

  function allegementResultatEnRam(result) {
    if (!result || typeof result !== 'object') return result;
    const clone = { ...result };
    if (Array.isArray(clone.screenshots)) {
      clone.screenshots = clone.screenshots.map(s => ({
        name: s?.name || 'shot.png',
        mimeType: s?.mimeType || 'image/png',
        bytes: s?.data ? Buffer.byteLength(String(s.data), 'base64') : (s?.bytes || 0),
        purgedFromRam: true
      }));
    }
    if (clone.sourceFiles && typeof clone.sourceFiles === 'object') {
      clone.sourceFiles = { count: Object.keys(clone.sourceFiles).length, purgedFromRam: true };
    }
    return clone;
  }

  function terminerJob(jobId, { ok = true, result = null, error = null } = {}) {
    const job = jobQueue.get(jobId);
    if (!job) return null;
    job.status = ok ? 'done' : 'failed';
    job.error = error ? String(error).slice(0, 600) : null;
    job.updatedAt = Date.now();

    const fullSnapshot = {
      ...job,
      result
    };

    job.result = allegementResultatEnRam(result);
    if (job.payload && (job.payload.files || job.payload.overlayFiles)) {
      job.payload = {
        dossier: job.payload.dossier || '',
        nbFichiers: Object.keys(job.payload.files || job.payload.overlayFiles || {}).length,
        attempt: job.payload.attempt || 1,
        purgedFromRam: true
      };
    } else if (job.payload && job.payload.audio) {
      job.payload = {
        texte: String(job.payload.texte || '').slice(0, 260),
        source: String(job.payload.source || 'jarvis').slice(0, 40),
        audioBytes: Buffer.byteLength(String(job.payload.audio), 'base64'),
        purgedFromRam: true
      };
    }

    if (completeListeners.length > 0) {
      setImmediate(() => {
        for (const fn of completeListeners) {
          Promise.resolve()
            .then(() => fn(fullSnapshot))
            .catch(e => console.warn('[MESH LISTENER ERR]', e.message));
        }
      });
    }

    return job;
  }

  function getResume() {
    const allNodes = listerNoeuds();
    const online = allNodes.filter(n => n.status === 'online').length;
    let pending = 0, running = 0, done = 0, failed = 0;
    for (const j of jobQueue.values()) {
      if (j.status === 'pending') pending++;
      else if (j.status === 'running') running++;
      else if (j.status === 'done') done++;
      else if (j.status === 'failed') failed++;
    }
    return {
      nodeId,
      clock: lamportClock,
      nodesTotal: allNodes.length,
      nodesOnline: online,
      crdtKeys: crdtState.size,
      jobs: { pending, running, done, failed },
      nodes: allNodes
    };
  }

  function monterRoutesMesh(app, { assainirParametre, comparerTokenSecurise, CRON_SECRET }) {
    const checkAuth = (req, res) => {
      const tok = assainirParametre(req.headers['authorization']).replace(/^Bearer\s+/i, '');
      if (CRON_SECRET.length < 32 || !comparerTokenSecurise(tok, CRON_SECRET)) {
        res.status(401).json({ erreur: 'Accès Mesh refusé.' });
        return false;
      }
      return true;
    };

    app.get('/api/mesh/status', (req, res) => {
      if (!checkAuth(req, res)) return;
      return res.json(getResume());
    });

    app.post('/api/mesh/register', (req, res) => {
      if (!checkAuth(req, res)) return;
      try {
        const entry = registerNode(req.body || {});
        return res.json({ ok: true, node: entry, clock: lamportClock });
      } catch (e) {
        return res.status(400).json({ erreur: e.message });
      }
    });

    app.post('/api/mesh/sync', (req, res) => {
      if (!checkAuth(req, res)) return;
      const { deltas, clock, nodeId: fromNode, meta } = req.body || {};
      return res.json(synchroniserDeltas(deltas, clock, fromNode, meta));
    });

    app.post('/api/mesh/jobs/claim', (req, res) => {
      if (!checkAuth(req, res)) return;
      const { nodeId: workerId, capabilities } = req.body || {};
      const job = reclamerJob(String(workerId || 'local'), capabilities);
      return res.json({ job });
    });

    app.post('/api/mesh/jobs/:id/complete', (req, res) => {
      if (!checkAuth(req, res)) return;
      const updated = terminerJob(req.params.id, req.body || {});
      if (!updated) return res.status(404).json({ erreur: 'Job introuvable.' });
      return res.json({ ok: true, job: updated });
    });
  }

  return {
    registerNode,
    listerNoeuds,
    trouverNoeudCapable,
    onJobComplete,
    appliquerDeltaCRDT,
    synchroniserDeltas,
    creerJob,
    getJob,
    reclamerJob,
    terminerJob,
    getResume,
    monterRoutesMesh
  };
}

module.exports = { createMeshEngine };
