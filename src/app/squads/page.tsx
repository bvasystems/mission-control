"use client";

import { useState, useEffect, useRef } from "react";
import useSWR from "swr";
import {
  Users, Play, CheckCircle2, XCircle, Clock,
  ChevronRight, Loader2, Zap, ArrowRight,
  RefreshCw, GitBranch, Radio, Terminal,
} from "lucide-react";

const fetcher = (url: string) =>
  fetch(url, {
    headers: { "x-mc-token": process.env.NEXT_PUBLIC_MC_TOKEN || "" },
  }).then((r) => r.json());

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

// ── Status config ──────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType; dot: string }> = {
  draft:     { label: "Draft",     color: "text-zinc-400 bg-zinc-800 border-zinc-700",         icon: Clock,        dot: "bg-zinc-500" },
  running:   { label: "Rodando",   color: "text-emerald-400 bg-emerald-950 border-emerald-800", icon: Radio,        dot: "bg-emerald-400 animate-pulse shadow-[0_0_6px_#34d399]" },
  completed: { label: "Concluído", color: "text-blue-400 bg-blue-950 border-blue-800",          icon: CheckCircle2, dot: "bg-blue-400" },
  failed:    { label: "Falhou",    color: "text-red-400 bg-red-950 border-red-800",             icon: XCircle,      dot: "bg-red-400" },
};

const MEMBER_STATUS_STYLE: Record<string, { border: string; bg: string; dot: string; label: string }> = {
  idle:    { border: "border-zinc-800",       bg: "bg-zinc-900/50",    dot: "bg-zinc-600",                                                label: "idle" },
  running: { border: "border-emerald-600",    bg: "bg-emerald-950/60", dot: "bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]",      label: "executando" },
  done:    { border: "border-blue-700/50",    bg: "bg-blue-950/20",    dot: "bg-blue-400",                                                label: "concluído" },
  blocked: { border: "border-amber-700/50",   bg: "bg-amber-950/20",   dot: "bg-amber-400",                                               label: "bloqueado" },
  failed:  { border: "border-red-700/50",     bg: "bg-red-950/20",     dot: "bg-red-500",                                                 label: "falhou" },
  pending: { border: "border-zinc-800",       bg: "bg-zinc-900/30",    dot: "bg-zinc-700",                                                label: "aguardando" },
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function useElapsed(startedAt: string | null, running: boolean): string {
  const [elapsed, setElapsed] = useState("");
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!running || !startedAt) { setElapsed(""); return; }
    const tick = () => {
      const s = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
      setElapsed(s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${s % 60}s`);
    };
    tick();
    ref.current = setInterval(tick, 1000);
    return () => { if (ref.current) clearInterval(ref.current); };
  }, [running, startedAt]);

  return elapsed;
}

// ── Event log item ─────────────────────────────────────────────────────────────
type EventRow = { id: number; event_type: string; message: string; agent_name: string | null; created_at: string; };

function EventItem({ event }: { event: EventRow }) {
  const cfg: Record<string, { icon: string; color: string }> = {
    progress:  { icon: "→", color: "text-zinc-400" },
    handoff:   { icon: "⇒", color: "text-blue-400" },
    blocked:   { icon: "⚠", color: "text-amber-400" },
    error:     { icon: "✗", color: "text-red-400" },
    completed: { icon: "✓", color: "text-emerald-400" },
    note:      { icon: "·", color: "text-zinc-500" },
  };
  const c = cfg[event.event_type] || cfg.note;
  const time = new Date(event.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <div className="flex gap-3 items-start text-sm py-2 border-b border-white/[0.04] last:border-0">
      <span className={`font-mono shrink-0 mt-0.5 w-4 text-center ${c.color}`}>{c.icon}</span>
      <div className="flex-1 min-w-0">
        <p className="text-zinc-300 leading-snug">{event.message}</p>
        {event.agent_name && <p className="text-zinc-600 text-xs mt-0.5">{event.agent_name}</p>}
      </div>
      <span className="text-zinc-600 text-xs shrink-0 font-mono">{time}</span>
    </div>
  );
}

// ── Output final ───────────────────────────────────────────────────────────────
function FinalOutput({ events }: { events: EventRow[] }) {
  const completedEvent = events.find(e => e.event_type === "completed" && e.message?.includes("concluído com sucesso"));
  const lastHandoff = [...events].reverse().find(e => e.event_type === "completed" || e.event_type === "handoff");

  const rawPayload = (lastHandoff as (EventRow & { payload?: { output_preview?: string } }) | undefined)?.payload;
  const preview = rawPayload?.output_preview || completedEvent?.message;
  if (!preview) return null;

  return (
    <div className="mt-4 border border-emerald-800/50 bg-emerald-950/20 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <Terminal size={13} className="text-emerald-400" />
        <span className="text-emerald-400 text-xs font-semibold uppercase tracking-wider">Output final</span>
      </div>
      <p className="text-zinc-300 text-sm leading-relaxed whitespace-pre-wrap font-mono text-xs max-h-48 overflow-y-auto">{preview}</p>
    </div>
  );
}

// ── Member pipeline (mini) ─────────────────────────────────────────────────────
type MemberRow = { agent_id: string; agent_name?: string; role_in_squad: string; order_index: number; status: string; };

function MemberPipelineMini({ members }: { members: MemberRow[] }) {
  if (!members?.length) return <p className="text-zinc-600 text-sm">Nenhum membro configurado</p>;
  const sorted = [...members].sort((a, b) => a.order_index - b.order_index);

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {sorted.map((m, i) => {
        const s = MEMBER_STATUS_STYLE[m.status] || MEMBER_STATUS_STYLE.idle;
        return (
          <div key={m.agent_id} className="flex items-center gap-1">
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs bg-zinc-900/80"
              style={{ borderColor: m.status === "running" ? "#065f46" : "#27272a" }}>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.dot}`} />
              <span className={m.status === "running" ? "text-emerald-300 font-medium" : "text-zinc-400"}>
                {m.agent_name || m.agent_id}
              </span>
            </div>
            {i < sorted.length - 1 && <ArrowRight size={10} className="text-zinc-700 shrink-0" />}
          </div>
        );
      })}
    </div>
  );
}

