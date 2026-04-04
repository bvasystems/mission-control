import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guardApiRoute } from "@/lib/apiAuth";
import { spawn } from "child_process";
import path from "path";

const WORKSPACE = process.env.WORKSPACE_DIR || "/root/.openclaw/workspace";

// POST /api/squads/[id]/run — inicia uma execução do squad
// João aprova com APROVADO_SQUAD | <nome>, Jota chama este endpoint
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const { triggered_by = "agent", input = {} } = body;

    // Verifica se squad existe e está em estado válido
    const squadResult = await db.query(
      `SELECT s.*, json_agg(
         json_build_object(
           'agent_id', sm.agent_id,
           'role_in_squad', sm.role_in_squad,
           'skills', sm.skills,
           'order_index', sm.order_index
         ) ORDER BY sm.order_index
       ) FILTER (WHERE sm.id IS NOT NULL) AS members
       FROM squads s
       LEFT JOIN squad_members sm ON sm.squad_id = s.id
       WHERE s.id = $1
       GROUP BY s.id`,
      [id]
    );

    if (squadResult.rows.length === 0) {
      return NextResponse.json({ error: "Squad não encontrado" }, { status: 404 });
    }

    const squad = squadResult.rows[0];

    if (!["draft", "active", "paused"].includes(squad.status)) {
      return NextResponse.json(
        { error: `Squad com status "${squad.status}" não pode ser executado` },
        { status: 409 }
      );
    }

    // Ativa o squad se ainda draft
    if (squad.status === "draft") {
      await db.query(
        `UPDATE squads SET status = 'active', started_at = NOW() WHERE id = $1`,
        [id]
      );
    }

    // Cria o run
    const runResult = await db.query(
      `INSERT INTO squad_runs (squad_id, triggered_by, input)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [id, triggered_by, input]
    );

    const run = runResult.rows[0];

    // Evento inicial
    await db.query(
      `INSERT INTO squad_events (run_id, squad_id, agent_id, event_type, message, payload)
       VALUES ($1, $2, $3, 'progress', $4, $5)`,
      [
        run.id,
        id,
        squad.leader_id || "jota",
        `Squad "${squad.name}" iniciado — ${squad.members?.length || 0} agente(s) no pipeline`,
        { members: squad.members, input },
      ]
    );

    // Atualiza status dos membros para idle (reset)
    await db.query(
      `UPDATE squad_members SET status = 'idle', started_at = NULL, completed_at = NULL
       WHERE squad_id = $1`,
      [id]
    );

    // Dispara orquestrador em background (fire-and-forget)
    const orchestratorPath = path.join(WORKSPACE, "scripts", "run-squad.py");
    const mcToken = process.env.MC_API_TOKEN || process.env.MC_TOKEN || "";
    const orchEnv: NodeJS.ProcessEnv = {
      ...process.env,
      // Usa loopback para evitar Cloudflare e garantir token correto
      MC_URL:       "http://localhost:3000",
      MC_TOKEN:     mcToken,
      BRIDGE_URL:   process.env.BRIDGE_URL   || "http://127.0.0.1:8788",
      BRIDGE_TOKEN: process.env.BRIDGE_TOKEN || "DY2-o4XZzmAw18il1vh_c0ypGstHnOpYeBWGYOhheJo",
      PATH:         process.env.PATH || "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    };
    const child = spawn("python3", [orchestratorPath, "--squad-id", id, "--run-id", String(run.id)], {
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: orchEnv,
    });

    child.stdout?.on("data", (d: Buffer) => console.log(`[squad-orch][${id}]`, d.toString().trim()));
    child.stderr?.on("data", (d: Buffer) => console.error(`[squad-orch][${id}] ERR`, d.toString().trim()));
    child.unref();

    console.log(`[squads/run] orquestrador disparado para squad ${id}, run ${run.id}, pid ${child.pid}`);

    return NextResponse.json({ run, squad: { id, name: squad.name, status: "active" } }, { status: 201 });
  } catch (e) {
    console.error("[squads/[id]/run POST] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}

// GET /api/squads/[id]/run — histórico de runs
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const result = await db.query(
      `SELECT r.*, 
         (SELECT json_agg(e ORDER BY e.created_at) FROM squad_events e WHERE e.run_id = r.id) AS events
       FROM squad_runs r
       WHERE r.squad_id = $1
       ORDER BY r.started_at DESC
       LIMIT 20`,
      [id]
    );

    return NextResponse.json({ runs: result.rows });
  } catch (e) {
    console.error("[squads/[id]/run GET] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}
