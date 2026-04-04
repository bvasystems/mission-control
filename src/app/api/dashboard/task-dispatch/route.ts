import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireIngestToken } from "@/lib/apiAuth";
import { routeTask } from "@/lib/dispatch/agent-router";

// Agentes com bot Discord próprio (recebem mensagem no canal)
const DISCORD_AGENTS = new Set(['caio', 'leticia', 'clara', 'faisca', 'jota']);

// Mapeamento de canal por agente (só para agentes com bot Discord)
const CHANNEL_MAP: Record<string, string> = {
  caio:     process.env.DISCORD_CH_BACKLOG || process.env.DISCORD_CH_DESENVOLVIMENTO || "",
  leticia:  process.env.DISCORD_CH_DEPLOY_STATUS || process.env.DISCORD_CH_BUGS || "",
  clara:    process.env.DISCORD_CH_OPERACOES || "",
  "rh-agent": process.env.DISCORD_CH_OPERACOES || "",
  faisca:   process.env.DISCORD_CH_OPERACOES || "",
  jota:     process.env.DISCORD_CH_OPERACOES || "",
  // Liderados sem bot Discord — executam via bridge (canal vazio, flag bridge=true)
  nina:     "",
  dante:    "",
  lumi:     "",
  vega:     "",
  designer: "",
  revisor:  "",
  "ops-scout": "",
  "watchdog-scribe": "",
};

function makeDemId() {
const d = new Date();
const y = d.getUTCFullYear();
const m = String(d.getUTCMonth() + 1).padStart(2, "0");
const day = String(d.getUTCDate()).padStart(2, "0");
const rnd = Math.floor(Math.random() * 900 + 100);
return `DEM-${y}${m}${day}-${rnd}`;
}

export async function POST(req: NextRequest) {
const auth = requireIngestToken(req);
if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

const body = await req.json();
const taskId = body?.task_id as string | undefined;
if (!taskId) return NextResponse.json({ error: "task_id required" }, { status: 400 });

const q = await db.query(`select * from tasks where id = $1`, [taskId]);
const task = q.rows[0];
if (!task) return NextResponse.json({ error: "task not found" }, { status: 404 });

const decision = routeTask({
  title: task.title,
  objective: task.objective,
  type: task.type,
  projectKey: task.project_key,
  assignedTo: task.assigned_to,
  preferredAgentId: task.assigned_to,
});

const chosenOwner = (task.assigned_to || decision.owner?.id || "").toLowerCase();
if (!chosenOwner) {
  return NextResponse.json({ error: "nenhum owner elegível encontrado", routing: decision }, { status: 400 });
}

const channel = CHANNEL_MAP[chosenOwner] ?? null;
// Agentes sem bot Discord — executam via bridge
const usesBridge = !DISCORD_AGENTS.has(chosenOwner);

if (!usesBridge && !channel) {
  return NextResponse.json({ error: `owner sem canal Discord: ${chosenOwner}`, routing: decision }, { status: 400 });
}

const demId = task.dem_id || makeDemId();
const ackDeadline = new Date(Date.now() + 5 * 60 * 1000).toISOString();
const dispatchMethod = usesBridge ? 'bridge' : 'discord';

await db.query(
`update tasks
set dem_id=$1,
    dispatch_status='pending',
    assigned_to=$2,
    owner=$2,
    assigned_channel=$3,
    ack_deadline=$4,
    updated_at=now()
where id=$5`,
[demId, chosenOwner, channel || `bridge:${chosenOwner}`, ackDeadline, taskId]
);

return NextResponse.json({
  ok: true,
  data: {
    task_id: taskId,
    dem_id: demId,
    owner: chosenOwner,
    reviewer: decision.reviewer?.id || null,
    fallback: decision.fallback?.id || null,
    channel: channel || null,
    dispatch_method: dispatchMethod,
    bridge_command: usesBridge
      ? `python3 scripts/delegate.py --to ${chosenOwner} --task "${(task.title || task.objective || '').replace(/"/g, "'")}"`
      : null,
    ack_deadline: ackDeadline,
    reasoning: decision.reasoning,
    blocked: decision.blocked,
  },
});
}
