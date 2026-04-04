import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guardApiRoute } from "@/lib/apiAuth";
import { spawn } from "child_process";
import path from "path";

const WORKSPACE = process.env.WORKSPACE_DIR || "/root/.openclaw/workspace";

// POST /api/squads/[id]/run — inicia execução do squad via orquestrador
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const { triggered_by = "ui" } = body;

    // 1. Verifica squad
    const squadResult = await db.query(
      `SELECT s.*, json_agg(
         json_build_object(
           'agent_id',      sm.agent_id,
           'role_in_squad', sm.role_in_squad,
           'order_index',   sm.order_index
         ) ORDER BY sm.order_index
       ) FILTER (WHERE sm.id IS NOT NULL) AS members
       FROM squads_v2 s
       LEFT JOIN squad_members_v2 sm ON sm.squad_id = s.id
       WHERE s.id = $1
       GROUP BY s.id`,
      [id]
    );

    if (squadResult.rows.length === 0) {
      return NextResponse.json({ error: "Squad não encontrado" }, { status: 404 });
    }

    const squad = squadResult.rows[0];
    const validStatuses = ["draft", "running", "completed", "failed"];
    if (!validStatuses.includes(squad.status)) {
      return NextResponse.json(
        { error: `Squad com status "${squad.status}" não pode ser executado` },
        { status: 409 }
      );
    }

    // 2. Ativa squad
    await db.query(
      `UPDATE squads_v2 SET status = 'running', started_at = COALESCE(started_at, NOW()) WHERE id = $1`,
      [id]
    );

    // 3. Cria run
    const runResult = await db.query(
      `INSERT INTO squad_runs (squad_id, triggered_by, status)
       VALUES ($1, $2, 'running')
       RETURNING *`,
      [id, triggered_by]
    );
    const run = runResult.rows[0];

    // 4. Reset status dos membros
    await db.query(
      `UPDATE squad_members_v2 SET status = 'idle', started_at = NULL, completed_at = NULL
       WHERE squad_id = $1`,
      [id]
    );

    // 5. Evento inicial
    await db.query(
      `INSERT INTO squad_events (run_id, squad_id, agent_id, event_type, message, payload)
       VALUES ($1, $2, $3, 'progress', $4, $5)`,
      [
        run.id, id,
        squad.leader_id || "faisca",
        `Squad "${squad.name}" iniciado via ${triggered_by} — ${squad.members?.length || 0} agente(s)`,
        JSON.stringify({ members: squad.members }),
      ]
    );

    // 6. Dispara orquestrador em background
    const orchestratorPath = path.join(WORKSPACE, "scripts", "run-squad.py");
    const bridgeToken = process.env.BRIDGE_TOKEN || "DY2-o4XZzmAw18il1vh_c0ypGstHnOpYeBWGYOhheJo";
    const orchEnv: NodeJS.ProcessEnv = {
      ...process.env,
      BRIDGE_URL:   process.env.BRIDGE_URL   || "http://localhost:8788",
      BRIDGE_TOKEN: bridgeToken,
      PATH: process.env.PATH || "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    };

    const child = spawn(
      "python3",
      [orchestratorPath, "--squad-id", id, "--run-id", String(run.id)],
      { detached: true, stdio: ["ignore", "pipe", "pipe"], env: orchEnv }
    );

    child.stdout?.on("data", (d: Buffer) =>
      console.log(`[squad-orch][${id}]`, d.toString().trim())
    );
    child.stderr?.on("data", (d: Buffer) =>
      console.error(`[squad-orch][${id}] ERR`, d.toString().trim())
    );
    child.unref();

    console.log(`[squads/run] orquestrador disparado — squad ${id}, run ${run.id}, pid ${child.pid}`);

    return NextResponse.json(
      { ok: true, run, squad: { id, name: squad.name, status: "running" } },
      { status: 201 }
    );
  } catch (e) {
    console.error("[squads/[id]/run POST] error:", e);
    return NextResponse.json({ error: "Erro interno", detail: String(e) }, { status: 500 });
  }
}

// GET /api/squads/[id]/run — histórico de runs
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const result = await db.query(
      `SELECT r.*,
         (SELECT json_agg(e ORDER BY e.created_at)
          FROM squad_events e WHERE e.run_id = r.id) AS events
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
