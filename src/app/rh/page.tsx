"use client";

import { useState } from "react";
import useSWR, { mutate } from "swr";
import {
  Users, UserPlus, TrendingUp, TrendingDown, CheckCircle2,
  XCircle, Clock, ChevronUp, ChevronDown, Loader2, Building2
} from "lucide-react";

const fetcher = (url: string) =>
  fetch(url, { headers: { "x-mc-token": process.env.NEXT_PUBLIC_MC_TOKEN || "" } })
    .then((r) => r.json()).then((d) => d.data ?? []);

const LEVEL_COLORS: Record<string, string> = {
  L1: "bg-zinc-700 text-zinc-300",
  L2: "bg-blue-900 text-blue-300",
  L3: "bg-amber-900 text-amber-300",
  L4: "bg-emerald-900 text-emerald-300",
};

const LEVEL_NAMES: Record<string, string> = {
  L1: "Observer", L2: "Contributor", L3: "Operator", L4: "Trusted",
};

const DEPT_LABELS: Record<string, string> = {
  diretoria: "Diretoria", desenvolvimento: "Desenvolvimento",
  operacoes: "Operações", design: "Design", rh: "RH", marketing: "Marketing",
};

function apiCall(url: string, method: string, body?: object) {
  return fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-mc-token": process.env.NEXT_PUBLIC_MC_TOKEN || "",
    },
    body: body ? JSON.stringify(body) : undefined,
  }).then((r) => r.json());
}

