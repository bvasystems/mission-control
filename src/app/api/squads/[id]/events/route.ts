import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guardApiRoute } from "@/lib/apiAuth";

// POST /api/squads/[id]/events — agentes reportam progresso, handoffs, erros (v2)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const body = await req.json();
    const { run_id, agent_id, event_type, message, payload } = body;

    if (!run_id || !event_type || !message) {
      return NextResponse.json(
        { error: "run_id, event_type e message são obrigatórios" },
        { status: 400 }
      );
    }

    // Valida que o run pertence ao squad
    const runCheck = await db.query(
      `SELECT id FROM squad_runs WHERE id = $1 AND squad_id = $2`,
      [run_id, id]
    );
    if (runCheck.rows.length === 0) {
      return NextResponse.json({ error: "Run não pertence a este squad" }, { status: 404 });
    }

    const event = await db.query(
      `INSERT INTO squad_events (run_id, squad_id, agent_id, event_type, message, payload)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [run_id, id, agent_id || null, event_type, message, payload || {}]
    );

    // Atualiza status do membro (v2)
    if (agent_id && (event_type === "handoff" || event_type === "completed")) {
      await db.query(
        `UPDATE squad_members_v2 SET status = 'done', completed_at = NOW()
         WHERE squad_id = $1 AND agent_id = $2`,
        [id, agent_id]
      ).catch(() => null);
    }
    if (agent_id && event_type === "blocked") {
      await db.query(
        `UPDATE squad_members_v2 SET status = 'blocked'
         WHERE squad_id = $1 AND agent_id = $2`,
        [id, agent_id]
      ).catch(() => null);
    }
    if (agent_id && event_type === "progress" && (payload as Record<string, unknown>)?.started) {
      await db.query(
        `UPDATE squad_members_v2 SET status = 'running', started_at = NOW()
         WHERE squad_id = $1 AND agent_id = $2 AND status = 'idle'`,
        [id, agent_id]
      ).catch(() => null);
    }

    // Fecha run e squad quando completo
    if (event_type === "completed") {
      await db.query(
        `UPDATE squad_runs SET status = 'completed', completed_at = NOW() WHERE id = $1`,
        [run_id]
      ).catch(() => null);
      await db.query(
        `UPDATE squads_v2 SET status = 'completed', completed_at = NOW() WHERE id = $1`,
        [id]
      ).catch(() => null);
    }

    if (event_type === "error") {
      await db.query(
        `UPDATE squad_runs SET status = 'failed', completed_at = NOW() WHERE id = $1`,
        [run_id]
      ).catch(() => null);
    }

    return NextResponse.json({ event: event.rows[0] }, { status: 201 });
  } catch (e) {
    console.error("[squads/[id]/events POST] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}

// GET /api/squads/[id]/events — eventos recentes para polling (v2)
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const since  = searchParams.get("since");
  const run_id = searchParams.get("run_id");

  try {
    let query = `
      SELECT e.*, COALESCE(a.name, e.agent_id) AS agent_name
      FROM squad_events e
      LEFT JOIN agents a ON a.id = e.agent_id
      WHERE e.squad_id = $1
    `;
    const qParams: unknown[] = [id];
    let i = 2;

    if (run_id) { query += ` AND e.run_id = $${i++}`; qParams.push(run_id); }
    if (since)  { query += ` AND e.created_at > $${i++}`; qParams.push(since); }

    query += ` ORDER BY e.created_at DESC LIMIT 50`;

    const result = await db.query(query, qParams);
    return NextResponse.json({ events: result.rows });
  } catch (e) {
    console.error("[squads/[id]/events GET] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}
