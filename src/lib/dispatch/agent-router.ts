import fs from "node:fs";
import path from "node:path";

export type OperationalState = "functional" | "partial" | "visual-only" | "experimental" | "dormant" | "disabled";
export type AgentType = "core" | "specialist" | "support" | "reviewer" | "leader" | "experimental";

export interface AgentRegistryEntry {
  id: string;
  name: string;
  leader: string | null;
  department: string;
  role: string;
  level: string;
  status: "active" | "idle" | "degraded" | "down";
  operational_state: OperationalState;
  type: AgentType;
  mission?: string;
  scope?: string[];
  out_of_scope?: string[];
  capability_tags?: string[];
  task_types_supported?: string[];
  can_lead?: boolean;
  can_review?: boolean;
  requires_review?: boolean;
  default_reviewer?: string | null;
  accepts_external_context?: boolean;
  memory_scope?: string[];
  context_access?: Record<string, unknown>;
  handoff_targets?: string[];
  fallback_agent?: string | null;
  delegation_priority?: number;
  readiness_score?: number;
  enabled?: boolean;
  notes?: string;
}

interface AgentRegistryFile {
  version: number;
  updated_at: string;
  agents: AgentRegistryEntry[];
}

export interface RoutingInput {
  title?: string;
  objective?: string;
  type?: string | null;
  projectKey?: string | null;
  assignedTo?: string | null;
  preferredAgentId?: string | null;
  requiredTags?: string[];
}

export interface RoutingDecision {
  eligible: AgentRegistryEntry[];
  owner: AgentRegistryEntry | null;
  reviewer: AgentRegistryEntry | null;
  fallback: AgentRegistryEntry | null;
  blocked: string[];
  reasoning: string[];
}

const REGISTRY_PATH = path.resolve(process.cwd(), "../shared/agent-registry-operational.json");

const TYPE_TAG_HINTS: Record<string, string[]> = {
  bug: ["debug", "backend", "frontend"],
  bugfix: ["debug", "backend", "frontend"],
  feature: ["backend", "frontend", "api"],
  automation: ["automation", "n8n", "integration"],
  integration: ["integration", "api", "automation"],
  ops: ["ops-health", "incident-detection", "risk"],
  review: ["review", "qa", "validation"],
  qa: ["qa", "validation", "review"],
  campaign: ["content-strategy", "marketing-coordination", "copy"],
  content: ["copy", "storytelling", "design-direction"],
  planning: ["planning", "coordination", "triage"],
};

