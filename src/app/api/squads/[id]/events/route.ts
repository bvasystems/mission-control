import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyApiAuth } from "@/lib/apiAuth";

// POST /api/squads/[id]/events — agentes reportam progresso, handoffs, erros
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = verifyApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 401 });

  const { id } = params;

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

    // Atualiza status do membro se event_type for handoff ou completed
    if (agent_id && event_type === "handoff") {
      await db.query(
        `UPDATE squad_members SET status = 'done', completed_at = NOW()
         WHERE squad_id = $1 AND agent_id = $2`,
        [id, agent_id]
      );
    }
    if (agent_id && event_type === "blocked") {
      await db.query(
        `UPDATE squad_members SET status = 'blocked'
         WHERE squad_id = $1 AND agent_id = $2`,
        [id, agent_id]
      );
    }
    if (agent_id && event_type === "progress" && payload?.started) {
      await db.query(
        `UPDATE squad_members SET status = 'running', started_at = NOW()
         WHERE squad_id = $1 AND agent_id = $2 AND status = 'idle'`,
        [id, agent_id]
      );
    }

    // Se event_type for "completed", fecha o run
    if (event_type === "completed") {
      await db.query(
        `UPDATE squad_runs SET status = 'completed', completed_at = NOW(),
         duration_ms = EXTRACT(EPOCH FROM (NOW() - started_at)) * 1000,
         output = $1
         WHERE id = $2`,
        [payload?.output || {}, run_id]
      );
      await db.query(
        `UPDATE squads SET status = 'completed', completed_at = NOW() WHERE id = $1`,
        [id]
      );
    }

    if (event_type === "error") {
      await db.query(
        `UPDATE squad_runs SET status = 'failed', completed_at = NOW(), error = $1
         WHERE id = $2`,
        [message, run_id]
      );
    }

    return NextResponse.json({ event: event.rows[0] }, { status: 201 });
  } catch (e) {
    console.error("[squads/[id]/events POST] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}

// GET /api/squads/[id]/events — busca eventos recentes (para polling no MC)
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = verifyApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 401 });

  const { id } = params;
  const { searchParams } = new URL(req.url);
  const since = searchParams.get("since"); // ISO timestamp para polling
  const run_id = searchParams.get("run_id");

  try {
    let query = `
      SELECT e.*, a.name AS agent_name
      FROM squad_events e
      LEFT JOIN agents_status a ON e.agent_id = a.id
      WHERE e.squad_id = $1
    `;
    const queryParams: unknown[] = [id];
    let i = 2;

    if (run_id) { query += ` AND e.run_id = $${i++}`; queryParams.push(run_id); }
    if (since) { query += ` AND e.created_at > $${i++}`; queryParams.push(since); }

    query += ` ORDER BY e.created_at DESC LIMIT 50`;

    const result = await db.query(query, queryParams);
    return NextResponse.json({ events: result.rows });
  } catch (e) {
    console.error("[squads/[id]/events GET] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}
