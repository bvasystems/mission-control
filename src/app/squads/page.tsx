"use client";

import { useState } from "react";
import useSWR from "swr";
import {
  Users, Play, Pause, CheckCircle2, XCircle, Clock,
  ChevronRight, Loader2, Zap, AlertTriangle, ArrowRight,
  RefreshCw, GitBranch, Radio,
} from "lucide-react";

const fetcher = (url: string) =>
  fetch(url, {
    headers: { "x-mc-token": process.env.NEXT_PUBLIC_MC_TOKEN || "" },
  }).then((r) => r.json());

// ── Status config ──────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType; dot: string }> = {
  draft:     { label: "Draft",     color: "text-zinc-400 bg-zinc-800 border-zinc-700",     icon: Clock,         dot: "bg-zinc-500" },
  active:    { label: "Ativo",     color: "text-emerald-400 bg-emerald-950 border-emerald-800", icon: Radio,     dot: "bg-emerald-400 animate-pulse shadow-[0_0_6px_#34d399]" },
  paused:    { label: "Pausado",   color: "text-amber-400 bg-amber-950 border-amber-800",   icon: Pause,         dot: "bg-amber-400" },
  completed: { label: "Concluído", color: "text-blue-400 bg-blue-950 border-blue-800",      icon: CheckCircle2,  dot: "bg-blue-400" },
  failed:    { label: "Falhou",    color: "text-red-400 bg-red-950 border-red-800",         icon: XCircle,       dot: "bg-red-400" },
};