function normalize(v?: string | null) {
  return String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function readRegistry(): AgentRegistryFile {
  const raw = fs.readFileSync(REGISTRY_PATH, "utf8");
  return JSON.parse(raw) as AgentRegistryFile;
}

function unique(items: string[]) {
  return [...new Set(items.map(normalize).filter(Boolean))];
}

function inferTags(input: RoutingInput) {
  const txt = `${input.title || ""} ${input.objective || ""} ${input.projectKey || ""}`.toLowerCase();
  const tags = new Set<string>(unique(input.requiredTags || []));

  const taskType = normalize(input.type);
  for (const hint of TYPE_TAG_HINTS[taskType] || []) tags.add(hint);

  const keywordMap: Array<[string, string[]]> = [
    ["n8n", ["n8n", "automation"]],
    ["automacao", ["automation"]],
    ["automação", ["automation"]],
    ["integracao", ["integration", "api"]],
    ["integração", ["integration", "api"]],
    ["api", ["api"]],
    ["bug", ["debug"]],
    ["erro", ["debug"]],
    ["frontend", ["frontend"]],
    ["backend", ["backend"]],
    ["copy", ["copy"]],
    ["headline", ["headlines"]],
    ["hook", ["hooks"]],
    ["roteiro", ["storytelling", "script"]],
    ["carrossel", ["carousel-build", "carousel-structure"]],
    ["design", ["design-direction", "visual-production"]],
    ["campanha", ["content-strategy", "marketing-coordination"]],
    ["conteudo", ["copy", "storytelling"]],
    ["conteúdo", ["copy", "storytelling"]],
    ["prioridade", ["prioritization"]],
    ["cron", ["cron-monitoring"]],
    ["incidente", ["incident-detection", "risk"]],
    ["risco", ["risk", "qa"]],
    ["qa", ["qa", "validation"]],
    ["revisao", ["review"]],
    ["revisão", ["review"]],
  ];

  for (const [keyword, mapped] of keywordMap) {
    if (txt.includes(keyword)) mapped.forEach((t) => tags.add(t));
  }

  return [...tags];
}

function scoreAgent(agent: AgentRegistryEntry, tags: string[], requestedId?: string | null) {
  let score = 0;
  const agentTags = new Set(unique(agent.capability_tags || []));
  const agentTypes = new Set(unique(agent.task_types_supported || []));

  if (normalize(requestedId) && normalize(requestedId) === normalize(agent.id)) score += 1000;
  if (agent.enabled === false) score -= 1000;
  if (["visual-only", "dormant", "disabled"].includes(agent.operational_state)) score -= 1000;
  if (agent.operational_state === "functional") score += 50;
  if (agent.operational_state === "partial") score += 20;
  if (agent.operational_state === "experimental") score -= 10;

  if (agent.status === "active") score += 20;
  if (agent.status === "idle") score += 10;
  if (agent.status === "degraded") score -= 15;
  if (agent.status === "down") score -= 50;

  for (const t of tags) {
    if (agentTags.has(t) || agentTypes.has(t)) score += 15;
  }

  score += Number(agent.delegation_priority || 0);
  score += Math.round(Number(agent.readiness_score || 0) / 5);

  if (agent.type === "leader") score -= 8;
  if (agent.type === "reviewer") score -= 3;

  return score;
}

export function routeTask(input: RoutingInput): RoutingDecision {
  const registry = readRegistry();
  const blocked: string[] = [];
  const reasoning: string[] = [];
  const inferredTags = inferTags(input);

  const eligible = registry.agents.filter((agent) => {
    if (agent.enabled === false) {
      blocked.push(`${agent.id}: frozen/disabled`);
      return false;
    }
    if (["visual-only", "dormant", "disabled"].includes(agent.operational_state)) {
      blocked.push(`${agent.id}: ${agent.operational_state}`);
      return false;
    }
    return true;
  });

  const ranked = eligible
    .map((agent) => ({ agent, score: scoreAgent(agent, inferredTags, input.preferredAgentId || input.assignedTo) }))
    .sort((a, b) => b.score - a.score);

  const owner = ranked[0]?.agent || null;
  if (owner) {
    reasoning.push(`owner=${owner.id} via score/routing tags: ${inferredTags.join(", ") || "none"}`);
  }

  const isEligibleSupport = (agent: AgentRegistryEntry | null | undefined) => {
    if (!agent) return false;
    if (agent.enabled === false) return false;
    if (["visual-only", "dormant", "disabled"].includes(agent.operational_state)) return false;
    return true;
  };

  let reviewer: AgentRegistryEntry | null = null;
  if (owner?.default_reviewer) {
    const preferredReviewer = registry.agents.find((a) => normalize(a.id) === normalize(owner.default_reviewer || "")) || null;
    reviewer = isEligibleSupport(preferredReviewer) ? preferredReviewer : null;
  }
  if (!reviewer && owner?.requires_review) {
    reviewer = registry.agents.find((a) => a.can_review && isEligibleSupport(a)) || null;
  }
  if (reviewer) reasoning.push(`reviewer=${reviewer.id}`);

  let fallback: AgentRegistryEntry | null = null;
  if (owner?.fallback_agent) {
    const preferredFallback = registry.agents.find((a) => normalize(a.id) === normalize(owner.fallback_agent || "")) || null;
    fallback = isEligibleSupport(preferredFallback) ? preferredFallback : null;
  }
  if (!fallback && ranked[1] && isEligibleSupport(ranked[1].agent)) fallback = ranked[1].agent;
  if (fallback) reasoning.push(`fallback=${fallback.id}`);

  return {
    eligible: ranked.map((r) => r.agent),
    owner,
    reviewer,
    fallback,
    blocked,
    reasoning,
  };
}
