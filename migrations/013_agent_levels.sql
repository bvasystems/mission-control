-- Leveling System para agentes
-- Baseado no PRD: L1 Observer → L2 Contributor → L3 Operator → L4 Trusted

ALTER TABLE agents
  ADD COLUMN IF NOT EXISTS level       TEXT    NOT NULL DEFAULT 'L1',
  ADD COLUMN IF NOT EXISTS level_name  TEXT    NOT NULL DEFAULT 'Observer',
  ADD COLUMN IF NOT EXISTS hired_at    TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS level_notes TEXT;

-- Tabela de histórico de promoções/rebaixamentos
CREATE TABLE IF NOT EXISTS agent_level_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id    TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  from_level  TEXT NOT NULL,
  to_level    TEXT NOT NULL,
  reason      TEXT,
  decided_by  TEXT NOT NULL DEFAULT 'jota',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tabela de requisições de contratação (para tela de aprovação)
CREATE TABLE IF NOT EXISTS hire_requests (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by   TEXT NOT NULL DEFAULT 'jota',
  agent_id       TEXT NOT NULL,
  agent_name     TEXT NOT NULL,
  agent_role     TEXT NOT NULL,
  department     TEXT NOT NULL,
  model          TEXT NOT NULL DEFAULT 'anthropic/claude-sonnet-4-6',
  justification  TEXT,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'executed')),
  decided_by     TEXT,
  decided_at     TIMESTAMPTZ,
  executed_at    TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Atualizar agentes existentes com níveis iniciais
UPDATE agents SET
  level      = 'L1',
  level_name = 'Observer',
  hired_at   = NOW()
WHERE level IS NULL OR level = 'L1';

-- Sofia começa em L2 (já tem papel definido)
UPDATE agents SET
  level      = 'L2',
  level_name = 'Contributor'
WHERE id = 'rh-agent';