const MEMBER_STATUS: Record<string, string> = {
  idle:    "text-zinc-500",
  running: "text-emerald-400",
  done:    "text-blue-400",
  blocked: "text-red-400",
  failed:  "text-red-500",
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

// ── Event log item ─────────────────────────────────────────────────────────────
function EventItem({ event }: { event: {
  id: number; event_type: string; message: string;
  agent_name: string | null; created_at: string;
}}) {
  const typeConfig: Record<string, { icon: string; color: string }> = {
    progress:  { icon: "→", color: "text-zinc-400" },
    handoff:   { icon: "⇒", color: "text-blue-400" },
    blocked:   { icon: "⚠", color: "text-amber-400" },
    error:     { icon: "✗", color: "text-red-400" },
    completed: { icon: "✓", color: "text-emerald-400" },
    note:      { icon: "·", color: "text-zinc-500" },
  };
  const cfg = typeConfig[event.event_type] || typeConfig.note;
  const time = new Date(event.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="flex gap-3 items-start text-sm py-2 border-b border-white/[0.04] last:border-0">
      <span className={`font-mono shrink-0 mt-0.5 ${cfg.color}`}>{cfg.icon}</span>
      <div className="flex-1 min-w-0">
        <p className="text-zinc-300 leading-snug">{event.message}</p>
        {event.agent_name && (
          <p className="text-zinc-600 text-xs mt-0.5">{event.agent_name}</p>
        )}
      </div>
      <span className="text-zinc-600 text-xs shrink-0 font-mono">{time}</span>
    </div>
  );
}

// ── Member pipeline ────────────────────────────────────────────────────────────
function MemberPipeline({ members }: { members: {
  agent_id: string; agent_name: string; role_in_squad: string;
  order_index: number; status: string; skills: string[];
}[]}) {
  if (!members || members.length === 0) return (
    <p className="text-zinc-600 text-sm">Nenhum membro configurado</p>
  );

  const sorted = [...members].sort((a, b) => a.order_index - b.order_index);

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {sorted.map((m, i) => (
        <div key={m.agent_id} className="flex items-center gap-1">
          <div className="flex flex-col items-center">
            <div className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors
              ${m.status === "running" ? "border-emerald-700 bg-emerald-950 text-emerald-300" :
                m.status === "done"    ? "border-blue-700 bg-blue-950 text-blue-300" :
                m.status === "blocked" ? "border-red-700 bg-red-950 text-red-300" :
                "border-zinc-700 bg-zinc-900 text-zinc-400"}`}>
              {m.agent_name}
            </div>
            <span className="text-zinc-600 text-[10px] mt-0.5">{m.role_in_squad}</span>
          </div>
          {i < sorted.length - 1 && (
            <ArrowRight size={14} className="text-zinc-700 shrink-0 mb-3" />
          )}
        </div>
      ))}
    </div>
  );
}

// ── Squad Card ─────────────────────────────────────────────────────────────────
function SquadCard({
  squad, onSelect, selected,
}: {
  squad: {
    id: string; name: string; objective: string; status: string;
    leader_name: string | null; member_count: number; members: {
      agent_id: string; agent_name: string; role_in_squad: string;
      order_index: number; status: string; skills: string[];
    }[] | null;
    created_at: string;
  };
  onSelect: (id: string) => void;
  selected: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const cfg = STATUS_CONFIG[squad.status] || STATUS_CONFIG.draft;
  const StatusIcon = cfg.icon;

  const handleRun = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Disparar execução do squad "${squad.name}"?`)) return;
    setLoading(true);
    await apiCall(`/api/squads/${squad.id}/run`, "POST", { triggered_by: "joao" });
    setLoading(false);
    window.location.reload();
  };

  return (
    <div
      onClick={() => onSelect(squad.id)}
      className={`bg-zinc-900 border rounded-xl p-5 cursor-pointer transition-all duration-200 hover:border-zinc-600 flex flex-col gap-4
        ${selected ? "border-blue-600 shadow-[0_0_0_1px_rgba(59,130,246,0.3)]" : "border-zinc-800"}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-xs font-medium ${cfg.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
              {cfg.label}
            </span>
            {squad.leader_name && (
              <span className="text-zinc-600 text-xs">líder: {squad.leader_name}</span>
            )}
          </div>
          <h3 className="text-zinc-100 font-semibold text-base leading-tight">{squad.name}</h3>
          <p className="text-zinc-500 text-sm mt-1 leading-snug line-clamp-2">{squad.objective}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          {(squad.status === "draft" || squad.status === "paused") && (
            <button
              onClick={handleRun}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-800 text-emerald-300 text-xs font-medium transition-colors"
            >
              {loading ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              Run
            </button>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); onSelect(squad.id); }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-400 text-xs transition-colors"
          >
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* Pipeline */}
      <MemberPipeline members={squad.members || []} />

      {/* Footer */}
      <div className="flex items-center gap-4 text-xs text-zinc-600 border-t border-white/[0.05] pt-3">
        <span className="flex items-center gap-1">
          <Users size={11} />
          {squad.member_count} agente{squad.member_count !== 1 ? "s" : ""}
        </span>
        <span className="flex items-center gap-1">
          <GitBranch size={11} />
          {new Date(squad.created_at).toLocaleDateString("pt-BR")}
        </span>
      </div>
    </div>
  );
}

// ── Detail panel ───────────────────────────────────────────────────────────────
function SquadDetail({ squadId, onClose }: { squadId: string; onClose: () => void }) {
  const { data, isLoading, mutate } = useSWR(
    `/api/squads/${squadId}`,
    fetcher,
    { refreshInterval: 5000 }
  );
  const { data: eventsData } = useSWR(
    `/api/squads/${squadId}/events`,
    fetcher,
    { refreshInterval: 3000 }
  );

  if (isLoading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 size={24} className="animate-spin text-zinc-500" />
    </div>
  );

  if (!data?.squad) return (
    <div className="text-zinc-500 text-sm p-4">Squad não encontrado</div>
  );

  const { squad, members, runs } = data;
  const cfg = STATUS_CONFIG[squad.status] || STATUS_CONFIG.draft;
  const events = eventsData?.events || [];

  const handleStatusChange = async (status: string) => {
    await apiCall(`/api/squads/${squadId}`, "PATCH", { status });
    mutate();
  };

  return (
    <div className="flex flex-col gap-6 h-full overflow-y-auto pb-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 sticky top-0 bg-zinc-950 pt-1 pb-4 border-b border-white/[0.06] z-10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-xs font-medium ${cfg.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
              {cfg.label}
            </span>
          </div>
          <h2 className="text-xl font-bold text-zinc-100">{squad.name}</h2>
          <p className="text-zinc-500 text-sm mt-1">{squad.objective}</p>
        </div>
        <button onClick={onClose} className="text-zinc-500 hover:text-zinc-300 text-xs mt-1 shrink-0">
          Fechar
        </button>
      </div>

      {/* Pipeline detalhado */}
      <div>
        <p className="text-zinc-500 text-xs uppercase tracking-widest mb-3">Pipeline</p>
        <div className="flex flex-col gap-2">
          {(members || []).sort((a: {order_index: number}, b: {order_index: number}) => a.order_index - b.order_index).map((m: {
            agent_id: string; agent_name: string; role_in_squad: string;
            order_index: number; status: string; skills: string[];
            level_name: string; department: string;
          }) => (
            <div key={m.agent_id}
              className={`flex items-center gap-3 p-3 rounded-xl border transition-colors
                ${m.status === "running" ? "border-emerald-700 bg-emerald-950/40" :
                  m.status === "done"    ? "border-blue-700/40 bg-blue-950/20" :
                  m.status === "blocked" ? "border-red-700/40 bg-red-950/20" :
                  "border-zinc-800 bg-zinc-900/50"}`}>
              <div className={`w-2 h-2 rounded-full shrink-0 ${MEMBER_STATUS[m.status] || "text-zinc-500"}`
                .replace("text-", "bg-")} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-200 font-medium text-sm">{m.agent_name}</span>
                  <span className="text-zinc-600 text-xs">·</span>
                  <span className="text-zinc-500 text-xs">{m.role_in_squad}</span>
                </div>
                {m.skills && m.skills.length > 0 && (
                  <div className="flex gap-1 mt-1 flex-wrap">
                    {m.skills.map((s: string) => (
                      <span key={s} className="text-zinc-600 text-[10px] bg-zinc-800 px-1.5 py-0.5 rounded">{s}</span>
                    ))}
                  </div>
                )}
              </div>
              <span className={`text-xs font-medium shrink-0 ${MEMBER_STATUS[m.status] || "text-zinc-600"}`}>
                {m.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Eventos recentes */}
      <div>
        <p className="text-zinc-500 text-xs uppercase tracking-widest mb-3">Eventos recentes</p>
        {events.length === 0 ? (
          <p className="text-zinc-700 text-sm">Nenhum evento ainda</p>
        ) : (
          <div className="bg-zinc-900 rounded-xl border border-zinc-800 divide-y divide-zinc-800/50 px-4">
            {events.slice(0, 20).map((e: {
              id: number; event_type: string; message: string;
              agent_name: string | null; created_at: string;
            }) => (
              <EventItem key={e.id} event={e} />
            ))}
          </div>
        )}
      </div>

      {/* Histórico de runs */}
      {runs && runs.length > 0 && (
        <div>
          <p className="text-zinc-500 text-xs uppercase tracking-widest mb-3">Runs</p>
          <div className="flex flex-col gap-2">
            {runs.map((r: {
              id: number; status: string; triggered_by: string;
              started_at: string; completed_at: string | null; duration_ms: number | null;
            }) => {
              const rCfg = STATUS_CONFIG[r.status] || STATUS_CONFIG.draft;
              return (
                <div key={r.id} className="flex items-center justify-between p-3 bg-zinc-900 border border-zinc-800 rounded-xl">
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs ${rCfg.color}`}>
                      {r.status}
                    </span>
                    <span className="text-zinc-500 text-xs">por {r.triggered_by}</span>
                  </div>
                  <div className="text-zinc-600 text-xs">
                    {r.duration_ms ? `${Math.round(r.duration_ms / 1000)}s` : "—"}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Ações */}
      <div className="border-t border-white/[0.06] pt-4">
        <p className="text-zinc-500 text-xs uppercase tracking-widest mb-3">Ações</p>
        <div className="flex gap-2 flex-wrap">
          {squad.status === "active" && (
            <button
              onClick={() => handleStatusChange("paused")}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-950/40 hover:bg-amber-900/60 border border-amber-800 text-amber-300 text-xs font-medium transition-colors"
            >
              <Pause size={13} /> Pausar
            </button>
          )}
          {squad.status === "paused" && (
            <button
              onClick={() => handleStatusChange("active")}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-800 text-emerald-300 text-xs font-medium transition-colors"
            >
              <Play size={13} /> Retomar
            </button>
          )}
          {squad.status !== "completed" && squad.status !== "failed" && (
            <button
              onClick={() => { if (confirm("Marcar squad como concluído?")) handleStatusChange("completed"); }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-950/40 hover:bg-blue-900/60 border border-blue-800 text-blue-300 text-xs font-medium transition-colors"
            >
              <CheckCircle2 size={13} /> Concluir
            </button>
          )}
          <button
            onClick={() => mutate()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-400 text-xs font-medium transition-colors"
          >
            <RefreshCw size={13} /> Atualizar
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────
export default function SquadsPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data, isLoading, mutate } = useSWR(
    `/api/squads${statusFilter !== "all" ? `?status=${statusFilter}` : ""}`,
    fetcher,
    { refreshInterval: 10000 }
  );

  const squads = data?.squads || [];
  const counts = squads.reduce((acc: Record<string, number>, s: { status: string }) => {
    acc[s.status] = (acc[s.status] || 0) + 1;
    return acc;
  }, {});

  const filters = [
    { key: "all", label: "Todos" },
    { key: "active", label: "Ativos" },
    { key: "draft", label: "Draft" },
    { key: "completed", label: "Concluídos" },
    { key: "failed", label: "Falhos" },
  ];

  return (
    <div className="flex h-full">
      {/* Lista */}
      <div className={`flex flex-col transition-all duration-300 ${selectedId ? "w-1/2" : "w-full"} border-r border-white/[0.06]`}>
        {/* Header */}
        <div className="px-8 pt-8 pb-6 border-b border-white/[0.06]">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-zinc-100 flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-violet-500/20 border border-violet-500/30 flex items-center justify-center">
                  <Zap size={16} className="text-violet-400" />
                </div>
                Squads
              </h1>
              <p className="text-zinc-500 text-sm mt-1">
                {squads.length} squad{squads.length !== 1 ? "s" : ""} · pipelines de agentes
              </p>
            </div>
            <button
              onClick={() => mutate()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-400 text-xs transition-colors"
            >
              <RefreshCw size={13} /> Atualizar
            </button>
          </div>

          {/* Stats rápidos */}
          <div className="grid grid-cols-4 gap-3 mb-6">
            {[
              { label: "Ativos", value: counts.active || 0, color: "text-emerald-400" },
              { label: "Draft", value: counts.draft || 0, color: "text-zinc-400" },
              { label: "Concluídos", value: counts.completed || 0, color: "text-blue-400" },
              { label: "Falhos", value: counts.failed || 0, color: "text-red-400" },
            ].map((s) => (
              <div key={s.label} className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
                <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                <p className="text-zinc-500 text-xs">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Filtros */}
          <div className="flex gap-1">
            {filters.map((f) => (
              <button
                key={f.key}
                onClick={() => setStatusFilter(f.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  statusFilter === f.key
                    ? "bg-zinc-700 text-zinc-100 border border-zinc-600"
                    : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Cards */}
        <div className="flex-1 overflow-y-auto px-8 py-6">
          {isLoading ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 size={20} className="animate-spin text-zinc-500" />
            </div>
          ) : squads.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center">
              <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-4">
                <GitBranch size={20} className="text-zinc-600" />
              </div>
              <p className="text-zinc-400 font-medium">Nenhum squad ainda</p>
              <p className="text-zinc-600 text-sm mt-1">
                Peça para o Jota propor um squad com <code className="text-zinc-500 bg-zinc-800 px-1 rounded">PROPOSTA DE SQUAD | nome</code>
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {squads.map((s: Parameters<typeof SquadCard>[0]["squad"]) => (
                <SquadCard
                  key={s.id}
                  squad={s}
                  onSelect={setSelectedId}
                  selected={selectedId === s.id}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detail panel */}
      {selectedId && (
        <div className="w-1/2 px-8 py-8 overflow-hidden flex flex-col">
          <SquadDetail
            squadId={selectedId}
            onClose={() => setSelectedId(null)}
          />
        </div>
      )}
    </div>
  );
}