// ── Squad Card ─────────────────────────────────────────────────────────────────
type SquadSummary = {
  id: string; name: string; objective: string; status: string;
  leader_name: string | null; member_count: number;
  members: MemberRow[] | null;
  created_at: string; started_at: string | null;
};

function SquadCard({ squad, onSelect, selected, onRunDone }: {
  squad: SquadSummary;
  onSelect: (id: string) => void;
  selected: boolean;
  onRunDone: () => void;
}) {
  const [running, setRunning] = useState(false);
  const cfg = STATUS_CONFIG[squad.status] || STATUS_CONFIG.draft;
  const StatusIcon = cfg.icon;
  const elapsed = useElapsed(squad.started_at, squad.status === "running");

  const handleRun = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Disparar execução do squad "${squad.name}"?`)) return;
    setRunning(true);
    try {
      await apiCall(`/api/squads/${squad.id}/run`, "POST", { triggered_by: "ui" });
      onRunDone();
      onSelect(squad.id);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      onClick={() => onSelect(squad.id)}
      className={`bg-zinc-900 border rounded-xl p-5 cursor-pointer transition-all duration-200 hover:border-zinc-600 flex flex-col gap-4
        ${selected ? "border-blue-600 shadow-[0_0_0_1px_rgba(59,130,246,0.3)]" : "border-zinc-800"}
        ${squad.status === "running" ? "shadow-[0_0_16px_rgba(52,211,153,0.06)]" : ""}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-xs font-medium ${cfg.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
              {cfg.label}
              {elapsed && <span className="font-mono opacity-70">· {elapsed}</span>}
            </span>
            {squad.leader_name && <span className="text-zinc-600 text-xs">líder: {squad.leader_name}</span>}
          </div>
          <h3 className="text-zinc-100 font-semibold text-base leading-tight">{squad.name}</h3>
          <p className="text-zinc-500 text-sm mt-1 leading-snug line-clamp-2">{squad.objective}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          {(squad.status === "draft" || squad.status === "failed" || squad.status === "completed") && (
            <button
              onClick={handleRun}
              disabled={running}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-800 text-emerald-300 text-xs font-medium transition-colors disabled:opacity-50"
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              {running ? "Iniciando…" : "Run"}
            </button>
          )}
          {squad.status === "running" && (
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900/30 border border-emerald-800/60 text-emerald-400 text-xs font-medium">
              <Loader2 size={13} className="animate-spin" /> Executando
            </span>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); onSelect(squad.id); }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-400 text-xs transition-colors"
          >
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* Pipeline mini */}
      <MemberPipelineMini members={squad.members || []} />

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
        <span className="ml-auto flex items-center gap-1 text-zinc-700">
          <StatusIcon size={11} />
          {squad.id.slice(-8)}
        </span>
      </div>
    </div>
  );
}

