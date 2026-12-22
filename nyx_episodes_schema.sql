-- ============================================================================
-- NYX V3 — SCHÉMA SUPABASE (APPRENTISSAGE CONTINU, MAP-ELITES, SANTÉ & MESH)
-- ============================================================================
-- À exécuter une seule fois dans le SQL Editor de Supabase.
-- Toutes les tables utilisent IF NOT EXISTS (idempotent, aucun écrasement).
-- ============================================================================

-- 1. Journal structuré des épisodes (state -> action -> reward différée)
CREATE TABLE IF NOT EXISTS nyx_episodes (
  id UUID PRIMARY KEY,
  node_id TEXT NOT NULL DEFAULT 'render-core',
  date_paris TEXT,
  source TEXT NOT NULL,
  action TEXT NOT NULL,
  state_vec JSONB,
  provider TEXT,
  model TEXT,
  success BOOLEAN,
  latency_ms INTEGER DEFAULT 0,
  token_cost INTEGER DEFAULT 0,
  immediate_score REAL,
  delayed_reward REAL,
  delayed_signal TEXT,
  salience REAL DEFAULT 0.3,
  error_msg TEXT,
  result_summary TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nyx_episodes_created_at ON nyx_episodes (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nyx_episodes_source_action ON nyx_episodes (source, action);
CREATE INDEX IF NOT EXISTS idx_nyx_episodes_salience ON nyx_episodes (salience DESC);

-- 2. Circuit breakers persistants & statistiques Bandit contextuel par modèle LLM
CREATE TABLE IF NOT EXISTS nyx_llm_health (
  model_key TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'CLOSED',
  failures INTEGER NOT NULL DEFAULT 0,
  successes INTEGER NOT NULL DEFAULT 0,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  latency_ema_ms INTEGER NOT NULL DEFAULT 1200,
  open_until_ts BIGINT NOT NULL DEFAULT 0,
  last_error TEXT DEFAULT '',
  task_stats JSONB DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nyx_llm_health_state ON nyx_llm_health (state);

-- 3. Graphe causal léger (situation -> action -> conséquence observée)
CREATE TABLE IF NOT EXISTS nyx_causal_edges (
  edge_key TEXT PRIMARY KEY,
  situation TEXT NOT NULL,
  action TEXT NOT NULL,
  consequence TEXT NOT NULL,
  valence REAL NOT NULL DEFAULT 0,
  confidence REAL NOT NULL DEFAULT 0.55,
  occurrences INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nyx_causal_situation ON nyx_causal_edges (situation);
CREATE INDEX IF NOT EXISTS idx_nyx_causal_confidence ON nyx_causal_edges (confidence DESC);

-- 4. Versions immuables de génomes MAP-Elites & réseaux CTRNN (Time-Travel / Rollback)
CREATE TABLE IF NOT EXISTS nyx_genome_versions (
  id BIGSERIAL PRIMARY KEY,
  generation INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'map_elites',
  fitness REAL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  is_shadow BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL,
  hmac_seal TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nyx_genome_kind_gen ON nyx_genome_versions (kind, generation DESC);

-- 5. Nœuds distribués & baux de tâches (Render Cortex / Worker / PC local / Godot)
CREATE TABLE IF NOT EXISTS nyx_mesh_nodes (
  node_id TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'worker',
  status TEXT NOT NULL DEFAULT 'online',
  capabilities JSONB DEFAULT '[]'::jsonb,
  active_lease TEXT,
  lease_expires_at TIMESTAMPTZ,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Nettoyage doux optionnel : conserver les 90 derniers jours d'épisodes banals (les plus saillants restent)
CREATE OR REPLACE FUNCTION purger_vieux_episodes_nyx(jours INTEGER DEFAULT 90)
RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE
  supprimes INTEGER;
BEGIN
  DELETE FROM nyx_episodes
  WHERE created_at < now() - make_interval(days => jours)
    AND salience < 0.75;
  GET DIAGNOSTICS supprimes = ROW_COUNT;
  RETURN supprimes;
END;
$$;

-- Note sécurité : si la clé anon est exposée côté navigateur, activez RLS et
-- n'autorisez l'accès qu'au rôle service_role utilisé côté serveur Render.