// ── Hire Request Card ─────────────────────────────────────────────────────────
function HireRequestCard({ req, onAction }: {
  req: {
    id: string; agent_id: string; agent_name: string; agent_role: string;
    department: string; model: string; justification: string;
    status: string; requested_by: string; created_at: string;
  };
  onAction: () => void;
}) {
  const [loading, setLoading] = useState<"approve" | "reject" | null>(null);

  const act = async (action: "approve" | "reject") => {
    setLoading(action);
    await apiCall(`/api/office/hire-requests/${req.id}`, "PATCH", { action, decided_by: "joao" });
    setLoading(null);
    onAction();
  };

  return (
    <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-white font-semibold text-base">{req.agent_name}</span>
            <span className="text-xs bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded">{req.agent_id}</span>
          </div>
          <p className="text-zinc-400 text-sm mt-0.5">{req.agent_role}</p>
        </div>
        <span className="text-xs bg-zinc-800 text-zinc-400 px-2 py-1 rounded flex items-center gap-1">
          <Building2 size={11} /> {DEPT_LABELS[req.department] || req.department}
        </span>
      </div>

      {req.justification && (
        <div className="bg-zinc-800 rounded-lg p-3 text-sm text-zinc-300 border-l-2 border-purple-500">
          {req.justification}
        </div>
      )}

      <div className="flex items-center gap-3 text-xs text-zinc-500">
        <span>Solicitado por <span className="text-zinc-400">{req.requested_by}</span></span>
        <span>·</span>
        <span>{new Date(req.created_at).toLocaleString("pt-BR", { timeZone: "America/Recife" })}</span>
        <span>·</span>
        <span className="text-zinc-400">{req.model.split("/").pop()}</span>
      </div>

      <div className="flex gap-2 pt-1">
        <button
          onClick={() => act("approve")}
          disabled={!!loading}
          className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-medium py-2 rounded-lg transition-colors"
        >
          {loading === "approve" ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
          Aprovar e Contratar
        </button>
        <button
          onClick={() => act("reject")}
          disabled={!!loading}
          className="flex items-center justify-center gap-2 bg-zinc-800 hover:bg-red-900 disabled:opacity-50 text-zinc-300 hover:text-red-300 text-sm font-medium px-4 py-2 rounded-lg transition-colors border border-zinc-700"
        >
          {loading === "reject" ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
          Rejeitar
        </button>
      </div>
    </div>
  );
}

// ── Agent Level Card ──────────────────────────────────────────────────────────
function AgentLevelCard({ agent, onAction }: {
  agent: {
    id: string; name: string; level: string; level_name: string;
    role: string; status: string; department: string;
  };
  onAction: () => void;
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [showReason, setShowReason] = useState(false);
  const [pendingLevel, setPendingLevel] = useState<string | null>(null);

  const levels = ["L1", "L2", "L3", "L4"];
  const currentIdx = levels.indexOf(agent.level || "L1");

  const startLevel = (toLevel: string) => {
    setPendingLevel(toLevel);
    setShowReason(true);
  };

  const confirmLevel = async () => {
    if (!pendingLevel) return;
    setLoading(pendingLevel);
    await apiCall("/api/office/level", "PATCH", {
      agent_id: agent.id, to_level: pendingLevel, reason, decided_by: "joao",
    });
    setLoading(null);
    setShowReason(false);
    setReason("");
    setPendingLevel(null);
    onAction();
  };

  return (
    <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-white font-medium">{agent.name}</span>
            <span className={`text-xs px-2 py-0.5 rounded font-mono ${LEVEL_COLORS[agent.level] || LEVEL_COLORS.L1}`}>
              {agent.level} · {agent.level_name || LEVEL_NAMES[agent.level] || "Observer"}
            </span>
          </div>
          <p className="text-zinc-500 text-xs mt-0.5">{agent.role}</p>
        </div>
        <span className={`w-2 h-2 rounded-full ${agent.status === "active" ? "bg-emerald-400" : "bg-zinc-600"}`} />
      </div>

      <div className="flex gap-1.5">
        {currentIdx < 3 && (
          <button
            onClick={() => startLevel(levels[currentIdx + 1])}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs bg-emerald-900/50 hover:bg-emerald-800 text-emerald-300 py-1.5 rounded-lg transition-colors border border-emerald-800"
          >
            <TrendingUp size={12} /> Promover para {levels[currentIdx + 1]}
          </button>
        )}
        {currentIdx > 0 && (
          <button
            onClick={() => startLevel(levels[currentIdx - 1])}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs bg-red-900/30 hover:bg-red-900/60 text-red-400 py-1.5 rounded-lg transition-colors border border-red-900"
          >
            <TrendingDown size={12} /> Rebaixar para {levels[currentIdx - 1]}
          </button>
        )}
      </div>

      {showReason && (
        <div className="flex flex-col gap-2 pt-1">
          <input
            type="text"
            placeholder={`Motivo para ${pendingLevel}...`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="bg-zinc-800 border border-zinc-600 rounded-lg px-3 py-1.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-400"
          />
          <div className="flex gap-2">
            <button
              onClick={confirmLevel}
              disabled={!!loading}
              className="flex-1 text-xs bg-zinc-700 hover:bg-zinc-600 text-white py-1.5 rounded-lg flex items-center justify-center gap-1"
            >
              {loading ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />}
              Confirmar
            </button>
            <button
              onClick={() => { setShowReason(false); setPendingLevel(null); setReason(""); }}
              className="text-xs text-zinc-500 hover:text-zinc-300 px-3"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function RHPage() {
  const [tab, setTab] = useState<"pending" | "team" | "history">("pending");
  const [showNewHire, setShowNewHire] = useState(false);
  const [newHire, setNewHire] = useState({
    agent_id: "", agent_name: "", agent_role: "", department: "desenvolvimento",
    model: "anthropic/claude-sonnet-4-6", justification: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const { data: pendingRequests = [], mutate: mutatePending } = useSWR(
    "/api/office/hire-requests?status=pending",
    fetcher, { refreshInterval: 10_000 }
  );

  const { data: agents = [], mutate: mutateAgents } = useSWR(
    "/api/dashboard/agents",
    fetcher, { refreshInterval: 15_000 }
  );

  const reload = () => { mutatePending(); mutateAgents(); };

  const submitHireRequest = async () => {
    if (!newHire.agent_id || !newHire.agent_name || !newHire.agent_role) return;
    setSubmitting(true);
    await apiCall("/api/office/hire-requests", "POST", { ...newHire, requested_by: "jota" });
    setSubmitting(false);
    setShowNewHire(false);
    setNewHire({ agent_id: "", agent_name: "", agent_role: "", department: "desenvolvimento", model: "anthropic/claude-sonnet-4-6", justification: "" });
    mutatePending();
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      {/* Header */}
      <div className="border-b border-zinc-800 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-purple-600 rounded-lg flex items-center justify-center">
              <Users size={16} />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-white">Gestão de Pessoas</h1>
              <p className="text-xs text-zinc-500">Contratação, promoção e performance dos agentes</p>
            </div>
          </div>
          <button
            onClick={() => setShowNewHire(!showNewHire)}
            className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <UserPlus size={14} /> Nova Requisição
          </button>
        </div>
      </div>

      {/* Nova requisição form */}
      {showNewHire && (
        <div className="border-b border-zinc-800 bg-zinc-900/50 px-6 py-4">
          <h3 className="text-sm font-medium text-zinc-300 mb-3">Requisição de Contratação</h3>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <input placeholder="ID (ex: lucas)" value={newHire.agent_id}
              onChange={(e) => setNewHire({ ...newHire, agent_id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
              className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500" />
            <input placeholder="Nome (ex: Lucas)" value={newHire.agent_name}
              onChange={(e) => setNewHire({ ...newHire, agent_name: e.target.value })}
              className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500" />
            <input placeholder="Função (ex: Dev Jr)" value={newHire.agent_role}
              onChange={(e) => setNewHire({ ...newHire, agent_role: e.target.value })}
              className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500" />
            <select value={newHire.department}
              onChange={(e) => setNewHire({ ...newHire, department: e.target.value })}
              className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500">
              {Object.entries(DEPT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <textarea placeholder="Justificativa (por que este agente é necessário?)" value={newHire.justification}
            onChange={(e) => setNewHire({ ...newHire, justification: e.target.value })}
            rows={2}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 resize-none mb-3" />
          <div className="flex gap-2">
            <button onClick={submitHireRequest} disabled={submitting}
              className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors">
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
              Enviar para aprovação
            </button>
            <button onClick={() => setShowNewHire(false)} className="text-sm text-zinc-500 hover:text-zinc-300 px-3">Cancelar</button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-zinc-800 px-6">
        <div className="flex gap-0">
          {([
            { key: "pending" as const, label: "Aprovações Pendentes", icon: Clock, badge: pendingRequests.length },
            { key: "team" as const, label: "Time & Níveis", icon: Users, badge: agents.length },
            { key: "history" as const, label: "Histórico", icon: CheckCircle2, badge: 0 },
          ]).map(({ key, label, icon: Icon, badge }) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-3 text-sm border-b-2 transition-colors ${tab === key ? "border-purple-500 text-white" : "border-transparent text-zinc-500 hover:text-zinc-300"}`}>
              <Icon size={14} /> {label}
              {badge > 0 && (
                <span className="bg-purple-600 text-white text-xs px-1.5 py-0.5 rounded-full min-w-[20px] text-center">{badge}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6 max-w-4xl mx-auto">
        {tab === "pending" && (
          <div className="flex flex-col gap-4">
            {pendingRequests.length === 0 ? (
              <div className="text-center text-zinc-500 py-16">
                <Clock size={32} className="mx-auto mb-3 opacity-30" />
                <p>Nenhuma requisição pendente</p>
              </div>
            ) : (
              pendingRequests.map((req: Parameters<typeof HireRequestCard>[0]["req"]) => (
                <HireRequestCard key={req.id} req={req} onAction={reload} />
              ))
            )}
          </div>
        )}

        {tab === "team" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {agents.map((agent: Parameters<typeof AgentLevelCard>[0]["agent"]) => (
              <AgentLevelCard key={agent.id} agent={agent} onAction={reload} />
            ))}
          </div>
        )}

        {tab === "history" && (
          <div className="text-center text-zinc-500 py-16">
            <CheckCircle2 size={32} className="mx-auto mb-3 opacity-30" />
            <p>Histórico de níveis disponível em breve</p>
          </div>
        )}
      </div>
    </div>
  );
}
