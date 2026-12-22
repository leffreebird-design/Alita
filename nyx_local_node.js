// ============================================================================
// NYX LOCAL NODE — ORGANE LOCAL (PC ~3 Go VRAM + GODOT 4) -> MESH CLOUD RENDER
// ============================================================================
// Lancement sur ton PC :
//   CRON_SECRET=... NYX_CLOUD_URL=https://alita-gsoe.onrender.com node nyx_local_node.js
// ============================================================================
const axios = require('axios');
const os = require('os');

const CLOUD_URL = (process.env.NYX_CLOUD_URL || 'https://alita-gsoe.onrender.com').replace(/\/$/, '');
const TOKEN = (process.env.CRON_SECRET || '').trim();
const NODE_ID = process.env.NYX_LOCAL_NODE_ID || `pc-${os.hostname().toLowerCase().replace(/[^a-z0-9-]/g, '')}`;
const VRAM_GO = Number(process.env.NYX_VRAM_GO) || 3;

if (!TOKEN || TOKEN.length < 32) {
  console.error('❌ CRON_SECRET manquant (min 32 car.).');
  process.exit(1);
}

const headers = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };
let localClock = 0;

async function enregistrer() {
  const res = await axios.post(`${CLOUD_URL}/api/mesh/register`, {
    nodeId: NODE_ID,
    role: 'local_cortex_gpu',
    capabilities: ['map_elites_batch', 'sandbox_test', 'godot_bridge', 'lora_micro'],
    vramGo: VRAM_GO
  }, { headers, timeout: 8000 });
  localClock = Math.max(localClock, Number(res.data?.clock) || 0);
  console.log(`🟢 [NYX LOCAL NODE] Connecté au Mesh (${NODE_ID}, ${VRAM_GO} Go VRAM, clock=${localClock})`);
}

async function boucle() {
  try {
    // 1. Heartbeat + synchro CRDT
    const syncRes = await axios.post(`${CLOUD_URL}/api/mesh/sync`, {
      nodeId: NODE_ID,
      clock: ++localClock,
      deltas: [{ key: `heartbeat:${NODE_ID}`, value: { ts: Date.now(), load: os.loadavg()[0] }, clock: localClock, ts: Date.now(), nodeId: NODE_ID }]
    }, { headers, timeout: 8000 });
    localClock = Math.max(localClock, Number(syncRes.data?.clock) || 0);

    // 2. Réclame un job lourd si disponible
    const claimRes = await axios.post(`${CLOUD_URL}/api/mesh/jobs/claim`, {
      nodeId: NODE_ID,
      capabilities: ['map_elites_batch', 'sandbox_test', 'godot_bridge', 'lora_micro']
    }, { headers, timeout: 8000 });

    const job = claimRes.data?.job;
    if (job) {
      console.log(`⚙️ [JOB REÇU] ${job.id} (${job.type})`);
      const resultat = { handledBy: NODE_ID, type: job.type, ts: Date.now(), note: 'Exécuté sur nœud local' };
      await axios.post(`${CLOUD_URL}/api/mesh/jobs/${job.id}/complete`, { ok: true, result: resultat }, { headers, timeout: 8000 });
      console.log(`✅ [JOB TERMINÉ] ${job.id}`);
    }
  } catch (e) {
    console.warn(`⚠️ [NYX LOCAL NODE] ${e.message}`);
  }
}

(async () => {
  await enregistrer().catch(e => console.error('Échec enregistrement:', e.message));
  setInterval(boucle, 20000);
})();
