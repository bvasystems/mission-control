-- Migration 014: Squad System
-- Criado: 2026-03-21

-- Tabela principal de squads
CREATE TABLE IF NOT EXISTS squads (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name        TEXT NOT NULL,
  objective   TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'draft',
  -- draft | active | paused | completed | failed
  leader_id   TEXT REFERENCES agents_status(id),
  created_by  TEXT NOT NULL DEFAULT 'jota',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at  TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  metadata    JSONB DEFAULT '{}'::jsonb
);

-- Membros de cada squad
CREATE TABLE IF NOT EXISTS squad_members (
  id          BIGSERIAL PRIMARY KEY,
  squad_id    TEXT NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  agent_id    TEXT NOT NULL REFERENCES agents_status(id),
  role_in_squad TEXT NOT NULL,
  -- ex: "pesquisa", "execução", "revisão", "publicação"
  skills      TEXT[] DEFAULT '{}',
  -- skills ativas neste squad
  order_index INT NOT NULL DEFAULT 0,
  -- ordem de execução no pipeline (0 = paralelo ou primeiro)
  status      TEXT NOT NULL DEFAULT 'idle',
  -- idle | running | done | blocked | failed
  started_at  TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  output_ref  TEXT,
  -- referência ao output produzido (path ou URL)
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Histórico de execuções de squad
CREATE TABLE IF NOT EXISTS squad_runs (
  id          BIGSERIAL PRIMARY KEY,
  squad_id    TEXT NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  triggered_by TEXT NOT NULL DEFAULT 'manual',
  -- manual | cron | agent | webhook
  status      TEXT NOT NULL DEFAULT 'running',
  -- running | completed | failed | cancelled
  input       JSONB DEFAULT '{}'::jsonb,
  output      JSONB DEFAULT '{}'::jsonb,
  error       TEXT,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  duration_ms  INT
);

-- Log de eventos por run (handoffs, erros, checkpoints)
CREATE TABLE IF NOT EXISTS squad_events (
  id          BIGSERIAL PRIMARY KEY,
  run_id      BIGINT NOT NULL REFERENCES squad_runs(id) ON DELETE CASCADE,
  squad_id    TEXT NOT NULL,
  agent_id    TEXT,
  event_type  TEXT NOT NULL,
  -- handoff | progress | error | blocked | completed | note
  message     TEXT NOT NULL,
  payload     JSONB DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_squads_status ON squads(status);
CREATE INDEX IF NOT EXISTS idx_squad_members_squad ON squad_members(squad_id);
CREATE INDEX IF NOT EXISTS idx_squad_members_agent ON squad_members(agent_id);
CREATE INDEX IF NOT EXISTS idx_squad_runs_squad ON squad_runs(squad_id);
CREATE INDEX IF NOT EXISTS idx_squad_events_run ON squad_events(run_id);
CREATE INDEX IF NOT EXISTS idx_squad_events_squad ON squad_events(squad_id);