// ── Detail panel ───────────────────────────────────────────────────────────────
type SquadDetail = {
  id: string; name: string; objective: string; status: string;
  leader_name: string | null; started_at: string | null;
};

function SquadDetailPanel({ squadId, onClose, onMutateList }: {
  squadId: string;
  onClose: () => void;
  onMutateList: () => void;
}) {
  const isRunning = useRef(false);

  const { data, isLoading, mutate } = useSWR(
    `/api/squads/${squadId}`,
    fetcher,
    {
      refreshInterval: () => isRunning.current ? 2000 : 5000,
      onSuccess: (d) => { isRunning.current = d?.squad?.status === "running"; },
    }
  );

  const { data: eventsData, mutate: mutateEvents } = useSWR(
    `/api/squads/${squadId}/events`,
    fetcher,
    { refreshInterval: () => isRunning.current ? 2000 : 5000 }
  );

  // Quando squad completa, atualiza lista principal também
  const prevStatus = useRef<string | null>(null);
  useEffect(() => {
    if (!data?.squad) return;
    if (prevStatus.current === "running" && data.squad.status !== "running") {
      onMutateList();
    }
    prevStatus.current = data.squad.status;
  }, [data?.squad?.status, onMutateList]);

  const elapsed = useElapsed(data?.squad?.started_at ?? null, data?.squad?.status === "running");

  const [runLoading, setRunLoading] = useState(false);
  const handleRun = async () => {
    if (!confirm(`Disparar execução do squad "${data?.squad?.name}"?`)) return;
    setRunLoading(true);
    try {
      await apiCall(`/api/squads/${squadId}/run`, "POST", { triggered_by: "ui" });
      await mutate(); await mutateEvents();
      onMutateList();
    } finally {
      setRunLoading(false);
    }
  };

  if (isLoading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 size={24} className="animate-spin text-zinc-500" />
    </div>
  );
  if (!data?.squad) return <div className="text-zinc-500 text-sm p-4">Squad não encontrado</div>;

  const { squad, members, runs } = data as {
    squad: SquadDetail;
    members: (MemberRow & { level_name?: string; department?: string })[];
    runs: { id: number; status: string; triggered_by: string; started_at: string; completed_at: string | null; duration_ms: number | null }[];
  };
  const cfg = STATUS_CONFIG[squad.status] || STATUS_CONFIG.draft;
  const events: (EventRow & { payload?: { output_preview?: string } })[] = eventsData?.events || [];
  const sortedMembers = [...(members || [])].sort((a, b) => a.order_index - b.order_index);

  return (
    <div className="flex flex-col gap-6 h-full overflow-y-auto pb-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 sticky top-0 bg-zinc-950 pt-1 pb-4 border-b border-white/[0.06] z-10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-xs font-medium ${cfg.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
              {cfg.label}
              {elapsed && <span className="font-mono opacity-70">· {elapsed}</span>}
            </span>
          </div>
          <h2 className="text-xl font-bold text-zinc-100">{squad.name}</h2>
          <p className="text-zinc-500 text-sm mt-1 leading-snug">{squad.objective}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {(squad.status === "draft" || squad.status === "failed" || squad.status === "completed") && (
            <button
              onClick={handleRun}
              disabled={runLoading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-800 text-emerald-300 text-xs font-medium transition-colors disabled:opacity-50"
            >
              {runLoading ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              {runLoading ? "Iniciando…" : "Run"}
            </button>
          )}
          {squad.status === "running" && (
            <span className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-900/30 border border-emerald-800/60 text-emerald-400 text-xs font-medium">
              <Loader2 size={13} className="animate-spin" /> Executando
            </span>
          )}
          <button onClick={() => { mutate(); mutateEvents(); }}
            className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-400 transition-colors">
            <RefreshCw size={13} />
          </button>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-300 text-xs">Fechar</button>
        </div>
      </div>

      {/* Pipeline detalhado */}
      <div>
        <p className="text-zinc-500 text-xs uppercase tracking-widest mb-3">Pipeline</p>
        <div className="flex flex-col gap-2">
          {sortedMembers.map((m, i) => {
            const s = MEMBER_STATUS_STYLE[m.status] || MEMBER_STATUS_STYLE.idle;
            return (
              <div key={m.agent_id} className="flex items-center gap-3">
                {i > 0 && <div className="flex items-center justify-center w-6 shrink-0"><ArrowRight size={12} className="text-zinc-700" /></div>}
                <div className={`flex items-center gap-3 p-3 rounded-xl border flex-1 transition-all duration-300 ${s.border} ${s.bg}
                  ${m.status === "running" ? "shadow-[0_0_12px_rgba(52,211,153,0.12)]" : ""}`}>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${s.dot}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`font-medium text-sm ${m.status === "running" ? "text-emerald-300" : "text-zinc-200"}`}>
                        {m.agent_name || m.agent_id}
                      </span>
                      <span className="text-zinc-600 text-xs">·</span>
                      <span className="text-zinc-500 text-xs">{m.role_in_squad}</span>
                    </div>
                    {m.department && <p className="text-zinc-700 text-xs mt-0.5">{m.department} · {m.level_name}</p>}
                  </div>
                  <span className={`text-xs shrink-0 ${m.status === "running" ? "text-emerald-400 font-medium" : "text-zinc-600"}`}>
                    {s.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Output final quando completo */}
      {squad.status === "completed" && events.length > 0 && <FinalOutput events={events} />}

      {/* Eventos */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <p className="text-zinc-500 text-xs uppercase tracking-widest">Eventos</p>
          <span className="text-zinc-700 text-xs">{events.length} eventos</span>
        </div>
        {events.length === 0 ? (
          <p className="text-zinc-700 text-sm">Nenhum evento ainda</p>
        ) : (
          <div className="bg-zinc-900 rounded-xl border border-zinc-800 divide-y divide-zinc-800/50 px-4 max-h-64 overflow-y-auto">
            {events.slice(0, 30).map((e) => <EventItem key={e.id} event={e} />)}
          </div>
        )}
      </div>

      {/* Runs */}
      {runs?.length > 0 && (
        <div>
          <p className="text-zinc-500 text-xs uppercase tracking-widest mb-3">Histórico de runs</p>
          <div className="flex flex-col gap-2">
            {runs.map((r) => {
              const rCfg = STATUS_CONFIG[r.status] || STATUS_CONFIG.draft;
              const dur = r.duration_ms ? `${Math.round(r.duration_ms / 1000)}s` :
                r.completed_at ? `${Math.round((new Date(r.completed_at).getTime() - new Date(r.started_at).getTime()) / 1000)}s` : "—";
              return (
                <div key={r.id} className="flex items-center justify-between p-3 bg-zinc-900 border border-zinc-800 rounded-xl">
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs ${rCfg.color}`}>
                      {rCfg.label}
                    </span>
                    <span className="text-zinc-500 text-xs">via {r.triggered_by}</span>
                    <span className="text-zinc-600 text-xs">{new Date(r.started_at).toLocaleString("pt-BR")}</span>
                  </div>
                  <span className="text-zinc-600 text-xs font-mono">{dur}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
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
    { refreshInterval: 8000 }
  );

  const squads: SquadSummary[] = data?.squads || [];
  const counts = squads.reduce((acc: Record<string, number>, s) => {
    acc[s.status] = (acc[s.status] || 0) + 1;
    return acc;
  }, {});

  const filters = [
    { key: "all",       label: "Todos" },
    { key: "running",   label: "Ativos" },
    { key: "draft",     label: "Draft" },
    { key: "completed", label: "Concluídos" },
    { key: "failed",    label: "Falhos" },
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

          {/* Stats */}
          <div className="grid grid-cols-4 gap-3 mb-6">
            {[
              { label: "Rodando",    value: counts.running   || 0, color: "text-emerald-400" },
              { label: "Draft",      value: counts.draft     || 0, color: "text-zinc-400" },
              { label: "Concluídos", value: counts.completed || 0, color: "text-blue-400" },
              { label: "Falhos",     value: counts.failed    || 0, color: "text-red-400" },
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
                Peça para o Jota propor um squad com{" "}
                <code className="text-zinc-500 bg-zinc-800 px-1 rounded">PROPOSTA DE SQUAD | nome</code>
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {squads.map((s) => (
                <SquadCard
                  key={s.id}
                  squad={s}
                  onSelect={setSelectedId}
                  selected={selectedId === s.id}
                  onRunDone={mutate}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detail panel */}
      {selectedId && (
        <div className="w-1/2 px-8 py-8 overflow-hidden flex flex-col">
          <SquadDetailPanel
            squadId={selectedId}
            onClose={() => setSelectedId(null)}
            onMutateList={mutate}
          />
        </div>
      )}
    </div>
  );
}
